/* =====================================================================================
   login.js — a tela de login (usuário e senha), a saída e os caminhos do endereço.
   A tela transforma "usuario" em "usuario@ng-ar.invalid" e entra pelo Supabase Auth (bd.js).
   Depois do login, o papel da pessoa decide a primeira tela (app.js).

   Endereços (sem build, só o que vem depois do #):
     #            → site da NG (a frente)
     #entrar      → login (escritório, técnico e cliente)
     #cliente     → o mesmo login (o endereço antigo continua funcionando)
     #a/NG-0001   → página pública do QR, como sempre
   Quem já está logado e abre o endereço cai direto na tela dele; "Ver o site", o tema e o sair
   ficam no menu da pessoa (toque no nome, no alto).
   ===================================================================================== */
const Login = (() => {
  const $ = id => document.getElementById(id);
  let ctx = null; // a pessoa logada: { usuario: { nome, papel, … } }

  const OLHO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const OLHO_RISCADO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/></svg>';

  // Que tela o endereço pede? '' = site; 'equipe' = #entrar; 'cliente' = #cliente.
  function tipoDoHash() {
    const h = String(location.hash || '').toLowerCase();
    if (h === '#entrar') return 'equipe';
    if (h === '#cliente') return 'cliente';
    return '';
  }

  function msg(txt, tipo) {
    const el = $('mEntrar');
    el.textContent = txt || '';
    el.className = 'msg ' + (tipo || 'err') + (txt ? '' : ' hide');
  }

  // Enquanto espera o banco: barra no topo, botões travados (evita clique duplo) e o logo girando.
  function ocupado(sim) {
    $('carreg').classList.toggle('hide', !sim);
    document.querySelectorAll('#telaLogin button').forEach(b => { b.disabled = sim; });
    Marca.modo($('marcaLogin'), sim ? 'gira' : '');
  }

  function olho(b, ver) {
    $(b.dataset.ver).type = ver ? 'text' : 'password';
    b.innerHTML = ver ? OLHO_RISCADO : OLHO;
    b.title = ver ? 'Esconder a senha' : 'Mostrar a senha';
    b.setAttribute('aria-label', b.title);
  }

  async function aoEntrar(ev) {
    ev.preventDefault();
    const usuario = $('usuario').value.trim(), senha = $('senha').value;
    if (!usuario || !senha) return msg('Preencha usuário e senha.');
    if (!BD.configurado) return msg('Falta configurar o js/config.js (endereço e chave pública do Supabase).');
    if (!BD.temLib) return msg('Não deu para carregar a ligação com o banco. Confira a internet e recarregue a página.');
    msg('');
    ocupado(true);
    try {
      const c = await BD.entrar(usuario, senha);
      $('senha').value = '';
      abrir(c);
    } catch (e) {
      msg(e.message || 'Não deu para entrar. Tente de novo.');
    } finally {
      ocupado(false);
    }
  }

  // Depois do login (ou de retomar a sessão): mostra o sistema na tela de sempre da pessoa.
  function abrir(c) {
    ctx = c;
    $('telaSite').classList.add('hide');
    $('telaQr').classList.add('hide');
    const ac = $('telaAcomp'); if (ac) ac.classList.add('hide');
    if (typeof Acomp !== 'undefined') Acomp.fechar();
    $('telaLogin').classList.add('hide');
    $('telaApp').classList.remove('hide');
    Marca.modo(document.querySelector('.cmTopo'), 'intro'); // o logo do topo "sopra" ao entrar
    App.abrir(c);
  }

  async function sair() {
    try { App.parar(); } catch (e) { /* fecha a câmera/tela atual, se houver */ }
    try { await BD.sair(); } catch (e) { /* sair nunca pode travar a tela */ }
    ctx = null;
    App.verSite(); // "Sair" volta para o site, como no sistema antigo
  }

  // Mostra a tela de login. "tipo" escolhe o recado: equipe, cliente ou nenhum (veio do QR).
  function mostrarLogin(tipo, m, tipoMsg) {
    const cliente = tipo === 'cliente';
    $('telaSite').classList.add('hide');
    $('telaQr').classList.add('hide');
    const ac = $('telaAcomp'); if (ac) ac.classList.add('hide');
    if (typeof Acomp !== 'undefined') Acomp.fechar();
    $('telaApp').classList.add('hide');
    $('telaLogin').classList.remove('hide');
    $('senha').value = '';

    const titulo = $('loginTitulo');
    if (cliente || tipo === 'equipe') {
      // Um login só para todos: a pessoa cai na área dela pelo papel do cadastro.
      titulo.textContent = 'Entrar';
      titulo.classList.remove('hide');
    } else {
      titulo.textContent = '';
      titulo.classList.add('hide');
    }
    $('loginDica').textContent = 'Use o usuário e a senha que a NG te passou.';

    msg(m || '', tipoMsg);
    Marca.modo($('marcaLogin'), 'intro');
    Tema.pinta();
    $('usuario').focus();
  }

  // ---------- o endereço manda: site, login, QR, acompanhamento ou a tela de quem já está logado ----------
  function rota() {
    const acomp = App.codigoAcompanharDoHash();
    if (acomp) { Acomp.abrir(acomp); return; }
    const codigo = App.codigoDoHash();
    if (codigo) {
      // Logado: abre a ficha completa. Sem login: o resumo público da etiqueta.
      if (ctx) abrir(ctx);
      else Qr.abrir(codigo);
      return;
    }
    const tipo = tipoDoHash();
    if (tipo) {
      if (ctx) abrir(ctx);
      else mostrarLogin(tipo);
      return;
    }
    // Endereço comum (ou âncora do site): mostra o site. Se uma tela do sistema limpou o
    // endereço (replaceState), este caminho nem é chamado.
    if (!ctx || Site.visivel()) Site.abrir();
  }

  // Tira a tela de carregamento (ela só aparece quando há sessão guardada).
  // No app instalado, a abertura fica pelo menos o tempo de uma "passada" do vento (1,7 s),
  // para o logo não sumir no meio da animação.
  function fimCarregando() {
    const c = $('carregando');
    if (!c) return;
    const falta = document.documentElement.classList.contains('abrindo') ? 1900 - performance.now() : 0;
    if (falta > 0) setTimeout(() => c.classList.add('sumir'), falta);
    else c.classList.add('sumir');
  }

  async function iniciar() {
    // Plano B: se algo demorar demais, a tela de carregamento nunca prende a pessoa.
    setTimeout(fimCarregando, 8000);
    try { await iniciar2(); } finally { fimCarregando(); }
  }

  async function iniciar2() {
    Marca.desenhar();
    Tema.pinta();
    $('versao').textContent = 'versão ' + CFG.VERSAO;

    $('fEntrar').addEventListener('submit', aoEntrar);
    const bSair = $('bSair');
    if (bSair) bSair.addEventListener('click', sair);
    $('bVerSite').addEventListener('click', () => App.verSite());
    document.querySelectorAll('[data-tema-bt]').forEach(b => b.addEventListener('click', () => Tema.alterna()));
    document.querySelectorAll('[data-ver]').forEach(b => b.addEventListener('click', () => {
      olho(b, $(b.dataset.ver).type === 'password');
    }));
    window.addEventListener('hashchange', rota);

    // Link de acompanhamento (#s/<código>): página pública, sem login.
    const acomp = App.codigoAcompanharDoHash();
    if (acomp) return Acomp.abrir(acomp);

    // Veio de uma etiqueta? (#a/NG-0042) Sem login, abre o resumo público do aparelho.
    const codigo = App.codigoDoHash();

    if (!BD.configurado) {
      if (codigo) return Qr.abrir(codigo);
      const tipo = tipoDoHash();
      if (tipo) return mostrarLogin(tipo, 'Falta configurar o js/config.js (endereço e chave pública do Supabase).');
      Site.abrir();
      return;
    }
    if (!BD.temLib) {
      if (codigo) return Qr.abrir(codigo);
      const tipo = tipoDoHash();
      if (tipo) return mostrarLogin(tipo, 'Não deu para carregar a ligação com o banco. Confira a internet e recarregue a página.');
      Site.abrir();
      return;
    }

    // Sessão guardada no navegador: entra direto (sem pedir a senha de novo).
    ocupado(true);
    try {
      const c = await BD.retomar();
      if (c) { abrir(c); return; }
      if (codigo) { Qr.abrir(codigo); return; }
      const tipo = tipoDoHash();
      if (tipo) { mostrarLogin(tipo); return; }
      Site.abrir();
    } catch (e) {
      if (codigo) { Qr.abrir(codigo); return; }
      const tipo = tipoDoHash();
      if (tipo) { mostrarLogin(tipo, e.message || 'Não deu para retomar a sessão. Entre de novo.'); return; }
      Site.abrir();
    } finally {
      ocupado(false);
    }
  }

  document.addEventListener('DOMContentLoaded', iniciar);
  return { sair, mostrarLogin, abrir, verSite: () => App.verSite() };
})();
