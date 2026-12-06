/* =====================================================================================
   login.js — a tela de login (usuário e senha) e a saída.
   A tela transforma "usuario" em "usuario@ng-ar.invalid" e entra pelo Supabase Auth (bd.js).
   Depois do login, o papel da pessoa decide a primeira tela (app.js).
   ===================================================================================== */
const Login = (() => {
  const $ = id => document.getElementById(id);
  let ctx = null; // a pessoa logada: { usuario: { nome, papel, … } }

  const OLHO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  const OLHO_RISCADO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/><path d="M3 3l18 18"/></svg>';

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

  function abrir(c) {
    ctx = c;
    $('telaQr').classList.add('hide');
    $('telaLogin').classList.add('hide');
    $('telaApp').classList.remove('hide');
    App.abrir(c);
  }

  async function sair() {
    try { App.parar(); } catch (e) { /* fecha a câmera/tela atual, se houver */ }
    try { await BD.sair(); } catch (e) { /* sair nunca pode travar a tela */ }
    volta('Você saiu do sistema.', 'info');
  }

  // Mostra a tela de login. Usada também pelo botão "Entrar" da página do QR.
  function mostrarLogin(m, tipo) {
    $('telaQr').classList.add('hide');
    $('telaApp').classList.add('hide');
    $('telaLogin').classList.remove('hide');
    $('senha').value = '';
    msg(m || '', tipo);
    Marca.modo($('marcaLogin'), 'intro');
    Tema.pinta();
    $('usuario').focus();
  }

  function volta(m, tipo) {
    ctx = null;
    mostrarLogin(m, tipo);
  }

  async function iniciar() {
    Marca.desenhar();
    Tema.pinta();
    $('versao').textContent = 'versão ' + CFG.VERSAO;

    $('fEntrar').addEventListener('submit', aoEntrar);
    $('bSair').addEventListener('click', sair);
    document.querySelectorAll('[data-tema-bt]').forEach(b => b.addEventListener('click', () => Tema.alterna()));
    document.querySelectorAll('[data-ver]').forEach(b => b.addEventListener('click', () => {
      olho(b, $(b.dataset.ver).type === 'password');
    }));

    // Veio de uma etiqueta? (#a/NG-0042) Sem login, abre o resumo público do aparelho.
    const codigo = App.codigoDoHash();

    if (!BD.configurado) {
      if (codigo) return Qr.abrir(codigo);
      msg('Falta configurar o js/config.js (endereço e chave pública do Supabase).');
      $('usuario').focus();
      return;
    }
    if (!BD.temLib) {
      if (codigo) return Qr.abrir(codigo);
      msg('Não deu para carregar a ligação com o banco. Confira a internet e recarregue a página.');
      return;
    }

    // Sessão guardada no navegador: entra direto (sem pedir a senha de novo).
    ocupado(true);
    try {
      const c = await BD.retomar();
      if (c) abrir(c);
      else if (codigo) Qr.abrir(codigo);
      else $('usuario').focus();
    } catch (e) {
      if (codigo) Qr.abrir(codigo);
      else msg(e.message || 'Não deu para retomar a sessão. Entre de novo.');
    } finally {
      ocupado(false);
    }
  }

  document.addEventListener('DOMContentLoaded', iniciar);
  return { sair, mostrarLogin };
})();
