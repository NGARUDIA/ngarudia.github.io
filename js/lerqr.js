/* =====================================================================================
   lerqr.js — "Ler QR" no menu do técnico.
   Abre a câmera do celular e, quando reconhece a etiqueta, vai direto para a ficha do
   aparelho (a mesma de qualquer login). Se o navegador não souber ler QR (ex.: iPhone),
   explica e deixa digitar o código. A câmera fecha ao sair da tela.
   ===================================================================================== */
const LerQr = (() => {
  const esc = App.esc;
  let el = null;
  let stream = null;
  let timer = null;
  let detector = null;
  let lendo = false;

  function pararCamera() {
    if (timer) { clearInterval(timer); timer = null; }
    if (stream) {
      try { stream.getTracks().forEach(t => t.stop()); } catch (e) { /* já parada */ }
      stream = null;
    }
    detector = null;
    lendo = false;
    const v = el && el.querySelector('#qrVideo');
    if (v) { try { v.srcObject = null; } catch (e) { /* ignora */ } }
  }

  function msg(txt, tipo) {
    const m = el && el.querySelector('#qrMsg');
    if (!m) return;
    m.textContent = txt || '';
    m.className = 'msg ' + (tipo || 'info') + (txt ? '' : ' hide');
  }

  // "https://…/#a/NG-0042", "NG-0042" ou o texto puro do QR → código.
  function codigoDe(txt) {
    const s = String(txt || '').trim();
    const m = /#a\/([a-z0-9-]+)/i.exec(s) || /\b(NG-\d{3,})\b/i.exec(s);
    return m ? m[1].toUpperCase() : null;
  }

  function achou(codigo) {
    pararCamera();
    App.ir('aparelho', { codigo: codigo });
  }

  async function lerFrame(video) {
    if (lendo || !video || video.readyState < 2 || !detector) return;
    lendo = true;
    try {
      const codigos = await detector.detect(video);
      for (const c of (codigos || [])) {
        const codigo = codigoDe(c.rawValue);
        if (codigo) { achou(codigo); return; }
      }
    } catch (e) { /* um quadro ruim não para a leitura */ }
    lendo = false;
  }

  async function abrirCamera() {
    const video = el && el.querySelector('#qrVideo');
    if (!video) return;
    pararCamera();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      msg('Este navegador não abre a câmera. Use a câmera do celular na etiqueta ou digite o código.', 'err');
      return;
    }
    if (typeof window.BarcodeDetector !== 'function') {
      msg('Este navegador não lê QR pela câmera. Use a câmera do celular na etiqueta ou digite o código abaixo.', 'info');
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' } },
        audio: false
      });
      video.srcObject = stream;
      try { await video.play(); } catch (e) { /* o autoplay resolve */ }
      detector = new window.BarcodeDetector({ formats: ['qr_code'] });
      msg('Aponte a câmera para o QR da etiqueta.', 'info');
      timer = setInterval(() => lerFrame(video), 400);
    } catch (e) {
      const nome = String((e && e.name) || '');
      if (nome === 'NotAllowedError' || nome === 'SecurityError') {
        msg('A câmera foi bloqueada. Libere a câmera para este site ou digite o código.', 'err');
      } else if (nome === 'NotFoundError') {
        msg('Nenhuma câmera encontrada. Digite o código da etiqueta.', 'err');
      } else {
        msg('Não deu para abrir a câmera. A câmera só funciona no site publicado (https) ou no computador local. Digite o código.', 'err');
      }
    }
  }

  function ligar() {
    if (!el) return;
    el.querySelectorAll('[data-cam]').forEach(b => b.addEventListener('click', abrirCamera));

    const form = el.querySelector('#qrForm');
    if (form) form.addEventListener('submit', ev => {
      ev.preventDefault();
      const txt = el.querySelector('#qrCodigo').value.trim();
      const codigo = codigoDe(txt);
      if (!codigo) { msg('Digite o código no formato NG-0001.', 'err'); return; }
      achou(codigo);
    });
  }

  function abrir(elNovo) {
    el = elNovo;
    pararCamera();
    el.innerHTML =
      App.cabecalho('Ler QR', 'Câmera do celular') +
      '<div class="card">' +
        '<div class="videoBox">' +
          '<video id="qrVideo" playsinline autoplay muted></video>' +
          '<div class="mira" aria-hidden="true"></div>' +
        '</div>' +
        '<div id="qrMsg" class="msg info">Abrindo a câmera…</div>' +
        '<p class="dica centro">Aponte para o QR da etiqueta do aparelho. A ficha abre sozinha.</p>' +
      '</div>' +
      '<button type="button" class="bt sec2" data-cam>📷 Abrir a câmera de novo</button>' +
      '<div class="card">' +
        '<form id="qrForm" novalidate>' +
          '<label for="qrCodigo">Ou digite o código da etiqueta</label>' +
          '<input id="qrCodigo" placeholder="NG-0042" autocapitalize="characters" autocomplete="off" inputmode="text">' +
          '<button type="submit" class="bt pri">Abrir a ficha</button>' +
        '</form>' +
      '</div>' +
      '<p class="dica centro">No iPhone, a câmera do próprio celular já abre esta página pelo QR.</p>';
    ligar();
    abrirCamera();
  }

  function fechar() {
    pararCamera();
    el = null;
  }

  App.registrar({
    id: 'qr',
    titulo: 'Ler QR',
    pode: u => u.papel === 'tecnico' || u.papel === 'escritorio',
    abrir: abrir,
    fechar: fechar
  });
})();
