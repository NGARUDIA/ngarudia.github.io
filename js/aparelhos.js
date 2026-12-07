/* =====================================================================================
   aparelhos.js — a tela Aparelhos do escritório: todos os aparelhos de todos os clientes.
   O cadastro de aparelho novo fica dentro do cliente (clientes.js); aqui é só a lista
   com busca (cliente, tipo, código ou local) para achar rápido. Tocar abre a ficha.
   No topo fica a CARTELA DE QRs EM BRANCO (tarefa 09): quantas existem, gerar mais
   (12 = uma folha A4) e reimprimir as que ainda estão livres.
   ===================================================================================== */
const Aparelhos = (() => {
  let lista = null;
  let livres = [];
  let erroEtiquetas = '';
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
      : '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('lupa') + '</div><p>Nenhum aparelho encontrado.</p></div>';

    caixa.querySelectorAll('[data-codigo]').forEach(b => {
      b.addEventListener('click', () => App.ir('aparelho', { codigo: b.dataset.codigo }));
    });
  }

  // ---------- cartela de QRs em branco ----------
  function cartelaHTML() {
    if (erroEtiquetas) {
      return '<div class="linha"><span class="filaIco" aria-hidden="true">' + Icone.svg('etiqueta') + '</span>' +
        '<div class="cresce"><b>Etiquetas em branco</b><span>' + esc(erroEtiquetas) + '</span></div></div>';
    }
    const n = livres.length;
    return '<div class="linha"><span class="filaIco" aria-hidden="true">' + Icone.svg('etiqueta') + '</span>' +
        '<div class="cresce"><b>Etiquetas em branco</b><span>' + n + ' livre' + (n === 1 ? '' : 's') +
        ' pronta' + (n === 1 ? '' : 's') + ' para o técnico ligar no serviço</span></div></div>' +
      '<button type="button" class="bt pri" id="aGerar">Gerar cartela de QRs</button>' +
      '<button type="button" class="bt sec2" id="aReimprimir"' + (n ? '' : ' disabled') + '>' +
        'Reimprimir as livres' + (n ? ' (' + n + ')' : '') + '</button>';
  }

  function pintaEtiquetas(el) {
    const box = el.querySelector('#aEtiquetas');
    if (!box) return;
    box.innerHTML = cartelaHTML();
    ligarEtiquetas(box, el);
  }

  function ligarEtiquetas(box, el) {
    const g = box.querySelector('#aGerar');
    if (g) g.addEventListener('click', () => abrirCartela(el));

    const r = box.querySelector('#aReimprimir');
    if (r) r.addEventListener('click', async () => {
      if (!livres.length) return;
      r.disabled = true;
      try {
        await Etiquetas.imprimirLivres(livres, 'Etiquetas em branco · ' + livres.length);
      } catch (e) {
        box.insertAdjacentHTML('beforeend',
          '<div class="msg err" role="alert">' + esc(e.message || 'Não deu para montar as etiquetas.') + '</div>');
      } finally {
        r.disabled = false;
      }
    });
  }

  function abrirCartela(el) {
    const j = App.janela(
      '<h2>Gerar cartela de QRs</h2>' +
      '<p class="dica" style="margin-top:0">Etiquetas em branco, com código único. O técnico lê no serviço e liga ao aparelho.</p>' +
      '<label for="aQtd">Quantas etiquetas?</label>' +
      '<input id="aQtd" inputmode="numeric" value="12">' +
      '<p class="dica">12 etiquetas = uma folha A4 (3 × 4). Máximo 120.</p>' +
      '<div id="aMsg" class="msg hide" role="alert"></div>' +
      '<button type="button" class="bt pri" id="aGerarOk">Gerar e imprimir</button>' +
      '<button type="button" class="bt sec2" id="aFechar">Cancelar</button>'
    );

    const msg = j.el.querySelector('#aMsg');
    const erro = txt => { msg.textContent = txt; msg.className = 'msg err'; };
    const campo = j.el.querySelector('#aQtd');
    j.el.querySelector('#aFechar').addEventListener('click', j.fechar);

    j.el.querySelector('#aGerarOk').addEventListener('click', async () => {
      const qtd = Math.round(App.numero(campo.value));
      if (!isFinite(qtd) || qtd < 1 || qtd > 120) {
        erro('Escolha de 1 a 120 etiquetas.');
        return;
      }
      const b = j.el.querySelector('#aGerarOk');
      b.disabled = true;
      b.textContent = 'Gerando…';
      let r;
      try {
        r = await BD.etiquetasGerar(qtd);
      } catch (e) {
        erro(e.message || 'Não deu para gerar a cartela. Confira se o sql/11-etiquetas.sql já rodou.');
        b.disabled = false;
        b.textContent = 'Gerar e imprimir';
        return;
      }
      j.fechar();
      const novas = (r && r.etiquetas) || [];
      livres = livres.concat(novas.map(x => ({ codigo: x.codigo, lote: x.lote })))
        .sort((a, b2) => String(a.codigo).localeCompare(String(b2.codigo)));
      pintaEtiquetas(el);
      try {
        await Etiquetas.imprimirLivres(novas, 'Cartela ' + (r.lote || '') + ' · ' + novas.length + ' etiqueta(s)');
      } catch (e) {
        const box = el.querySelector('#aEtiquetas');
        if (box) box.insertAdjacentHTML('beforeend',
          '<div class="msg err" role="alert">' + esc(e.message || 'Não deu para montar as etiquetas.') + '</div>');
      }
    });
  }

  async function abrir(el) {
    el.innerHTML = App.cabecalho('Aparelhos', 'Escritório') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('aparelhos') + '</div><p>Buscando os aparelhos…</p></div>';

    try { lista = await BD.aparelhosTodos(); }
    catch (e) {
      el.innerHTML = App.cabecalho('Aparelhos', 'Escritório') +
        '<div class="card"><div class="msg err" role="alert">' + esc(e.message || 'Não deu para buscar os aparelhos.') + '</div></div>' +
        '<button type="button" class="bt sec2" id="aTentar">Tentar de novo</button>';
      el.querySelector('#aTentar').addEventListener('click', () => App.ir('aparelhos'));
      return;
    }

    // As etiquetas livres são uma conveniência da tela: se o SQL 11 ainda não rodou,
    // a lista de aparelhos continua funcionando.
    try { livres = await BD.etiquetasLivres(); erroEtiquetas = ''; }
    catch (e) {
      livres = [];
      erroEtiquetas = 'Não deu para ler as etiquetas. Confira se o sql/11-etiquetas.sql já rodou no Supabase.';
    }

    el.innerHTML = App.cabecalho('Aparelhos', 'Escritório · ' + lista.length + ' aparelho(s)') +
      '<div class="card" id="aEtiquetas">' + cartelaHTML() + '</div>' +
      '<div class="busca">' +
        '<input id="aBusca" type="search" placeholder="Buscar cliente, tipo, código ou local" value="' + esc(busca) + '" aria-label="Buscar aparelho">' +
      '</div>' +
      '<div id="aLista"></div>' +
      '<p class="dica centro">Para cadastrar um aparelho novo, abra o cliente.</p>';

    ligarEtiquetas(el.querySelector('#aEtiquetas'), el);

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
