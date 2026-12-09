/* =====================================================================================
   docs.js — o RELATÓRIO da visita, o ORÇAMENTO e o RECIBO em HTML (tarefas 08, 14 e 21).
   A tela monta a folha A4 na hora. Ao abrir, a janela oferece "Compartilhar" (gera o PDF no
   próprio navegador e manda pelo WhatsApp) e, menor, "Imprimir" (a impressão do navegador,
   que também salva em PDF). Nada de documento passa pelo ajudante.
   O visual segue o sistema antigo (gas/Documentos.gs e gas/Pmoc.gs): logo e dados da empresa
   no topo de cada folha, marca d'água clara, uma folha por aparelho no relatório e o rodapé.

   Tudo vem do banco pelo BD:
     • documento_dados(serviço) → serviço, cliente, técnico, aparelhos com o checklist
       (agora com a periodicidade de cada item) e fotos/assinatura em documentos;
     • empresa() → nome, CNPJ, telefone, endereço, Instagram, PIX, cidade, responsável
       técnico, validade do orçamento e condições.
   Quem pode ver o quê é o banco que decide: aqui não há regra de permissão.
   ===================================================================================== */
const Docs = (() => {
  const esc = App.esc;
  let empresaCache = null;   // a empresa muda pouco: uma leitura por sessão basta

  // A mesma ordem do PMOC antigo: mensal, bimestral, trimestral, semestral e anual.
  const ORDEM_PER = ['Mensal', 'Bimestral', 'Trimestral', 'Semestral', 'Anual'];
  const PER_PLURAL = {
    'Mensal': 'mensais', 'Bimestral': 'bimestrais', 'Trimestral': 'trimestrais',
    'Semestral': 'semestrais', 'Anual': 'anuais'
  };
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];

  // ---------- dados da empresa ----------
  async function empresa() {
    if (empresaCache) return empresaCache;
    try {
      empresaCache = (await BD.empresa()) || { nome: 'NG Ar Condicionado' };
    } catch (e) {
      // O cabeçalho precisa de colunas novas (cidade, responsável técnico e condições).
      // Sem elas o documento sairia sem os dados da NG, então avisamos o que conferir.
      throw new Error('Não deu para ler os dados da empresa. Confira se o sql/10-documentos.sql, o sql/14-financeiro.sql, o sql/15-ajustes.sql e o sql/16-pmoc.sql já rodaram no Supabase. (' +
        (e.message || e) + ')');
    }
    return empresaCache;
  }

  // ---------- formatação ----------
  function dataBR(iso) { return App.dataBR(iso); }

  function hojeISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  // Soma dias numa data "aaaa-mm-dd" sem passar por fuso (senão perto da meia-noite muda o dia).
  function somarDias(iso, dias) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return hojeISO();
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]) + Number(dias || 0) * 86400000);
    return d.getUTCFullYear() + '-' + String(d.getUTCMonth() + 1).padStart(2, '0') + '-' +
      String(d.getUTCDate()).padStart(2, '0');
  }

  function agora() {
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + '/' + String(d.getMonth() + 1).padStart(2, '0') + '/' +
      d.getFullYear() + ' às ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  // "7 de dezembro de 2026" (o recibo antigo escrevia a data por extenso).
  function dataExtenso(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    if (!m) return '';
    return Number(m[3]) + ' de ' + MESES[Number(m[2]) - 1] + ' de ' + m[1];
  }

  // "Sr./Sra." conforme o cadastro do cliente (gênero e pessoa física/jurídica). Sem o dado, ou
  // para empresa, sai no neutro ("Prezado(a)"). A regra fica em js/mensagens.js, igual à do WhatsApp.
  function tratamento(c) { return Mensagens.tratamento(c); }

  // A quem o documento se dirige: pessoa = "Sr. Aldo Silva"; empresa = o contato no local (se houver),
  // senão o nome da empresa.
  function quemRecebe(c, t) {
    if (Mensagens.ehEmpresa(c) && String(c.contato_local || '').trim()) return String(c.contato_local).trim();
    return t.pre + ((c && c.nome) || 'cliente');
  }

  // O ajudante guarda o link de "abrir no Drive" (open?id=… ou /file/d/…/view). Para a foto
  // aparecer dentro do documento, o navegador precisa do endereço de imagem do Drive.
  function urlImagem(url) {
    const t = String(url || '').trim();
    if (!t) return '';
    const m = /[?&]id=([A-Za-z0-9_-]{10,})/.exec(t) || /\/d\/([A-Za-z0-9_-]{10,})/.exec(t);
    if (m && /^https?:\/\/(drive|docs)\.google\.com\//i.test(t)) {
      return 'https://drive.google.com/thumbnail?id=' + encodeURIComponent(m[1]) + '&sz=w1400';
    }
    return t;
  }

  // ---------- valor por extenso (para o recibo) ----------
  function extenso(valor) {
    const U = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez',
      'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito', 'dezenove'];
    const D = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
    const C = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos',
      'setecentos', 'oitocentos', 'novecentos'];
    function ate999(n) {
      if (n === 100) return 'cem';
      const c = Math.floor(n / 100), r = n % 100, p = [];
      if (c) p.push(C[c]);
      if (r) p.push(r < 20 ? U[r] : D[Math.floor(r / 10)] + (r % 10 ? ' e ' + U[r % 10] : ''));
      return p.join(' e ');
    }
    function inteiro(n) {
      if (n === 0) return 'zero';
      const mi = Math.floor(n / 1e6), mil = Math.floor((n % 1e6) / 1000), r = n % 1000, p = [];
      if (mi) p.push(ate999(mi) + (mi === 1 ? ' milhão' : ' milhões'));
      if (mil) p.push(mil === 1 ? 'mil' : ate999(mil) + ' mil');
      if (r) p.push(ate999(r));
      if (p.length === 1) return p[0];
      const ultimo = p.pop();
      const usaE = r ? (r < 100 || r % 100 === 0) : true;
      return p.join(' ') + (usaE ? ' e ' : ' ') + ultimo;
    }
    const v = Math.round(Math.abs(Number(valor) || 0) * 100), reais = Math.floor(v / 100), cent = v % 100;
    let t = reais ? inteiro(reais) + (reais === 1 ? ' real' : (reais % 1e6 === 0 ? ' de reais' : ' reais')) : '';
    if (cent) t += (t ? ' e ' : '') + inteiro(cent) + (cent === 1 ? ' centavo' : ' centavos');
    return t || 'zero real';
  }

  // ---------- a folha A4 ----------
  function css() {
    return '*{box-sizing:border-box}' +
      'html,body{background:#fff !important;color:#111;margin:0;padding:0}' +
      'body{font-family:Arial,Helvetica,sans-serif;font-size:10.5pt;line-height:1.35;' +
        '-webkit-print-color-adjust:exact;print-color-adjust:exact}' +
      // 186 mm é a largura útil de uma A4 com margem de 12 mm de cada lado.
      '.folha{position:relative;z-index:1;max-width:186mm;margin:0 auto;padding:0 0 8mm}' +
      '.quebra{page-break-before:always;break-before:page}' +
      // Marca d'água: fixed repete em todas as folhas impressas no Chrome; opacidade bem baixa.
      // Igual ao antigo: arcos grandes com NG AR dentro, cortados pela borda da folha.
      '.marca{position:fixed;z-index:0;left:0;right:0;top:0;bottom:0;overflow:hidden;opacity:.08;pointer-events:none}' +
      '.marca svg{position:absolute;left:-12%;top:8%;width:124%;height:auto;display:block}' +
      // Topo do sistema antigo: logo em cima, dados embaixo, filete azul de 3 px.
      '.topo{display:block;border-bottom:3px solid #0aa6cd;padding-bottom:8px;margin-bottom:12px}' +
      '.topo .topoLogo{height:58px;width:auto;display:block;margin-bottom:4px}' +
      // O logo da empresa: os mesmos arcos do sistema antigo (ou a logo enviada), 58 px de altura.
      '.topo .logo{flex:none;display:inline-flex;align-items:center;gap:8px}.topo .logo svg{height:58px;width:auto;display:block;overflow:visible}' +
      '.topo .logo .wind{stroke:#fff;fill:none}' +
      '.topo .logo .word{font:italic 700 23px/1 Arial,Helvetica,sans-serif;letter-spacing:-.04em;white-space:nowrap}' +
      '.topo .logo .word .ar{color:#0aa6cd}' +
      '.topo .logo img{height:58px;width:auto;display:block}' +
      // Dados da empresa ao lado do logo, numa linha só (como no documento antigo).
      '.emp{font-size:8.5pt;color:#5f717a;line-height:1.5;min-width:0}' +
      'h1{font-size:15pt;color:#2f4656;margin:12px 0 2px}' +
      'h2{font-size:12pt;color:#2f4656;margin:16px 0 6px}' +
      'h3{font-size:10.5pt;color:#2f4656;margin:12px 0 4px}' +
      '.sub{color:#5f717a;font-size:9.5pt;margin-bottom:12px}' +
      'table{border-collapse:collapse;width:100%;margin-bottom:10px;table-layout:auto}' +
      'td,th{padding:5px 6px;border-bottom:1px solid #d9e3e7;vertical-align:top;text-align:left;overflow-wrap:anywhere}' +
      'tr{page-break-inside:avoid}' +
      'th{color:#2f4656;font-size:9.5pt;border-bottom:2px solid #0aa6cd}' +
      'td.r,th.r{color:#5f717a;width:38mm;font-weight:normal}' +
      '.cli td.r{width:22mm;white-space:nowrap}.cli td.r2{color:#5f717a;width:18mm;white-space:nowrap}.cli td.v2{width:38mm;white-space:nowrap}' +
      'td.n,th.n{text-align:right;white-space:nowrap}' +
      'th.c,td.c{text-align:center}' +
      '.cinza td{color:#8a9aa1}' +
      '.desc{white-space:pre-wrap;border-left:3px solid #0aa6cd;padding:2px 0 2px 10px;margin:8px 0}' +
      '.aviso{border:2px solid #d85a30;color:#993c1d;padding:8px 12px;border-radius:6px;font-weight:bold;margin:10px 0}' +
      '.total{font-size:14pt;font-weight:bold;color:#2f4656;text-align:right;margin:6px 0}' +
      '.chk-grupo td{background:#eef3f5;color:#2f4656;font-weight:bold;font-size:9pt;padding:3px 6px}' +
      '.chk .ok{color:#0f6e56;font-weight:bold}.chk .nok{color:#a32d2d;font-weight:bold}.chk .na{color:#6b7c84}' +
      '.t8{font-size:8.6pt}.t8 td,.t8 th{padding:3px 5px}' +
      // Calendário de 12 meses do PMOC (cabe em retrato: 12 colunas de 8,5 mm).
      '.cal{table-layout:fixed}' +
      '.cal .m{text-align:center;width:8.5mm;padding:3px 0;font-size:7pt;white-space:nowrap}' +
      '.cal .c{text-align:center;width:10mm}' +
      '.cal .gper td{background:#eef6f8;color:#2f4656;font-weight:bold;font-size:8.6pt;padding:3px 6px}' +
      '.fotos{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:6px 0}' +
      '.fotos figure{margin:0;page-break-inside:avoid}' +
      '.fotos img{width:100%;height:auto;max-height:66mm;object-fit:cover;border-radius:4px;border:1px solid #e2e8eb}' +
      '.fotos figcaption{font-size:8.5pt;color:#5f717a;margin-top:2px}' +
      // Assinaturas: 3 colunas (contratante, técnico e responsável técnico), como no PMOC antigo.
      // A linha fica na mesma altura nas três: cada coluna tem o mesmo espaço (64 px) para a
      // assinatura e o nome/registro vão embaixo, sem empurrar a linha.
      '.vistos{width:100%;border:0;margin-top:24px;table-layout:fixed}' +
      '.vistos td{border:0;text-align:center;padding:0 6px;vertical-align:top;width:33.33%}' +
      '.vistoImg{height:64px;display:flex;align-items:flex-end;justify-content:center}' +
      '.vistoImg img{max-height:60px;max-width:92%;display:block}' +
      '.vistos .l{border-top:1px solid #22343c;padding-top:4px;font-size:9pt;line-height:1.3;min-height:32px}' +
      '.vistos small{color:#5f717a;display:block;font-size:7.5pt;margin-top:1px}' +
      '.ass{margin-top:26px;text-align:center;page-break-inside:avoid}' +
      '.assBloco{display:block;page-break-inside:avoid;break-inside:avoid}' +
      '.assBloco table, .assBloco tr{page-break-inside:avoid;break-inside:avoid}' +
      '.ass img{max-height:110px;max-width:75%;display:block;margin:0 auto}' +
      '.ass .linha{border-top:1px solid #22343c;width:300px;max-width:100%;margin:4px auto 0;padding-top:4px;font-size:9.5pt}' +
      '.rod{margin:18px auto 0;font-size:8pt;color:#8a9aa1;text-align:center;max-width:186mm;clear:both}' +
      '.pixBloco{margin-top:14px;border-top:1px dashed #9fb5bd;padding-top:8px;text-align:center;font-size:9pt;color:#2f4656}' +
      '.pixBloco img{width:34mm;height:34mm;display:block;margin:0 auto 4px}' +
      '.pixCopiaTxt{font-size:7pt;color:#5f717a;word-break:break-all;margin-top:4px;text-align:left}' +
      '.duas{display:grid;grid-template-columns:1fr 1fr;gap:14px}' +
      // Recibo: valor numa caixa, linhas finas e o espaçamento do recibo antigo.
      '.recCaixa{display:flex;justify-content:space-between;align-items:center;gap:12px;border:1px solid #d9e3e7;border-radius:6px;background:#f7fafb;padding:10px 14px;margin:8px 0 16px}' +
      '.recCaixa span{font-size:8pt;text-transform:uppercase;letter-spacing:.08em;color:#5f717a}' +
      '.recCaixa b{font-size:20pt;color:#2f4656;white-space:nowrap}' +
      '.recTexto{font-size:11.5pt;line-height:1.7;margin:0 0 12px}' +
      '.recValor{font-size:20pt;font-weight:bold;color:#2f4656;margin:6px 0 14px}' +
      '.recLinhas{margin:14px 0 0}' +
      '.recLinha{display:flex;gap:10px;justify-content:space-between;border-bottom:1px solid #e2e8eb;padding:5px 0;font-size:9.5pt;color:#5f717a}' +
      '.recLinha b{color:#22343c;font-weight:600;text-align:right}' +
      '@page{size:A4;margin:12mm}' +
      '@media print{html,body{background:#fff !important;color:#111 !important}' +
        '.folha{max-width:none;margin:0;padding:0}}';
  }

  // Cabeçalho e rodapé IGUAIS aos do sistema antigo (gas/Documentos.gs, docPaginas_), pedido do
  // Irving: logo colorido em cima (58 px), embaixo os dados da empresa em cinza pequeno
  // ("Razão social · CNPJ · telefone · e-mail" e, na 2ª linha, "endereço · site") e o filete
  // azul de 3 px. O rodapé fica só no fim: "Razão social · site · @instagram" e a data de geração.
  function siteTxt(e) {
    return String(e.site || '').replace(/^https?:\/\//, '').replace(/\/$/, '');
  }
  function logoUrl() {
    try { return new URL('img/logo-ng.png', location.href).href; } catch (x) { return 'img/logo-ng.png'; }
  }
  function topo(e) {
    const l1 = [e.razao_social || e.nome || 'NG Ar Condicionado',
      e.cnpj ? 'CNPJ ' + e.cnpj : '', e.telefone || e.whatsapp || '', e.email || ''].filter(Boolean);
    const l2 = [e.endereco || '', siteTxt(e)].filter(Boolean);
    return '<div class="topo">' +
      '<img class="topoLogo" src="' + esc(e.logo_url || logoUrl()) + '" alt="Logo da empresa">' +
      '<div class="emp">' + esc(l1.join(' · ')) + (l2.length ? '<br>' + esc(l2.join(' · ')) : '') + '</div>' +
    '</div>';
  }

  function rodape(e) {
    const insta = String(e.instagram || '').trim();
    const arroba = insta ? (insta.charAt(0) === '@' ? insta : '@' + insta.replace(/^.*instagram\.com\//i, '').replace(/\/$/, '')) : '';
    const l1 = [e.razao_social || e.nome || 'NG Ar Condicionado', siteTxt(e), arroba].filter(Boolean);
    return '<div class="rod">' + esc(l1.join(' · ')) +
      '<br>Documento gerado em ' + esc(agora()) + '.' + (e.rodape ? '<br>' + esc(e.rodape) : '') + '</div>';
  }

  // Uma ou várias folhas. Cada folha começa nova (page-break) e repete o topo da empresa.
  function documento(paginas, e) {
    const lista = Array.isArray(paginas) ? paginas : [paginas];
    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">' +
      '<title>' + esc(lista[0] && lista[0].titulo || 'Documento') + '</title>' +
      '<style>' + css() + '</style></head><body>' +
      '<div class="marca">' + Marca.html(false, true) + '</div>' +
      lista.map((p, i) =>
        '<div class="folha' + (p.classe ? ' ' + p.classe : '') + (i ? ' quebra' : '') + '">' +
          topo(e) +
          '<h1>' + esc(p.titulo) + '</h1>' +
          (p.subtitulo ? '<div class="sub">' + esc(p.subtitulo) + '</div>' : '') +
          p.corpo +
        '</div>').join('') +
      rodape(e) + '</body></html>';
  }

  // ---------- impressão ----------
  // Espera as imagens (fotos e assinatura vêm do Drive) para não imprimir quadros vazios.
  function esperarImagens(doc) {
    // Serve para o documento novo (Document) e para a caixa montada na tela (Element).
    const todas = doc.images ? Array.from(doc.images) : Array.from(doc.querySelectorAll('img'));
    const pendentes = todas.filter(i => !i.complete);
    if (!pendentes.length) return Promise.resolve();
    return new Promise(ok => {
      let faltam = pendentes.length, terminou = false;
      const fim = () => { if (terminou) return; terminou = true; ok(); };
      const uma = () => { faltam--; if (faltam <= 0) fim(); };
      pendentes.forEach(i => { i.addEventListener('load', uma); i.addEventListener('error', uma); });
      setTimeout(fim, 4000);   // Drive lento não pode travar o botão para sempre
    });
  }

  function janelaNova(html) {
    const j = window.open('', '_blank');
    if (!j) throw new Error('O navegador bloqueou a janela de impressão. Libere os pop-ups e tente de novo.');
    j.document.open();
    j.document.write(html);
    j.document.close();
    setTimeout(() => { try { j.focus(); j.print(); } catch (e) { /* a pessoa imprime pelo menu */ } }, 500);
  }

  function imprimir(html) {
    const velho = document.getElementById('ngDoc');
    if (velho) velho.remove();

    const f = document.createElement('iframe');
    f.id = 'ngDoc';
    f.title = 'Documento para imprimir';
    // Fora da tela e visível (visibility:hidden pode sair em branco na impressão).
    f.style.cssText = 'position:fixed;left:-10000px;top:0;width:210mm;height:297mm;border:0;';
    document.body.appendChild(f);

    const w = f.contentWindow;
    w.document.open();
    w.document.write(html);
    w.document.close();

    esperarImagens(w.document).then(() => {
      try {
        w.focus();
        w.print();
      } catch (e) {
        janelaNova(html);
        return;
      }
      // O Android abre a prévia e devolve o controle na hora; só apaga depois de um tempo.
      try {
        w.addEventListener('afterprint', () => setTimeout(() => f.remove(), 500));
      } catch (e) { /* navegador antigo: o iframe fica escondido, sem atrapalhar */ }
    });
  }

  // ---------- abrir um documento: Compartilhar (PDF) ou Imprimir ----------
  // O botão principal manda o PDF pelo WhatsApp (navigator.share). No computador, que não
  // compartilha arquivo, baixa o PDF. O "Imprimir" continua abrindo a impressão do navegador.
  let html2pdfCarregando = null;

  function carregarHtml2pdf() {
    if (window.html2pdf) return Promise.resolve(window.html2pdf);
    if (html2pdfCarregando) return html2pdfCarregando;
    html2pdfCarregando = new Promise((ok, erro) => {
      const s = document.createElement('script');
      // Versão fixa (a mesma em qualquer celular); só é baixada quando alguém compartilha.
      s.src = 'https://cdn.jsdelivr.net/npm/html2pdf.js@0.10.2/dist/html2pdf.bundle.min.js';
      s.onload = () => ok(window.html2pdf);
      s.onerror = () => {
        html2pdfCarregando = null;
        erro(new Error('Não deu para carregar o gerador de PDF. Confira a internet e tente de novo.'));
      };
      document.head.appendChild(s);
    });
    return html2pdfCarregando;
  }

  function dataArquivo() {
    const d = new Date();
    return String(d.getDate()).padStart(2, '0') + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' + d.getFullYear();
  }

  // "João da Silva" → "Joao-da-Silva" (para o nome do arquivo).
  function nomeCliente(txt) {
    return String(txt || '')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  function nomeArquivo(prefixo, cliente) {
    const c = nomeCliente(cliente);
    return prefixo + (c ? '-' + c : '') + '-' + dataArquivo() + '.pdf';
  }

  // Transforma o documento (HTML completo) em PDF, no próprio navegador.
  async function gerarPdf(html) {
    const h2p = await carregarHtml2pdf();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const estilo = doc.querySelector('style');
    const box = document.createElement('div');
    box.className = 'ngPdfGerando';
    box.innerHTML = (estilo ? estilo.outerHTML : '') + doc.body.innerHTML;
    document.body.appendChild(box);
    try {
      await esperarImagens(box);
      return await h2p().set({
        margin: 0,
        image: { type: 'jpeg', quality: 0.95 },
        html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff', scrollY: 0 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
        pagebreak: { mode: ['css', 'legacy'], avoid: ['.assBloco', '.ass', '.vistos', '.pixBloco', 'tr'] }
      }).from(box).outputPdf('blob');
    } finally {
      box.remove();
    }
  }

  function baixarBlob(blob, nome) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nome;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(a.href); } catch (e) { /* já revogado */ } }, 4000);
  }

  // Devolve 'compartilhou', 'baixou' ou 'cancelou'. Chamado direto no clique (sem espera
  // antes do navigator.share), para o celular entender que foi a pessoa quem pediu.
  async function enviarArquivo(blob, nome, titulo) {
    const arquivo = new File([blob], nome, { type: 'application/pdf' });
    if (navigator.canShare && navigator.canShare({ files: [arquivo] }) && navigator.share) {
      try {
        await navigator.share({ files: [arquivo], title: titulo || 'Documento NG' });
        return 'compartilhou';
      } catch (e) {
        if (e && e.name === 'AbortError') return 'cancelou';
        // Se o compartilhamento falhar, cai para o download (não perde o documento).
      }
    }
    baixarBlob(blob, nome);
    return 'baixou';
  }

  // Janela que abre em todo documento: Compartilhar (principal) e Imprimir (menor).
  // O PDF começa a ser montado assim que a janela abre; quando fica pronto o botão libera.
  // Assim o "Compartilhar" chama o celular na hora do toque (o navegador exige isso).
  function abrirDocumento(html, nome, titulo) {
    const j = App.janela(
      '<h2>' + esc(titulo || 'Documento') + '</h2>' +
      '<p class="dica">Mande o PDF para o cliente ou imprima uma via.</p>' +
      '<div class="msg info" id="dMsg" role="status">Preparando o PDF…</div>' +
      '<button type="button" class="bt pri" id="dCompartilhar" disabled>' + Icone.svg('enviar') + ' Preparando o PDF…</button>' +
      '<button type="button" class="bt sec2" id="dImprimir">' + Icone.svg('documento') + ' Imprimir</button>'
    );
    const m = j.el.querySelector('#dMsg');
    const b = j.el.querySelector('#dCompartilhar');
    let pdf = null;

    gerarPdf(html).then(blob => {
      pdf = blob;
      if (!document.contains(b)) return;   // a pessoa já fechou ou foi imprimir
      b.disabled = false;
      b.innerHTML = Icone.svg('enviar') + ' Compartilhar';
      m.className = 'msg hide';
      m.textContent = '';
    }).catch(e => {
      if (!document.contains(b)) return;
      b.disabled = true;
      b.innerHTML = Icone.svg('enviar') + ' Compartilhar';
      m.className = 'msg err';
      m.textContent = (e.message || 'Não deu para montar o PDF.') + ' Use o Imprimir.';
    });

    j.el.querySelector('#dImprimir').addEventListener('click', () => { j.fechar(); imprimir(html); });
    b.addEventListener('click', async () => {
      if (!pdf) return;
      b.disabled = true;
      try {
        const r = await enviarArquivo(pdf, nome, titulo);
        if (r === 'compartilhou') {
          m.className = 'msg ok';
          m.textContent = 'PDF compartilhado.';
        } else if (r === 'baixou') {
          m.className = 'msg ok';
          m.textContent = 'O PDF foi baixado. Abra os Downloads para enviar.';
        } else {
          m.className = 'msg hide';
          m.textContent = '';
        }
      } catch (e) {
        m.className = 'msg err';
        m.textContent = e.message || 'Não deu para compartilhar o PDF. Tente imprimir.';
      } finally {
        b.disabled = false;
      }
    });
  }

  function linha(rotulo, valor) {
    return '<tr><td class="r">' + esc(rotulo) + '</td><td>' + (valor ? esc(valor) : '—') + '</td></tr>';
  }

  // CPF/CNPJ com pontos (vem só com números do banco, sql/23).
  function docClienteTxt(c) {
    const n = String((c && c.documento) || '').replace(/\D/g, '');
    if (n.length === 11) return { rot: 'CPF', txt: n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') };
    if (n.length === 14) return { rot: 'CNPJ', txt: n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5') };
    return null;
  }

  function tabelaCliente(c, s, dataTxt, tecnico) {
    const doc = docClienteTxt(c);
    return '<h2>Cliente</h2><table>' +
      linha('Cliente', c.nome || 'Cliente') +
      (doc ? linha(doc.rot, doc.txt) : '') +
      linha('Endereço', c.endereco) +
      linha('Telefone', c.telefone) +
      linha('Data', dataTxt) +
      linha('Técnico', tecnico) +
      linha('Serviço', s.descricao) +
    '</table>';
  }

  // Assinaturas do relatório: contratante, técnico e responsável técnico (as três do PMOC).
  function vistosHTML(c, tecnico, e, assinatura) {
    const rt = e.responsavel_tecnico || '';
    const reg = e.registro_rt ? ' · ' + e.registro_rt : '';
    const col = (nome, papel, img) =>
      '<td><div class="vistoImg">' +
        (img ? '<img src="' + esc(urlImagem(img)) + '" alt="Assinatura do contratante">' : '') +
      '</div><div class="l">' + esc(nome || ' ') + '<small>' + esc(papel) + '</small></div></td>';
    return '<table class="vistos"><tr>' +
      col(c.nome, 'CONTRATANTE / RESPONSÁVEL NO LOCAL', assinatura) +
      col(tecnico, 'TÉCNICO · NG AR CONDICIONADO') +
      col(rt, 'RESPONSÁVEL TÉCNICO' + reg) +
    '</tr></table>';
  }

  // ---------- relatório da visita ----------
  function resultadoHTML(it) {
    const r = String(it.resposta || '');
    if (it.tipo_resposta === 'numero') {
      return it.numero === null || it.numero === undefined || it.numero === ''
        ? '—' : esc(String(it.numero).replace('.', ',')) + (it.unidade ? ' ' + esc(it.unidade) : '');
    }
    if (it.tipo_resposta === 'texto') return esc(it.texto || '—');
    if (it.tipo_resposta === 'foto') return it.foto_url ? 'Foto' : '—';
    if (r === 'ok') return '<span class="ok">OK</span>';
    if (r === 'nok') return '<span class="nok">Não OK</span>';
    if (r === 'na') return '<span class="na">N.A.</span>';
    return '—';
  }

  // A observação é o texto livre do item (quando existir). No item de resposta "texto",
  // o próprio texto já aparece como resultado, então não repetimos na observação.
  function observacaoHTML(it) {
    if (it.tipo_resposta === 'texto') return '';
    return esc(it.texto || '');
  }

  // Agrupa os itens pela periodicidade, na mesma ordem do PMOC antigo.
  function gruposPorPeriodicidade(itens) {
    const mapa = {};
    (itens || []).forEach(it => {
      const p = String(it.periodicidade || '').trim() || 'Serviços realizados';
      (mapa[p] = mapa[p] || []).push(it);
    });
    return Object.keys(mapa)
      .sort((a, b) => {
        const ia = ORDEM_PER.indexOf(a), ib = ORDEM_PER.indexOf(b);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      })
      .map(p => ({ periodo: p, itens: mapa[p] }));
  }

  function tabelaItens(itens) {
    return '<table class="chk t8"><tr><th>Atividade</th><th class="c" style="width:24mm">Resultado</th>' +
        '<th style="width:32%">Observação</th></tr>' +
      itens.map(it => '<tr><td>' + esc(it.item) + '</td>' +
        '<td class="c">' + resultadoHTML(it) + '</td>' +
        '<td>' + observacaoHTML(it) + '</td></tr>').join('') +
    '</table>';
  }

  function tituloPeriodo(p) {
    if (p === 'Serviços realizados') return p;
    return 'Execução dos serviços ' + (PER_PLURAL[p] || p.toLowerCase());
  }

  function aparelhoTabela(a) {
    const cap = [a.btus ? a.btus + ' BTUs' : '', a.modelo || ''].filter(Boolean).join(' · ');
    return '<h2>Equipamento</h2><table><tr>' +
      '<th>Equipamento</th><th>Marca</th><th>Capacidade / modelo</th><th>Localização</th></tr><tr>' +
      '<td>' + esc(a.tipo || '') + '<br><small style="color:#5f717a">' + esc(a.codigo || '') + '</small></td>' +
      '<td>' + esc(a.marca || '') + '</td>' +
      '<td>' + esc(cap || '') + '</td>' +
      '<td>' + esc(a.local || '') + '</td>' +
    '</tr></table>';
  }

  function folhaAparelho(a, n, total, c, s, d, e, assinatura, tituloRel) {
    const itens = a.itens || [];
    const nok = itens.filter(it => it.resposta === 'nok');
    const grupos = gruposPorPeriodicidade(itens);
    const obs = itens.filter(it => String(it.texto || '').trim())
      .map(it => it.item + ': ' + String(it.texto).trim());
    const dataTxt = dataBR(s.data) || dataBR(s.criado_em);
    const titulo = [a.tipo || 'Equipamento', a.local].filter(Boolean).join(' · ');
    const corpo =
      tabelaCliente(c, s, dataTxt, d.tecnico) +
      aparelhoTabela(a) +
      (itens.length
        ? '<table><tr><td class="r">Execução</td><td>' + esc(dataTxt) + ' · técnico ' + esc(d.tecnico || '—') +
            ' · ' + itens.length + ' itens verificados · ' +
            (nok.length
              ? '<b style="color:#c0392b">' + nok.length + ' item(ns) com problema</b>'
              : '<b style="color:#1d7a4b">tudo em ordem</b>') + '</td></tr></table>' +
          grupos.map(g => '<h3>' + esc(tituloPeriodo(g.periodo)) + '</h3>' + tabelaItens(g.itens)).join('') +
          '<p class="sub" style="margin:2px 0">OK = em ordem · Não OK = com problema · N.A. = não se aplica · números = medição.</p>'
        : '<p class="sub">Checklist não encontrado para este tipo de aparelho.</p>') +
      '<p style="margin:8px 0 2px"><b>Gera orçamento?</b> &nbsp; (' + (nok.length ? 'X' : '&nbsp;&nbsp;') +
        ') Sim &nbsp; ( &nbsp; ) Não</p>' +
      '<p style="margin:4px 0"><b>Obs.:</b> ' + (obs.length ? esc(obs.join('; '))
        : '<span style="color:#9fb5bd">______________________________________________________________________</span>') + '</p>' +
      vistosHTML(c, d.tecnico, e, assinatura);
    return {
      classe: 'aparelho' + (itens.length > 20 ? ' denso' : ''),
      titulo: tituloRel || 'Relatório de manutenção',
      subtitulo: titulo + ' · equipamento ' + n + ' de ' + total,
      corpo: corpo
    };
  }

  function htmlRelatorio(d, e) {
    const s = d.servico || {};
    const c = d.cliente || {};
    const aps = d.aparelhos || [];
    const docs = d.documentos || [];
    // Plano PMOC: o título sai como no relatório antigo ("Relatório de manutenção PMOC").
    const ehPmoc = String(c.plano || '').toUpperCase().indexOf('PMOC') >= 0;
    const tituloRel = ehPmoc ? 'Relatório de manutenção PMOC' : 'Relatório de manutenção';
    // A foto de início ("Antes do serviço") aparece primeiro, como o Irving pediu.
    const fotos = docs.filter(x => x.tipo === 'foto' && x.url)
      .sort((a, b) => (ehAntes(b) ? 1 : 0) - (ehAntes(a) ? 1 : 0));
    const assinatura = s.assinatura_url || ((docs.find(x => x.tipo === 'assinatura') || {}).url || '');
    const dataTxt = dataBR(s.data) || dataBR(s.criado_em);

    const resumo = aps.length
      ? '<h2>Equipamentos desta visita</h2><table><tr><th>Equipamento</th><th>Localização</th>' +
          '<th class="c">Itens</th><th>Situação</th></tr>' +
        aps.map(a => {
          const itens = a.itens || [];
          const n = itens.filter(it => it.resposta === 'nok').length;
          return '<tr><td>' + esc((a.tipo || '') + ' · ' + (a.codigo || '')) + '</td>' +
            '<td>' + esc(a.local || '') + '</td><td class="c">' + itens.length + '</td>' +
            '<td style="color:' + (n ? '#c0392b' : '#1d7a4b') + ';font-weight:bold">' +
              (n ? n + ' com problema' : (itens.length ? 'Em ordem' : 'Sem checklist')) + '</td></tr>';
        }).join('') +
      '</table>'
      : '<p class="sub">Serviço sem aparelho cadastrado.</p>';

    const capa = {
      titulo: tituloRel,
      subtitulo: (c.nome || 'Cliente') + ' · ' + agora(),
      corpo:
        tabelaCliente(c, s, dataTxt, d.tecnico) +
        resumo +
        (fotos.length
          ? '<h2>Fotos</h2><div class="fotos">' + fotos.map((f, i) =>
              '<figure><img src="' + esc(urlImagem(f.url)) + '" alt="Foto ' + (i + 1) + '">' +
              '<figcaption>' + esc(ehAntes(f) ? 'Antes do serviço' : (f.nome || ('Foto ' + (i + 1)))) +
              '</figcaption></figure>').join('') + '</div>'
          : '') +
        '<div class="desc">O laudo de cada equipamento, com os serviços feitos por periodicidade, ' +
          'as observações e as assinaturas, está nas folhas a seguir.</div>' +
        vistosHTML(c, d.tecnico, e, assinatura)
    };

    const folhas = aps.map((a, i) => folhaAparelho(a, i + 1, aps.length, c, s, d, e, '', tituloRel));
    return documento([capa].concat(folhas), e);
  }

  // A foto de início é guardada com o nome "antes.jpg" (campo que documentos já tem).
  function ehAntes(d) { return /^antes\b/i.test(String((d && d.nome) || '')); }

  // ---------- orçamento ----------
  function itensComQuantidade(lista) {
    return (lista || []).filter(i => i && i.tipo !== 'total' && i.tipo !== 'obs').map(i => {
      const qtd = Number(i.quantidade || i.qtd || 1) || 1;
      const valor = Number(i.valor || 0) || 0;
      return {
        desc: String(i.descricao || 'Item'),
        qtd: qtd,
        unidade: String(i.unidade || '').trim(),
        tipo: i.tipo === 'material' ? 'Material' : 'Serviço',
        valor: valor,
        total: qtd * valor
      };
    });
  }

  function htmlOrcamento(d, e) {
    const s = d.servico || {};
    const c = d.cliente || {};
    const t = tratamento(c);
    const itens = itensComQuantidade(s.itens);
    // Orçamento "só no total": os itens saem sem valor e o preço aparece uma vez embaixo.
    const soTotal = (s.itens || []).find(i => i && i.tipo === 'total');
    const total = itens.reduce((soma, i) => soma + i.total, 0) + (soTotal ? Number(soTotal.valor) || 0 : 0);
    const dias = Number(e.validade_orcamento) > 0 ? Number(e.validade_orcamento) : 7;
    const base = s.data || String(s.criado_em || '').slice(0, 10) || hojeISO();
    const ate = somarDias(base, dias);
    const responsavel = e.responsavel_tecnico || e.nome || 'NG Ar Condicionado';

    const corpo =
      '<p>' + esc(t.prezado) + ' ' + esc(quemRecebe(c, t)) + ', segue o orçamento solicitado.</p>' +
      // Cliente em duas linhas: nome e CPF/CNPJ lado a lado, endereço e telefone lado a lado.
      '<h2>Cliente</h2><table class="cli">' +
        '<tr><td class="r">Cliente</td><td>' + esc(c.nome || 'Cliente') + '</td>' +
          '<td class="r2">' + esc(docClienteTxt(c) ? docClienteTxt(c).rot : (c.pessoa === 'juridica' ? 'CNPJ' : 'CPF')) + '</td>' +
          '<td class="v2">' + (docClienteTxt(c) ? esc(docClienteTxt(c).txt) : '—') + '</td></tr>' +
        '<tr><td class="r">Endereço</td><td>' + (c.endereco ? esc(c.endereco) : '—') + '</td>' +
          '<td class="r2">Telefone</td><td class="v2">' + (c.telefone ? esc(c.telefone) : '—') + '</td></tr>' +
      '</table>' +
      '<div class="aviso">Este orçamento é válido até ' + esc(dataBR(ate)) + ' (' + dias + ' dias). ' +
        'Depois dessa data, os valores e a disponibilidade de agenda podem mudar.</div>' +
      '<table><tr><th>Serviço</th><th class="n">Qtd.</th>' + (soTotal ? '' : '<th class="n">Valor unit.</th><th class="n">Total</th>') + '</tr>' +
        (itens.length
          ? itens.map(i => '<tr><td><b>' + esc(i.desc) + '</b>' +
              // Material leva a etiqueta na mesma linha; serviço não precisa (a coluna já diz).
              (i.tipo === 'Material' ? ' <span style="color:#5f717a;font-size:8.5pt;font-weight:normal">· material</span>' : '') + '</td>' +
              '<td class="n">' + esc(String(i.qtd).replace('.', ',')) + (i.unidade ? ' ' + esc(i.unidade) : '') + '</td>' +
              (soTotal ? '' : '<td class="n">' + esc(App.dinheiro(i.valor)) + '</td>' +
              '<td class="n">' + esc(App.dinheiro(i.total)) + '</td>') + '</tr>').join('')
          : '<tr><td colspan="' + (soTotal ? 2 : 4) + '">Nenhum item no orçamento.</td></tr>') +
      '</table>' +
      '<div class="total">Total: ' + esc(App.dinheiro(total)) + '</div>' +
      (s.descricao ? '<div class="desc">' + esc(s.descricao) + '</div>' : '') +
      ((s.itens || []).find(i => i && i.tipo === 'obs')
        ? '<h2>Observação</h2><div class="desc">' + esc((s.itens || []).find(i => i && i.tipo === 'obs').descricao) + '</div>' : '') +
      (e.condicoes ? '<h2>Condições</h2><div class="desc">' + esc(e.condicoes) + '</div>' : '') +
      '<p class="sub" style="margin-top:14px">Responsável: ' + esc(responsavel) +
        (e.telefone ? ' · ' + esc(e.telefone) : '') + '</p>' +
      Pix.blocoHTML(total, e);

    return documento({
      titulo: 'Orçamento',
      subtitulo: (c.nome || 'Cliente') + ' · emitido em ' + agora(),
      corpo: corpo
    }, e);
  }

  // ---------- recibo ----------
  // Um corpo só para o recibo do serviço e o do lançamento do Financeiro.
  // Recibo no formato do sistema antigo (gas/Documentos.gs, reciboGerar_): valor grande à
  // esquerda, o parágrafo "Recebemos de…", a data, "Para clareza…" e uma linha de assinatura.
  function corpoRecibo(o) {
    const cidade = String(o.cidade || 'Uberlândia').trim();
    const data = parseData(o.data);
    const referente = String(o.referente || '').trim().replace(/[.;,]+$/, '');
    const empresa = (o.empresa && (o.empresa.razao_social || o.empresa.nome)) || 'NG Ar Condicionado';
    return '<div class="recValor">' + esc(App.dinheiro(o.valor)) + '</div>' +
      '<p class="recTexto">' + (o.nome
        ? 'Recebemos ' + deQuem(o.tratamento) + '<b>' + esc(o.nome) + '</b>' +
            (o.doc ? ', ' + esc(o.doc.rot) + ' nº ' + esc(o.doc.txt) + ',' : '') + ' a importância de '
        : 'Recebemos a importância de ') +
        '<b>' + esc(App.dinheiro(o.valor)) + '</b> (' + esc(extenso(o.valor)) + ')' +
        (referente ? ', referente a ' + esc(referente) : '') +
        (o.forma ? ', pago em ' + esc(o.forma) : '') + '.</p>' +
      '<p class="recTexto">Data do pagamento: <b>' + esc(dataBR(data)) + '</b>.</p>' +
      '<p class="recTexto">Para clareza, firmamos o presente recibo.</p>' +
      '<p class="recTexto">' + esc(cidade) + ', ' + esc(dataExtenso(data) || dataBR(hojeISO())) + '.</p>' +
      (o.pix ? Pix.blocoHTML(o.valor, o.empresa) : '') +
      '<div class="ass"><div style="height:46px"></div>' +
        '<div class="linha">' + esc(o.recebedor && o.recebedor !== empresa ? o.recebedor + ' · ' + empresa : empresa) + '<br>' +
          '<span style="color:#5f717a">Recebido por</span></div>' +
      '</div>';
  }

  // "do Sr. " / "da Sra. " / "de " (como no recibo antigo).
  function deQuem(t) {
    const pre = String((t && t.pre) || '').trim();
    if (/^sra/i.test(pre)) return 'da ' + esc(pre) + ' ';
    if (/^sr/i.test(pre)) return 'do ' + esc(pre) + ' ';
    return 'de ';
  }

  function parseData(v) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(v || ''));
    return m ? m[1] + '-' + m[2] + '-' + m[3] : hojeISO();
  }

  function htmlRecibo(d, e, o) {
    const s = d.servico || {};
    const c = d.cliente || {};
    const t = tratamento(c);
    const itens = itensComQuantidade(s.itens);
    const soTotal = (s.itens || []).find(i => i && i.tipo === 'total');
    const total = itens.reduce((soma, i) => soma + i.total, 0) + (soTotal ? Number(soTotal.valor) || 0 : 0);
    const desc = s.descricao || itens.map(i => i.desc).filter(Boolean).join('; ') || 'serviço prestado';
    const forma = String((o && o.forma) || '').trim();
    const u = App.ctx() && App.ctx().usuario;
    const recebedor = (u && u.nome) || e.nome || 'NG Ar Condicionado';

    const corpo = corpoRecibo({
      nome: c.nome || '',
      doc: docClienteTxt(c),
      tratamento: t,
      valor: total,
      referente: desc,
      forma: forma,
      data: s.data || hojeISO(),
      cidade: e.cidade,
      pix: !!(o && o.pix),
      recebedor: recebedor,
      empresa: e
    });

    return documento({
      titulo: 'Recibo',
      subtitulo: (c.nome || 'Cliente') + ' · emitido em ' + agora(),
      corpo: corpo
    }, e);
  }

  // ---------- recibo de um lançamento do financeiro ----------
  // Quando a entrada foi lançada direto no Financeiro (sem serviço), este recibo usa a
  // descrição, o valor, a data e a forma de pagamento do próprio lançamento.
  function htmlReciboLancamento(d, e, o) {
    const valor = Number(d.valor) || 0;
    const desc = String(d.descricao || 'serviço').trim();
    const forma = String(d.forma_pagamento || '').trim();
    const u = App.ctx() && App.ctx().usuario;
    const recebedor = (u && u.nome) || e.nome || 'NG Ar Condicionado';

    const corpo = corpoRecibo({
      nome: '',
      tratamento: tratamento(null),
      valor: valor,
      referente: desc,
      forma: forma,
      data: d.dia || hojeISO(),
      cidade: e.cidade,
      // Recibo de lançamento ainda em aberto: leva o PIX para receber.
      pix: o && o.pix !== undefined ? !!o.pix : d.pago === false,
      recebedor: recebedor,
      empresa: e
    });

    return documento({ titulo: 'Recibo', subtitulo: 'Emitido em ' + agora(), corpo: corpo }, e);
  }

  async function reciboLancamento(d) {
    if (!d) throw new Error('Lançamento não informado.');
    const e = await App.ocupado(empresa(), 'Montando o documento…');
    abrirDocumento(htmlReciboLancamento(d, e, { pix: d.pago === false }), nomeArquivo('Recibo', ''), 'Recibo');
  }

  // ---------- relatório do contador ----------
  function tabelaCategorias(titulo, lista) {
    const total = (lista || []).reduce((s, x) => s + Number(x[1] || 0), 0);
    if (!lista || !lista.length) {
      return '<h2>' + esc(titulo) + '</h2><p class="sub">Nada no período.</p>';
    }
    return '<h2>' + esc(titulo) + '</h2>' +
      '<table><tr><th>Categoria</th><th class="n">Valor</th></tr>' +
        lista.map(x => '<tr><td>' + esc(x[0] || 'Sem categoria') + '</td>' +
          '<td class="n">' + esc(App.dinheiro(x[1])) + '</td></tr>').join('') +
        '<tr><th>Total</th><th class="n">' + esc(App.dinheiro(total)) + '</th></tr>' +
      '</table>';
  }

  function htmlRelatorioContador(rel, e) {
    const r = rel || {};
    const linhas = r.linhas || [];
    const catEnt = r.catEnt || [];
    const catSai = r.catSai || [];
    const formas = r.formas || [];

    const resumo = '<table style="font-size:11pt">' +
      '<tr><td class="r">Entradas recebidas</td><td class="n" style="color:#1d7a4b"><b>' +
        esc(App.dinheiro(r.entradas)) + '</b></td></tr>' +
      '<tr><td class="r">Saídas pagas</td><td class="n" style="color:#c0392b"><b>' +
        esc(App.dinheiro(r.saidas)) + '</b></td></tr>' +
      '<tr><td class="r">Resultado do período</td><td class="n"><b>' +
        esc(App.dinheiro(r.resultado)) + '</b></td></tr>' +
      '<tr><td class="r">Ainda a receber</td><td class="n">' + esc(App.dinheiro(r.aReceber)) + '</td></tr>' +
      '<tr><td class="r">Ainda a pagar</td><td class="n">' + esc(App.dinheiro(r.aPagar)) + '</td></tr>' +
    '</table>';

    const meses = (r.meses && r.meses.length)
      ? '<h2>Mês a mês</h2><table><tr><th>Mês</th><th class="n">Entradas</th>' +
          '<th class="n">Saídas</th><th class="n">Resultado</th></tr>' +
        r.meses.map(m => '<tr><td>' + esc(m.nome) + '</td><td class="n">' +
          esc(App.dinheiro(m.entradas)) + '</td><td class="n">' + esc(App.dinheiro(m.saidas)) +
          '</td><td class="n">' + esc(App.dinheiro(m.resultado)) + '</td></tr>').join('') +
        '</table>'
      : '';

    const lista = '<h2>Lançamentos</h2>' +
      (linhas.length
        ? '<table class="t8"><tr><th>Data</th><th>Descrição</th><th>Categoria</th>' +
            '<th>Forma</th><th class="n">Valor</th><th>Situação</th></tr>' +
          linhas.map(l => {
            const ent = l.tipo === 'entrada';
            const situacao = l.pago
              ? (ent ? 'Recebido' : 'Pago')
              : (ent ? 'A receber' : 'A pagar');
            return '<tr><td style="white-space:nowrap">' + esc(dataBR(l.dia)) + '</td>' +
              '<td>' + esc(l.descricao || '—') + '</td>' +
              '<td>' + esc(l.categoria || 'Sem categoria') + '</td>' +
              '<td>' + esc(l.forma_pagamento || '—') + '</td>' +
              '<td class="n" style="color:' + (ent ? '#1d7a4b' : '#c0392b') + '">' +
                (ent ? '+' : '−') + esc(App.dinheiro(l.valor)) + '</td>' +
              '<td>' + esc(situacao) + '</td></tr>';
          }).join('') +
          '</table>'
        : '<p class="sub">Nenhum lançamento no período.</p>');

    const corpo =
      '<h2>Resumo</h2>' + resumo + meses +
      '<div class="duas">' +
        '<div>' + tabelaCategorias('Entradas por categoria', catEnt) + '</div>' +
        '<div>' + tabelaCategorias('Saídas por categoria', catSai) + '</div>' +
      '</div>' +
      tabelaCategorias('Entradas por forma de pagamento', formas) +
      lista +
      '<p class="sub">Valores em reais. Os totais contam só o que foi recebido ou pago; ' +
        'os lançamentos em aberto aparecem na lista e nos campos "Ainda a receber" e "Ainda a pagar".</p>';

    return documento({
      titulo: 'Relatório para o contador',
      subtitulo: (r.titulo || '') + ' · ' + (e.nome || 'NG Ar Condicionado'),
      corpo: corpo
    }, e);
  }

  async function relatorioContador(rel) {
    const e = await App.ocupado(empresa(), 'Montando o relatório…');
    abrirDocumento(htmlRelatorioContador(rel, e), nomeArquivo('Relatorio-contador', ''), 'Relatório para o contador');
  }

  // ---------- CONTRATO (o plano do cliente) ----------
  // As cláusulas vêm de Configurações > Textos, filtradas pelo "Vale para" (Todos, Serviço
  // único, Contínuo, PMOC), como no sistema antigo (gas/Clausulas.gs). Os campos {CLIENTE},
  // {VALOR}, {INICIO}… são trocados pelos dados do contrato. {SERVICOS} vira a lista dos
  // aparelhos do plano. É um modelo: peça a um advogado para revisar antes de usar.
  function mesTexto(ref) {
    const m = /^(\d{4})-(\d{2})/.exec(String(ref || ''));
    return m ? MESES[Number(m[2]) - 1] + ' de ' + m[1] : '';
  }

  function dozeMeses(inicio) {
    const m = /^(\d{4})-(\d{2})/.exec(String(inicio || ''));
    const hoje = new Date();
    const ano = m ? Number(m[1]) : hoje.getFullYear();
    const mes = m ? Number(m[2]) : hoje.getMonth() + 1;
    const lista = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(Date.UTC(ano, mes - 1 + i, 1));
      const a = d.getUTCFullYear(), mm = d.getUTCMonth() + 1;
      lista.push({ k: i, ano: a, mes: mm, txt: MESES[mm - 1].slice(0, 3) + '/' + String(a).slice(2) });
    }
    return lista;
  }

  const PER_MESES = { Mensal: 1, Bimestral: 2, Trimestral: 3, Semestral: 6, Anual: 12 };
  function venceNoMes(periodicidade, k) {
    const n = PER_MESES[periodicidade] || 1;
    return k >= 0 && k % n === 0;
  }

  // Quais cláusulas valem para este contrato (mesma regra do sistema antigo).
  function clausulasDoPlano(clausulas, plano) {
    const unico = (plano || 'nenhum') === 'nenhum';
    const pmoc = String(plano || '').toUpperCase() === 'PMOC';
    return (clausulas || [])
      .filter(c => c.ativo !== false)
      .filter(c => {
        const v = App.normaliza(c.vale_para || 'Todos');
        return v === '' || v === 'todos'
          || (v.indexOf('unico') >= 0 && unico)
          || (v.indexOf('continuo') >= 0 && !unico)
          || (v === 'pmoc' && pmoc);
      })
      .sort((a, b) => (Number(a.ordem) - Number(b.ordem)) || (Number(a.id) - Number(b.id)));
  }

  function descricaoServicos(plano, incluidos) {
    const nomes = (incluidos || [])
      .map(a => [a.codigo, a.tipo, a.local].filter(Boolean).join(' · '))
      .join('; ');
    if (plano === 'PMOC') {
      return 'Manutenção preventiva mensal, com o Plano de Manutenção, Operação e Controle (PMOC), ' +
        'dos equipamentos: ' + (nomes || 'a definir');
    }
    if (plano === 'mensal') {
      return 'Manutenção preventiva mensal dos equipamentos: ' + (nomes || 'a definir');
    }
    return 'Serviços de climatização.';
  }

  function htmlContrato(c, aps, clausulas, e) {
    const plano = c.plano || 'nenhum';
    const incluidos = (aps || []).filter(a => (c.aparelhos_plano || []).indexOf(a.id) >= 0);
    const valor = Number(c.valor_plano) || 0;
    const cidade = e.cidade || 'Uberlândia';
    const vazio = '<span style="color:#9fb5bd">__________</span>';
    const campos = {
      CLIENTE: esc(c.nome || ''),
      VALOR: '<b>' + esc(App.dinheiro(valor)) + '</b>',
      VALOR_EXTENSO: esc(extenso(valor)),
      PERIODO: esc(plano === 'PMOC' ? 'mensal' : (plano === 'mensal' ? 'mensal' : '')),
      DIA_VENCIMENTO: esc(c.dia_vencimento || '___'),
      FORMA: '',
      INICIO: esc(c.contrato_inicio ? dataBR(c.contrato_inicio) : '___/___/____'),
      FIM: c.contrato_fim ? esc(dataBR(c.contrato_fim)) : 'prazo indeterminado',
      ATE: c.contrato_fim ? 'até ' + esc(dataBR(c.contrato_fim)) : 'por prazo indeterminado',
      AVISO_DIAS: '30',
      FORO: esc(cidade) + '/MG',
      GARANTIA: '90 (noventa) dias',
      RESPONSAVEL_TECNICO: e.responsavel_tecnico ? esc(e.responsavel_tecnico) : vazio,
      REGISTRO_RT: e.registro_rt ? esc(e.registro_rt) : 'registro ' + vazio,
      ART: c.art_trt ? esc(c.art_trt) : vazio,
      ORCAMENTO: ''
    };
    const servicos = '<div class="desc">' + esc(descricaoServicos(plano, incluidos)) + '</div>';
    let n = 0;
    const corpoClausulas = clausulasDoPlano(clausulas, plano).map(cl => {
      let txt = esc(cl.texto || '');
      let depois = '';
      if (txt.indexOf('{SERVICOS}') >= 0) {
        txt = txt.replace('{SERVICOS}', '');
        depois = servicos;
      }
      txt = txt.replace(/\{([A-Z_]+)\}/g, (m, k) => campos[k] !== undefined ? campos[k] : m);
      return '<h2>Cláusula ' + (++n) + 'ª · ' + esc(cl.titulo) + '</h2>' +
        '<p style="text-align:justify;margin:0 0 6px">' + txt + '</p>' + depois;
    }).join('');

    const contratada = '<b>' + esc(e.nome || 'NG Ar Condicionado') + '</b>, inscrita no CNPJ nº ' +
      esc(e.cnpj || '________________') + ', com sede em ' + esc(e.endereco || '________________') +
      ', doravante denominada <b>CONTRATADA</b>';
    const docN = String(c.documento || '').replace(/\D/g, '');
    const docTxt = docN.length === 11 ? docN.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
      : docN.length === 14 ? docN.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5') : '';
    const contratante = '<b>' + esc(c.nome || 'Cliente') + '</b>, inscrita no ' +
      (docN.length === 14 ? 'CNPJ' : docN.length === 11 ? 'CPF' : 'CPF/CNPJ') + ' nº ' +
      esc(docTxt || '________________') + ', com endereço em ' + esc(c.endereco || '________________') +
      ', doravante denominada <b>CONTRATANTE</b>';

    const assinaturas = '<table style="margin-top:36px;border:0"><tr>' +
      '<td style="border:0;width:50%;text-align:center;padding:30px 8px 0;vertical-align:bottom">' +
        '<div style="border-top:1px solid #22343c;margin:0 16px;padding-top:4px">' + esc(e.nome || 'NG Ar Condicionado') + '<br><small>CONTRATADA</small></div></td>' +
      '<td style="border:0;width:50%;text-align:center;padding:30px 8px 0;vertical-align:bottom">' +
        '<div style="border-top:1px solid #22343c;margin:0 16px;padding-top:4px">' + esc(c.nome || 'Cliente') + '<br><small>CONTRATANTE</small></div></td>' +
    '</tr><tr>' +
      '<td style="border:0;text-align:center;padding:40px 8px 0;vertical-align:bottom">' +
        '<div style="border-top:1px solid #22343c;margin:0 16px;padding-top:4px">Testemunha 1<br><small>Nome e CPF</small></div></td>' +
      '<td style="border:0;text-align:center;padding:40px 8px 0;vertical-align:bottom">' +
        '<div style="border-top:1px solid #22343c;margin:0 16px;padding-top:4px">Testemunha 2<br><small>Nome e CPF</small></div></td>' +
    '</tr></table>';

    const corpo =
      '<p style="text-align:justify">Pelo presente instrumento particular, de um lado ' + contratada +
        ', e de outro ' + contratante + ', têm entre si justo e contratado o seguinte:</p>' +
      corpoClausulas +
      (c.contrato_obs ? '<h2>Observações</h2><div class="desc">' + esc(c.contrato_obs) + '</div>' : '') +
      // Data e as quatro assinaturas sempre juntas na mesma folha (antes quebravam em duas).
      '<div class="assBloco"><p style="margin-top:18px">' + esc(cidade) + ', ' + esc(dataExtenso(hojeISO())) + '.</p>' +
      assinaturas + '</div>';

    return documento({
      titulo: 'Contrato de prestação de serviços',
      subtitulo: (c.nome || 'Cliente') + ' · ' + (plano === 'PMOC' ? 'PMOC' : (plano === 'mensal' ? 'Mensal' : 'Serviço único')),
      corpo: corpo
    }, e);
  }

  async function verContrato(clienteId) {
    if (!clienteId) throw new Error('Cliente não informado.');
    const [c, aps, clas, e] = await App.ocupado(Promise.all([
      BD.cliente(clienteId), BD.aparelhosDoCliente(clienteId), BD.clausulas(), empresa()
    ]), 'Montando o contrato…');
    if (!c) throw new Error('Cliente não encontrado.');
    if ((c.plano || 'nenhum') === 'nenhum') {
      throw new Error('Este cliente está sem plano. Defina o contrato (mensal ou PMOC) antes de gerar o documento.');
    }
    abrirDocumento(htmlContrato(c, aps || [], clas || [], e), nomeArquivo('Contrato', c.nome), 'Contrato');
  }

  // ---------- PMOC: identificação e equipamentos (usados no plano e no relatório) ----------
  function contratoTxtPmoc(c) {
    const partes = [];
    if (c.contrato_inicio) partes.push('início ' + dataBR(c.contrato_inicio));
    if (c.contrato_fim) partes.push('fim ' + dataBR(c.contrato_fim));
    if (c.valor_plano !== null && c.valor_plano !== undefined) partes.push(App.dinheiro(c.valor_plano) + '/mês');
    return partes.join(' · ') || 'sem data';
  }

  function identPmocHTML(c, aps, e) {
    const btus = (aps || []).reduce((t, a) => t + (Number(a.btus) || 0), 0);
    const qtd = (aps || []).length;
    return '<h2>1. Identificação do ambiente ou conjunto de ambientes</h2><table>' +
        linha('Cliente', c.nome) +
        linha('Endereço', c.endereco) +
        linha('Telefone', c.telefone) +
        linha('Contrato', contratoTxtPmoc(c)) +
        linha('Equipamentos', qtd + ' aparelho' + (qtd === 1 ? '' : 's') + (btus ? ' · ' + btus + ' BTUs no total' : '')) +
      '</table>' +
      '<h2>2. Responsável técnico</h2><table>' +
        linha('Empresa', (e.nome || 'NG Ar Condicionado') + (e.cnpj ? ' · CNPJ ' + e.cnpj : '')) +
        linha('Responsável técnico', e.responsavel_tecnico) +
        linha('Registro (CFT/CREA)', e.registro_rt) +
        linha('ART / TRT', c.art_trt) +
      '</table>';
  }

  function tabelaEquipPmoc(aps) {
    return '<table><tr><th>ID</th><th>Local</th><th>Tipo</th><th>Marca</th><th>Capacidade</th>' +
        '<th>Modelo</th><th>Checklist</th></tr>' +
      (aps || []).map(a => '<tr><td>' + esc(a.codigo || '') + '</td><td>' + esc(a.local || '') + '</td>' +
        '<td>' + esc(a.tipo || '') + '</td><td>' + esc(a.marca || '') + '</td>' +
        '<td>' + esc(a.btus ? a.btus + ' BTUs' : '') + '</td><td>' + esc(a.modelo || '') + '</td>' +
        '<td>' + esc(a.checklist || '') + '</td></tr>').join('') +
    '</table>';
  }

  function tabelaClientePmoc(c) {
    return '<h2>Cliente</h2><table>' +
      linha('Cliente', c.nome) +
      linha('Endereço', c.endereco) +
      linha('Telefone', c.telefone) +
      linha('Contrato', contratoTxtPmoc(c)) +
    '</table>';
  }

  const SIGLA_PER = { Mensal: 'M', Bimestral: 'B', Trimestral: 'T', Semestral: 'S', Anual: 'A' };

  function calendarioPmoc(ap, meses) {
    const itens = (ap.itens || []).slice().sort((a, b) =>
      ((ORDEM_PER.indexOf(a.periodicidade) < 0 ? 99 : ORDEM_PER.indexOf(a.periodicidade)) -
       (ORDEM_PER.indexOf(b.periodicidade) < 0 ? 99 : ORDEM_PER.indexOf(b.periodicidade))) ||
      (Number(a.ordem) - Number(b.ordem)));
    if (!itens.length) {
      return '<div class="aviso">Este checklist não tem itens. Cadastre em Configurações > Checklists.</div>';
    }
    let g = null;
    return '<table class="t8 cal"><tr><th>Atividade</th><th class="c">Per.</th>' +
        meses.map(m => '<th class="m">' + esc(m.txt) + '</th>').join('') + '</tr>' +
      itens.map(i => {
        let html = '';
        if (i.periodicidade !== g) {
          g = i.periodicidade;
          html += '<tr class="gper"><td colspan="' + (meses.length + 2) + '">Serviços ' +
            esc(PER_PLURAL[g] || String(g || '').toLowerCase()) + '</td></tr>';
        }
        html += '<tr><td>' + esc(i.item) + (i.unidade ? ' <small>(' + esc(i.unidade) + ')</small>' : '') + '</td>' +
          '<td class="c">' + esc(SIGLA_PER[i.periodicidade] || '') + '</td>' +
          meses.map(m => '<td class="m">' + (venceNoMes(i.periodicidade, m.k) ? '●' : '') + '</td>').join('') +
        '</tr>';
        return html;
      }).join('') +
    '</table>';
  }

  const LEGENDA_PMOC = 'Periodicidade: M = mensal · B = bimestral · T = trimestral · S = semestral · A = anual. ' +
    '● = mês em que a atividade é feita, contando do mês do início do contrato.';

  function htmlPlanoPmoc(d, e) {
    const c = d.cliente || {};
    const aps = (d.aparelhos || []).filter(a => a.no_plano);
    if (!aps.length) {
      throw new Error('Marque os aparelhos do plano antes de gerar o Plano PMOC.');
    }
    const meses = dozeMeses(c.contrato_inicio);
    const capa = {
      titulo: 'Plano de Manutenção, Operação e Controle (PMOC)',
      subtitulo: (c.nome || 'Cliente') + ' · ' + (c.contrato_inicio ? 'início ' + dataBR(c.contrato_inicio) : 'sem data de início'),
      corpo: identPmocHTML(c, aps, e) +
        '<h2>3. Equipamentos do plano</h2>' + tabelaEquipPmoc(aps) +
        '<div class="desc">Cada equipamento tem a sua folha a seguir, com o plano de manutenção dele. ' +
          'As atividades seguem a Portaria GM/MS nº 3.523/1998, a Lei nº 13.589/2018 e a Resolução ANVISA RE nº 09/2003. ' +
          'O plano deve ficar disponível no local para a fiscalização.</div>' +
        '<h2>4. Recomendações aos ocupantes</h2><div class="desc">Manter portas e janelas fechadas com o aparelho ligado; ' +
          'não bloquear a saída e o retorno de ar; avisar a contratada sobre ruídos, gotejamento, mau cheiro ou falta de ' +
          'refrigeração; não fumar em ambiente climatizado; manter a renovação de ar prevista no projeto.</div>' +
        vistosHTML(c, '', e, '')
    };
    const folhas = aps.map((a, i) => ({
      titulo: 'Plano PMOC · ' + (a.tipo || 'Equipamento'),
      subtitulo: (c.nome || 'Cliente') + ' · equipamento ' + (i + 1) + ' de ' + aps.length,
      classe: 'aparelho' + ((a.itens || []).length > 20 ? ' denso' : ''),
      corpo: tabelaClientePmoc(c) + aparelhoTabela(a) +
        '<h2>Plano de manutenção deste equipamento</h2>' +
        '<p class="sub" style="margin:2px 0">' + esc(LEGENDA_PMOC) + '</p>' +
        calendarioPmoc(a, meses) +
        vistosHTML(c, '', e, '')
    }));
    return documento([capa].concat(folhas), e);
  }

  async function verPlanoPmoc(clienteId) {
    if (!clienteId) throw new Error('Cliente não informado.');
    const [d, e] = await App.ocupado(Promise.all([BD.pmocDados(clienteId, null), empresa()]), 'Montando o plano PMOC…');
    abrirDocumento(htmlPlanoPmoc(d, e), nomeArquivo('PMOC', (d.cliente || {}).nome), 'Plano PMOC');
  }

  // ---------- PMOC: relatório do mês ----------
  // Junta o que foi respondido nos serviços concluídos do mês, um laudo por aparelho, no
  // mesmo formato do relatório da visita (serviços por periodicidade, "Gera orçamento?" e
  // as três assinaturas). O que não foi registrado aparece no resumo como "Sem registro".
  function htmlRelatorioPmoc(d, e) {
    const c = d.cliente || {};
    const ref = d.mes && d.mes.ref ? d.mes.ref : '';
    const servicos = d.servicos || [];
    if (!servicos.length) {
      throw new Error('Nada registrado em ' + mesTexto(ref) + ' para ' + (c.nome || 'este cliente') + '.');
    }

    const porAp = {};
    servicos.forEach(s => {
      (s.aparelhos || []).forEach(a => {
        const g = porAp[a.id] = porAp[a.id] || { ap: a, itens: {}, servicos: {} };
        g.servicos[s.id] = s;
        (a.itens || []).forEach(it => { g.itens[it.id] = it; });
      });
    });
    const grupos = Object.keys(porAp).map(k => {
      const g = porAp[k];
      g.lista = Object.keys(g.itens).map(k2 => g.itens[k2])
        .sort((a, b) => Number(a.ordem) - Number(b.ordem));
      g.nok = g.lista.filter(it => it.resposta === 'nok');
      g.datas = Array.from(new Set(Object.keys(g.servicos).map(id => dataBR(g.servicos[id].data)).filter(Boolean))).join(', ');
      g.tecnicos = Array.from(new Set(Object.keys(g.servicos).map(id => g.servicos[id].tecnico).filter(Boolean))).join(', ');
      return g;
    });

    const plano = (d.aparelhos || []).filter(a => a.no_plano);
    const linhasResumo = plano.map(a => {
      const g = grupos.find(x => x.ap.id === a.id);
      return '<tr><td>' + esc((a.tipo || '') + ' · ' + (a.codigo || '')) + '</td>' +
        '<td>' + esc(a.local || '') + '</td>' +
        '<td class="c">' + (g ? g.lista.length : '—') + '</td>' +
        '<td style="color:' + (!g ? '#8a9aa1' : (g.nok.length ? '#c0392b' : '#1d7a4b')) + ';font-weight:bold">' +
          (!g ? 'Sem registro no mês' : (g.nok.length ? g.nok.length + ' com problema' : 'Em ordem')) + '</td></tr>';
    }).concat(grupos.filter(g => !plano.some(a => a.id === g.ap.id)).map(g =>
      '<tr><td>' + esc((g.ap.tipo || '') + ' · ' + (g.ap.codigo || '')) + '</td><td>' + esc(g.ap.local || '') +
      '</td><td class="c">' + g.lista.length + '</td><td style="color:#8a9aa1;font-weight:bold">Fora do plano</td></tr>'
    )).join('');

    const noks = grupos.reduce((t, g) => t.concat(g.nok.map(it => (g.ap.codigo || '') + ' · ' + it.item +
      (it.texto ? ' (' + it.texto + ')' : ''))), []);

    const capa = {
      titulo: 'Relatório de manutenção PMOC · ' + mesTexto(ref),
      subtitulo: (c.nome || 'Cliente') + ' · ' + mesTexto(ref),
      corpo: identPmocHTML(c, plano, e) +
        '<h2>3. Resumo de ' + esc(mesTexto(ref)) + '</h2>' +
        '<table><tr><th>Equipamento</th><th>Localização</th><th class="c">Itens</th><th>Situação</th></tr>' +
          linhasResumo + '</table>' +
        (noks.length ? '<div class="aviso">Itens com problema: ' + esc(noks.join('; ')) + '</div>' : '') +
        '<div class="desc">O laudo de cada equipamento, com os serviços feitos e as assinaturas, está nas folhas a seguir.</div>' +
        vistosHTML(c, '', e, '')
    };

    const folhas = grupos.map((g, i) => {
      const gruposPer = gruposPorPeriodicidade(g.lista);
      const obs = g.lista.filter(it => String(it.texto || '').trim())
        .map(it => it.item + ': ' + String(it.texto).trim());
      const corpo = tabelaClientePmoc(c) + aparelhoTabela(g.ap) +
        '<table><tr><td class="r">Execução</td><td>' + esc(g.datas || dataBR(hojeISO())) +
          ' · técnico ' + esc(g.tecnicos || '—') + ' · ' + g.lista.length + ' itens verificados · ' +
          (g.nok.length
            ? '<b style="color:#c0392b">' + g.nok.length + ' item(ns) com problema</b>'
            : '<b style="color:#1d7a4b">tudo em ordem</b>') + '</td></tr></table>' +
        gruposPer.map(p => '<h3>' + esc(tituloPeriodo(p.periodo)) + '</h3>' + tabelaItens(p.itens)).join('') +
        '<p class="sub" style="margin:2px 0">OK = em ordem · Não OK = com problema · N.A. = não se aplica · números = medição.</p>' +
        '<p style="margin:8px 0 2px"><b>Gera orçamento?</b> &nbsp; (' + (g.nok.length ? 'X' : '&nbsp;&nbsp;') +
          ') Sim &nbsp; ( &nbsp; ) Não</p>' +
        '<p style="margin:4px 0"><b>Obs.:</b> ' + (obs.length ? esc(obs.join('; '))
          : '<span style="color:#9fb5bd">______________________________________________________________________</span>') + '</p>' +
        vistosHTML(c, g.tecnicos, e, '');
      return {
        classe: 'aparelho' + (g.lista.length + gruposPer.length * 2 > 26 ? ' denso' : ''),
        titulo: 'Relatório de manutenção preventiva · ' + mesTexto(ref),
        subtitulo: [g.ap.tipo, g.ap.local].filter(Boolean).join(' · ') + ' · equipamento ' + (i + 1) + ' de ' + grupos.length,
        corpo: corpo
      };
    });

    return documento([capa].concat(folhas), e);
  }

  async function verRelatorioPmoc(clienteId, mes) {
    if (!clienteId) throw new Error('Cliente não informado.');
    const [d, e] = await App.ocupado(Promise.all([BD.pmocDados(clienteId, mes || null), empresa()]), 'Montando o relatório PMOC…');
    abrirDocumento(htmlRelatorioPmoc(d, e), nomeArquivo('Relatorio-PMOC', (d.cliente || {}).nome), 'Relatório PMOC');
  }

  // ---------- abrir um documento ----------
  // tipo: 'relatorio' | 'orcamento' | 'recibo'. opcoes: { forma, pix } (recibo).
  async function ver(tipo, servicoId, opcoes) {
    if (!servicoId) throw new Error('Serviço não informado.');
    const [d, e] = await App.ocupado(Promise.all([BD.documentoDados(servicoId), empresa()]), 'Montando o documento…');
    // O CPF/CNPJ (sql/23) não vem na função do banco: busca no cadastro do cliente. Se não
    // der (ex.: sem permissão), o documento sai sem ele.
    if (d && d.cliente && d.cliente.id && !d.cliente.documento) {
      try {
        const cad = await BD.cliente(d.cliente.id);
        if (cad) {
          d.cliente.documento = cad.documento || null;
          if (!d.cliente.pessoa) d.cliente.pessoa = cad.pessoa;
          if (!d.cliente.endereco) d.cliente.endereco = cad.endereco;
        }
      } catch (x) { /* segue sem o CPF/CNPJ */ }
    }
    let html, prefixo, titulo;
    if (tipo === 'relatorio') { html = htmlRelatorio(d, e); prefixo = 'Relatorio'; titulo = 'Relatório'; }
    else if (tipo === 'orcamento') { html = htmlOrcamento(d, e); prefixo = 'Orcamento'; titulo = 'Orçamento'; }
    else if (tipo === 'recibo') {
      const o = Object.assign({}, opcoes || {});
      // Um serviço ainda não pago é "a receber": o recibo leva o PIX/QR.
      if (o.pix === undefined) o.pix = (d.servico || {}).etapa !== 'pago';
      html = htmlRecibo(d, e, o);
      prefixo = 'Recibo';
      titulo = 'Recibo';
    }
    else throw new Error('Documento desconhecido.');
    abrirDocumento(html, nomeArquivo(prefixo, (d.cliente || {}).nome), titulo);
  }

  // Depois de mudar a empresa (logo, rodapé…), o próximo documento lê os dados de novo.
  function limparCache() { empresaCache = null; }

  return {
    ver, extenso, limparCache, reciboLancamento, relatorioContador,
    verContrato, verPlanoPmoc, verRelatorioPmoc,
    // Os montadores de HTML também ficam à mão para o teste visual dos documentos.
    html: { contrato: htmlContrato, planoPmoc: htmlPlanoPmoc, relatorioPmoc: htmlRelatorioPmoc, recibo: htmlRecibo }
  };
})();
