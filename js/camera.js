/* =====================================================================================
   camera.js — a câmera que lê o QR da etiqueta, usada em mais de uma tela
   (Ler QR, Serviço e a ficha do aparelho). Por quê um lugar só: a leitura do QR
   (câmera, BarcodeDetector, código digitado) é a mesma em todas; muda só o que fazer
   quando o código é reconhecido.
   Abre por cima da tela, fecha sozinha ao ler e para a câmera ao fechar.
   Se o navegador não lê QR (ex.: iPhone), explica e deixa digitar o código.
   ===================================================================================== */
const Camera = (() => {
  let box = null;
  let video = null;
  let stream = null;
  let timer = null;
  let detector = null;
  let lendo = false;
  let aoLer = null;
  let aoFechar = null;

  // "https://…/#a/NG-0042", "NG-0042" ou o texto puro do QR → código.
  function codigoDe(txt) {
    const s = String(txt || '').trim();
    const m = /#a\/([a-z0-9-]+)/i.exec(s) || /\b(NG-\d{3,})\b/i.exec(s);
    return m ? m[1].toUpperCase() : null;
  }

  function msg(txt, tipo) {
    const m = box && box.querySelector('#camMsg');
    if (!m) return;
    m.textContent = txt || '';
    m.className = 'msg ' + (tipo || 'info') + (txt ? '' : ' hide');
  }

  function pararCamera() {
    if (timer) { clearInterval(timer); timer = null; }
    if (stream) {
      try { stream.getTracks().forEach(t => t.stop()); } catch (e) { /* já parada */ }
      stream = null;
    }
    detector = null;
    lendo = false;
    if (video) { try { video.srcObject = null; } catch (e) { /* ignora */ } }
  }

  // Fecha a janela da câmera. "semAvisar" é para quando o código foi lido (quem chamou
  // já vai abrir a tela seguinte, não precisa do aviso de "câmera fechada").
  function fechar(semAvisar) {
    pararCamera();
    if (box) { box.remove(); box = null; video = null; }
    const aviso = aoFechar;
    aoFechar = null;
    aoLer = null;
    if (!semAvisar && aviso) { try { aviso(); } catch (e) { /* fecha nunca trava a tela */ } }
  }

  function achou(codigo) {
    const cb = aoLer;
    fechar(true);
    if (cb) { try { cb(codigo); } catch (e) { /* a tela que chamou mostra o erro */ } }
  }

  async function lerFrame() {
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
    if (!video) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      msg('Este navegador não abre a câmera. Digite o código da etiqueta abaixo.', 'err');
      return;
    }
    if (typeof window.BarcodeDetector !== 'function') {
      msg('Este navegador não lê QR pela câmera. Digite o código da etiqueta abaixo.', 'info');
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
      timer = setInterval(lerFrame, 400);
    } catch (e) {
      const nome = String((e && e.name) || '');
      if (nome === 'NotAllowedError' || nome === 'SecurityError') {
        msg('A câmera foi bloqueada. Libere a câmera para este site ou digite o código.', 'err');
      } else if (nome === 'NotFoundError') {
        msg('Nenhuma câmera encontrada. Digite o código da etiqueta.', 'err');
      } else {
        msg('Não deu para abrir a câmera. Ela só funciona no site publicado (https) ou no computador local. Digite o código.', 'err');
      }
    }
  }

  // opcoes = { aoLer(codigo), aoFechar() }
  function abrir(opcoes) {
    const o = opcoes || {};
    fechar(true);
    aoLer = o.aoLer || null;
    aoFechar = o.aoFechar || null;

    box = document.createElement('div');
    box.id = 'camBox';
    box.className = 'camFundo';
    box.innerHTML =
      '<div class="camJanela" role="dialog" aria-modal="true" aria-label="Ler QR da etiqueta">' +
        '<div class="videoBox">' +
          '<video id="camVideo" playsinline autoplay muted></video>' +
          '<div class="mira" aria-hidden="true"></div>' +
        '</div>' +
        '<div id="camMsg" class="msg info">Abrindo a câmera…</div>' +
        '<form id="camForm" novalidate>' +
          '<label for="camCodigo">Ou digite o código da etiqueta</label>' +
          '<input id="camCodigo" placeholder="NG-0042" autocapitalize="characters" autocomplete="off">' +
          '<button type="submit" class="bt pri">Usar este código</button>' +
        '</form>' +
        '<button type="button" class="bt sec2" data-cam-fechar>Fechar</button>' +
      '</div>';
    document.body.appendChild(box);

    video = box.querySelector('#camVideo');
    box.querySelector('[data-cam-fechar]').addEventListener('click', () => fechar());
    box.querySelector('#camForm').addEventListener('submit', ev => {
      ev.preventDefault();
      const codigo = codigoDe(box.querySelector('#camCodigo').value);
      if (!codigo) { msg('Digite o código no formato NG-0001.', 'err'); return; }
      achou(codigo);
    });

    abrirCamera();
  }

  return { abrir, fechar, parar: pararCamera, codigoDe, aberta: () => !!box };
})();
