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
      { id: 'quadro', titulo: 'Quadro', ico: 'quadro' },
      { id: 'clientes', titulo: 'Clientes', ico: 'clientes' },
      { id: 'aparelhos', titulo: 'Aparelhos', ico: 'aparelhos' },
      { id: 'pmoc', titulo: 'PMOC', ico: 'checagem' },
      { id: 'dinheiro', titulo: 'Dinheiro', ico: 'dinheiro' },
      { id: 'config', titulo: 'Configurações', ico: 'config' }
    ],
    tecnico: [
      { id: 'hoje', titulo: 'Hoje', ico: 'hoje' },
      { id: 'qr', titulo: 'Ler QR', ico: 'qr' },
      { id: 'servicos', titulo: 'Serviços', ico: 'servicos' },
      { id: 'eu', titulo: 'Eu', ico: 'eu' }
    ],
    cliente: [
      { id: 'inicio', titulo: 'Início', ico: 'inicio' },
      { id: 'cli-aparelhos', titulo: 'Aparelhos', ico: 'aparelhos' },
      { id: 'qr', titulo: 'Ler QR', ico: 'qr' }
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

  // ---------- Endereço do link de acompanhamento: "#s/<código>" ----------
  // Quem recebe o link abre a página pública do serviço, sem login.
  function codigoAcompanharDoHash() {
    const m = /^#s\/([0-9a-f-]{20,})/i.exec(String(location.hash || ''));
    return m ? m[1].toLowerCase() : null;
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
  // O ponto é um desenho do CSS, não um emoji (que muda de forma e de cor em cada celular).
  function selo(situacao) {
    const s = String(situacao || '');
    const c = s === 'atrasado' ? 'ruim' : s === 'vence logo' ? 'atencao' : 'ok';
    const texto = s ? s.charAt(0).toUpperCase() + s.slice(1) : 'Sem data';
    return '<span class="selo ' + c + '"><span class="pontoSelo" aria-hidden="true"></span>' + esc(texto) + '</span>';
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

  // Cadastros em MAIÚSCULAS: os campos marcados com data-maiuscula são convertidos
  // enquanto a pessoa digita (o cursor fica no mesmo lugar). O banco faz o mesmo por
  // gatilho, para o que entrar por outro caminho também ficar igual.
  document.addEventListener('input', ev => {
    const el = ev.target;
    if (!el || !el.dataset || el.dataset.maiuscula === undefined) return;
    const antes = String(el.value || '');
    const depois = antes.toUpperCase();
    if (depois === antes) return;
    const pos = el.selectionStart;
    el.value = depois;
    try { if (pos !== null) el.setSelectionRange(pos, pos); } catch (e) { /* campo sem seleção */ }
  });

  // ---------- Janela por cima da tela (quadro e clientes usam a mesma) ----------
  // Fecha no X, no clique fora e na tecla Esc. O conteúdo é montado por quem chama.
  // opcoes.fixa = true: sem X, sem Esc e sem clique fora (só fecha pelo botão da própria janela).
  function janela(html, opcoes) {
    const fixa = !!(opcoes && opcoes.fixa);
    const fundo = document.createElement('div');
    fundo.className = 'janelaFundo';
    fundo.innerHTML = '<div class="janela" role="dialog" aria-modal="true">' +
      (fixa ? '' : '<button type="button" class="janelaX" aria-label="Fechar">' + Icone.svg('fechar') + '</button>') +
      '<div class="janelaCorpo">' + html + '</div></div>';
    document.body.appendChild(fundo);
    const corpo = fundo.querySelector('.janelaCorpo');
    const fechar = () => { fundo.remove(); document.removeEventListener('keydown', tecla); };
    function tecla(ev) { if (ev.key === 'Escape' && !fixa) fechar(); }
    document.addEventListener('keydown', tecla);
    if (!fixa) {
      fundo.addEventListener('click', ev => { if (ev.target === fundo) fechar(); });
      fundo.querySelector('.janelaX').addEventListener('click', fechar);
    }
    return { el: corpo, fechar };
  }

  // ---------- Senha provisória: troca obrigatória no primeiro acesso ----------
  // Quem recebeu uma senha do escritório (conta nova ou "Redefinir senha") entra com
  // trocar_senha = true. Antes de usar o sistema, a pessoa cria a senha dela. Vale para
  // cliente, técnico e escritório. "Sair" fica disponível para quem entrou na conta errada.
  function senhaObrigatoria(u) {
    const j = janela(
      '<div class="sobreLogo"><span class="ng-logo" data-marca style="--size:.6"></span></div>' +
      '<h2>Crie a sua senha</h2>' +
      '<p class="dica" style="margin-top:4px">Olá, ' + esc(String(u.nome || u.usuario || '').split(' ')[0]) +
        '! Você entrou com uma senha provisória. Escolha uma senha sua para continuar (pelo menos 8 letras ou números).</p>' +
      '<label for="soNova">Senha nova</label>' +
      '<input id="soNova" type="password" autocomplete="new-password">' +
      '<label for="soRepete">Repita a senha nova</label>' +
      '<input id="soRepete" type="password" autocomplete="new-password">' +
      '<div class="msg hide" id="soMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="soSalvar">Salvar e entrar</button>' +
      '<button type="button" class="bt sec2" id="soSair">Sair</button>',
      { fixa: true }
    );
    if (typeof Marca !== 'undefined') Marca.desenhar(j.el);
    const m = j.el.querySelector('#soMsg');
    const b = j.el.querySelector('#soSalvar');
    const erro = t => { m.className = 'msg err'; m.textContent = t; };
    j.el.querySelector('#soSair').addEventListener('click', () => { j.fechar(); Login.sair(); });
    b.addEventListener('click', async () => {
      const s1 = j.el.querySelector('#soNova').value;
      if (s1.length < 8) return erro('A senha nova precisa de pelo menos 8 letras ou números.');
      if (s1 !== j.el.querySelector('#soRepete').value) return erro('As duas senhas não são iguais.');
      b.disabled = true;
      try {
        await ocupado(BD.minhaSenha(s1), 'Salvando a sua senha…');
        u.trocar_senha = false;
        j.fechar();
        if (vistaId === 'eu') ir('eu');
      } catch (e) {
        b.disabled = false;
        erro(e.message || 'Não deu para salvar a senha. Confira a internet e tente de novo.');
      }
    });
    try { j.el.querySelector('#soNova').focus(); } catch (e) { /* teclado opcional */ }
  }

  // ---------- Excluir com avisos (tarefa 17) ----------
  // Antes de excluir, pergunta ao banco o que usa o registro (função o_que_depende), mostra a lista
  // e só oferece "Excluir" quando pode. Quando não pode, explica o porquê e não apaga nada.
  // opcoes: { titulo, nome, tabela, id, rotulo?, excluir: async () => …, depois?: () => … }
  async function excluirComAvisos(opcoes) {
    const o = opcoes || {};
    const j = janela('<h2>' + esc(o.titulo || 'Excluir') + '</h2><p>Conferindo o que usa "' + esc(o.nome || 'este registro') + '"…</p>');
    let r;
    try {
      r = await BD.oQueDepende(o.tabela, o.id);
    } catch (e) {
      j.el.innerHTML = '<h2>' + esc(o.titulo || 'Excluir') + '</h2>' +
        '<div class="msg err" role="alert">' + esc(e.message || 'Não deu para conferir o que usa este registro.') + '</div>' +
        '<button type="button" class="bt sec2" id="exFechar">Fechar</button>';
      j.el.querySelector('#exFechar').addEventListener('click', j.fechar);
      return;
    }
    const avisos = (r && r.avisos) || [];
    const pode = !!(r && r.pode);
    j.el.innerHTML = '<h2>' + esc(o.titulo || 'Excluir') + '</h2>' +
      '<p>' + esc(o.nome || '') + '</p>' +
      (avisos.length
        ? '<div class="card"><b>O que usa isso</b><ul class="exLista">' + avisos.map(a => '<li>' + esc(a) + '</li>').join('') + '</ul></div>'
        : '') +
      (pode
        ? '<p>' + (avisos.length ? 'Quer excluir mesmo assim?' : 'Nada usa isso. Excluir? Não tem volta.') + '</p>'
        : '<div class="msg err" role="alert">' + esc((r && r.bloqueio) || 'Não dá para excluir.') + '</div>') +
      '<div class="msg hide" id="exMsg" role="alert"></div>' +
      '<div class="etapaBt">' +
        '<button type="button" class="bt sec2" id="exNao">' + (pode ? 'Cancelar' : 'Entendi') + '</button>' +
        (pode ? '<button type="button" class="bt pri" id="exSim">' + esc(o.rotulo || 'Excluir') + '</button>' : '') +
      '</div>';
    j.el.querySelector('#exNao').addEventListener('click', j.fechar);
    const sim = j.el.querySelector('#exSim');
    if (sim) sim.addEventListener('click', async () => {
      sim.disabled = true;
      try {
        await o.excluir();
        j.fechar();
        if (o.depois) o.depois();
      } catch (e) {
        const m = j.el.querySelector('#exMsg');
        m.textContent = e.message || 'Não deu para excluir.';
        m.className = 'msg err';
        sim.disabled = false;
      }
    });
  }

  // ---------- Sobre o sistema (tarefa 17) ----------
  // Abre ao tocar no nome da pessoa, no alto da tela: versão, empresa e o contato de quem fez o sistema.
  async function sobre() {
    const j = janela('<div class="sobre"><h2>Sobre o sistema</h2><p>Carregando…</p></div>');
    let e = null;
    try { e = await BD.empresa(); } catch (x) { e = null; }
    const dev = CFG.DESENVOLVEDOR || {};
    const zap = String(dev.whatsapp || '').replace(/\D/g, '');
    const linha = (r, v) => v ? '<div class="linha"><div class="cresce"><b>' + esc(r) + '</b><span>' + esc(v) + '</span></div></div>' : '';
    j.el.innerHTML = '<div class="sobre">' +
      '<div class="sobreLogo"><span class="ng-logo" data-marca data-txt="1" style="--size:.8"></span></div>' +
      '<h2>Sistema NG</h2>' +
      '<div id="sbVersao" class="msg info" role="status">Versão ' + esc(CFG.VERSAO) + ' · conferindo se é a mais nova…</div>' +
      '<div class="card">' +
        linha('Versão', CFG.VERSAO) +
        linha('Empresa', (e && e.nome) || 'NG Ar Condicionado') +
        linha('CNPJ', e && e.cnpj) +
        linha('Telefone', e && (e.telefone || e.whatsapp)) +
        linha('Desenvolvedor', dev.nome) +
        linha('Contato do desenvolvedor', dev.whatsapp) +
      '</div>' +
      (zap ? '<a class="bt sec2" style="display:block;text-align:center;text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/' +
        esc(zap.length <= 11 ? '55' + zap : zap) + '">Chamar o desenvolvedor no WhatsApp</a>' : '') +
      '<button type="button" class="bt sec2" id="sbFechar">Fechar</button></div>';
    if (typeof Marca !== 'undefined') Marca.desenhar(j.el);
    j.el.querySelector('#sbFechar').addEventListener('click', j.fechar);
    indicadorVersao(j.el.querySelector('#sbVersao'));
  }

  // ---------- Versão atualizada? ----------
  // Lê o config.js publicado (sem cache) e compara com a versão que está rodando agora.
  // Se o site já tem uma versão mais nova, oferece "Atualizar agora": baixa de novo os
  // arquivos da tela (ignorando a cópia guardada pelo navegador) e recarrega.
  async function versaoPublicada() {
    const r = await fetch('js/config.js?nc=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw new Error('sem resposta');
    const m = /VERSAO:\s*'([^']+)'/.exec(await r.text());
    return m ? m[1] : null;
  }

  async function atualizarAgora() {
    const locais = [].slice.call(document.querySelectorAll('script[src], link[rel="stylesheet"][href]'))
      .map(e => e.src || e.href)
      .filter(u => u && u.indexOf(location.origin) === 0);
    locais.push(location.href.split('#')[0]);
    await Promise.all(locais.map(u => fetch(u, { cache: 'reload' }).catch(() => null)));
    location.reload();
  }

  async function indicadorVersao(box) {
    if (!box) return;
    let nova = null;
    try { nova = await versaoPublicada(); } catch (e) { nova = null; }
    if (!document.contains(box)) return;
    if (!nova) {
      box.className = 'msg atencao';
      box.textContent = 'Versão ' + CFG.VERSAO + ' · não deu para conferir agora (sem internet?).';
      return;
    }
    if (nova === CFG.VERSAO) {
      box.className = 'msg ok';
      box.textContent = '✓ Versão ' + CFG.VERSAO + ' · está atualizada.';
      return;
    }
    box.className = 'msg atencao';
    box.innerHTML = 'Tem versão nova: <b>' + esc(nova) + '</b> (aberta agora: ' + esc(CFG.VERSAO) + ').' +
      '<button type="button" class="bt pri" id="sbAtualizar" style="margin-top:10px">Atualizar agora</button>';
    box.querySelector('#sbAtualizar').addEventListener('click', () => {
      ocupado(atualizarAgora(), 'Baixando a versão nova…');
    });
  }

  // ---------- o menu da pessoa (toque no nome, no alto) ----------
  // Ficam só o logo e a pessoa no cabeçalho: tudo o que é dela abre neste menu.
  function menuConta() {
    const b = $('bConta');
    if (!b) return;
    const escuro = Tema.atual() === 'escuro';
    menuFlutuante(b, [
      { v: 'eu', t: 'Minha conta', d: 'Senha, tema e sair' },
      { v: 'site', t: 'Ver o site' },
      { v: 'tema', t: escuro ? 'Tema claro' : 'Tema escuro' },
      { v: 'sobre', t: 'Sobre o sistema' },
      { v: 'sair', t: 'Sair' }
    ], '', v => {
      if (v === 'eu') ir('eu');
      else if (v === 'site') verSite();
      else if (v === 'tema') Tema.alterna();
      else if (v === 'sobre') sobre();
      else if (v === 'sair') Login.sair();
    });
  }

  function ligarConta() {
    const b = $('bConta');
    if (!b || b.dataset.pronto) return;
    b.setAttribute('role', 'button');
    b.setAttribute('tabindex', '0');
    b.title = 'Sua conta';
    b.addEventListener('click', menuConta);
    b.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); menuConta(); } });
    b.dataset.pronto = '1';
  }

  function abrir(c) {
    fecharVista();
    ctx = c;
    const u = c.usuario;
    $('quem').textContent = u.nome || u.usuario;
    $('quemP').textContent = PAPEL[u.papel] || u.papel;
    $('quemIni').textContent = iniciais(u.nome);
    ligarConta();
    desenhaMenu();
    // Entrou por uma etiqueta? Vai direto para a ficha completa do aparelho.
    const codigo = codigoDoHash();
    if (codigo) ir('aparelho', { codigo: codigo });
    else ir(destinoDe(u.papel));
    if (u.trocar_senha) senhaObrigatoria(u);
  }

  function desenhaMenu() {
    const itens = MENUS[ctx.usuario.papel] || [];
    // Só as telas do papel. O site, o tema e o sair ficam no menu da pessoa (toque no nome).
    $('menu').innerHTML = itens.map(i =>
      '<button type="button" data-v="' + esc(i.id) + '"><i aria-hidden="true">' + Icone.svg(i.ico) + '</i>' + esc(i.titulo) + '</button>'
    ).join('');
    $('menu').querySelectorAll('button').forEach(b => b.addEventListener('click', () => ir(b.dataset.v)));
  }

  function itemDe(id) {
    const itens = (ctx && MENUS[ctx.usuario.papel]) || [];
    return itens.find(i => i.id === id) || { id: id, titulo: id, ico: 'ponto' };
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

  // Ao sair do sistema (ou trocar de pessoa), fecha a tela atual e esquece a pessoa.
  function parar() { fecharVista(); ctx = null; }

  // "Ver o site": fecha a tela atual, limpa o endereço e mostra a página da frente.
  // A pessoa continua logada: o botão "Área da equipe" do site volta para a tela dela.
  function verSite() {
    fecharVista();
    try { history.replaceState(null, '', location.pathname + location.search); }
    catch (e) { /* navegador antigo: o endereço fica como está */ }
    Site.abrir();
  }

  // Peças usadas pelas telas.
  function cabecalho(titulo, sub) {
    return '<div class="topo"><div>' + (sub ? '<small>' + esc(sub) + '</small>' : '') +
      '<h2>' + esc(titulo) + '</h2></div></div>';
  }
  function vazio(ico, titulo, texto) {
    return '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg(ico) + '</div>' +
      '<h2>' + esc(titulo) + '</h2><p>' + esc(texto) + '</p></div>';
  }

  // ---------- Roleta (menu flutuante que gira com o dedo) ----------
  // Serve para temperatura agora (checklist) e para pressão, corrente etc. depois.
  // Devolve uma Promise: o número escolhido, ou null se a pessoa cancelar.
  // O "Outra" é a última volta da roleta e abre um campo para digitar (aceita decimal
  // e valor fora da faixa). Sem biblioteca: rolagem com scroll-snap do próprio navegador.
  let fecharRoletaAberta = null;

  function roleta(opcoes) {
    const o = opcoes || {};
    const min = isFinite(Number(o.min)) ? Number(o.min) : -5;
    const max = isFinite(Number(o.max)) ? Number(o.max) : 50;
    const passo = Number(o.passo) > 0 ? Number(o.passo) : 1;
    const unidade = String(o.unidade || '');
    const titulo = String(o.titulo || 'Escolher o valor');
    const ALTURA = 40;               // altura de cada volta da roleta (igual ao CSS)
    const passos = Math.max(1, Math.round((max - min) / passo) + 1);
    const valores = [];
    for (let i = 0; i < passos; i++) valores.push(Math.round((min + i * passo) * 100) / 100);

    const lido = Number(o.valor);
    const temValor = o.valor !== null && o.valor !== undefined && String(o.valor).trim() !== '' && isFinite(lido);
    const indiceExato = temValor ? (lido - min) / passo : 0;
    // Valor que não cabe na roleta (decimal ou fora da faixa) reaparece em "Outra", com o
    // número já digitado; a roleta nunca troca sozinha o que o técnico tinha respondido.
    const outraAberta = temValor && (lido < min || lido > max || Math.abs(indiceExato - Math.round(indiceExato)) > 1e-9);
    let escolhido = temValor && !outraAberta ? Math.round((lido - min) / passo) * passo + min : 20;
    if (escolhido < min) escolhido = min;
    if (escolhido > max) escolhido = max;

    if (fecharRoletaAberta) fecharRoletaAberta(null);   // só uma roleta por vez

    return new Promise(resolve => {
      const fundo = document.createElement('div');
      fundo.className = 'roletaFundo';
      fundo.innerHTML =
        '<div class="roleta" role="dialog" aria-modal="true" aria-label="' + esc(titulo) + '">' +
          '<div class="roletaCab"><b>' + esc(titulo) + '</b><small>' + esc(unidade) + '</small></div>' +
          '<div class="roletaValor" id="roletaValor"></div>' +
          '<div class="roletaRodaWrap">' +
            '<div class="roletaAlvo" aria-hidden="true"></div>' +
            '<div class="roletaRoda" id="roletaRoda" tabindex="0" aria-label="' + esc(titulo) + '">' +
              '<div class="roletaEspaco" aria-hidden="true"></div>' +
              valores.map((v, i) => '<div class="roletaItem" data-i="' + i + '">' + String(v).replace('.', ',') + '</div>').join('') +
              '<div class="roletaItem roletaOutraItem" data-i="' + valores.length + '">Outra…</div>' +
              '<div class="roletaEspaco" aria-hidden="true"></div>' +
            '</div>' +
          '</div>' +
          '<div class="roletaOutra hide" id="roletaOutra">' +
            '<input id="roletaCampo" inputmode="decimal" placeholder="Ex.: 12,5" aria-label="Outro valor">' +
            '<b>' + esc(unidade) + '</b>' +
          '</div>' +
          '<div class="roletaMsg msg err hide" id="roletaMsg" role="alert"></div>' +
          '<div class="roletaBts">' +
            '<button type="button" class="bt sec2" id="roletaCancelar">Cancelar</button>' +
            '<button type="button" class="bt pri" id="roletaUsar">Usar</button>' +
          '</div>' +
        '</div>';
      document.body.appendChild(fundo);
      document.body.classList.add('roletaAberta');

      const roda = fundo.querySelector('#roletaRoda');
      const valorEl = fundo.querySelector('#roletaValor');
      const outra = fundo.querySelector('#roletaOutra');
      const campo = fundo.querySelector('#roletaCampo');
      const msg = fundo.querySelector('#roletaMsg');
      const total = valores.length + 1;
      let atual = outraAberta
        ? valores.length
        : Math.max(0, Math.min(valores.length - 1, Math.round((escolhido - min) / passo)));
      let fechado = false;
      if (outraAberta) campo.value = String(lido).replace('.', ',');

      function pintaAtual() {
        roda.querySelectorAll('.roletaItem').forEach(x =>
          x.classList.toggle('on', Number(x.dataset.i) === atual));
        const naOutra = atual === valores.length;
        if (naOutra) {
          valorEl.innerHTML = 'Outra';
          outra.classList.remove('hide');
        } else {
          valorEl.innerHTML = esc(String(valores[atual]).replace('.', ',')) +
            (unidade ? '<span>' + esc(unidade) + '</span>' : '');
          outra.classList.add('hide');
        }
      }

      function fecha(valor) {
        if (fechado) return;
        fechado = true;
        document.removeEventListener('keydown', tecla);
        document.body.classList.remove('roletaAberta');
        fundo.remove();
        fecharRoletaAberta = null;
        resolve(valor);
      }

      function cancelar() { fecha(null); }

      function usar() {
        msg.classList.add('hide');
        if (atual < valores.length) return fecha(valores[atual]);
        const txt = campo.value.trim();
        if (!txt) { msg.textContent = 'Digite o valor ou volte a roleta para escolher.'; msg.classList.remove('hide'); campo.focus(); return; }
        const n = numero(txt);
        if (!isFinite(n)) { msg.textContent = 'Valor inválido. Use vírgula para os decimais (ex.: 12,5).'; msg.classList.remove('hide'); campo.focus(); return; }
        fecha(n);
      }

      function tecla(ev) {
        if (ev.key === 'Escape') { ev.preventDefault(); cancelar(); }
        else if (ev.key === 'Enter' && document.activeElement !== campo) { ev.preventDefault(); usar(); }
      }

      function aoRolar() {
        const i = Math.max(0, Math.min(total - 1, Math.round(roda.scrollTop / ALTURA)));
        if (i !== atual) { atual = i; pintaAtual(); }
      }

      roda.addEventListener('scroll', aoRolar, { passive: true });
      fundo.querySelector('#roletaCancelar').addEventListener('click', cancelar);
      fundo.querySelector('#roletaUsar').addEventListener('click', usar);
      campo.addEventListener('keydown', ev => { if (ev.key === 'Enter') { ev.preventDefault(); usar(); } });
      fundo.addEventListener('click', ev => { if (ev.target === fundo) cancelar(); });
      document.addEventListener('keydown', tecla);

      fecharRoletaAberta = fecha;
      pintaAtual();
      // Coloca o valor de hoje no meio da roleta (a primeira volta abre já no lugar certo).
      requestAnimationFrame(() => { roda.scrollTop = atual * ALTURA; });
    });
  }

  // ---------- Menu flutuante (lista de opções ao lado de um botão) ----------
  // Usado no lugar dos <select> nativos de Configurações > Checklists: mesma cara em qualquer
  // navegador e fecha ao tocar fora, no Esc ou ao escolher. Sem biblioteca externa.
  function menuFlutuante(botao, opcoes, atual, escolher) {
    document.querySelectorAll('.menuFlut').forEach(m => m.remove());
    const lista = opcoes || [];
    const m = document.createElement('div');
    m.className = 'menuFlut';
    m.setAttribute('role', 'menu');
    m.innerHTML = lista.map(o =>
      '<button type="button" role="menuitem" data-v="' + esc(o.v) + '"' +
        (String(o.v) === String(atual) ? ' class="ativo"' : '') + '>' +
        '<b>' + esc(o.t || o.v) + '</b>' + (o.d ? '<small>' + esc(o.d) + '</small>' : '') +
      '</button>').join('');
    document.body.appendChild(m);

    const r = botao.getBoundingClientRect();
    const w = m.offsetWidth, h = m.offsetHeight;
    m.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.left)) + 'px';
    m.style.top = (r.bottom + h + 8 > window.innerHeight ? Math.max(8, r.top - h - 4) : r.bottom + 4) + 'px';

    function fechar() {
      m.remove();
      document.removeEventListener('mousedown', fora, true);
      document.removeEventListener('keydown', tecla);
    }
    function fora(ev) { if (!m.contains(ev.target)) fechar(); }
    function tecla(ev) { if (ev.key === 'Escape') { ev.preventDefault(); fechar(); } }

    m.querySelectorAll('[data-v]').forEach(b => b.addEventListener('click', () => {
      const v = b.dataset.v;
      fechar();
      if (escolher) escolher(v);
    }));
    // O clique no próprio botão não deve fechar antes de escolher: o "fora" só olha fora do menu.
    document.addEventListener('mousedown', fora, true);
    document.addEventListener('keydown', tecla);
  }

  // ---------- Carregando em operações demoradas ----------
  // Uma camada por cima com o logo girando e o texto; trava os cliques e some quando a
  // promessa termina (com erro também). Devolve o resultado da promessa.
  // Se duas operações se sobrepõem, a camada só some quando a última termina.
  let ocupadoCamada = null;
  let ocupadoQtd = 0;

  function ocupado(promessa, texto) {
    ocupadoQtd++;
    if (!ocupadoCamada) {
      const d = document.createElement('div');
      d.className = 'ngOcupado';
      d.setAttribute('role', 'alertdialog');
      d.setAttribute('aria-busy', 'true');
      d.innerHTML = '<div class="ngOcupadoCaixa">' +
        '<span class="ng-logo gira" data-marca aria-hidden="true"></span>' +
        '<p class="ngOcupadoTxt"></p></div>';
      document.body.appendChild(d);
      if (typeof Marca !== 'undefined') Marca.desenhar(d);
      ocupadoCamada = d;
    }
    ocupadoCamada.querySelector('.ngOcupadoTxt').textContent = texto || 'Aguarde…';

    function fim() {
      ocupadoQtd = Math.max(0, ocupadoQtd - 1);
      if (ocupadoQtd === 0 && ocupadoCamada) {
        ocupadoCamada.remove();
        ocupadoCamada = null;
      }
    }
    return Promise.resolve(promessa).then(r => { fim(); return r; }, e => { fim(); throw e; });
  }

  return {
    registrar, abrir, ir, parar, verSite, sobre, esc, cabecalho, vazio, destinoDe,
    codigoDoHash, codigoAcompanharDoHash, dataBR, diasAte, selo, anel, dinheiro, numero, normaliza, janela, roleta,
    menuFlutuante, excluirComAvisos, ocupado, iniciais,
    ctx: () => ctx
  };
})();
