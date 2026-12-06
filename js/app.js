/* =====================================================================================
   app.js — o "esqueleto" depois do login:
     • o menu de baixo, com os itens de cada papel (escritório, técnico, cliente);
     • a troca de tela (cada tela se registra com App.registrar);
     • peças comuns: cabeçalho da tela, cartão vazio e texto seguro.
   Cada tela fica no seu arquivo (quadro.js, hoje.js, inicio.js…).
   ===================================================================================== */
const App = (() => {
  const $ = id => document.getElementById(id);
  const vistas = [];   // { id, titulo, pode(usuario), abrir(elemento, ctx), fechar?() }
  let ctx = null;
  let vistaId = null;  // a tela aberta agora (para fechar a câmera ao sair, por exemplo)

  // O menu de baixo de cada papel (4 itens, como no protótipo e no FLUXO.md).
  const MENUS = {
    escritorio: [
      { id: 'quadro', titulo: 'Quadro', ico: '🗂️' },
      { id: 'clientes', titulo: 'Clientes', ico: '👥' },
      { id: 'aparelhos', titulo: 'Aparelhos', ico: '❄️' },
      { id: 'dinheiro', titulo: 'Dinheiro', ico: '💰' }
    ],
    tecnico: [
      { id: 'hoje', titulo: 'Hoje', ico: '📅' },
      { id: 'qr', titulo: 'Ler QR', ico: '📷' },
      { id: 'servicos', titulo: 'Serviços', ico: '🗂️' },
      { id: 'eu', titulo: 'Eu', ico: '👤' }
    ],
    cliente: [
      { id: 'inicio', titulo: 'Início', ico: '🏠' },
      { id: 'cli-aparelhos', titulo: 'Aparelhos', ico: '❄️' },
      { id: 'cli-chamados', titulo: 'Chamados', ico: '🛠️' },
      { id: 'cli-documentos', titulo: 'Documentos', ico: '📄' }
    ]
  };

  // Depois do login, cada papel cai na sua tela.
  const DESTINO = { escritorio: 'quadro', tecnico: 'hoje', cliente: 'inicio' };
  const PAPEL = { escritorio: 'Escritório', tecnico: 'Técnico', cliente: 'Cliente' };

  function registrar(v) { vistas.push(v); }
  function destinoDe(papel) { return DESTINO[papel] || 'inicio'; }

  // ---------- Endereço da etiqueta: "#a/NG-0042" ----------
  // O QR impresso aponta para cá. Sem login, mostra o resumo público; com login, a ficha.
  function codigoDoHash() {
    const m = /^#a\/([a-z0-9-]+)/i.exec(String(location.hash || ''));
    return m ? m[1].toUpperCase() : null;
  }
  function poeHash(codigo) {
    try { history.replaceState(null, '', '#a/' + encodeURIComponent(codigo)); }
    catch (e) { location.hash = '#a/' + codigo; }
  }
  // Ao trocar de tela pelo menu, o endereço volta ao normal (senão recarregar abriria a ficha).
  function tiraHash() {
    try { history.replaceState(null, '', location.pathname + location.search); }
    catch (e) { /* navegador antigo: o endereço fica como está */ }
  }

  // Data do banco ("2027-03-14") em "14/03/2027", sem passar por fuso.
  function dataBR(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  }

  // Dias entre hoje e a data (negativo = já passou). Compara só o dia, não a hora.
  function diasAte(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return 0;
    const h = new Date();
    const alvo = Date.UTC(+m[1], +m[2] - 1, +m[3]);
    const hoje = Date.UTC(h.getFullYear(), h.getMonth(), h.getDate());
    return Math.round((alvo - hoje) / 86400000);
  }

  // Selo de situação: sempre cor + palavra (nunca só a cor).
  function selo(situacao) {
    const s = String(situacao || '');
    const c = s === 'atrasado' ? 'ruim' : s === 'vence logo' ? 'atencao' : 'ok';
    const texto = s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Sem data';
    return '<span class="selo ' + c + '">● ' + esc(texto) + '</span>';
  }

  // Anel com os dias para a próxima manutenção (ou quantos dias já passaram).
  function anel(dias, situacao) {
    const d = Number(dias) || 0;
    const cor = situacao === 'atrasado' ? 'var(--vermelho)'
      : situacao === 'vence logo' ? 'var(--ambar)' : 'var(--verde)';
    // O anel mostra o tempo já andado: cheio = chegou a hora (6 meses é o intervalo padrão).
    const p = d <= 0 ? 100 : Math.max(0, Math.min(100, Math.round(100 - d / 180 * 100)));
    const rotulo = d < 0 ? 'dias<br>atrasado' : (d === 0 ? 'é hoje' : 'dias para a<br>próxima');
    return '<div class="anel" style="--p:' + p + ';--cor:' + cor + '">' +
      '<div><div><b>' + Math.abs(d) + '</b><span>' + rotulo + '</span></div></div></div>';
  }

  // Todo texto vindo do banco passa por aqui antes de ir para o HTML.
  function esc(s) {
    return String(s === null || s === undefined ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function iniciais(nome) {
    return String(nome || '').trim().split(/\s+/).slice(0, 2).map(p => p[0] || '').join('').toUpperCase();
  }

  // Dinheiro com vírgula e ponto de milhar: 1234.5 → "R$ 1.234,50".
  function dinheiro(v) {
    const n = Number(v);
    if (!isFinite(n)) return '';
    const p = Math.abs(n).toFixed(2).split('.');
    const inteiro = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return (n < 0 ? '-' : '') + 'R$ ' + inteiro + ',' + p[1];
  }

  // O que a pessoa digitou ("1.234,56", "280", "R$ 90") → número. NaN quando não dá para ler.
  function numero(txt) {
    let s = String(txt === null || txt === undefined ? '' : txt).replace(/[^\d,.-]/g, '');
    if (s.indexOf(',') >= 0) s = s.replace(/\./g, '').replace(',', '.');
    return s === '' || s === '-' ? NaN : Number(s);
  }

  // Para buscar sem ligar para acento ou maiúscula (Clínica = clinica).
  function normaliza(s) {
    return String(s === null || s === undefined ? '' : s)
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  // ---------- Janela por cima da tela (quadro e clientes usam a mesma) ----------
  // Fecha no X, no clique fora e na tecla Esc. O conteúdo é montado por quem chama.
  function janela(html) {
    const fundo = document.createElement('div');
    fundo.className = 'janelaFundo';
    fundo.innerHTML = '<div class="janela" role="dialog" aria-modal="true">' +
      '<button type="button" class="janelaX" aria-label="Fechar">✕</button>' +
      '<div class="janelaCorpo">' + html + '</div></div>';
    document.body.appendChild(fundo);
    const corpo = fundo.querySelector('.janelaCorpo');
    const fechar = () => { fundo.remove(); document.removeEventListener('keydown', tecla); };
    function tecla(ev) { if (ev.key === 'Escape') fechar(); }
    document.addEventListener('keydown', tecla);
    fundo.addEventListener('click', ev => { if (ev.target === fundo) fechar(); });
    fundo.querySelector('.janelaX').addEventListener('click', fechar);
    return { el: corpo, fechar };
  }

  function abrir(c) {
    fecharVista();
    ctx = c;
    const u = c.usuario;
    $('quem').textContent = u.nome || u.usuario;
    $('quemP').textContent = PAPEL[u.papel] || u.papel;
    $('quemIni').textContent = iniciais(u.nome);
    desenhaMenu();
    // Entrou por uma etiqueta? Vai direto para a ficha completa do aparelho.
    const codigo = codigoDoHash();
    if (codigo) ir('aparelho', { codigo: codigo });
    else ir(destinoDe(u.papel));
  }

  function desenhaMenu() {
    const itens = MENUS[ctx.usuario.papel] || [];
    $('menu').innerHTML = itens.map(i =>
      '<button type="button" data-v="' + esc(i.id) + '"><i aria-hidden="true">' + i.ico + '</i>' + esc(i.titulo) + '</button>'
    ).join('');
    $('menu').querySelectorAll('button').forEach(b => b.addEventListener('click', () => ir(b.dataset.v)));
  }

  function itemDe(id) {
    const itens = (ctx && MENUS[ctx.usuario.papel]) || [];
    return itens.find(i => i.id === id) || { id: id, titulo: id, ico: '•' };
  }

  function ir(id, args) {
    if (!ctx) return;
    if (vistaId && vistaId !== id) fecharVista();
    const el = $('vista');
    el.innerHTML = '';
    const v = vistas.find(x => x.id === id && x.pode(ctx.usuario));
    // A tela pode pertencer a um item do menu (o serviço do técnico fica em "Hoje").
    const item = itemDe((v && v.menu) || id);
    $('menu').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === ((v && v.menu) || id)));
    vistaId = v ? id : null;
    if (v) {
      // A ficha do aparelho mantém o código no endereço; as outras telas limpam.
      if (id === 'aparelho' && args && args.codigo) poeHash(args.codigo);
      else if (id !== 'aparelho') tiraHash();
      v.abrir(el, ctx, args || {});
    } else {
      el.innerHTML = cabecalho(item.titulo, 'NG Ar Condicionado') +
        vazio(item.ico, item.titulo, 'Esta tela chega nas próximas tarefas.');
    }
    window.scrollTo(0, 0);
  }

  // Fecha o que a tela aberta deixou ligado (câmera do QR, fila do técnico…).
  function fecharVista() {
    if (!vistaId) return;
    const v = vistas.find(x => x.id === vistaId);
    if (v && v.fechar) {
      try { v.fechar(); } catch (e) { /* fechar nunca pode travar a troca de tela */ }
    }
    vistaId = null;
  }

  // Ao sair do sistema (ou trocar de pessoa), fecha a tela atual.
  function parar() { fecharVista(); }

  // Peças usadas pelas telas.
  function cabecalho(titulo, sub) {
    return '<div class="topo"><div>' + (sub ? '<small>' + esc(sub) + '</small>' : '') +
      '<h2>' + esc(titulo) + '</h2></div></div>';
  }
  function vazio(ico, titulo, texto) {
    return '<div class="card vazio"><div class="ico" aria-hidden="true">' + ico + '</div>' +
      '<h2>' + esc(titulo) + '</h2><p>' + esc(texto) + '</p></div>';
  }

  return {
    registrar, abrir, ir, parar, esc, cabecalho, vazio, destinoDe,
    codigoDoHash, dataBR, diasAte, selo, anel, dinheiro, numero, normaliza, janela,
    ctx: () => ctx
  };
})();
