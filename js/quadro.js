/* =====================================================================================
   quadro.js — a tela inicial do escritório (Thais).
   Um quadro só, da esquerda para a direita: Pedido → Orçamento → Agendado → Em campo →
   Concluído. "Pago" fica na tela do Dinheiro (por isso não aparece aqui).
   • No celular (≤600px) o quadro mostra uma etapa por vez (chips no topo). Deslizar o cartão
     para a direita leva para a próxima etapa; para a esquerda, volta uma. O botão Mover continua.
   • Arrastar o cartão muda a etapa, só na horizontal (mouse ou dedo), e o sistema pergunta
     antes de mudar. Tocar no cartão abre a janela, que também tem os botões de etapa.
   • "+ Novo serviço": cliente, aparelho(s), o que fazer, data e técnico (os dois últimos
     podem ficar em branco: o serviço entra em Pedido).
   • No cartão: orçamento (itens e valores) e o botão "Enviar ao cliente".
   A RLS do banco é que manda: só o escritório altera serviço.
   ===================================================================================== */
const Quadro = (() => {
  const ETAPAS = [
    { id: 'pedido',    nome: 'Pedido',    cor: 'ruim' },
    { id: 'orcamento', nome: 'Orçamento', cor: 'atencao' },
    { id: 'agendado',  nome: 'Agendado',  cor: 'info' },
    { id: 'em_campo',  nome: 'Em campo',  cor: 'atencao' },
    { id: 'concluido', nome: 'Concluído', cor: 'ok' }
  ];
  const ORIGEM = { qr: 'pelo QR', cliente: 'pelo cliente', escritorio: 'pelo escritório', whatsapp: 'pelo WhatsApp', site: 'pelo site' };
  const DOC = { relatorio: 'Relatório', foto: 'Foto', assinatura: 'Assinatura', orcamento: 'Orçamento', recibo: 'Recibo', outro: 'Documento' };
  // A forma de pagamento não fica no banco (o Dinheiro ainda não tem tela): o escritório escolhe
  // aqui, só para o recibo sair preenchido.
  const FORMAS = ['PIX', 'Dinheiro', 'Cartão', 'Transferência', 'Boleto'];
  const DICA_ITEM = '<p class="dica">Nenhum item ainda. O orçamento pode ficar só com a descrição.</p>';

  let dados = null;      // { servicos, clientes, aparelhos, equipe, documentos, precos }
  let busca = '';
  let elAtual = null;
  let arrastando = null;       // id do serviço enquanto o cartão está sendo arrastado
  let ignoraCliqueAte = 0;
  let timerAtualizar = null;   // recarrega sozinho a cada 30 s
  let atualizando = false;     // evita duas buscas ao mesmo tempo
  // Celular (≤600px): uma etapa por vez, sem arraste, com o botão "Mover" no cartão (tarefa 20).
  const CHAVE_ETAPA = 'ng_quadro_etapa';
  let etapaCel = null;
  const mqCel = window.matchMedia ? window.matchMedia('(max-width: 600px)') : null;
  function celular() { return !!(mqCel && mqCel.matches); }

  const esc = App.esc;

  // ---------- peças pequenas ----------
  function etapaDe(id) {
    return ETAPAS.find(e => e.id === id) ||
      (id === 'cancelado' ? { id: 'cancelado', nome: 'Cancelado', cor: 'cinza' }
        : id === 'pago' ? { id: 'pago', nome: 'Pago', cor: 'ok' } : { id: id, nome: id, cor: 'info' });
  }
  function clienteDe(id) { return (dados.clientes || []).find(c => c.id === id); }
  function aparelhoDe(id) { return (dados.aparelhos || []).find(a => a.id === id); }
  function tecnicoDe(id) { return (dados.equipe || []).find(p => p.id === id); }

  // O orçamento trabalha com quantidade × valor (material em metros, quilos…).
  function valorItem(i) {
    if (!i) return 0;
    const qtd = Number(i.quantidade || i.qtd || 1) || 1;
    return (Number(i.valor) || 0) * qtd;
  }
  // Orçamento "só no total" (pedido do Irving): os itens vão sem valor e o preço fica numa
  // linha especial { tipo: 'total' }. Assim a soma continua certa em todo lugar (quadro,
  // Financeiro, painel, documentos) sem mudar o banco.
  function itemTotal(itens) { return (itens || []).find(i => i && i.tipo === 'total') || null; }
  // Observação do orçamento: também vai na lista de itens, como { tipo: 'obs' } com valor 0.
  function itemObs(itens) { return (itens || []).find(i => i && i.tipo === 'obs') || null; }
  function valorItens(itens) {
    return (itens || []).reduce((t, i) => t + valorItem(i), 0);
  }

  // "Atualizado às 14:32" (discreto, embaixo do título).
  function horaAgora() {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function atualizadoHTML() {
    return '<p class="atualizado" id="qAtualizado" aria-live="polite"></p>';
  }
  function marcaAtualizado() {
    const el = elAtual && elAtual.querySelector('#qAtualizado');
    if (el) el.textContent = 'Atualizado às ' + horaAgora();
  }

  // A data de hoje no fuso do computador (o mesmo dia que a pessoa está vendo).
  function hojeISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function numeroTexto(v) {
    const n = Number(v);
    return isFinite(n) && n ? String(n).replace('.', ',') : '';
  }

  function aparelhosTexto(s) {
    return (s.aparelhos || []).map(id => {
      const a = aparelhoDe(id);
      return a ? a.codigo + (a.local ? ' · ' + a.local : '') : '';
    }).filter(Boolean).join(', ');
  }

  function casaBusca(s) {
    if (!busca) return true;
    const alvo = App.normaliza(busca);
    const partes = [
      (clienteDe(s.cliente_id) || {}).nome,
      s.descricao,
      s.contato_nome,
      s.contato_telefone
    ];
    (s.aparelhos || []).forEach(id => {
      const a = aparelhoDe(id);
      if (a) partes.push(a.codigo, a.tipo, a.local);
    });
    return App.normaliza(partes.filter(Boolean).join(' ')).indexOf(alvo) >= 0;
  }

  function aviso(txt, tipo) {
    const m = elAtual && elAtual.querySelector('#qMsg');
    if (!m) return;
    m.textContent = txt || '';
    m.className = 'msg ' + (tipo || 'info') + (txt ? '' : ' hide');
  }

  function erroNaJanela(m, txt) { m.textContent = txt; m.className = 'msg err'; }
  function okNaJanela(m, txt) { m.textContent = txt; m.className = 'msg ok'; }

  // ---------- números do topo ----------
  function kpisHTML() {
    const hoje = hojeISO();
    const mes = hoje.slice(0, 7);
    const hojeN = dados.servicos.filter(s => s.data === hoje && (s.etapa === 'agendado' || s.etapa === 'em_campo')).length;
    const pedidos = dados.servicos.filter(s => s.etapa === 'pedido').length;
    const vencem = dados.aparelhos.filter(a => String(a.proxima || '').slice(0, 7) === mes).length;
    const receber = dados.servicos.filter(s => s.etapa === 'concluido').reduce((t, s) => t + valorItens(s.itens), 0);
    return '<div class="kpis">' +
      '<div class="kpi"><span>Hoje</span><b>' + hojeN + '</b></div>' +
      '<div class="kpi"><span>Pedidos novos</span><b>' + pedidos + '</b></div>' +
      '<div class="kpi"><span>Vencem este mês</span><b>' + vencem + '</b></div>' +
      '<div class="kpi"><span>A receber</span><b>' + esc(App.dinheiro(receber)) + '</b></div>' +
    '</div>';
  }

  // ---------- cartões e colunas ----------
  function etapaEscolhida() {
    if (etapaCel && ETAPAS.some(e => e.id === etapaCel)) return etapaCel;
    let v = null;
    try { v = localStorage.getItem(CHAVE_ETAPA); } catch (e) { v = null; }
    etapaCel = ETAPAS.some(e => e.id === v) ? v : 'agendado';
    return etapaCel;
  }
  function guardaEtapa(id) {
    etapaCel = id;
    try { localStorage.setItem(CHAVE_ETAPA, id); } catch (e) { /* sem memória, segue */ }
  }

  // No celular: cliente em destaque, descrição em até 2 linhas, aparelhos e "data · técnico"
  // cada um na sua linha, e o botão Mover embaixo (o cartão inteiro continua abrindo o serviço).
  function cardCelHTML(s) {
    const cor = etapaDe(s.etapa).cor;
    const aps = aparelhosTexto(s);
    const dt = [s.data ? App.dataBR(s.data) : '', s.tecnico_id ? (tecnicoDe(s.tecnico_id) || {}).nome : ''].filter(Boolean).join(' · ');
    return '<div class="tijCel ' + cor + '">' +
      '<button type="button" class="tij ' + cor + '" data-id="' + esc(s.id) + '">' +
        '<b>' + esc((clienteDe(s.cliente_id) || {}).nome || 'Cliente') + '</b>' +
        '<small class="desc2">' + esc(s.descricao || 'Sem descrição') + '</small>' +
        (aps ? '<small>' + esc(aps) + '</small>' : '') +
        (dt ? '<small>' + esc(dt) + '</small>' : '') +
      '</button>' +
      '<button type="button" class="tijMover" data-id="' + esc(s.id) + '" aria-label="Mover este serviço de etapa">' +
        Icone.svg('mover') + ' Mover</button>' +
    '</div>';
  }

  function quadroCelHTML(lista) {
    const ativa = etapaEscolhida();
    const chips = ETAPAS.map(col => {
      const n = lista.filter(s => s.etapa === col.id).length;
      return '<button type="button" class="etapaChip' + (col.id === ativa ? ' ativo' : '') + '" data-etapa="' + col.id + '">' +
        esc(col.nome) + ' <em>' + n + '</em></button>';
    }).join('');
    const itens = lista.filter(s => s.etapa === ativa);
    return '<div class="etapaChips" role="tablist">' + chips + '</div>' +
      '<div class="listaCel">' +
        (itens.length ? itens.map(cardCelHTML).join('') : '<p class="dica centro">Nenhum serviço em ' + esc(etapaDe(ativa).nome) + '.</p>') +
      '</div>';
  }

  function cardHTML(s) {
    const cor = etapaDe(s.etapa).cor;
    const partes = [
      aparelhosTexto(s),
      s.data ? App.dataBR(s.data) : '',
      s.tecnico_id ? (tecnicoDe(s.tecnico_id) || {}).nome : ''
    ].filter(Boolean);
    return '<button type="button" class="tij ' + cor + '" data-id="' + esc(s.id) + '">' +
      '<b>' + esc((clienteDe(s.cliente_id) || {}).nome || 'Cliente') + '</b>' +
      '<small>' + esc(s.descricao || 'Sem descrição') + '</small>' +
      (partes.length ? '<small>' + esc(partes.join(' · ')) + '</small>' : '') +
    '</button>';
  }

  function colunaHTML(col, lista) {
    const itens = lista.filter(s => s.etapa === col.id);
    return '<div class="col" data-etapa="' + col.id + '">' +
      '<h3>' + esc(col.nome) + '<em>' + itens.length + '</em></h3>' +
      (itens.length ? itens.map(cardHTML).join('') : '<p class="dica">—</p>') +
    '</div>';
  }

  function ligaCartoes() {
    const q = elAtual.querySelector('#qQuadro');
    q.querySelectorAll('.tij').forEach(b => {
      b.addEventListener('click', () => {
        // Soltar um arraste também gera um "clique": ignora, para não abrir o serviço.
        if (Date.now() < ignoraCliqueAte) return;
        abrirServico(b.dataset.id);
      });
    });
    q.querySelectorAll('.tijMover').forEach(b => {
      b.addEventListener('click', () => {
        const s = (dados.servicos || []).find(x => x.id === b.dataset.id);
        if (!s) return;
        const opcoes = ETAPAS.filter(e => e.id !== s.etapa).map(e => ({ v: e.id, t: e.nome }));
        App.menuFlutuante(b, opcoes, '', v => perguntarMover(s.id, v));
      });
    });
    q.querySelectorAll('.etapaChip').forEach(b => {
      b.addEventListener('click', () => { guardaEtapa(b.dataset.etapa); pintaQuadro(); });
    });
    // Deixa o chip da etapa atual à vista (a fileira rola de lado quando não cabe).
    const ativo = q.querySelector('.etapaChip.ativo');
    if (ativo && ativo.parentNode && ativo.parentNode.scrollTo) {
      const box = ativo.parentNode;
      box.scrollLeft = Math.max(0, ativo.offsetLeft - (box.clientWidth - ativo.offsetWidth) / 2);
    }
  }

  function pintaQuadro() {
    const q = elAtual.querySelector('#qQuadro');
    if (!q) return;
    const lista = dados.servicos.filter(casaBusca);
    q.classList.toggle('quadroCel', celular());
    q.innerHTML = celular() ? quadroCelHTML(lista) : ETAPAS.map(col => colunaHTML(col, lista)).join('');
    ligaCartoes();
  }

  function pintaKpis() {
    const k = elAtual && elAtual.querySelector('#qKpis');
    if (k) k.innerHTML = kpisHTML();
  }

  // ---------- atualização sozinha (30 s e quando volta para a aba) ----------
  // Só desenha de novo o quadro e os números: a busca e a janela aberta ficam como estão.
  async function atualizarSilencioso() {
    if (!elAtual || !document.contains(elAtual)) return;
    if (document.hidden || atualizando) return;
    // Janela de serviço aberta (ou cartão sendo arrastado): não mexe em nada.
    if (document.querySelector('.janelaFundo') || arrastando) return;
    atualizando = true;
    try {
      const d = await BD.quadroDados();
      if (!elAtual || !document.contains(elAtual)) return;
      dados.servicos = d.servicos;
      dados.clientes = d.clientes;
      dados.aparelhos = d.aparelhos;
      dados.equipe = d.equipe;
      dados.documentos = d.documentos;
      pintaKpis();
      pintaQuadro();
      marcaAtualizado();
    } catch (e) {
      // Sem sinal: o quadro continua com o que está na tela; a próxima volta tenta de novo.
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

  // ---------- a tela ----------
  function desenhar(el) {
    elAtual = el;
    el.innerHTML =
      App.cabecalho('Quadro de serviços', 'Escritório') +
      atualizadoHTML() +
      '<div class="busca">' +
        '<input id="qBusca" type="search" placeholder="Buscar cliente, aparelho ou código NG-…" value="' + esc(busca) + '" aria-label="Buscar no quadro">' +
        '<button type="button" class="bt pri" id="qNovo">+ Novo serviço</button>' +
        '<button type="button" class="bt sec2 qMais" id="qMais" aria-label="Mais opções" aria-haspopup="menu">' + Icone.svg('menu') + '<span>Mais</span></button>' +
      '</div>' +
      '<div id="qKpis">' + kpisHTML() + '</div>' +
      '<div class="quadro" id="qQuadro"></div>' +
      '<div id="qMsg" class="msg hide" role="alert"></div>' +
      '<p class="dica centro dicaPC">Arraste o cartão para os lados para mudar a etapa. Toque nele para abrir.</p>' +
      '<p class="dica centro dicaCel">Deslize o cartão para o lado para mudar a etapa (direita = próxima). Toque nele para abrir.</p>';

    const campo = el.querySelector('#qBusca');
    campo.addEventListener('input', () => { busca = campo.value; pintaQuadro(); });
    el.querySelector('#qNovo').addEventListener('click', novo);
    // Um menu só para os atalhos (Painel, A avisar, Estoque), para o topo do quadro não encher.
    const bMais = el.querySelector('#qMais');
    bMais.addEventListener('click', () => App.menuFlutuante(bMais, [
      { v: 'painel', t: 'Painel do mês', d: 'dinheiro, parados e estoque' },
      { v: 'lembretes', t: 'A avisar (manutenção)', d: 'lembrete pelo WhatsApp' },
      { v: 'estoque', t: 'Estoque', d: 'peças e gás' }
    ], '', v => v === 'estoque' ? App.ir('config', { aba: 'estoque' }) : App.ir(v)));

    const q = el.querySelector('#qQuadro');
    ligaArraste(q);
    ligaDeslize(q);
    // Girar o aparelho ou mudar o tamanho da janela troca entre o quadro e a lista do celular.
    if (mqCel) {
      if (mqCel.addEventListener) mqCel.addEventListener('change', aoMudarTamanho);
      else if (mqCel.addListener) mqCel.addListener(aoMudarTamanho);
    }

    pintaQuadro();
  }

  function aoMudarTamanho() {
    if (elAtual && document.contains(elAtual) && elAtual.querySelector('#qQuadro')) pintaQuadro();
  }

  function erroTela(el, txt) {
    el.innerHTML = App.cabecalho('Quadro', 'Escritório') +
      '<div class="card"><div class="msg err" role="alert">' + esc(txt) + '</div></div>' +
      '<button type="button" class="bt sec2" id="qTentar">Tentar de novo</button>';
    el.querySelector('#qTentar').addEventListener('click', () => App.ir('quadro'));
  }

  async function abrir(el, ctx, args) {
    elAtual = el;
    const servicoPedido = args && args.servicoId;   // vindo da ficha do cliente: já abre o serviço
    el.innerHTML = App.cabecalho('Quadro', 'Escritório') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('quadro') + '</div><p>Buscando os serviços…</p></div>';
    try {
      dados = await BD.quadroDados();
      // Preços sugeridos são um extra: se o sql/13 ainda não rodou, o quadro funciona sem eles.
      try { dados.precos = await BD.precos(); } catch (e) { dados.precos = []; }
      desenhar(el);
      marcaAtualizado();
      ligarAtualizacao();
      if (servicoPedido) {
        // Pago e cancelado não ficam no quadro: busca só esse serviço para mostrar a janela.
        if (!(dados.servicos || []).some(x => x.id === servicoPedido)) {
          try {
            const extra = await BD.servicoQuadro(servicoPedido);
            if (extra) { extra.foraDoQuadro = true; dados.servicos.push(extra); }
          } catch (e) { /* sem o serviço, fica só o quadro */ }
        }
        abrirServico(servicoPedido);
      }
    } catch (e) {
      erroTela(el, e.message || 'Não deu para buscar o quadro.');
    }
  }

  async function recarregar() {
    try {
      dados = await BD.quadroDados();
      try { dados.precos = await BD.precos(); } catch (e) { /* mantém os preços que já tem */ }
      desenhar(elAtual);
      marcaAtualizado();
    } catch (e) {
      aviso(e.message || 'Não deu para atualizar o quadro.', 'err');
    }
  }

  // A tela Configurações mudou um preço: a próxima sugestão já usa o valor novo.
  async function recarregarPrecos() {
    try {
      if (!dados) return;
      dados.precos = await BD.precos();
    } catch (e) { /* sem preços novos, as sugestões antigas continuam */ }
  }


  // ---------- arrastar só na horizontal (mouse e dedo, com Pointer Events) ----------
  // O cartão só anda para os lados: o eixo vertical fica preso, e o CSS (touch-action: pan-y)
  // deixa o dedo rolar a página para cima e para baixo normalmente. O arraste só começa depois
  // de mover alguns pixels; antes disso é um toque simples e abre o serviço.
  const LIMIAR = 8;

  function colunaSobre(card) {
    const r = card.getBoundingClientRect();
    const x = r.left + r.width / 2;
    const cols = elAtual ? elAtual.querySelectorAll('#qQuadro .col') : [];
    for (const c of cols) {
      const cr = c.getBoundingClientRect();
      if (x >= cr.left && x <= cr.right) return c;
    }
    return null;
  }

  function ligaArraste(q) {
    let g = null;   // gesto em andamento

    function marca(col) {
      q.querySelectorAll('.col.porCima').forEach(c => { if (c !== col) c.classList.remove('porCima'); });
      if (col) col.classList.add('porCima');
    }
    // Destino: a coluna que está debaixo do cartão; se ele ainda estiver sobre a própria
    // coluna (ou fora de todas), basta ter andado um pouco para o lado que vai para a
    // etapa vizinha naquele sentido. Assim não precisa levar o cartão até lá em cima.
    function alvo(dx) {
      const cols = Array.from(q.querySelectorAll('.col'));
      const sob = colunaSobre(g.card);
      if (sob && sob !== g.origem) return sob;
      if (Math.abs(dx) < 60) return null;
      const i = cols.indexOf(g.origem);
      if (i < 0) return null;
      return cols[dx > 0 ? i + 1 : i - 1] || null;
    }
    function aplica() {
      const dx = g.x - g.x0 + (q.scrollLeft - g.rolagem0);
      g.card.style.transform = 'translateX(' + dx + 'px)';
      g.alvo = alvo(dx);
      marca(g.alvo);
    }
    // Perto da borda, o quadro rola sozinho (no celular as colunas são largas).
    function rolar() {
      if (!g || !g.arrasta) return;
      const r = q.getBoundingClientRect();
      let passo = 0;
      if (q.scrollWidth > q.clientWidth + 1) {
        if (g.x > r.right - 40) passo = 12;
        else if (g.x < r.left + 40) passo = -12;
      }
      if (passo) { q.scrollLeft += passo; aplica(); }
      g.quadro = requestAnimationFrame(rolar);
    }
    function limpa() {
      if (!g) return;
      cancelAnimationFrame(g.quadro);
      g.card.classList.remove('arrastando');
      g.card.style.transform = '';
      try { g.card.releasePointerCapture(g.id); } catch (e) { /* já solto */ }
      marca(null);
      arrastando = null;
      g = null;
    }

    q.addEventListener('pointerdown', ev => {
      if (celular()) return;   // no celular o gesto é outro: deslizar o cartão (ligaDeslize)
      if (ev.pointerType === 'mouse' && ev.button !== 0) return;
      if (g) limpa();   // um gesto anterior que não terminou não pode travar o próximo
      const card = ev.target.closest('.tij');
      if (!card) return;
      g = { card: card, sid: card.dataset.id, id: ev.pointerId, x0: ev.clientX, x: ev.clientX,
            y0: ev.clientY, rolagem0: q.scrollLeft, arrasta: false, quadro: 0,
            origem: card.closest('.col'), alvo: null };
    });

    q.addEventListener('pointermove', ev => {
      if (!g || ev.pointerId !== g.id) return;
      g.x = ev.clientX;
      if (!g.arrasta) {
        const dx = Math.abs(ev.clientX - g.x0);
        const dy = Math.abs(ev.clientY - g.y0);
        if (dx < LIMIAR) return;
        if (dy > dx) { g = null; return; }   // gesto de rolar a página: não é arraste
        g.arrasta = true;
        arrastando = g.sid;
        try { g.card.setPointerCapture(g.id); } catch (e) { /* sem captura, segue mesmo assim */ }
        g.card.classList.add('arrastando');
        g.quadro = requestAnimationFrame(rolar);
      }
      ev.preventDefault();
      aplica();
    });

    function solta(ev) {
      if (!g || ev.pointerId !== g.id) return;
      const gesto = g;
      if (!gesto.arrasta) { g = null; return; }
      ignoraCliqueAte = Date.now() + 350;
      const col = ev.type === 'pointerup' ? gesto.alvo : null;
      limpa();
      if (col) perguntarMover(gesto.sid, col.dataset.etapa);
    }
    q.addEventListener('pointerup', solta);
    q.addEventListener('pointercancel', solta);
    // Se o menu do botão direito (ou outro) interromper, não deixa o cartão preso no ar.
    q.addEventListener('contextmenu', () => { if (g && g.arrasta) limpa(); });
  }

  // ---------- celular: deslizar o cartão para o lado muda a etapa ----------
  // Pedido do Irving: no celular, basta arrastar o cartão para o lado, sem ir até o nome da
  // etapa no topo. Para a DIREITA vai para a próxima etapa; para a ESQUERDA, volta uma.
  // Enquanto o dedo anda, aparece o nome da etapa de destino; soltando depois da metade do
  // caminho, o sistema pergunta antes de mudar (como sempre). O botão Mover continua lá.
  function ligaDeslize(q) {
    let g = null;
    const ordem = ETAPAS.map(e => e.id);

    function destino(sid, dx) {
      const s = (dados.servicos || []).find(x => x.id === sid);
      if (!s) return null;
      const i = ordem.indexOf(s.etapa);
      if (i < 0) return null;
      const j = dx > 0 ? i + 1 : i - 1;
      return (j >= 0 && j < ordem.length) ? ETAPAS[j] : null;
    }
    function limpa() {
      if (!g) return;
      g.caixa.classList.remove('deslizando');
      g.caixa.style.transform = '';
      if (g.dica) g.dica.remove();
      try { g.card.releasePointerCapture(g.id); } catch (e) { /* já solto */ }
      arrastando = null;
      g = null;
    }

    q.addEventListener('pointerdown', ev => {
      if (!celular()) return;
      if (g) limpa();
      const card = ev.target.closest('.tij');
      const caixa = card && card.closest('.tijCel');
      if (!caixa) return;
      g = { card: card, caixa: caixa, sid: card.dataset.id, id: ev.pointerId,
            x0: ev.clientX, y0: ev.clientY, dx: 0, arrasta: false, dica: null, alvo: null };
    });

    q.addEventListener('pointermove', ev => {
      if (!g || ev.pointerId !== g.id) return;
      const dx = ev.clientX - g.x0;
      if (!g.arrasta) {
        const dy = Math.abs(ev.clientY - g.y0);
        if (Math.abs(dx) < LIMIAR) return;
        if (dy > Math.abs(dx)) { g = null; return; }   // rolar a lista para baixo: não é deslize
        g.arrasta = true;
        arrastando = g.sid;
        try { g.card.setPointerCapture(g.id); } catch (e) { /* segue sem captura */ }
        g.caixa.classList.add('deslizando');
        g.dica = document.createElement('div');
        g.dica.className = 'deslizeDica';
        g.caixa.parentNode.insertBefore(g.dica, g.caixa);
      }
      ev.preventDefault();
      g.dx = dx;
      g.alvo = destino(g.sid, dx);
      const largura = g.caixa.offsetWidth || 300;
      const passou = Math.abs(dx) > largura * 0.35;
      // Sem etapa naquele lado (ex.: Pedido para a esquerda), o cartão só "estica" um pouco.
      const anda = g.alvo ? dx : dx * 0.2;
      g.caixa.style.transform = 'translateX(' + anda + 'px)';
      g.dica.className = 'deslizeDica ' + (dx > 0 ? 'dir' : 'esq') + (g.alvo && passou ? ' pronto' : '');
      g.dica.textContent = g.alvo
        ? (dx > 0 ? 'Solte para mover para ' + g.alvo.nome + ' →' : '← Solte para voltar para ' + g.alvo.nome)
        : 'Não há etapa para esse lado';
    });

    function solta(ev) {
      if (!g || ev.pointerId !== g.id) return;
      const gesto = g;
      if (!gesto.arrasta) { g = null; return; }
      ignoraCliqueAte = Date.now() + 350;
      const largura = gesto.caixa.offsetWidth || 300;
      const ok = ev.type === 'pointerup' && gesto.alvo && Math.abs(gesto.dx) > largura * 0.35;
      const alvo = gesto.alvo, sid = gesto.sid;
      limpa();
      if (ok) perguntarMover(sid, alvo.id);
    }
    q.addEventListener('pointerup', solta);
    q.addEventListener('pointercancel', solta);
  }

  // Pergunta dentro do app antes de mudar. Cancelar não mexe em nada: o cartão já voltou ao lugar.
  function perguntarMover(id, etapa) {
    const s = (dados.servicos || []).find(x => x.id === id);
    if (!s || s.etapa === etapa) return;
    const nome = (clienteDe(s.cliente_id) || {}).nome || 'cliente';
    const j = App.janela(
      '<h2>Mudar de etapa?</h2>' +
      '<p>Mudar o serviço de <b>' + esc(nome) + '</b>' + (s.descricao ? ' (' + esc(s.descricao) + ')' : '') +
        ' de <b>' + esc(etapaDe(s.etapa).nome) + '</b> para <b>' + esc(etapaDe(etapa).nome) + '</b>?</p>' +
      '<div class="etapaBt">' +
        '<button type="button" class="bt sec2" id="mvNao">Cancelar</button>' +
        '<button type="button" class="bt pri" id="mvSim">Mudar</button>' +
      '</div>');
    j.el.querySelector('#mvNao').addEventListener('click', j.fechar);
    j.el.querySelector('#mvSim').addEventListener('click', () => { j.fechar(); mover(id, etapa); });
  }

  // ---------- mudar de etapa (depois do "Mudar") ----------
  async function mover(id, etapa) {
    const s = (dados.servicos || []).find(x => x.id === id);
    if (!s || s.etapa === etapa) return;
    const antes = s.etapa;
    s.etapa = etapa;
    pintaQuadro();
    try {
      await BD.servicoSalvar(id, { etapa: etapa });
      aviso('Serviço de ' + ((clienteDe(s.cliente_id) || {}).nome || 'cliente') +
        ' foi para ' + etapaDe(etapa).nome + '.', 'ok');
    } catch (e) {
      s.etapa = antes;
      pintaQuadro();
      aviso(e.message || 'Não deu para mudar a etapa.', 'err');
    }
  }

  // ---------- janela de um serviço (orçamento, data, técnico e etapa) ----------
  function itensDoModal(j) {
    const soTotal = j.el.querySelector('#sSoTotal') && j.el.querySelector('#sSoTotal').checked;
    const lista = Array.from(j.el.querySelectorAll('.itemOrc')).map(linha => {
      const descricao = linha.querySelector('.desc').value.trim();
      const qtd = App.numero(linha.querySelector('.qtd').value);
      const valor = App.numero(linha.querySelector('.num').value);
      const item = {
        descricao: descricao || 'Item',
        quantidade: isFinite(qtd) && qtd > 0 ? qtd : 1,
        valor: isFinite(valor) ? valor : 0
      };
      // Tipo e unidade só entram quando vieram da tabela de preços (itens antigos não têm).
      if (linha.dataset.tipo === 'material') item.tipo = 'material';
      if (linha.dataset.unidade) item.unidade = linha.dataset.unidade;
      if (linha.dataset.preco) item.preco_id = Number(linha.dataset.preco);
      if (soTotal) item.valor = 0;
      return item;
    });
    if (soTotal) {
      const v = App.numero(j.el.querySelector('#sValorTotal').value);
      lista.push({ descricao: 'Valor total do serviço', tipo: 'total', quantidade: 1, valor: isFinite(v) && v > 0 ? v : 0 });
    }
    const obsEl = j.el.querySelector('#sObsOrc');
    const obs = obsEl ? obsEl.value.trim() : '';
    if (obs) lista.push({ descricao: obs.slice(0, 2000), tipo: 'obs', quantidade: 1, valor: 0 });
    return lista;
  }

  function camposDoModal(j) {
    return {
      descricao: j.el.querySelector('#sDesc').value.trim(),
      data: j.el.querySelector('#sData').value || null,
      tecnico_id: j.el.querySelector('#sTec').value || null,
      itens: itensDoModal(j)
    };
  }

  // Preços sugeridos (Configurações > Preços): a lista aparece enquanto digita e o toque
  // preenche a descrição, o tipo, a unidade e o valor. Serviços e materiais vêm juntos.
  function nomeTipo(p) { return p.tipo === 'material' ? 'Material' : 'Serviço'; }

  // Estoque (sql/22): o material da tabela de preços pelo id ou, nos itens antigos, pelo nome.
  function precoDoItem(precoId, nome) {
    const lista = dados.precos || [];
    if (precoId) { const p = lista.find(x => String(x.id) === String(precoId)); if (p) return p; }
    const n = App.normaliza(nome || '').trim();
    return n ? lista.find(x => x.tipo === 'material' && App.normaliza(x.servico).trim() === n) || null : null;
  }
  function qtdTexto(n) { return String(Math.round(Number(n) * 1000) / 1000).replace('.', ','); }
  function estoqueTexto(p, qtd) {
    if (!p || p.tipo !== 'material' || p.estoque === null || p.estoque === undefined) return '';
    const tem = Number(p.estoque) || 0;
    const un = p.unidade || 'un';
    if (qtd && qtd > tem) return ' · só ' + qtdTexto(tem) + ' ' + un + ' no estoque';
    return ' · estoque: ' + qtdTexto(tem) + ' ' + un;
  }
  function etiquetaItem(linha) {
    const el = linha.querySelector('.itemTipo');
    if (!el) return;
    const p = precoDoItem(linha.dataset.preco, linha.querySelector('.desc').value);
    const qtd = App.numero(linha.querySelector('.qtd').value) || 1;
    const est = linha.dataset.tipo === 'material' ? estoqueTexto(p, qtd) : '';
    el.textContent = nomeTipo({ tipo: linha.dataset.tipo }) +
      (linha.dataset.unidade && linha.dataset.unidade !== 'un' ? ' · ' + linha.dataset.unidade : '') + est;
    el.classList.toggle('falta', /só /.test(est));
  }

  function sugestoesHTML(texto) {
    const alvo = App.normaliza(texto).trim();
    if (!alvo) return '';
    return (dados.precos || [])
      .filter(p => App.normaliza(p.servico).indexOf(alvo) >= 0)
      .slice(0, 8)
      .map(p => '<button type="button" class="sugBt" data-preco="' + esc(String(p.id || '')) + '" data-nome="' + esc(p.servico) + '" data-valor="' + esc(String(p.valor)) +
        '" data-tipo="' + esc(p.tipo === 'material' ? 'material' : 'servico') + '" data-unidade="' + esc(p.unidade || '') + '">' +
        '<b>' + esc(p.servico) + '</b>' +
        '<span>' + esc(nomeTipo(p) + (p.unidade && p.unidade !== 'un' ? ' · ' + p.unidade : '') + ' · ' + App.dinheiro(p.valor) + estoqueTexto(p)) + '</span></button>')
      .join('');
  }

  function linhaItem(it) {
    const tipo = it.tipo === 'material' ? 'material' : 'servico';
    const unidade = it.unidade || '';
    const p = tipo === 'material' ? precoDoItem(it.preco_id, it.descricao) : null;
    const est = estoqueTexto(p, Number(it.quantidade || it.qtd) || 1);
    return '<div class="itemOrc" data-tipo="' + esc(tipo) + '" data-unidade="' + esc(unidade) + '"' +
      (it.preco_id ? ' data-preco="' + esc(String(it.preco_id)) + '"' : '') + '>' +
      '<div class="itemOrcDesc">' +
        '<textarea class="desc" rows="1" placeholder="O que é (ex.: capacitor, tubulação)">' + esc(it.descricao) + '</textarea>' +
        '<small class="itemTipo' + (/só /.test(est) ? ' falta' : '') + '">' + esc(nomeTipo(it) + (unidade ? ' · ' + unidade : '') + est) + '</small>' +
        '<div class="sugestoes hide"></div>' +
      '</div>' +
      '<input class="qtd" inputmode="decimal" placeholder="1" value="' + esc(numeroTexto(it.quantidade || it.qtd || 1)) + '" aria-label="Quantidade">' +
      '<input class="num" inputmode="decimal" placeholder="0,00" value="' + esc(numeroTexto(it.valor)) + '" aria-label="Valor unitário">' +
      '<button type="button" class="itemX" title="Tirar este item" aria-label="Tirar este item">' + Icone.svg('fechar') + '</button>' +
    '</div>';
  }

  function htmlServico(s) {
    const cli = clienteDe(s.cliente_id) || {};
    const aps = (s.aparelhos || []).map(aparelhoDe).filter(Boolean);
    // Só técnico ativo entra na escolha. O que já está no serviço continua aparecendo
    // (mesmo desativado), para o histórico não perder o nome dele.
    const tecnicos = (dados.equipe || []).filter(p =>
      p.papel === 'tecnico' && (p.ativo !== false || p.id === s.tecnico_id));
    const contato = [s.contato_nome, s.contato_telefone].filter(Boolean).join(' · ');
    const origem = ORIGEM[s.origem] || s.origem || '';
    const docs = (dados.documentos || []).filter(d => d.servico_id === s.id);
    // Rodada 22: cada parte num bloco com título, para não ficar "tudo junto".
    const sec = (ico, titulo, corpo) =>
      '<div class="card bloco srvSec"><div class="blocoTit">' + Icone.svg(ico) + esc(titulo) + '</div>' +
      '<div class="blocoCorpo">' + corpo + '</div></div>';
    const et = etapaDe(s.etapa);
    return '<h2>' + esc(cli.nome || 'Cliente') + '</h2>' +
      '<div class="srvResumo">' +
        '<span class="selo ' + esc(et.cor) + '">' + esc(et.nome) + '</span>' +
        (origem ? '<span class="dica" style="margin:0">' + esc(origem) + '</span>' : '') +
      '</div>' +
      (contato ? '<p class="dica" style="margin-top:6px">' + Icone.svg('telefone') + ' ' + esc(contato) + '</p>' : '') +
      sec('servicos', 'O serviço',
        (aps.length
          ? '<div class="srvAps">' + aps.map(a =>
              '<div class="linha"><span class="filaIco" aria-hidden="true">' + Icone.svg('aparelhos') + '</span>' +
              '<div class="cresce"><b>' + esc(a.tipo) + '</b><span>' + esc(a.codigo + (a.local ? ' · ' + a.local : '')) + '</span></div></div>'
            ).join('') + '</div>'
          : '<p class="dica" style="margin-top:0">Sem aparelho escolhido.</p>') +
        '<label for="sDesc">O que fazer</label>' +
        '<textarea id="sDesc" data-maiuscula>' + esc(s.descricao || '') + '</textarea>' +
        '<div class="grid2">' +
          '<div><label for="sData">Data</label><input id="sData" type="date" value="' + esc(s.data || '') + '"></div>' +
          '<div><label for="sTec">Técnico</label><select id="sTec">' +
            '<option value="">— sem técnico —</option>' +
            tecnicos.map(p => '<option value="' + esc(p.id) + '"' + (p.id === s.tecnico_id ? ' selected' : '') + '>' +
              esc(p.nome) + (p.ativo === false ? ' (desativado)' : '') + '</option>').join('') +
          '</select></div>' +
        '</div>') +
      sec('orcamento', 'Orçamento',
        '<label class="orcModo"><input type="checkbox" id="sSoTotal"' + (itemTotal(s.itens) ? ' checked' : '') + '> ' +
          'Preço só no total (sem o valor de cada item)</label>' +
        '<div id="sItens"></div>' +
        '<button type="button" class="bt sec2" id="sAdd" style="padding:10px;font-size:14px">+ Adicionar item</button>' +
        '<div id="sTotalBox" class="orcTotalBox hide"><label for="sValorTotal">Valor total do serviço</label>' +
          '<input id="sValorTotal" inputmode="decimal" placeholder="0,00" value="' +
          esc(itemTotal(s.itens) ? numeroTexto(itemTotal(s.itens).valor) : '') + '"></div>' +
        '<p class="total" id="sTotal"></p>' +
        '<label for="sObsOrc">Observação do orçamento (sai no PDF e o cliente vê)</label>' +
        '<textarea id="sObsOrc" rows="2" placeholder="Ex.: prazo de 2 dias, garantia de 90 dias, material do cliente">' +
          esc(itemObs(s.itens) ? itemObs(s.itens).descricao : '') + '</textarea>') +
      '<div class="msg hide" id="sMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="sSalvar">Salvar</button>' +
      ((s.etapa === 'pedido' || s.etapa === 'orcamento')
        ? '<button type="button" class="bt sec2" id="sEnviar">Enviar ao cliente (vira Orçamento)</button>'
        : '') +
      sec('mover', 'Mudar de etapa',
        '<div class="etapaBt">' + ETAPAS.filter(e => e.id !== s.etapa).map(e =>
          '<button type="button" class="bt sec2" data-etapa="' + e.id + '">' + esc(e.nome) + '</button>'
        ).join('') + '</div>') +
      (s.etapa === 'concluido'
        ? sec('dinheiro', 'Recebimento',
            '<button type="button" class="bt pri" id="sPago">' + Icone.svg('ok') + ' Recebi · marcar como Pago</button>' +
            '<p class="dica">' + (valorItens(s.itens) > 0
              ? 'Cria a entrada de ' + esc(App.dinheiro(valorItens(s.itens))) + ' no Financeiro.'
              : 'Este serviço não tem itens com valor: só marca como Pago, sem entrada no Financeiro.') + '</p>')
        : '') +
      sec('documento', 'Documentos',
        (docs.length
          ? '<div class="docsSrv">' + docs.map(d =>
              '<div class="linha"><div class="cresce"><b>' + esc(DOC[d.tipo] || d.tipo) + '</b>' +
                '<span>' + esc(d.nome) + '</span></div>' +
              '<a class="miniBt" href="' + esc(d.url) + '" target="_blank" rel="noopener">Abrir</a></div>').join('') + '</div>'
          : '<p class="dica" style="margin-top:0">As fotos e a assinatura do técnico aparecem aqui. O relatório, o orçamento e o recibo são montados na hora pelos botões.</p>') +
        '<div class="etapaBt" style="margin-top:12px">' +
          '<button type="button" class="bt sec2" id="sRelatorio">' + Icone.svg('documento') + ' Relatório</button>' +
          '<button type="button" class="bt sec2" id="sOrcamento">' + Icone.svg('orcamento') + ' Orçamento</button>' +
        '</div>' +
        '<label for="sForma">Forma de pagamento (recibo)</label>' +
        '<select id="sForma">' +
          '<option value="">— escrever à mão —</option>' +
          FORMAS.map(f => '<option value="' + esc(f) + '">' + esc(f) + '</option>').join('') +
        '</select>' +
        '<button type="button" class="bt sec2" id="sRecibo">' + Icone.svg('recibo') + ' Recibo</button>' +
        '<button type="button" class="bt sec2" id="sZap">' + Icone.svg('whatsapp') + ' Mandar no WhatsApp</button>') +
      sec('enviar', 'Link para o cliente acompanhar',
        '<p class="dica" style="margin-top:0">O link mostra o andamento sem login, com o nome coberto e sem o endereço.</p>' +
        '<div class="etapaBt">' +
          '<button type="button" class="bt sec2" id="sAcompanhar">' + Icone.svg('enviar') + ' Compartilhar andamento</button>' +
          '<button type="button" class="bt sec2" id="sTrocarLink">Trocar link</button>' +
        '</div>') +
      '<button type="button" class="bt sec2" id="sFechar">Fechar</button>' +
      '<button type="button" class="bt sec2 btCancelar" id="sCancelar">Cancelar serviço</button>';
  }

  function abrirServico(id) {
    const s = (dados.servicos || []).find(x => x.id === id);
    if (!s) return;
    const j = App.janela(htmlServico(s));
    const itensEl = j.el.querySelector('#sItens');
    const totalEl = j.el.querySelector('#sTotal');
    const msgEl = j.el.querySelector('#sMsg');

    function total() {
      totalEl.textContent = 'Total: ' + App.dinheiro(valorItens(itensDoModal(j)));
    }
    const soTotalEl = j.el.querySelector('#sSoTotal');
    function pintaModo() {
      const on = soTotalEl.checked;
      j.el.querySelector('#sTotalBox').classList.toggle('hide', !on);
      itensEl.classList.toggle('soTotal', on);
      total();
    }
    soTotalEl.addEventListener('change', pintaModo);
    j.el.querySelector('#sValorTotal').addEventListener('input', total);
    // A descrição do item cresce até 3 linhas enquanto digita.
    function cresce(t) { t.style.height = 'auto'; t.style.height = Math.min(t.scrollHeight + 2, 130) + 'px'; }
    itensEl.addEventListener('input', ev => { if (ev.target.matches('textarea.desc')) cresce(ev.target); });
    function pintaItens() {
      const lista = (s.itens || []).filter(i => !i || (i.tipo !== 'total' && i.tipo !== 'obs'));
      itensEl.innerHTML = lista.length ? lista.map(linhaItem).join('') : DICA_ITEM;
      itensEl.querySelectorAll('textarea.desc').forEach(cresce);
      total();
    }
    pintaItens();
    pintaModo();

    // Mostra a lista de preços enquanto digita o nome do item.
    function mostrarSugestoes(inp) {
      const box = inp.parentNode.querySelector('.sugestoes');
      if (!box) return;
      const html = sugestoesHTML(inp.value);
      box.innerHTML = html;
      box.classList.toggle('hide', !html);
    }
    itensEl.addEventListener('input', ev => {
      const linha = ev.target.closest('.itemOrc');
      if (ev.target.classList.contains('desc')) {
        if (linha) delete linha.dataset.preco;   // nome mudou à mão: o material é achado pelo nome
        mostrarSugestoes(ev.target);
      }
      if (linha) etiquetaItem(linha);
      total();
    });
    itensEl.addEventListener('focusin', ev => {
      if (ev.target.classList.contains('desc')) mostrarSugestoes(ev.target);
    });
    itensEl.addEventListener('focusout', ev => {
      if (!ev.target.classList.contains('desc')) return;
      const box = ev.target.parentNode.querySelector('.sugestoes');
      // Espera o clique na sugestão acontecer antes de esconder.
      setTimeout(() => { if (box) box.classList.add('hide'); }, 160);
    });
    itensEl.addEventListener('click', ev => {
      const sug = ev.target.closest('.sugBt');
      if (sug) {
        const linha = sug.closest('.itemOrc');
        linha.querySelector('.desc').value = sug.dataset.nome;
        linha.querySelector('.num').value = String(Number(sug.dataset.valor) || 0).replace('.', ',');
        linha.dataset.tipo = sug.dataset.tipo === 'material' ? 'material' : 'servico';
        linha.dataset.unidade = sug.dataset.unidade || '';
        if (sug.dataset.preco) linha.dataset.preco = sug.dataset.preco; else delete linha.dataset.preco;
        etiquetaItem(linha);
        const box = linha.querySelector('.sugestoes');
        if (box) { box.innerHTML = ''; box.classList.add('hide'); }
        total();
        return;
      }
      const x = ev.target.closest('.itemX');
      if (!x) return;
      x.closest('.itemOrc').remove();
      if (!itensEl.querySelector('.itemOrc')) itensEl.innerHTML = DICA_ITEM;
      total();
    });

    j.el.querySelector('#sAdd').addEventListener('click', () => {
      if (!itensEl.querySelector('.itemOrc')) itensEl.innerHTML = '';
      itensEl.insertAdjacentHTML('beforeend', linhaItem({ descricao: '', valor: 0, quantidade: 1 }));
      total();
    });

    // Trava os botões enquanto o banco responde (evita clique duplo).
    async function comBotoes(fn) {
      const bts = j.el.querySelectorAll('button');
      bts.forEach(b => { b.disabled = true; });
      try { return await fn(); }
      catch (e) { erroNaJanela(msgEl, e.message || 'Não deu para salvar.'); }
      finally { bts.forEach(b => { b.disabled = false; }); }
    }

    function conferir(campos) {
      if (campos.descricao.length < 3) throw new Error('Escreva o que fazer (pelo menos 3 letras).');
    }

    j.el.querySelector('#sFechar').addEventListener('click', j.fechar);

    j.el.querySelector('#sSalvar').addEventListener('click', () => comBotoes(async () => {
      const campos = camposDoModal(j);
      conferir(campos);
      await BD.servicoSalvar(s.id, campos);
      Object.assign(s, campos);
      pintaQuadro();
      okNaJanela(msgEl, 'Salvo.');
    }));

    const bEnviar = j.el.querySelector('#sEnviar');
    if (bEnviar) bEnviar.addEventListener('click', () => comBotoes(async () => {
      const campos = camposDoModal(j);
      conferir(campos);
      campos.etapa = 'orcamento';
      await BD.servicoSalvar(s.id, campos);
      Object.assign(s, campos);
      j.fechar();
      pintaQuadro();
      aviso('Orçamento salvo. O serviço foi para a coluna Orçamento.', 'ok');
    }));

    j.el.querySelectorAll('[data-etapa]').forEach(b => b.addEventListener('click', () => comBotoes(async () => {
      const campos = camposDoModal(j);
      conferir(campos);
      campos.etapa = b.dataset.etapa;
      await BD.servicoSalvar(s.id, campos);
      Object.assign(s, campos);
      j.fechar();
      pintaQuadro();
      aviso('Serviço de ' + ((clienteDe(s.cliente_id) || {}).nome || 'cliente') +
        ' foi para ' + etapaDe(campos.etapa).nome + '.', 'ok');
    })));

    // Relatório, orçamento e recibo: montados na hora, a partir do que está no banco.
    function documento(tipo) {
      return comBotoes(async () => {
        const forma = tipo === 'recibo' ? j.el.querySelector('#sForma').value : '';
        await Docs.ver(tipo, s.id, { forma: forma });
      });
    }
    j.el.querySelector('#sRelatorio').addEventListener('click', () => documento('relatorio'));
    j.el.querySelector('#sOrcamento').addEventListener('click', () => documento('orcamento'));
    j.el.querySelector('#sRecibo').addEventListener('click', () => documento('recibo'));

    // WhatsApp para o cliente (orçamento, agendamento, relatório ou recibo), no modelo da Thais.
    j.el.querySelector('#sZap').addEventListener('click', () => comBotoes(async () => {
      let emp = null;
      try { emp = await Pix.empresa(); } catch (e) { emp = null; }
      const dias = emp && Number(emp.validade_orcamento) > 0 ? Number(emp.validade_orcamento) : 7;
      const base = new Date(String(s.criado_em || '').slice(0, 10) + 'T12:00:00');
      if (!isNaN(base)) base.setDate(base.getDate() + dias);
      const tec = tecnicoDe(j.el.querySelector('#sTec').value);
      Mensagens.janela({
        cliente: clienteDe(s.cliente_id) || {},
        empresa: emp,
        tipo: s.etapa === 'agendado' ? 'agendamento' : s.etapa === 'concluido' ? 'relatorio' : 'orcamento',
        servico: {
          descricao: j.el.querySelector('#sDesc').value.trim(),
          data: j.el.querySelector('#sData').value || '',
          valor: valorItens(itensDoModal(j)),
          validade: isNaN(base) ? '' : base.toISOString().slice(0, 10),
          tecnico: tec ? tec.nome : '',
          forma: j.el.querySelector('#sForma').value
        }
      });
    }));

    // "Recebi": o serviço concluído vira Pago e a entrada é criada no Financeiro.
    // A função do banco não deixa duplicar se o mesmo serviço for marcado duas vezes.
    const bPago = j.el.querySelector('#sPago');
    if (bPago) bPago.addEventListener('click', () => comBotoes(async () => {
      const r = await BD.servicoPago(s.id);
      j.fechar();
      await recarregar();
      aviso('Serviço de ' + ((clienteDe(s.cliente_id) || {}).nome || 'cliente') + ' marcado como Pago.' +
        (r && r.entrada ? ' A entrada foi criada no Financeiro.' : ''), 'ok');
    }));

    // Link de acompanhamento (sem login): compartilhar o mesmo link ou trocar por outro.
    const bAcomp = j.el.querySelector('#sAcompanhar');
    if (bAcomp) bAcomp.addEventListener('click', async () => {
      try {
        const r = await Acomp.compartilhar(s.acompanhar);
        if (r === 'copiado') okNaJanela(msgEl, 'Link copiado.');
      } catch (e) {
        erroNaJanela(msgEl, e.message || 'Não deu para compartilhar o link.');
      }
    });

    const bTrocar = j.el.querySelector('#sTrocarLink');
    if (bTrocar) bTrocar.addEventListener('click', () => {
      const c = App.janela(
        '<h2>Trocar o link</h2>' +
        '<p>O link antigo para de funcionar. Quem já recebeu vai precisar do link novo.</p>' +
        '<div class="etapaBt">' +
          '<button type="button" class="bt sec2" id="tNao">Voltar</button>' +
          '<button type="button" class="bt pri" id="tSim">Trocar link</button>' +
        '</div>'
      );
      c.el.querySelector('#tNao').addEventListener('click', c.fechar);
      c.el.querySelector('#tSim').addEventListener('click', async () => {
        const b = c.el.querySelector('#tSim');
        b.disabled = true;
        try {
          const novo = await App.ocupado(BD.servicoNovoLink(s.id), 'Trocando o link…');
          s.acompanhar = novo;
          c.fechar();
          j.fechar();
          abrirServico(s.id);
          aviso('Link novo gerado. O link antigo não funciona mais.', 'ok');
        } catch (e) {
          b.disabled = false;
          erroNaJanela(msgEl, e.message || 'Não deu para trocar o link.');
        }
      });
    });

    // Cancelar: fica guardado com o motivo, sai do quadro e do dia do técnico.
    const bCancelar = j.el.querySelector('#sCancelar');
    if (bCancelar) bCancelar.addEventListener('click', () => {
      const c = App.janela(
        '<h2>Cancelar serviço</h2>' +
        '<p>Cancelar o serviço de <b>' + esc((clienteDe(s.cliente_id) || {}).nome || 'cliente') + '</b>? ' +
          'Ele sai do quadro, mas o histórico fica guardado.</p>' +
        '<label for="cMotivo">Motivo (pode ficar em branco)</label>' +
        '<textarea id="cMotivo" maxlength="500" placeholder="Ex.: o cliente desistiu; era duplicado…"></textarea>' +
        '<div class="msg hide" id="cMsg" role="alert"></div>' +
        '<div class="etapaBt">' +
          '<button type="button" class="bt sec2" id="cNao">Voltar</button>' +
          '<button type="button" class="bt pri" id="cSim">Cancelar serviço</button>' +
        '</div>'
      );
      const cm = c.el.querySelector('#cMsg');
      c.el.querySelector('#cNao').addEventListener('click', c.fechar);
      c.el.querySelector('#cSim').addEventListener('click', async () => {
        const b = c.el.querySelector('#cSim');
        b.disabled = true;
        try {
          await App.ocupado(BD.servicoCancelar(s.id, c.el.querySelector('#cMotivo').value), 'Cancelando o serviço…');
          c.fechar();
          j.fechar();
          await recarregar();
          aviso('Serviço de ' + ((clienteDe(s.cliente_id) || {}).nome || 'cliente') + ' cancelado.', 'ok');
        } catch (e) {
          b.disabled = false;
          cm.className = 'msg err';
          cm.textContent = e.message || 'Não deu para cancelar o serviço.';
        }
      });
    });
  }

  // ---------- novo serviço ----------
  function novo() {
    if (!dados.clientes.length) {
      aviso('Cadastre um cliente antes de abrir serviço (menu Clientes).', 'err');
      return;
    }
    const tecnicos = (dados.equipe || []).filter(p => p.papel === 'tecnico' && p.ativo !== false);
    const j = App.janela(
      '<h2>Novo serviço</h2>' +
      '<label for="nCli">Cliente</label><select id="nCli">' +
        dados.clientes.map(c => '<option value="' + esc(c.id) + '">' + esc(c.nome) + '</option>').join('') +
      '</select>' +
      '<div class="rot">Aparelho(s)</div>' +
      '<div id="nAps" class="card" style="padding:4px 12px"></div>' +
      '<label for="nDesc">O que fazer</label>' +
      '<textarea id="nDesc" data-maiuscula placeholder="Ex.: não está gelando; orçar 3 splits; limpeza…"></textarea>' +
      '<div class="grid2">' +
        '<div><label for="nData">Data (pode ficar em branco)</label><input id="nData" type="date"></div>' +
        '<div><label for="nTec">Técnico (pode ficar em branco)</label><select id="nTec">' +
          '<option value="">— sem técnico —</option>' +
          tecnicos.map(p => '<option value="' + esc(p.id) + '">' + esc(p.nome) + '</option>').join('') +
        '</select></div>' +
      '</div>' +
      '<p class="dica">Data e técnico em branco: o serviço fica em Pedido e você marca depois.</p>' +
      '<div class="msg hide" id="nMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="nSalvar">Criar serviço</button>' +
      '<button type="button" class="bt sec2" id="nFechar">Cancelar</button>'
    );
    const selCli = j.el.querySelector('#nCli');
    const box = j.el.querySelector('#nAps');
    const msgEl = j.el.querySelector('#nMsg');

    function pintaAparelhos() {
      const lista = dados.aparelhos.filter(a => a.cliente_id === selCli.value);
      box.innerHTML = lista.length
        ? lista.map(a => '<label class="cbLinha"><input type="checkbox" value="' + esc(a.id) + '">' +
            '<span><b>' + esc(a.codigo) + ' · ' + esc(a.tipo) + '</b>' +
            (a.local ? '<small>' + esc(a.local) + '</small>' : '') + '</span></label>').join('')
        : '<p class="dica">Este cliente ainda não tem aparelho cadastrado. Dá para criar o serviço sem aparelho e cadastrar depois em Clientes.</p>';
    }
    selCli.addEventListener('change', pintaAparelhos);
    pintaAparelhos();

    j.el.querySelector('#nFechar').addEventListener('click', j.fechar);

    j.el.querySelector('#nSalvar').addEventListener('click', async () => {
      const descricao = j.el.querySelector('#nDesc').value.trim();
      if (descricao.length < 3) return erroNaJanela(msgEl, 'Escreva o que fazer (pelo menos 3 letras).');
      const b = j.el.querySelector('#nSalvar');
      b.disabled = true;
      try {
        await BD.servicoCriar({
          cliente_id: selCli.value,
          aparelhos: Array.from(box.querySelectorAll('input:checked')).map(i => i.value),
          tecnico_id: j.el.querySelector('#nTec').value || null,
          data: j.el.querySelector('#nData').value || null,
          descricao: descricao
        });
        j.fechar();
        await recarregar();
        aviso('Serviço criado em Pedido.', 'ok');
      } catch (e) {
        erroNaJanela(msgEl, e.message || 'Não deu para criar o serviço.');
        b.disabled = false;
      }
    });
  }

  App.registrar({
    id: 'quadro',
    titulo: 'Quadro',
    pode: u => u.papel === 'escritorio',
    abrir: abrir,
    fechar: () => {
      desligarAtualizacao();
      if (mqCel) {
        if (mqCel.removeEventListener) mqCel.removeEventListener('change', aoMudarTamanho);
        else if (mqCel.removeListener) mqCel.removeListener(aoMudarTamanho);
      }
      elAtual = null;
    }
  });

  return {
    quadros: () => dados,          // usado só para depuração no console
    recarregarPrecos: recarregarPrecos
  };
})();
