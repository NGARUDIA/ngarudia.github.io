/* =====================================================================================
   tema.js — tema claro e escuro (os dois do protótipo).
   A escolha fica no localStorage 'ng_tema' (o index.html aplica antes de desenhar a tela).
   Sem escolha guardada, segue o tema do aparelho.
   ===================================================================================== */
const Tema = (() => {
  const K = 'ng_tema';
  const SOL = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>';
  const LUA = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A8.5 8.5 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg>';

  function doSistema() {
    try { return window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro'; }
    catch (e) { return 'claro'; }
  }

  function atual() {
    try {
      const t = localStorage.getItem(K);
      return t === 'claro' || t === 'escuro' ? t : doSistema();
    } catch (e) { return doSistema(); }
  }

  // Aplica e guarda. O claro é o padrão: sem o atributo, o CSS já fica claro.
  function aplica(t) {
    t = t === 'escuro' ? 'escuro' : 'claro';
    const h = document.documentElement;
    if (t === 'escuro') h.setAttribute('data-tema', 'escuro');
    else h.removeAttribute('data-tema');
    try { localStorage.setItem(K, t); } catch (e) { /* navegador sem localStorage: vale só agora */ }
    pinta();
    return t;
  }

  function alterna() { return aplica(atual() === 'escuro' ? 'claro' : 'escuro'); }

  // Atualiza todos os botões de tema da página (ícone ou texto).
  function pinta() {
    document.querySelectorAll('[data-tema-bt]').forEach(b => {
      const escuro = atual() === 'escuro';
      const txt = escuro ? 'Tema claro' : 'Tema escuro';
      if (b.dataset.temaBt === 'texto') b.textContent = txt;
      else b.innerHTML = escuro ? SOL : LUA;
      b.title = txt;
      b.setAttribute('aria-label', txt);
    });
  }

  return { atual, aplica, alterna, pinta };
})();
