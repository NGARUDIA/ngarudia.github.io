/* =====================================================================================
   lembretes.js — "A avisar": lembrete de manutenção pelo WhatsApp (só escritório).
   Como funciona (versão simples e gratuita, sem envio automático):
     • o sistema olha a PRÓXIMA manutenção de cada aparelho (a mesma da ficha e do QR);
     • junta por cliente os aparelhos atrasados ou que vencem nos próximos 30 dias;
     • o escritório toca em "Avisar no WhatsApp": abre o WhatsApp com a mensagem pronta,
       a pessoa confere e envia. O sistema marca o cliente como avisado (tabela avisos,
       sql/22) para ele sair da lista por 30 dias.
   ===================================================================================== */
const Lembretes = (() => {
  const esc = App.esc;
  const JANELA = 30;          // dias à frente que já entram na lista
  const SILENCIO = 30;        // dias que um cliente avisado fica fora da lista
  let elAtual = null;
  let dados = null;           // { clientes, aparelhos, avisos, empresa }
  let aba = 'avisar';

  function hojeISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function maisDias(iso, n) {
    const d = new Date(iso + 'T12:00:00');
    d.setDate(d.getDate() + n);
    return d.toISOString().slice(0, 10);
  }
  function zap(tel) {
    const n = String(tel || '').replace(/\D/g, '');
    if (n.length < 10) return '';
    return n.length <= 11 ? '55' + n : n;
  }
  function primeiroNome(nome) {
    const p = String(nome || '').trim().split(/\s+/)[0] || '';
    return p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
  }

  // Os grupos por cliente. Exportado para o Painel do mês contar quantos faltam avisar.
  function calcular(d) {
    const hoje = hojeISO();
    const limite = maisDias(hoje, JANELA);
    const recente = maisDias(hoje, -SILENCIO);
    const porCli = {};
    (d.aparelhos || []).forEach(a => {
      const p = String(a.proxima || '').slice(0, 10);
      if (!p || p > limite || !a.cliente_id) return;
      (porCli[a.cliente_id] = porCli[a.cliente_id] || []).push(a);
    });
    const clientes = {};
    (d.clientes || []).forEach(c => { clientes[c.id] = c; });
    return Object.keys(porCli).map(id => {
      const aps = porCli[id].sort((x, y) => String(x.proxima).localeCompare(String(y.proxima)));
      const aviso = (d.avisos || []).find(v => v.cliente_id === id && String(v.enviado_em).slice(0, 10) >= recente);
      return {
        cliente: clientes[id] || { id: id, nome: aps[0].cliente || 'Cliente' },
        aparelhos: aps,
        primeira: String(aps[0].proxima).slice(0, 10),
        atrasado: String(aps[0].proxima).slice(0, 10) < hoje,
        aviso: aviso || null
      };
    }).sort((x, y) => x.primeira.localeCompare(y.primeira));
  }

  function mensagem(g) {
    const emp = (dados.empresa && dados.empresa.nome) || 'NG Ar Condicionado';
    const hoje = hojeISO();
    const lista = g.aparelhos.map(a => '• ' + a.tipo + (a.local ? ' (' + a.local + ')' : '') + ': ' +
      (String(a.proxima).slice(0, 10) < hoje ? 'venceu em ' : 'vence em ') + App.dataBR(a.proxima)).join('\n');
    const um = g.aparelhos.length === 1;
    return 'Olá, ' + primeiroNome(g.cliente.nome) + '! Aqui é da ' + emp + '.\n\n' +
      'Passando para lembrar da manutenção ' + (um ? 'do seu ar-condicionado' : 'dos seus aparelhos de ar-condicionado') + ':\n' +
      lista + '\n\n' +
      'Com a manutenção em dia o aparelho gasta menos energia, dura mais e o ar fica mais saudável. ' +
      'Quer agendar? É só responder esta mensagem.';
  }

  function cartao(g, i) {
    const c = g.cliente;
    const num = zap(c.telefone);
    const quando = g.atrasado ? 'Atrasada desde ' + App.dataBR(g.primeira) : 'Vence em ' + App.dataBR(g.primeira);
    return '<div class="card avisoCard">' +
      '<div class="linha"><div class="cresce"><b>' + esc(c.nome) + '</b>' +
        '<span>' + esc(quando) + ' · ' + g.aparelhos.length + ' aparelho' + (g.aparelhos.length > 1 ? 's' : '') +
        (c.plano && c.plano !== 'nenhum' ? ' · ' + esc(c.plano === 'PMOC' ? 'PMOC' : 'Mensal') : '') + '</span></div>' +
        '<span class="selo ' + (g.atrasado ? 'ruim' : 'atencao') + '">' + (g.atrasado ? 'Atrasada' : 'Vence logo') + '</span></div>' +
      '<p class="dica avisoAps">' + g.aparelhos.map(a => esc(a.codigo + ' · ' + a.tipo + (a.local ? ' · ' + a.local : ''))).join('<br>') + '</p>' +
      (g.aviso
        ? '<p class="dica">Avisado em ' + esc(App.dataBR(String(g.aviso.enviado_em).slice(0, 10))) + '.</p>' +
          '<div class="avisoBts"><button type="button" class="bt sec2" data-desfaz="' + i + '">Desfazer "avisado"</button></div>'
        : '<div class="avisoBts">' +
            (num
              ? '<button type="button" class="bt pri" data-zap="' + i + '">' + Icone.svg('whatsapp') + ' Avisar no WhatsApp</button>'
              : '<p class="dica" style="margin:0">Sem telefone no cadastro.</p>') +
            '<button type="button" class="bt sec2" data-marca="' + i + '">Marcar como avisado</button>' +
          '</div>') +
    '</div>';
  }

  function desenhar() {
    const el = elAtual;
    const grupos = calcular(dados);
    const lista = grupos.filter(g => aba === 'avisar' ? !g.aviso : !!g.aviso);
    const nAvisar = grupos.filter(g => !g.aviso).length;
    el.innerHTML = App.cabecalho('A avisar', 'Lembrete de manutenção pelo WhatsApp') +
      '<div class="card"><p class="dica" style="margin:0">Aqui aparecem os clientes com manutenção atrasada ou vencendo nos ' +
        'próximos ' + JANELA + ' dias. O botão abre o WhatsApp com a mensagem pronta: confira e envie. ' +
        'Depois o cliente sai da lista por ' + SILENCIO + ' dias.</p></div>' +
      '<div class="cfgAbas duas">' +
        '<button type="button"' + (aba === 'avisar' ? ' class="on"' : '') + ' data-aba="avisar">A avisar (' + nAvisar + ')</button>' +
        '<button type="button"' + (aba === 'avisados' ? ' class="on"' : '') + ' data-aba="avisados">Já avisados (' + (grupos.length - nAvisar) + ')</button>' +
      '</div>' +
      '<div id="lMsg" class="msg hide" role="alert"></div>' +
      (lista.length
        ? lista.map(g => cartao(g, grupos.indexOf(g))).join('')
        : '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('ok') + '</div><p>' +
            (aba === 'avisar' ? 'Ninguém para avisar agora.' : 'Ninguém avisado nos últimos ' + SILENCIO + ' dias.') + '</p></div>') +
      '<button type="button" class="bt sec2" id="lVoltar">Voltar para o Quadro</button>';

    const msg = el.querySelector('#lMsg');
    const erro = e => { msg.textContent = e.message || 'Não deu para salvar.'; msg.className = 'msg err'; };
    el.querySelectorAll('[data-aba]').forEach(b => b.addEventListener('click', () => { aba = b.dataset.aba; desenhar(); }));
    el.querySelector('#lVoltar').addEventListener('click', () => App.ir('quadro'));

    async function registrar(g, texto) {
      const v = await BD.avisoRegistrar({ cliente_id: g.cliente.id, aparelhos: g.aparelhos.map(a => a.id),
        tipo: g.cliente.plano === 'PMOC' ? 'pmoc' : 'manutencao', texto: texto || '' });
      dados.avisos.unshift(v || { cliente_id: g.cliente.id, enviado_em: new Date().toISOString() });
      desenhar();
    }
    el.querySelectorAll('[data-zap]').forEach(b => b.addEventListener('click', async () => {
      const g = grupos[Number(b.dataset.zap)];
      const texto = mensagem(g);
      // Abre primeiro (o navegador só deixa abrir janela direto no toque) e depois marca.
      window.open('https://wa.me/' + zap(g.cliente.telefone) + '?text=' + encodeURIComponent(texto), '_blank');
      try { await registrar(g, texto); } catch (e) { erro(e); }
    }));
    el.querySelectorAll('[data-marca]').forEach(b => b.addEventListener('click', async () => {
      b.disabled = true;
      try { await registrar(grupos[Number(b.dataset.marca)], ''); } catch (e) { b.disabled = false; erro(e); }
    }));
    el.querySelectorAll('[data-desfaz]').forEach(b => b.addEventListener('click', async () => {
      const g = grupos[Number(b.dataset.desfaz)];
      b.disabled = true;
      try {
        if (g.aviso.id) await BD.avisoApagar(g.aviso.id);
        dados.avisos = dados.avisos.filter(v => v !== g.aviso);
        desenhar();
      } catch (e) { b.disabled = false; erro(e); }
    }));
  }

  // Dados para a tela e para o Painel.
  async function carregar() {
    const desde = maisDias(hojeISO(), -SILENCIO - 1) + 'T00:00:00';
    const [clientes, aparelhos, avisos, empresa] = await Promise.all([
      BD.clientes(), BD.aparelhosTodos(), BD.avisos(desde), BD.empresa().catch(() => null)
    ]);
    return { clientes: clientes, aparelhos: aparelhos, avisos: avisos, empresa: empresa };
  }

  async function abrir(el) {
    elAtual = el;
    el.innerHTML = App.cabecalho('A avisar', 'Buscando…') +
      '<div class="card vazio"><p>Buscando os aparelhos…</p></div>';
    try {
      dados = await carregar();
      desenhar();
    } catch (e) {
      el.innerHTML = App.cabecalho('A avisar', 'Escritório') +
        '<div class="msg err">' + esc(/avisos/i.test(e.message || '') ? 'Esta tela precisa do sql/22-estoque-avisos.sql no Supabase.' : (e.message || 'Não deu para buscar.')) + '</div>';
    }
  }

  App.registrar({
    id: 'lembretes',
    titulo: 'A avisar',
    menu: 'quadro',
    pode: u => u.papel === 'escritorio',
    abrir: abrir,
    fechar: () => { elAtual = null; }
  });

  return { calcular, carregar, mensagem };
})();
