/* =====================================================================================
   marca.js — o logo da NG (o mesmo do sistema antigo: três "ventos" + NG AR + Condicionado).
   Uso no HTML: <span class="ng-logo intro" data-marca data-txt="1" style="--size:.68"></span>
     data-txt="1" → escreve "Condicionado" ao lado do símbolo.
   Animações (CSS em base.css): intro = entrada; gira = "carregando".
   Cada logo ganha nomes de máscara próprios (ngm1a, ngm1b…) para dois logos na mesma página
   não roubarem a máscara um do outro.
   ===================================================================================== */
const Marca = (() => {
  let n = 0;

  function html(comTexto, semMascara) {
    const id = 'ngm' + (++n);
    const m1 = id + 'a', m2 = id + 'b', m3 = id + 'c';
    // semMascara: marca d'água dos documentos (só os arcos + NG AR, sem a animação).
    const mk = n => semMascara ? '' : ' mask="url(#' + n + ')"';
    return '<svg viewBox="15 -3 125 104" aria-hidden="true">' +
      (semMascara ? '' : '<defs>' +
        '<mask id="' + m1 + '" maskUnits="userSpaceOnUse"><path class="wind w1" pathLength="1" stroke-width="20" fill="none" stroke="#fff" d="M117.5 15.5 C96 -3 46 1 28 34 C17 55 24 76 49 88.5"/></mask>' +
        '<mask id="' + m2 + '" maskUnits="userSpaceOnUse"><path class="wind w2" pathLength="1" stroke-width="22" fill="none" stroke="#fff" d="M83 9.5 C56 15 37 34 40.5 55 C44 80 76 99 112 91"/></mask>' +
        '<mask id="' + m3 + '" maskUnits="userSpaceOnUse"><path class="wind w3" pathLength="1" stroke-width="16" fill="none" stroke="#fff" d="M52 55 C60 74 79 84 97 84.5 C112 84.5 124 79 133 71.5"/></mask>' +
      '</defs>') +
      '<path' + mk(m1) + ' fill="#0aa6cd" d="M47.5 87.9C40.6 83.9 34.2 78.7 29.8 73.5C21.7 64.1 18.7 52.9 20.7 40.7C22.6 29.6 28.7 19.5 37.7 12.4C49.6 3.0 67.3 -1.3 84.8 1.0C95.2 2.3 105.2 5.9 112.5 11.0C114.4 12.2 117.4 14.8 117.2 14.9C117.2 15.0 116.5 14.5 115.7 14.0C108.9 9.5 100.5 6.7 90.9 5.8C89.1 5.6 82.8 5.6 80.9 5.8C71.0 6.7 62.3 9.0 54.6 12.8C40.6 19.7 31.4 31.0 28.4 44.8C27.4 49.2 27.4 54.4 28.2 58.8C30.2 69.0 36.2 78.0 46.9 87.0C47.6 87.6 48.4 88.2 48.5 88.3C49.0 88.7 48.5 88.5 47.5 87.9Z"/>' +
      '<path' + mk(m2) + ' fill="#2f4656" d="M82.2 96.2C70.1 95.3 58.9 89.9 49.7 80.4C42.1 72.6 37.7 64.0 36.7 55.1C36.5 53.3 36.5 49.0 36.7 47.4C37.9 38.5 41.3 31.5 47.5 25.3C54.6 18.2 63.7 13.3 74.5 10.7C76.3 10.2 81.2 9.3 81.7 9.3C81.8 9.3 80.9 9.6 79.7 10.0C75.9 11.3 74.2 12.1 70.9 13.7C54.6 21.8 45.6 34.3 45.6 49.1C45.6 63.0 54.3 76.0 69.6 85.0C81.1 91.8 95.0 94.1 109.8 91.6C111.5 91.3 111.6 91.3 111.0 91.5C106.0 93.4 98.2 95.4 93.2 95.9C89.8 96.3 85.3 96.4 82.2 96.2Z"/>' +
      '<path' + mk(m3) + ' fill="#0aa6cd" d="M92.0 85.1C80.5 84.3 70.1 79.4 61.7 71.0C58.8 68.2 57.1 65.9 55.0 62.4C53.9 60.7 52.4 56.6 52.1 55.1C52.1 54.7 52.2 54.9 52.7 55.9C55.5 61.5 60.5 66.7 67.2 70.9C80.2 79.0 95.7 82.1 111.0 79.8C118.4 78.7 125.7 76.1 131.3 72.8C131.9 72.5 132.3 72.2 132.4 72.2C132.5 72.4 128.9 75.1 126.8 76.4C116.5 82.8 103.9 85.9 92.0 85.1Z"/>' +
      '<text class="ng-mid" x="53.5" y="56.5" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-style="italic" font-size="22.5" letter-spacing="-.6" fill="#2f4656"><tspan>NG</tspan><tspan class="t-ar" dx="4" fill="#0aa6cd">AR</tspan></text>' +
      '</svg>' +
      (comTexto ? '<div class="word"><span class="ar">Condicionado</span></div>' : '');
  }

  // Desenha todos os logos da página.
  function desenhar(raiz) {
    (raiz || document).querySelectorAll('[data-marca]').forEach(e => {
      e.innerHTML = html(e.dataset.txt === '1');
    });
  }

  // Troca a animação: 'intro' (entrada), 'gira' (carregando) ou '' (parada).
  // O "void offsetWidth" força o navegador a recomeçar a animação do zero.
  function modo(el, m) {
    if (!el) return;
    el.classList.remove('intro', 'gira');
    void el.offsetWidth;
    if (m) el.classList.add(m);
  }

  return { html, desenhar, modo };
})();
