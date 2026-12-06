/* =====================================================================================
   fila.js — a fila local do técnico (tarefa 05, item 7 "sem sinal").
   Toda gravação do app do técnico passa por aqui:
     • tenta enviar na hora (quando há internet);
     • se falhar por falta de sinal, fica guardada no aparelho (localStorage);
     • volta sozinha quando o sinal volta (ou no botão "Enviar agora").
   Também guarda: o último quadro do dia e do serviço (para abrir sem sinal) e o passo
   em que o técnico parou (rascunho).

   Tipos de envio:
     comecar / concluir / resposta  → funções do banco (07-tecnico.sql)
     foto / assinatura / relatorio  → ajudante (Drive e PDF; tarefa 07)
   Erro de internet: para a fila e tenta de novo depois.
   Erro de regra (ex.: "não é seu"): tira da fila e mostra o recado (não adianta repetir).
   Ajudante ainda não ligado: o arquivo fica esperando, sem travar o resto.
   ===================================================================================== */
const Fila = (() => {
  const CHAVE = 'ng_fila';
  const CACHE = 'ng_cache_';
  const RASCUNHO = 'ng_rascunho_';
  const ENVIADOS = 'ng_enviados_';

  // localStorage pode estar bloqueado (navegador antigo / modo privado): tudo vira "memória".
  function ler(chave, padrao) {
    try {
      const s = localStorage.getItem(chave);
      return s ? JSON.parse(s) : padrao;
    } catch (e) { return padrao; }
  }
  function gravar(chave, valor) {
    try { localStorage.setItem(chave, JSON.stringify(valor)); return true; }
    catch (e) { return false; }
  }
  function novoId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }

  let itens = ler(CHAVE, []);
  if (!Array.isArray(itens)) itens = [];
  let rodando = false, deNovo = false, ativo = false;
  let recados = [];                 // mensagens de erro que a tela mostra uma vez
  const ouvintes = [];

  function salvar() { return gravar(CHAVE, itens); }

  function resumo() {
    return {
      total: itens.length,
      ajudante: itens.filter(i => i.esperando === 'ajudante').length,
      sinal: typeof navigator === 'undefined' ? true : navigator.onLine !== false,
      recados: recados.slice()
    };
  }

  function avisar() {
    const r = resumo();
    ouvintes.forEach(f => { try { f(r); } catch (e) { /* um ouvinte com erro não derruba a fila */ } });
  }

  function escutar(fn) {
    ouvintes.push(fn);
    try { fn(resumo()); } catch (e) { /* ignora */ }
  }

  // ---------- acrescentar à fila ----------
  // "chave" serve para trocar um envio que ainda não saiu (a mesma resposta, a assinatura).
  function add(tipo, servico, dados, chave) {
    const igual = chave ? itens.find(i => i.servico === servico && i.chave === chave) : null;
    if (igual) {
      igual.dados = Object.assign({}, igual.dados, dados || {});
      igual.esperando = null;
    } else {
      itens.push({
        id: novoId(), tipo: tipo, servico: servico, chave: chave || null,
        dados: dados || {}, criado: Date.now()
      });
    }
    if (!salvar()) {
      recados.push({ texto: 'Sem espaço neste celular para guardar. Envie assim que tiver internet.', quando: Date.now() });
    }
    avisar();
    enviar();
  }

  // ---------- enviar um item ----------
  async function executar(it) {
    const d = it.dados || {};
    if (it.tipo === 'comecar') return BD.tecnicoComecar(it.servico);
    if (it.tipo === 'concluir') return BD.tecnicoConcluir(it.servico);
    if (it.tipo === 'relatorio') return BD.relatorioGerar(it.servico);

    if (it.tipo === 'resposta') {
      // "Não OK" com foto: sobe a foto primeiro e guarda o link no próprio item.
      // Se a internet cair no meio, a próxima tentativa não sobe a foto de novo.
      if (d.foto && !d.foto_url) {
        const r = await BD.arquivoSalvar(it.servico, 'foto', (d.foto.nome || 'foto.jpg'), d.foto.base64);
        d.foto_url = r.url;
        d.foto = null;
        salvar();
      }
      return BD.tecnicoResponder({
        servico_id: it.servico,
        aparelho_id: d.aparelho_id,
        item_id: d.item_id,
        resposta: d.resposta,
        numero: d.numero,
        texto: d.texto,
        foto_url: d.foto_url
      });
    }

    if (it.tipo === 'foto' || it.tipo === 'assinatura') {
      const r = await BD.arquivoSalvar(it.servico, it.tipo, (d.nome || it.tipo), d.arquivo);
      guardarEnviado(it.servico, { tipo: it.tipo, nome: d.nome || it.tipo, url: r.url });
      return r;
    }

    throw new Error('Envio desconhecido: ' + it.tipo);
  }

  // ---------- processo da fila ----------
  // Um de cada vez, na ordem em que foi feito (checklist antes de concluir, foto antes do relatório).
  function enviar() {
    if (rodando) { deNovo = true; return Promise.resolve(); }
    rodando = true;
    let parar = false;
    return (async () => {
      const lista = itens.slice();
      for (const alvo of lista) {
        const it = itens.find(x => x.id === alvo.id);
        if (!it) continue;
        // O ajudante ainda não existe: o item fica guardado e o resto anda.
        if (it.esperando === 'ajudante' && !BD.ajudanteLigado) continue;
        try {
          await executar(it);
          itens = itens.filter(x => x.id !== it.id);
          salvar();
        } catch (e) {
          if (e && e.rede) { parar = true; break; }                 // sem sinal: tenta depois
          if (e && e.semAjudante) { it.esperando = 'ajudante'; salvar(); continue; }
          // Regra do banco (não adianta repetir): tira da fila e avisa.
          itens = itens.filter(x => x.id !== it.id);
          recados.push({ texto: (e && e.message) || 'Não deu para enviar um item.', quando: Date.now() });
          salvar();
        }
        avisar();
      }
    })().catch(() => { /* nunca deixa a tela travada */ })
      .finally(() => {
        rodando = false;
        avisar();
        if (deNovo && !parar) { deNovo = false; enviar(); }
      });
  }

  // ---------- para a tela saber e poder mexer ----------
  function doServico(servicoId) {
    return itens.filter(i => i.servico === servicoId);
  }
  function limparRecados() { recados = []; avisar(); }

  // Fotos e assinaturas já enviadas (para continuar mostrando depois de sair da fila).
  function enviados(servicoId) { return ler(ENVIADOS + servicoId, []); }
  function guardarEnviado(servicoId, item) {
    const l = enviados(servicoId);
    l.push(item);
    gravar(ENVIADOS + servicoId, l);
  }

  // ---------- último quadro (para abrir sem sinal) e rascunho do serviço ----------
  function cacheSalvar(nome, dados) { gravar(CACHE + nome, { quando: Date.now(), dados: dados }); }
  function cacheLer(nome) {
    const c = ler(CACHE + nome, null);
    return c && c.dados ? c.dados : null;
  }
  function rascunhoSalvar(servicoId, dados) { gravar(RASCUNHO + servicoId, dados); }
  function rascunhoLer(servicoId) { return ler(RASCUNHO + servicoId, null); }

  // Só envia sozinho quando uma tela do técnico está aberta (nunca antes do login).
  function ligar() { ativo = true; enviar(); }
  function desligar() { ativo = false; }

  if (typeof window !== 'undefined') {
    window.addEventListener('online', () => { if (ativo) enviar(); });
  }

  return {
    add, enviar, doServico, resumo, escutar, limparRecados,
    enviados, cacheSalvar, cacheLer, rascunhoSalvar, rascunhoLer, ligar, desligar
  };
})();
