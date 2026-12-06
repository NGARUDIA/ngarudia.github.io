/* =====================================================================================
   aparelhos.js — a tela Aparelhos do escritório: todos os aparelhos de todos os clientes.
   O cadastro de aparelho novo fica dentro do cliente (clientes.js); aqui é só a lista
   com busca (cliente, tipo, código ou local) para achar rápido. Tocar abre a ficha.
   ===================================================================================== */
const Aparelhos = (() => {
  let lista = null;
  let busca = '';
  const esc = App.esc;

  function pinta(el) {
    const caixa = el.querySelector('#aLista');
    if (!caixa || !lista) return;
    const alvo = App.normaliza(busca);
    const itens = lista.filter(a => !alvo ||
      App.normaliza([a.cliente, a.tipo, a.codigo, a.local].filter(Boolean).join(' ')).indexOf(alvo) >= 0);
    caixa.innerHTML = itens.length
      ? '<div class="card lista">' + itens.map(a =>
          '<button type="button" class="listaBt" data-codigo="' + esc(a.codigo) + '">' +
            '<span class="cresce"><b>' + esc(a.codigo) + ' · ' + esc(a.tipo) + '</b>' +
            '<span>' + esc([a.cliente, a.local].filter(Boolean).join(' · ')) + '</span></span>' +
            App.selo(a.situacao) +
          '</button>').join('') + '</div>'
      : '<div class="card vazio"><div class="ico" aria-hidden="true">🔎</div><p>Nenhum aparelho encontrado.</p></div>';

    caixa.querySelectorAll('[data-codigo]').forEach(b => {
      b.addEventListener('click', () => App.ir('aparelho', { codigo: b.dataset.codigo }));
    });
  }

  async function abrir(el) {
    el.innerHTML = App.cabecalho('Aparelhos', 'Escritório') +
      '<div class="card vazio"><div class="ico" aria-hidden="true">❄️</div><p>Buscando os aparelhos…</p></div>';

    try { lista = await BD.aparelhosTodos(); }
    catch (e) {
      el.innerHTML = App.cabecalho('Aparelhos', 'Escritório') +
        '<div class="card"><div class="msg err" role="alert">' + esc(e.message || 'Não deu para buscar os aparelhos.') + '</div></div>' +
        '<button type="button" class="bt sec2" id="aTentar">Tentar de novo</button>';
      el.querySelector('#aTentar').addEventListener('click', () => App.ir('aparelhos'));
      return;
    }

    el.innerHTML = App.cabecalho('Aparelhos', 'Escritório · ' + lista.length + ' aparelho(s)') +
      '<div class="busca">' +
        '<input id="aBusca" type="search" placeholder="Buscar cliente, tipo, código ou local" value="' + esc(busca) + '" aria-label="Buscar aparelho">' +
      '</div>' +
      '<div id="aLista"></div>' +
      '<p class="dica centro">Para cadastrar um aparelho novo, abra o cliente.</p>';

    const campo = el.querySelector('#aBusca');
    campo.addEventListener('input', () => { busca = campo.value; pinta(el); });
    pinta(el);
  }

  App.registrar({
    id: 'aparelhos',
    titulo: 'Aparelhos',
    pode: u => u.papel === 'escritorio',
    abrir: abrir
  });
})();
