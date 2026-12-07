/* =====================================================================================
   docs.js — o RELATÓRIO da visita, o ORÇAMENTO e o RECIBO em HTML (tarefa 08).
   O ajudante não gera mais PDF: a tela monta uma folha A4 e abre a impressão do navegador
   ("Salvar como PDF" no celular e no computador). O visual segue o sistema antigo:
   logo e dados da empresa no topo, marca d'água clara e a data de emissão no rodapé.

   Tudo vem do banco pelo BD:
     • documento_dados(serviço) → serviço, cliente, técnico, aparelhos com o checklist,
       fotos/assinatura que o ajudante guardou em documentos (10-documentos.sql);
     • empresa() → nome, CNPJ, telefone, endereço, Instagram, PIX, validade e condições.
   Quem pode ver o quê é o banco que decide: aqui não há regra de permissão.
   ===================================================================================== */
const Docs = (() => {
  const esc = App.esc;
  let empresaCache = null;   // a empresa muda pouco: uma leitura por sessão basta

  // ---------- dados da empresa ----------
  async function empresa() {
    if (empresaCache) return empresaCache;
    try {
      empresaCache = (await BD.empresa()) || { nome: 'NG Ar Condicionado' };
    } catch (e) {
      // O cabeçalho precisa de colunas novas (Instagram, validade e condições). Sem elas o
      // documento sairia sem os dados da NG, então avisamos o que conferir em vez de esconder.
      throw new Error('Não deu para ler os dados da empresa. Confira se o sql/10-documentos.sql e o sql/14-financeiro.sql já rodaram no Supabase. (' +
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

  // "Sr./Sra." quando o cadastro tiver o gênero. A tabela clientes do NG ainda não guarda esse
  // dado, então o documento sai no neutro ("Prezado(a)") — que é o certo para não errar.
  function tratamento(c) {
    const g = App.normaliza((c && (c.genero || c.tratamento)) || '');
    if (/feminino|sra|senhora/.test(g)) return { pre: 'Sra. ', prezado: 'Prezada', de: 'da' };
    if (/masculino|senhor|^sr$/.test(g)) return { pre: 'Sr. ', prezado: 'Prezado', de: 'do' };
    return { pre: '', prezado: 'Prezado(a)', de: 'de' };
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
      '.folha{position:relative;z-index:1;max-width:186mm;margin:0 auto;padding:6mm 4mm 12mm}' +
      // Marca d'água: fixed repete em todas as folhas impressas no Chrome; opacidade bem baixa.
      '.marca{position:fixed;z-index:0;top:20%;left:50%;transform:translateX(-50%);width:75%;opacity:.055;pointer-events:none}' +
      '.marca svg{width:100%;height:auto;display:block}' +
      '.topo{display:flex;gap:12px;align-items:center;border-bottom:3px solid #0aa6cd;padding-bottom:8px;margin-bottom:12px}' +
      '.topo .logo{flex:none}.topo .logo svg{width:112px;height:auto;display:block}' +
      '.topo .logo img{width:112px;height:auto;display:block}' +
      '.emp{font-size:8.6pt;color:#5f717a;line-height:1.35}' +
      '.emp b{display:block;font-size:11pt;color:#2f4656}' +
      'h1{font-size:16pt;color:#2f4656;margin:12px 0 2px}' +
      'h2{font-size:12pt;color:#2f4656;margin:16px 0 6px}' +
      '.sub{color:#5f717a;font-size:9.5pt;margin-bottom:12px}' +
      'table{border-collapse:collapse;width:100%;margin-bottom:10px}' +
      'td,th{padding:5px 6px;border-bottom:1px solid #d9e3e7;vertical-align:top;text-align:left}' +
      'tr{page-break-inside:avoid}' +
      'th{color:#2f4656;font-size:9.5pt;border-bottom:2px solid #0aa6cd}' +
      'td.r{color:#5f717a;width:33mm}' +
      'td.n,th.n{text-align:right;white-space:nowrap}' +
      'th.c,td.c{text-align:center}' +
      '.desc{white-space:pre-wrap;border-left:3px solid #0aa6cd;padding:2px 0 2px 10px;margin:8px 0}' +
      '.aviso{border:2px solid #d85a30;color:#993c1d;padding:8px 12px;border-radius:6px;font-weight:bold;margin:10px 0}' +
      '.total{font-size:14pt;font-weight:bold;color:#2f4656;text-align:right;margin:6px 0}' +
      '.chk-grupo td{background:#eef3f5;color:#2f4656;font-weight:bold;font-size:9pt;padding:3px 6px}' +
      '.chk .ok{color:#0f6e56;font-weight:bold}.chk .nok{color:#a32d2d;font-weight:bold}.chk .na{color:#6b7c84}' +
      '.fotos{display:grid;grid-template-columns:1fr 1fr;gap:6px;margin:6px 0}' +
      '.fotos figure{margin:0;page-break-inside:avoid}' +
      '.fotos img{width:100%;height:auto;border-radius:4px;border:1px solid #e2e8eb}' +
      '.fotos figcaption{font-size:8.5pt;color:#5f717a;margin-top:2px}' +
      '.ass{margin-top:26px;text-align:center;page-break-inside:avoid}' +
      '.ass img{max-height:110px;max-width:75%;display:block;margin:0 auto}' +
      '.ass .linha{border-top:1px solid #22343c;width:90mm;margin:4px auto 0;padding-top:4px;font-size:9.5pt}' +
      '.rod{margin-top:22px;padding-top:6px;border-top:1px solid #e2e8eb;font-size:8pt;color:#8a9aa1;text-align:center}' +
      '.pix{margin-top:12px;border-top:1px dashed #9fb5bd;padding-top:8px;font-size:9.5pt}' +
      '.pix b{color:#2f4656}' +
      '.pixBloco{margin-top:14px;border-top:1px dashed #9fb5bd;padding-top:8px;text-align:center;font-size:9pt;color:#2f4656}' +
      '.pixBloco img{width:34mm;height:34mm;display:block;margin:0 auto 4px}' +
      '.pixCopiaTxt{font-size:7pt;color:#5f717a;word-break:break-all;margin-top:4px;text-align:left}' +
      '.duas{display:grid;grid-template-columns:1fr 1fr;gap:14px}' +
      '@page{size:A4;margin:12mm}' +
      '@media print{html,body{background:#fff !important;color:#111 !important}' +
        '.folha{max-width:none;margin:0;padding:0}}';
  }

  function topo(e) {
    const det = [];
    if (e.cnpj) det.push('CNPJ ' + e.cnpj);
    if (e.telefone || e.whatsapp) det.push('Tel ' + (e.telefone || e.whatsapp));
    if (e.instagram) det.push(String(e.instagram));
    return '<div class="topo">' +
      '<span class="logo">' +
        (e.logo_url ? '<img src="' + esc(e.logo_url) + '" alt="Logo da empresa">' : Marca.html(false)) +
      '</span>' +
      '<div class="emp"><b>' + esc(e.nome || 'NG Ar Condicionado') + '</b>' +
        (det.length ? '<div>' + esc(det.join(' · ')) + '</div>' : '') +
        (e.endereco ? '<div>' + esc(e.endereco) + '</div>' : '') +
      '</div>' +
    '</div>';
  }

  function rodape(e) {
    return '<div class="rod">Documento gerado em ' + esc(agora()) +
      (e.rodape ? ' · ' + esc(e.rodape) : '') + '</div>';
  }

  function documento(titulo, subtitulo, corpo, e) {
    return '<!DOCTYPE html><html lang="pt-BR"><head><meta charset="utf-8">' +
      '<title>' + esc(titulo) + '</title><style>' + css() + '</style></head><body>' +
      '<div class="marca">' + Marca.html(false) + '</div>' +
      '<div class="folha">' + topo(e) +
        '<h1>' + esc(titulo) + '</h1>' +
        '<div class="sub">' + esc(subtitulo) + '</div>' +
        corpo + rodape(e) +
      '</div></body></html>';
  }

  // ---------- impressão ----------
  // Espera as imagens (fotos e assinatura vêm do Drive) para não imprimir quadros vazios.
  function esperarImagens(doc) {
    const pendentes = Array.from(doc.images || []).filter(i => !i.complete);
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

  function aparelhoHTML(a) {
    const itens = a.itens || [];
    const titulo = [a.codigo, a.tipo, a.local].filter(Boolean).join(' · ');
    const detalhe = [a.marca, a.modelo, a.btus ? a.btus + ' BTUs' : ''].filter(Boolean).join(' · ');
    if (!itens.length) {
      return '<h2>' + esc(titulo) + '</h2>' + (detalhe ? '<p class="sub">' + esc(detalhe) + '</p>' : '') +
        '<p class="sub">Checklist não encontrado para este tipo de aparelho.</p>';
    }
    let grupo = null;
    const linhas = [];
    itens.forEach(it => {
      if (it.grupo !== grupo) {
        grupo = it.grupo;
        linhas.push('<tr class="chk-grupo"><td colspan="3">' + esc(grupo) + '</td></tr>');
      }
      linhas.push('<tr><td>' + esc(it.item) + '</td>' +
        '<td class="c">' + resultadoHTML(it) + '</td>' +
        '<td>' + observacaoHTML(it) + '</td></tr>');
    });
    return '<h2>' + esc(titulo) + '</h2>' +
      (detalhe ? '<p class="sub" style="margin:0 0 4px">' + esc(detalhe) + '</p>' : '') +
      '<table class="chk"><tr><th>Atividade</th><th class="c" style="width:28mm">Resultado</th>' +
        '<th style="width:38%">Observação</th></tr>' + linhas.join('') + '</table>';
  }

  // A foto de início é guardada com o nome "antes.jpg" (campo que documentos já tem).
  function ehAntes(d) { return /^antes\b/i.test(String((d && d.nome) || '')); }

  function htmlRelatorio(d, e) {
    const s = d.servico || {};
    const c = d.cliente || {};
    const t = tratamento(c);
    const aps = d.aparelhos || [];
    const docs = d.documentos || [];
    // A foto de início ("Antes do serviço") aparece primeiro, como o Irving pediu.
    const fotos = docs.filter(x => x.tipo === 'foto' && x.url)
      .sort((a, b) => (ehAntes(b) ? 1 : 0) - (ehAntes(a) ? 1 : 0));
    const assinatura = s.assinatura_url || ((docs.find(x => x.tipo === 'assinatura') || {}).url || '');

    const info = [
      ['Cliente', t.pre + (c.nome || 'Cliente')],
      ['Endereço', c.endereco],
      ['Telefone', c.telefone],
      ['Data', dataBR(s.data) || dataBR(s.criado_em)],
      ['Técnico', d.tecnico],
      ['Aparelho(s)', aps.map(a => [a.codigo, a.tipo, a.local].filter(Boolean).join(' · ')).join('; ')]
    ].filter(x => x[1]);

    const corpo =
      '<table>' + info.map(x => '<tr><td class="r">' + esc(x[0]) + '</td><td>' + esc(x[1]) + '</td></tr>').join('') + '</table>' +
      (s.descricao ? '<h2>Serviço</h2><div class="desc">' + esc(s.descricao) + '</div>' : '') +
      (aps.length ? aps.map(aparelhoHTML).join('') : '<p class="sub">Serviço sem aparelho cadastrado.</p>') +
      (fotos.length
        ? '<h2>Fotos</h2><div class="fotos">' + fotos.map((f, i) =>
            '<figure><img src="' + esc(urlImagem(f.url)) + '" alt="Foto ' + (i + 1) + '">' +
            '<figcaption>' + esc(ehAntes(f) ? 'Antes do serviço' : (f.nome || ('Foto ' + (i + 1)))) +
            '</figcaption></figure>').join('') + '</div>'
        : '') +
      '<div class="ass">' +
        (assinatura
          ? '<img src="' + esc(urlImagem(assinatura)) + '" alt="Assinatura do cliente">'
          : '<div style="height:80px"></div>') +
        '<div class="linha">' + esc(c.nome || 'Assinatura do cliente') + '<br>Assinatura do cliente</div>' +
      '</div>';

    return documento('Relatório da visita', 'Emitido em ' + agora(), corpo, e);
  }

  // ---------- orçamento ----------
  function htmlOrcamento(d, e) {
    const s = d.servico || {};
    const c = d.cliente || {};
    const t = tratamento(c);
    const itens = (s.itens || []).map(i => {
      const qtd = Number(i.quantidade || i.qtd || 1) || 1;
      const valor = Number(i.valor || 0) || 0;
      return { desc: String(i.descricao || 'Item'), qtd: qtd, valor: valor, total: qtd * valor };
    });
    const total = itens.reduce((soma, i) => soma + i.total, 0);
    const dias = Number(e.validade_orcamento) > 0 ? Number(e.validade_orcamento) : 7;
    const base = s.data || String(s.criado_em || '').slice(0, 10) || hojeISO();
    const ate = somarDias(base, dias);

    const corpo =
      '<p>' + esc(t.prezado) + ' ' + esc(t.pre + (c.nome || 'cliente')) + ',<br>segue o orçamento solicitado.</p>' +
      '<div class="aviso">Este orçamento é válido até ' + esc(dataBR(ate)) + ' (' + dias + ' dias). ' +
        'Depois dessa data, os valores e a disponibilidade de agenda podem mudar.</div>' +
      '<table><tr><th>Serviço</th><th class="n">Qtd.</th><th class="n">Valor unit.</th><th class="n">Total</th></tr>' +
        (itens.length
          ? itens.map(i => '<tr><td>' + esc(i.desc) + '</td><td class="n">' + esc(String(i.qtd).replace('.', ',')) +
              '</td><td class="n">' + esc(App.dinheiro(i.valor)) + '</td><td class="n">' +
              esc(App.dinheiro(i.total)) + '</td></tr>').join('')
          : '<tr><td colspan="4">Nenhum item no orçamento.</td></tr>') +
      '</table>' +
      '<div class="total">Total: ' + esc(App.dinheiro(total)) + '</div>' +
      (s.descricao ? '<div class="desc">' + esc(s.descricao) + '</div>' : '') +
      (e.condicoes ? '<h2>Condições</h2><div class="desc">' + esc(e.condicoes) + '</div>' : '') +
      Pix.blocoHTML(total, e) +
      ((e.telefone || e.email)
        ? '<p class="sub" style="margin-top:14px">Fale com a NG: ' +
          esc([e.telefone, e.email].filter(Boolean).join(' · ')) + '</p>'
        : '');

    return documento('Orçamento', 'Emitido em ' + agora(), corpo, e);
  }

  // ---------- recibo ----------
  function htmlRecibo(d, e, o) {
    const s = d.servico || {};
    const c = d.cliente || {};
    const t = tratamento(c);
    const itens = s.itens || [];
    const total = itens.reduce((soma, i) =>
      soma + (Number(i.valor) || 0) * (Number(i.quantidade || i.qtd || 1) || 1), 0);
    const desc = s.descricao || itens.map(i => i.descricao).filter(Boolean).join('; ') || 'serviço prestado';
    const forma = String((o && o.forma) || '').trim();
    const u = App.ctx() && App.ctx().usuario;
    const recebedor = (u && u.nome) || e.nome || 'NG Ar Condicionado';

    const corpo =
      '<div class="total" style="text-align:left;font-size:20pt;margin:8px 0 14px">' +
        esc(App.dinheiro(total)) + '</div>' +
      '<p style="font-size:11.5pt;line-height:1.6">Recebemos ' + esc(t.de) + ' ' +
        esc(t.pre + (c.nome || 'cliente')) + ' a importância de <b>' + esc(App.dinheiro(total)) +
        '</b> (' + esc(extenso(total)) + '), referente a ' + esc(desc) + '.</p>' +
      '<p><b>Forma de pagamento:</b> ' +
        (forma ? esc(forma) : '______________________________') + '</p>' +
      '<p>Data do pagamento: ' + esc(dataBR(s.data) || dataBR(hojeISO())) + '</p>' +
      '<p>Para clareza, firmamos o presente recibo.</p>' +
      Pix.blocoHTML(total, e) +
      '<div class="ass"><div style="height:40px"></div><div class="linha">' + esc(recebedor) +
        '<br>Recebido por · ' + esc(e.nome || 'NG Ar Condicionado') + '</div></div>';

    return documento('Recibo', 'Emitido em ' + agora(), corpo, e);
  }

  // ---------- recibo de um lançamento do financeiro ----------
  // O recibo do serviço usa os dados do serviço (htmlRecibo acima). Quando a entrada foi
  // lançada direto no Financeiro (sem serviço), este recibo usa a descrição, o valor, a data
  // e a forma de pagamento do próprio lançamento, no mesmo visual.
  function htmlReciboLancamento(d, e) {
    const valor = Number(d.valor) || 0;
    const desc = String(d.descricao || 'serviço').trim();
    const forma = String(d.forma_pagamento || '').trim();
    const u = App.ctx() && App.ctx().usuario;
    const recebedor = (u && u.nome) || e.nome || 'NG Ar Condicionado';

    const corpo =
      '<div class="total" style="text-align:left;font-size:20pt;margin:8px 0 14px">' +
        esc(App.dinheiro(valor)) + '</div>' +
      '<p style="font-size:11.5pt;line-height:1.6">Recebemos a importância de <b>' +
        esc(App.dinheiro(valor)) + '</b> (' + esc(extenso(valor)) + '), referente a ' +
        esc(desc) + '.</p>' +
      '<p><b>Forma de pagamento:</b> ' + (forma ? esc(forma) : '______________________________') + '</p>' +
      '<p>Data do pagamento: ' + esc(dataBR(d.dia) || dataBR(hojeISO())) + '</p>' +
      '<p>Para clareza, firmamos o presente recibo.</p>' +
      Pix.blocoHTML(valor, e) +
      '<div class="ass"><div style="height:40px"></div><div class="linha">' + esc(recebedor) +
        '<br>Recebido por · ' + esc(e.nome || 'NG Ar Condicionado') + '</div></div>';

    return documento('Recibo', 'Emitido em ' + agora(), corpo, e);
  }

  async function reciboLancamento(d) {
    if (!d) throw new Error('Lançamento não informado.');
    const e = await empresa();
    imprimir(htmlReciboLancamento(d, e));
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
        ? '<table style="font-size:8.5pt"><tr><th>Data</th><th>Descrição</th><th>Categoria</th>' +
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

    return documento('Relatório para o contador', (r.titulo || '') + ' · ' + (e.nome || 'NG Ar Condicionado'), corpo, e);
  }

  async function relatorioContador(rel) {
    const e = await empresa();
    imprimir(htmlRelatorioContador(rel, e));
  }

  // ---------- abrir um documento ----------
  // tipo: 'relatorio' | 'orcamento' | 'recibo'. opcoes: { forma } (recibo).
  async function ver(tipo, servicoId, opcoes) {
    if (!servicoId) throw new Error('Serviço não informado.');
    const [d, e] = await Promise.all([BD.documentoDados(servicoId), empresa()]);
    let html;
    if (tipo === 'relatorio') html = htmlRelatorio(d, e);
    else if (tipo === 'orcamento') html = htmlOrcamento(d, e);
    else if (tipo === 'recibo') html = htmlRecibo(d, e, opcoes || {});
    else throw new Error('Documento desconhecido.');
    imprimir(html);
  }

  // Depois de mudar a empresa (logo, rodapé…), o próximo documento lê os dados de novo.
  function limparCache() { empresaCache = null; }

  return { ver, extenso, limparCache, reciboLancamento, relatorioContador };
})();
