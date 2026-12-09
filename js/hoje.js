/* =====================================================================================
   hoje.js — a tela inicial do técnico (tela 3 do protótipo).
     • cartão grande do serviço de agora (Ir = mapa; Começar/Continuar = abre os passos);
     • a lista do resto do dia;
     • o aviso da fila local ("tudo enviado · funciona sem sinal").
   Sem internet, mostra o último quadro guardado no aparelho e continua funcionando.
   ===================================================================================== */
const Hoje = (() => {
  const esc = App.esc;
  let elAtual = null;
  let ctxAtual = null;
  let dados = null;       // { servicos, clientes, aparelhos }
  let veioDoCache = false;
  let erro = '';
  let timerAtualizar = null;
  let atualizando = false;

  function horaAgora() {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function marcaAtualizado() {
    const x = elAtual && elAtual.querySelector('#hAtualizado');
    if (x) x.textContent = 'Atualizado às ' + horaAgora();
  }
  function atualizadoHTML() {
    return '<p class="atualizado" id="hAtualizado" aria-live="polite"></p>';
  }

  // "Domingo, 6 de dezembro".
  function dataLonga() {
    try {
      const s = new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long' });
      return s.charAt(0).toUpperCase() + s.slice(1);
    } catch (e) { return 'Hoje'; }
  }

  function saudacao() {
    const h = new Date().getHours();
    return h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';
  }

  function hojeISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function clienteDe(id) { return (dados.clientes || []).find(c => c.id === id) || {}; }
  function aparelhoDe(id) { return (dados.aparelhos || []).find(a => a.id === id) || null; }
  function aparelhosDe(s) { return (s.aparelhos || []).map(aparelhoDe).filter(Boolean); }

  function planoNome(p) {
    return p === 'PMOC' ? 'PMOC' : p === 'mensal' ? 'Mensal' : '';
  }

  // A etapa que a tela deve mostrar: a do banco, mas já com o que está na fila local.
  function etapaLocal(s) {
    const acoes = Fila.doServico(s.id);
    if (acoes.some(a => a.tipo === 'concluir')) return 'concluido';
    if (acoes.some(a => a.tipo === 'comecar')) return 'em_campo';
    return s.etapa;
  }

  // Hoje = serviço em campo + os marcados para hoje ou antes. Os de outro dia ficam para o dia deles.
  // A ordem: o que está em campo primeiro; depois a ordem que o técnico escolheu (setas ▲▼,
  // guardada neste celular); o resto pela data.
  function chaveOrdem() { return 'ng_ordem_dia_' + (ctxAtual && ctxAtual.usuario.id) + '_' + hojeISO(); }
  function ordemLer() { try { return JSON.parse(localStorage.getItem(chaveOrdem()) || '[]'); } catch (e) { return []; } }
  function ordemGravar(ids) { try { localStorage.setItem(chaveOrdem(), JSON.stringify(ids)); } catch (e) { /* sem memória */ } }
  function doDia() {
    const hoje = hojeISO();
    const ordem = ordemLer();
    const pos = s => { const i = ordem.indexOf(s.id); return i < 0 ? 999 : i; };
    return (dados.servicos || [])
      .filter(s => etapaLocal(s) !== 'concluido')
      .filter(s => etapaLocal(s) === 'em_campo' || !s.data || s.data <= hoje)
      .sort((a, b) => ((etapaLocal(b) === 'em_campo') - (etapaLocal(a) === 'em_campo')) ||
        (pos(a) - pos(b)) || String(a.data || '9999').localeCompare(String(b.data || '9999')));
  }
  function mover(id, passo) {
    const ids = doDia().filter(s => etapaLocal(s) !== 'em_campo').map(s => s.id);
    const i = ids.indexOf(id), j = i + passo;
    if (i < 0 || j < 0 || j >= ids.length) return;
    ids.splice(j, 0, ids.splice(i, 1)[0]);
    ordemGravar(ids);
    desenhar();
  }
  // Rota no Google Maps passando por todos os endereços do dia, na ordem da lista.
  function rotaUrl(lista) {
    const ends = lista.map(s => String(clienteDe(s.cliente_id).endereco || '').trim()).filter(Boolean);
    if (!ends.length) return '';
    const destino = ends[ends.length - 1];
    const meio = ends.slice(0, -1).slice(0, 9);
    return 'https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=' + encodeURIComponent(destino) +
      (meio.length ? '&waypoints=' + encodeURIComponent(meio.join('|')) : '');
  }

  function mapaUrl(endereco) {
    return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(endereco);
  }

  // ---------- cartões ----------
  function cartaoAgora(s) {
    const cli = clienteDe(s.cliente_id);
    const aps = aparelhosDe(s);
    const emCampo = etapaLocal(s) === 'em_campo';
    const plano = planoNome(cli.plano);
    const endereco = String(cli.endereco || '').trim();
    const quantos = aps.length ? aps.length + ' aparelho' + (aps.length > 1 ? 's' : '') : 'sem aparelho';

    return '<div class="cartaoAgora">' +
      '<small>' + (emCampo ? 'Em campo agora' : 'Agora') + '</small>' +
      '<h2>' + esc(cli.nome || 'Cliente') + (plano ? ' · ' + esc(plano) : '') + '</h2>' +
      '<p>' + esc(endereco || 'Sem endereço cadastrado') + ' · ' + esc(quantos) + '</p>' +
      '<div class="bts">' +
        (endereco
          ? '<a class="bt ir" href="' + esc(mapaUrl(endereco)) + '" target="_blank" rel="noopener">' + Icone.svg('mapa') + ' Ir</a>'
          : '') +
        '<button type="button" class="bt pri" id="hComecar">' + Icone.svg('play') + ' ' + (emCampo ? 'Continuar' : 'Começar') + '</button>' +
      '</div>' +
    '</div>';
  }

  function linhaServico(s) {
    const end = String(clienteDe(s.cliente_id).endereco || '').trim();
    const ids = doDia().filter(x => etapaLocal(x) !== 'em_campo').map(x => x.id);
    const i = ids.indexOf(s.id);
    return '<div class="hojeLinha">' + botaoServico(s) +
      '<div class="hojeCtl">' +
        (end ? '<a class="miniBt" href="' + esc(mapaUrl(end)) + '" target="_blank" rel="noopener" aria-label="Abrir o endereço no mapa">' + Icone.svg('mapa') + '</a>' : '') +
        '<button type="button" class="miniBt" data-sobe="' + esc(s.id) + '" aria-label="Subir na lista"' + (i <= 0 ? ' disabled' : '') + '>▲</button>' +
        '<button type="button" class="miniBt" data-desce="' + esc(s.id) + '" aria-label="Descer na lista"' + (i === ids.length - 1 ? ' disabled' : '') + '>▼</button>' +
      '</div></div>';
  }

  function botaoServico(s) {
    const cli = clienteDe(s.cliente_id);
    const aps = aparelhosDe(s);
    const emCampo = etapaLocal(s) === 'em_campo';
    const quando = !s.data ? 'sem data' : s.data === hojeISO() ? 'hoje' : App.dataBR(s.data);
    const detalhe = [s.descricao || 'Serviço', aps.length ? aps.length + ' aparelho' + (aps.length > 1 ? 's' : '') : '']
      .filter(Boolean).join(' · ');
    return '<button type="button" class="listaBt" data-serv="' + esc(s.id) + '">' +
      '<div class="cresce"><b>' + esc(cli.nome || 'Cliente') + '</b>' +
        '<span>' + esc(quando) + ' · ' + esc(detalhe) + '</span></div>' +
      '<span class="selo ' + (emCampo ? 'atencao' : 'info') + '">' + (emCampo ? 'Em campo' : 'Agendado') + '</span>' +
      '<span class="seta" aria-hidden="true">' + Icone.svg('seta') + '</span>' +
    '</button>';
  }

  function filaHTML(r) {
    r = r || Fila.resumo();
    const n = r.total || 0;
    const aj = r.ajudante || 0;
    const semSinal = !r.sinal;
    const titulo = n === 0
      ? (semSinal ? 'Sem sinal · tudo o que foi feito está enviado' : 'Tudo enviado · funciona sem sinal')
      : n + ' envio' + (n > 1 ? 's' : '') + ' guardado' + (n > 1 ? 's' : '') + (semSinal ? ' (sem sinal)' : '');
    const detalhe = aj
      ? aj + ' arquivo' + (aj > 1 ? 's' : '') + ' esperando o ajudante (tarefa 07)'
      : (n ? 'Vai sozinho quando o sinal voltar.' : 'Pode trabalhar mesmo sem internet.');
    const recado = r.recados && r.recados.length ? r.recados[r.recados.length - 1].texto : '';
    return '<div class="card filaBar">' +
      '<span class="filaIco" aria-hidden="true">' + (n ? Icone.svg('enviar') : Icone.svg('ok')) + '</span>' +
      '<div class="cresce"><b>' + esc(titulo) + '</b><span>' + esc(detalhe) + '</span></div>' +
      (n ? '<button type="button" class="miniBt" id="hEnviar">Enviar agora</button>' : '') +
      '</div>' +
      (recado
        ? '<div class="msg err filaRecado" role="alert">' + esc(recado) +
          '<button type="button" class="miniBt" id="hRecadoOk">OK</button></div>'
        : '');
  }

  // ---------- desenho ----------
  function desenhar() {
    if (!elAtual) return;

    if (!dados) {
      elAtual.innerHTML = App.cabecalho('Hoje', dataLonga()) +
        atualizadoHTML() +
        '<div class="card"><div class="msg err" role="alert">' + esc(erro || 'Não deu para buscar os serviços.') + '</div>' +
        '<p class="dica">Sem internet e sem o quadro guardado neste celular, não dá para abrir o dia.</p></div>' +
        '<button type="button" class="bt pri" id="hTentar">Tentar de novo</button>' +
        '<div id="hFila">' + filaHTML() + '</div>';
      ligarBotoes();
      return;
    }

    const lista = doDia();
    const emCampo = lista.find(s => etapaLocal(s) === 'em_campo');
    const atual = emCampo || lista[0] || null;
    const outros = lista.filter(s => !atual || s.id !== atual.id);
    const nome = String(ctxAtual.usuario.nome || '').split(/\s+/)[0];
    const rota = lista.length > 1 ? rotaUrl(lista) : '';

    elAtual.innerHTML =
      App.cabecalho(saudacao() + ', ' + nome, dataLonga()) +
      atualizadoHTML() +
      (veioDoCache ? '<div class="msg info">Sem sinal: mostrando o último quadro guardado neste celular.</div>' : '') +
      (atual
        ? cartaoAgora(atual) +
          (outros.length
            ? '<div class="rot">Depois · ' + outros.length + ' serviço' + (outros.length > 1 ? 's' : '') + '</div>' +
              '<div class="card lista" style="padding-top:4px;padding-bottom:4px">' + outros.map(linhaServico).join('') + '</div>' +
              (rota ? '<a class="bt sec2 btLink" id="hRota" href="' + esc(rota) + '" target="_blank" rel="noopener">' + Icone.svg('mapa') +
                ' Rota do dia no Maps (' + lista.length + ' paradas)</a>' : '') +
              '<p class="dica centro">Use ▲▼ para pôr as visitas na ordem em que vai fazer.</p>'
            : '')
        : '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('hoje') + '</div>' +
          '<h2>Nenhum serviço para hoje</h2><p>Quando o escritório marcar, o serviço aparece aqui.</p></div>') +
      '<div id="hFila">' + filaHTML() + '</div>';

    ligarBotoes(atual);
    Fila.enviar();
  }

  function ligarBotoes(atual) {
    if (!elAtual) return;
    const b = elAtual.querySelector('#hTentar');
    if (b) b.addEventListener('click', () => abrir(elAtual, ctxAtual));

    const bc = elAtual.querySelector('#hComecar');
    if (bc && atual) bc.addEventListener('click', () => {
      // "Começar" já avisa o banco que o técnico chegou (a foto de antes continua valendo
      // para ir ao checklist). Com internet sobe na hora; sem internet fica na fila.
      if (etapaLocal(atual) === 'agendado') Fila.add('comecar', atual.id, {});
      App.ir('servico', { id: atual.id });
    });

    elAtual.querySelectorAll('[data-serv]').forEach(x =>
      x.addEventListener('click', () => App.ir('servico', { id: x.dataset.serv })));
    elAtual.querySelectorAll('[data-sobe]').forEach(x => x.addEventListener('click', () => mover(x.dataset.sobe, -1)));
    elAtual.querySelectorAll('[data-desce]').forEach(x => x.addEventListener('click', () => mover(x.dataset.desce, 1)));

    ligarFila();
  }

  // Só os botões do rodapé da fila (chamado de novo quando o rodapé é redesenhado).
  function ligarFila() {
    if (!elAtual) return;
    const be = elAtual.querySelector('#hEnviar');
    if (be) be.addEventListener('click', () => { Fila.enviar(); });

    const br = elAtual.querySelector('#hRecadoOk');
    if (br) br.addEventListener('click', () => { Fila.limparRecados(); atualizaFila(); });
  }

  // Só redesenha o rodapé da fila (não mexe no resto da tela).
  function atualizaFila() {
    if (!elAtual) return;
    const box = elAtual.querySelector('#hFila');
    if (!box) return;
    box.innerHTML = filaHTML();
    ligarFila();
  }

  // ---------- atualização sozinha (30 s e quando volta para a aba) ----------
  async function atualizarSilencioso() {
    if (!elAtual || !document.contains(elAtual)) return;
    if (document.hidden || atualizando || !ctxAtual) return;
    // Janela aberta por cima (ex.: abrir chamado) não pode perder o que foi digitado.
    if (document.querySelector('.janelaFundo')) return;
    atualizando = true;
    try {
      const d = await BD.agendaTecnico(ctxAtual.usuario.id);
      if (!elAtual || !document.contains(elAtual)) return;
      dados = d;
      veioDoCache = false;
      Fila.cacheSalvar('agenda_' + ctxAtual.usuario.id, dados);
      desenhar();
      marcaAtualizado();
    } catch (e) {
      // Sem sinal: continua o que está na tela; a próxima volta tenta de novo.
    } finally {
      atualizando = false;
    }
  }

  function aoVoltarParaAba() {
    if (document.visibilityState === 'visible') atualizarSilencioso();
  }

  function ligarAtualizacao() {
    desligarAtualizacao();
    timerAtualizar = setInterval(atualizarSilencioso, 30000);
    document.addEventListener('visibilitychange', aoVoltarParaAba);
  }

  function desligarAtualizacao() {
    if (timerAtualizar) { clearInterval(timerAtualizar); timerAtualizar = null; }
    document.removeEventListener('visibilitychange', aoVoltarParaAba);
  }

  async function abrir(el, ctx) {
    elAtual = el;
    ctxAtual = ctx;
    erro = '';
    el.innerHTML = App.cabecalho('Hoje', dataLonga()) +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('hoje') + '</div><p>Buscando os serviços de hoje…</p></div>';
    Fila.ligar();

    try {
      dados = await BD.agendaTecnico(ctx.usuario.id);
      veioDoCache = false;
      Fila.cacheSalvar('agenda_' + ctx.usuario.id, dados);
    } catch (e) {
      const guardado = Fila.cacheLer('agenda_' + ctx.usuario.id);
      if (guardado) { dados = guardado; veioDoCache = true; }
      else { dados = null; veioDoCache = false; erro = e.message || 'Não deu para buscar os serviços.'; }
    }
    if (elAtual === el) {
      desenhar();
      marcaAtualizado();
      ligarAtualizacao();
      if (!veioDoCache) guardarParaSemSinal();
    }
  }

  // Sem sinal: guarda já neste celular cada serviço do dia (checklist, aparelhos), para
  // abrir mesmo os que ainda não foram abertos quando a internet cair no cliente.
  async function guardarParaSemSinal() {
    const lista = (doDia() || []).slice(0, 15);
    for (const s of lista) {
      try {
        const d = await BD.tecnicoServico(s.id);
        if (d) Fila.cacheSalvar('servico_' + s.id, d);
      } catch (e) { return; }   // caiu o sinal: para e tenta na próxima abertura
    }
  }

  // A fila muda (enviou, ficou sem sinal, deu erro): atualiza só o rodapé.
  Fila.escutar(() => { if (elAtual && document.contains(elAtual)) atualizaFila(); });

  App.registrar({
    id: 'hoje',
    titulo: 'Hoje',
    pode: u => u.papel === 'tecnico',
    abrir: abrir,
    fechar: () => { desligarAtualizacao(); Fila.desligar(); elAtual = null; }
  });
})();
