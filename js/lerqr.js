/* =====================================================================================
   lerqr.js — "Ler QR" no menu do técnico (e do escritório).
   Abre a câmera do celular e, quando reconhece a etiqueta:
     • etiqueta ligada ou código de aparelho → abre a ficha, como hoje;
     • etiqueta livre (cartela em branco) → pergunta a qual aparelho ela pertence,
       com a opção de cadastrar o aparelho novo ali mesmo (tarefa 09).
   Se o navegador não souber ler QR (ex.: iPhone), explica e deixa digitar o código.
   A câmera fecha ao sair da tela.
   ===================================================================================== */
const LerQr = (() => {
  const esc = App.esc;
  let el = null;

  function msg(txt, tipo) {
    const m = el && el.querySelector('#qrMsg');
    if (!m) return;
    m.textContent = txt || '';
    m.className = 'msg ' + (tipo || 'info') + (txt ? '' : ' hide');
  }

  async function achou(codigo) {
    const ctx = App.ctx();
    const papel = ctx && ctx.usuario ? ctx.usuario.papel : '';
    msg('Lendo a etiqueta ' + codigo + '…', 'info');
    let r = null;
    try {
      r = await BD.qrResumo(codigo);
    } catch (e) {
      msg(e.message || 'Não deu para consultar a etiqueta.', 'err');
      return;
    }
    if (!r) {
      msg('Etiqueta ' + codigo + ' não encontrada.', 'err');
      return;
    }
    if (r.livre) {
      // Só o escritório e o técnico ligam etiqueta. O cliente vê o mesmo recado público.
      if (papel === 'cliente') { Qr.abrir(codigo); return; }
      msg('Etiqueta livre: escolha o aparelho.', 'info');
      Etiquetas.ligar(codigo, {
        aoFim: () => { if (el && document.contains(el)) msg('Etiqueta ' + codigo + ' ligada.', 'ok'); }
      });
      return;
    }

    if (papel === 'cliente') {
      // O cliente só abre a ficha completa se o aparelho for dele. Se for de outro,
      // vê o mesmo resumo da página pública (a RLS é que decide: aqui vem null).
      let meu = null;
      try { meu = await BD.aparelhoPorCodigo(codigo); }
      catch (e) { meu = null; }
      if (meu) { App.ir('aparelho', { codigo: codigo }); return; }
      msg('Este aparelho não está na sua conta. Mostrando o resumo público.', 'info');
      Qr.abrir(codigo);
      return;
    }

    // Escritório e técnico: abre a ficha completa (o endereço também muda para #a/…).
    msg('Abrindo a ficha do aparelho…', 'info');
    App.ir('aparelho', { codigo: codigo });
  }

  function abrirCamera() {
    if (!el || !document.contains(el)) return;
    Camera.abrir({
      aoLer: achou,
      aoFechar: () => { if (el && document.contains(el)) msg('Câmera fechada. Abra de novo ou digite o código.', 'info'); }
    });
    msg('Aponte a câmera para o QR da etiqueta.', 'info');
  }

  function ligar() {
    if (!el) return;
    const b = el.querySelector('#qrCam');
    if (b) b.addEventListener('click', abrirCamera);

    const form = el.querySelector('#qrForm');
    if (form) form.addEventListener('submit', ev => {
      ev.preventDefault();
      const codigo = Camera.codigoDe(el.querySelector('#qrCodigo').value);
      if (!codigo) { msg('Digite o código no formato NG-0001.', 'err'); return; }
      achou(codigo);
    });
  }

  function abrir(elNovo) {
    el = elNovo;
    const ctx = App.ctx();
    const cliente = !!(ctx && ctx.usuario && ctx.usuario.papel === 'cliente');
    el.innerHTML =
      App.cabecalho('Ler QR', 'Etiqueta do aparelho') +
      '<div class="card">' +
        '<div class="card vazio" style="padding:26px 8px">' +
          '<div class="vazioIco" aria-hidden="true">' + Icone.svg('camera') + '</div>' +
          (cliente
            ? '<p>Aponte a câmera para o QR da etiqueta. Se o aparelho for seu, a ficha abre sozinha.</p>' +
              '<p class="dica">Se não for seu, aparece o mesmo resumo público da etiqueta.</p>'
            : '<p>Aponte a câmera para o QR da etiqueta. A ficha abre sozinha.</p>' +
              '<p class="dica">Se a etiqueta estiver em branco (da cartela), o sistema pergunta a qual aparelho ela pertence.</p>') +
        '</div>' +
        '<div id="qrMsg" class="msg info">Abrindo a câmera…</div>' +
      '</div>' +
      '<button type="button" class="bt pri" id="qrCam">' + Icone.svg('camera') + ' Abrir a câmera</button>' +
      '<div class="card">' +
        '<form id="qrForm" novalidate>' +
          '<label for="qrCodigo">Ou digite o código da etiqueta</label>' +
          '<input id="qrCodigo" placeholder="NG-0042" autocapitalize="characters" autocomplete="off" inputmode="text">' +
          '<button type="submit" class="bt pri">Continuar</button>' +
        '</form>' +
      '</div>' +
      '<p class="dica centro">No iPhone, a câmera do próprio celular já abre esta página pelo QR.</p>';
    ligar();
    abrirCamera();
  }

  function fechar() {
    Camera.fechar(true);
    el = null;
  }

  App.registrar({
    id: 'qr',
    titulo: 'Ler QR',
    pode: u => u.papel === 'tecnico' || u.papel === 'escritorio' || u.papel === 'cliente',
    abrir: abrir,
    fechar: fechar
  });
})();
