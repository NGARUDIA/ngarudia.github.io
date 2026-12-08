/* =====================================================================================
   servico.js — o serviço do técnico, passo a passo (tela 4 do protótipo):
     Chegada (foto de início obrigatória) → Checklist → Fotos do fim → Assinatura → Concluir.
   • A foto de início vem primeiro (pedido do Irving): sem ela não vai para o checklist.
     Ela fica guardada como "antes" (nome "antes.jpg" em documentos) e aparece no relatório.
   • O checklist vem do modelo do tipo de cada aparelho (OK / Não OK / N.A., medições com unidade).
   • "Não OK" pede foto na hora.
   • Fotos e assinatura vão para o Drive pelo ajudante; o link fica em documentos.
   • O botão "Ligar etiqueta" lê um QR livre da cartela e liga ao aparelho deste serviço.
   • Concluir muda a etapa para 'concluido'. O relatório é montado na própria tela (botão
     "Relatório"), com o checklist, as fotos e a assinatura.
   • Sem sinal, tudo entra na fila local (js/fila.js) e vai sozinho quando o sinal voltar.
   A tela só chama BD, Fila, Camera e Etiquetas; as regras de quem pode o quê ficam no banco.
   ===================================================================================== */
const Servico = (() => {
  const esc = App.esc;
  const PASSOS = [
    { id: 'chegada', nome: 'Chegada' },
    { id: 'checklist', nome: 'Checklist' },
    { id: 'fotos', nome: 'Fotos do fim' },
    { id: 'assinatura', nome: 'Assinatura' },
    { id: 'concluir', nome: 'Concluir' }
  ];
  // O nome do arquivo é a marca da foto "antes": é um campo que documentos já tem.
  const FOTO_ANTES = 'antes.jpg';

  let el = null, ctx = null, id = null;
  let dados = null;              // o que tecnico_servico() devolveu
  let passo = 'chegada';
  let apAtual = 0;
  let respostas = {};            // "aparelho|item" → { resposta, numero, texto, foto_url, foto_local }
  let assinou = false;           // já tem assinatura (salva, na fila ou desenhada agora)
  let veioDoCache = false;
  let erro = '';
  let pedindoFoto = null;        // { aparelho, item } do "Não OK"
  let aviso = '';                // recado no pé da tela (ex.: foto não abriu)
  let verTodos = false;          // no PMOC, mostra também os itens que não vencem no mês

  function chave(ap, it) { return String(ap.id) + '|' + String(it.id); }
  function chaveId(apId, itemId) { return String(apId) + '|' + String(itemId); }

  function numeroTexto(v) {
    const n = Number(v);
    return isFinite(n) && v !== null && v !== '' ? String(n).replace('.', ',') : '';
  }

  // A roleta é para temperatura. Outras unidades (bar, A, V…) continuam no campo de digitar.
  function ehTemperatura(u) {
    const t = String(u || '').trim().toLowerCase().replace(/\s+/g, '');
    return t === '°c' || t === 'ºc' || t === 'c' || t === '°' || t === 'º';
  }

  function aparelhoAtual() {
    return (dados.aparelhos || [])[apAtual] || null;
  }

  function temAssinatura() {
    if (assinou) return true;
    if (dados.servico && dados.servico.assinatura_url) return true;
    if (Fila.enviados(id).some(x => x.tipo === 'assinatura')) return true;
    return Fila.doServico(id).some(x => x.tipo === 'assinatura');
  }

  // ---------- estado local (servidor + fila) ----------
  function montarRespostas() {
    respostas = {};
    (dados.aparelhos || []).forEach(a => (a.itens || []).forEach(it => {
      respostas[chave(a, it)] = {
        resposta: it.resposta || null,
        numero: it.numero,
        texto: it.texto || '',
        foto_url: it.foto_url || null,
        foto_local: null
      };
    }));
    // O que ainda está na fila manda (foi mexido depois da última leitura do servidor).
    Fila.doServico(id).forEach(q => {
      if (q.tipo !== 'resposta') return;
      const r = respostas[chaveId(q.dados.aparelho_id, q.dados.item_id)];
      if (!r) return;
      if (q.dados.resposta !== undefined) r.resposta = q.dados.resposta;
      if (q.dados.numero !== undefined) r.numero = q.dados.numero;
      if (q.dados.texto !== undefined) r.texto = q.dados.texto;
      if (q.dados.foto_url) r.foto_url = q.dados.foto_url;
      if (q.dados.foto) r.foto_local = q.dados.foto.base64;
    });
  }

  function salvarRascunho() {
    Fila.rascunhoSalvar(id, { passo: passo, apAtual: apAtual });
  }

  function vai(p) {
    passo = p;
    aviso = '';
    salvarRascunho();
    desenhar();
    window.scrollTo(0, 0);
  }

  // ---------- foto de início (antes do serviço) ----------
  function ehAntes(nome) { return /^antes\b/i.test(String(nome || '')); }

  // A foto de início já existe? Serve a que está no banco, a que já foi enviada
  // (links guardados no celular) ou a que ainda está na fila (sem sinal).
  function fotoInicio() {
    const doc = ((dados && dados.documentos) || []).find(d => d.tipo === 'foto' && ehAntes(d.nome));
    if (doc && doc.url) return doc.url;
    const enviada = Fila.enviados(id).find(d => d.tipo === 'foto' && ehAntes(d.nome));
    if (enviada && enviada.url) return enviada.url;
    const naFila = Fila.doServico(id).find(x => x.tipo === 'foto' && x.dados && x.dados.antes);
    return naFila && naFila.dados && naFila.dados.arquivo ? naFila.dados.arquivo : '';
  }

  function temFotoInicio() { return !!fotoInicio(); }

  // ---------- fotos ----------
  // Diminui a foto no próprio celular (1024 px, JPEG 70%). Sem isso, uma foto de 4 MB
  // não cabe no armazenamento do aparelho nem sobe rápido no 3G.
  function prepararFoto(file) {
    return new Promise((ok, falha) => {
      const fr = new FileReader();
      fr.onerror = () => falha(new Error('Não deu para ler a foto. Tente outra.'));
      fr.onload = () => {
        const img = new Image();
        img.onerror = () => falha(new Error('Este formato de foto não abre aqui. Tire outra.'));
        img.onload = () => {
          try {
            const lado = Math.max(img.width, img.height) || 1;
            const escala = Math.min(1, 1024 / lado);
            const c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(img.width * escala));
            c.height = Math.max(1, Math.round(img.height * escala));
            c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
            const nome = String(file.name || 'foto').replace(/\.[^.]+$/, '') + '.jpg';
            ok({ nome: nome, base64: c.toDataURL('image/jpeg', 0.7) });
          } catch (e) { falha(new Error('Não deu para preparar a foto.')); }
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  // Um único campo de foto escondido, preso no body: assim o desenho da tela pode mudar
  // sem perder o "escolher foto" que o celular está mostrando.
  function campoFoto(qual) {
    const nome = 'sFoto_' + qual;
    let inp = document.getElementById(nome);
    if (!inp) {
      inp = document.createElement('input');
      inp.type = 'file';
      inp.accept = 'image/*';
      inp.setAttribute('capture', 'environment');
      inp.id = nome;
      inp.className = 'entradaFoto';
      document.body.appendChild(inp);
      inp.addEventListener('change',
        qual === 'item' ? fotoDoItem : qual === 'antes' ? fotoDaChegada : fotoGeral);
    }
    return inp;
  }

  async function fotoDoItem() {
    const inp = campoFoto('item');
    const file = inp.files && inp.files[0];
    inp.value = '';
    const alvo = pedindoFoto;
    pedindoFoto = null;
    if (!file || !alvo) return;
    try {
      const f = await prepararFoto(file);
      const ap = (dados.aparelhos || []).find(a => String(a.id) === String(alvo.aparelho));
      const it = ap && (ap.itens || []).find(i => String(i.id) === String(alvo.item));
      if (!ap || !it) return;
      const r = respostas[chave(ap, it)];
      r.foto_local = f.base64;
      r.foto_url = null;
      r.pendente = null;
      if (it.tipo_resposta === 'ok_nok_na') r.resposta = 'nok';
      Fila.add('resposta', id, {
        aparelho_id: ap.id, item_id: it.id,
        resposta: it.tipo_resposta === 'ok_nok_na' ? 'nok' : null,
        numero: numeroOuNull(r.numero),
        texto: r.texto || null,
        foto: { nome: f.nome, base64: f.base64 }
      }, chave(ap, it));
      aviso = '';
    } catch (e) {
      aviso = e.message || 'Não deu para usar a foto.';
    }
    desenhar();
  }

  // Foto de início: é a primeira coisa do serviço. Fica na fila como as outras (funciona
  // sem sinal) e leva a marcação "antes" para o relatório.
  async function fotoDaChegada() {
    const inp = campoFoto('antes');
    const file = inp.files && inp.files[0];
    inp.value = '';
    if (!file) return;
    try {
      const f = await prepararFoto(file);
      Fila.add('foto', id, { nome: FOTO_ANTES, arquivo: f.base64, antes: true }, 'foto_antes');
      aviso = '';
    } catch (e) {
      aviso = e.message || 'Não deu para usar a foto.';
    }
    desenhar();
  }

  async function fotoGeral() {
    const inp = campoFoto('geral');
    const file = inp.files && inp.files[0];
    inp.value = '';
    if (!file) return;
    try {
      const f = await prepararFoto(file);
      Fila.add('foto', id, { nome: f.nome, arquivo: f.base64 });
      aviso = '';
    } catch (e) {
      aviso = e.message || 'Não deu para usar a foto.';
    }
    desenhar();
  }

  function numeroOuNull(v) {
    if (v === '' || v === null || v === undefined) return null;
    const n = typeof v === 'string' ? App.numero(v) : Number(v);
    return isFinite(n) ? n : null;
  }

  // ---------- pedaços de tela ----------
  function barraPassos() {
    const idx = Math.max(0, PASSOS.findIndex(p => p.id === passo));
    return '<div class="passos">' +
      PASSOS.map((p, i) => '<span class="' + (i < idx ? 'f' : i === idx ? 'on' : '') + '"></span>').join('') +
      '</div>' +
      '<div class="passoTxt">' + PASSOS.map((p, i) =>
        (i === idx ? '<b>' + esc(p.nome) + '</b>' : esc(p.nome)) + (i < idx ? ' ' + Icone.svg('check') : '')
      ).join(' · ') + '</div>';
  }

  function statusFilaHTML(r) {
    r = r || Fila.resumo();
    const n = r.total || 0;
    const aj = r.ajudante || 0;
    const recado = r.recados && r.recados.length ? r.recados[r.recados.length - 1].texto : '';
    const linha = !n
      ? '<div class="filaStatus">' + Icone.svg('ok') + ' Tudo enviado' + (r.sinal ? '' : ' · sem sinal') + '</div>'
      : '<div class="filaStatus">' + Icone.svg('enviar') + ' ' + n + ' envio' + (n > 1 ? 's' : '') + ' guardado' + (n > 1 ? 's' : '') +
        (aj ? ' · ' + aj + ' esperando o ajudante' : '') +
        ' <button type="button" class="miniBt" id="sEnviar">Enviar agora</button></div>';
    return '<div id="sFilaStatus">' + linha +
      (recado ? '<div class="msg err filaRecado" role="alert">' + esc(recado) +
        '<button type="button" class="miniBt" id="sRecadoOk">OK</button></div>' : '') +
    '</div>';
  }

  // ---------- passo 1: chegada ----------
  function corpoChegada() {
    const cli = dados.cliente || {};
    const aps = dados.aparelhos || [];
    const emCampo = dados.servico.etapa === 'em_campo' || Fila.doServico(id).some(a => a.tipo === 'comecar');
    const podeComecar = dados.servico.etapa === 'agendado' || dados.servico.etapa === 'em_campo';
    const endereco = String(cli.endereco || '').trim();
    const foto = fotoInicio();
    return '<div class="card">' +
      '<div class="linha"><span class="filaIco" aria-hidden="true">' + Icone.svg('casa') + '</span>' +
        '<div class="cresce"><b>' + esc(cli.nome || 'Cliente') + '</b>' +
        '<span>' + esc(endereco || 'Sem endereço cadastrado') + '</span></div></div>' +
      (cli.telefone
        ? '<div class="linha"><span class="filaIco" aria-hidden="true">' + Icone.svg('telefone') + '</span>' +
          '<div class="cresce"><b><a href="tel:' + esc(String(cli.telefone).replace(/\D/g, '')) + '">' + esc(cli.telefone) + '</a></b>' +
          '<span>Ligar para o cliente</span></div></div>'
        : '') +
      '<div class="rot">Aparelho' + (aps.length > 1 ? 's' : '') + '</div>' +
      (aps.length
        ? aps.map(a => '<div class="linha"><div class="cresce"><b>' + esc(a.codigo) + ' · ' + esc(a.tipo) + '</b>' +
            '<span>' + esc([a.marca, a.modelo, a.local].filter(Boolean).join(' · ') || '—') + '</span></div></div>').join('')
        : '<p class="dica">Serviço sem aparelho: o checklist não aparece.</p>') +
      (dados.servico.descricao ? '<div class="rot">O que fazer</div><p>' + esc(dados.servico.descricao) + '</p>' : '') +
    '</div>' +
    '<div class="card">' +
      '<div class="rot" style="margin-top:0">Foto de início · antes do serviço</div>' +
      (foto
        ? '<figure class="fotoAntes"><img src="' + esc(foto) + '" alt="Foto do aparelho antes do serviço">' +
          '<figcaption>Antes do serviço</figcaption></figure>'
        : '<p class="dica" style="margin-top:0">Tire a foto de como o aparelho estava antes de começar.</p>') +
      '<button type="button" class="bt sec2" id="sFotoAntes">' + Icone.svg('camera') + ' ' +
        (foto ? 'Trocar a foto de início' : 'Tirar a foto de início') + '</button>' +
    '</div>' +
    (endereco
      ? '<a class="bt sec2" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(endereco) +
        '" target="_blank" rel="noopener">' + Icone.svg('mapa') + ' Abrir no mapa</a>'
      : '') +
    (podeComecar
      ? '<button type="button" class="bt sec2" id="sLerEtiqueta">' + Icone.svg('etiqueta') + ' Ligar etiqueta (ler QR)</button>'
      : '') +
    (!podeComecar
      ? '<p class="dica centro">Este serviço ainda não está agendado. Fale com o escritório.</p>'
      : (foto
          ? (emCampo ? '' : '<p class="dica centro">Toque em "Cheguei" para avisar o escritório que você chegou. O serviço vai para Em campo.</p>')
          : '<div class="msg info" role="status">Tire a foto de como o aparelho estava antes de começar.</div>'));
  }

  // ---------- passo 2: checklist ----------
  // Cliente com plano PMOC: o banco já diz, item por item, se ele vence no mês do serviço.
  // A tela mostra só os que vencem (o "Ver todos" traz o resto, sem perder a resposta).
  function ehPmoc() {
    const cli = (dados && dados.cliente) || {};
    return /pmoc/i.test(String(cli.plano || '')) && !!cli.contrato_inicio;
  }

  function itensVisiveis(ap) {
    const itens = (ap && ap.itens) || [];
    if (!ehPmoc() || verTodos) return itens;
    return itens.filter(it => it.vence !== false);
  }

  function fotoHTML(ap, it, r) {
    const src = r.foto_local || r.foto_url;
    return '<div class="ckFoto">' +
      (src ? '<img src="' + esc(src) + '" alt="Foto do item">' : '') +
      '<button type="button" class="miniBt" data-foto="' + esc(ap.id + '|' + it.id) + '">' +
        (src ? 'Trocar a foto' : Icone.svg('camera') + ' Tirar a foto') + '</button>' +
      (src ? '' : '<span class="avisoFoto">Não OK precisa de foto.</span>') +
    '</div>';
  }

  function itemHTML(ap, it, grupoAnterior) {
    const r = respostas[chave(ap, it)];
    if (!r) return '';
    // "pendente" = tocou em Não OK e a câmera ainda vai abrir; não conta como resposta
    // até a foto existir (o banco não aceita Não OK sem foto).
    const resp = r.pendente || r.resposta;
    let html = '';
    if (it.grupo !== grupoAnterior) {
      html += '<div class="ckGrupo">' + esc(it.grupo) + '</div>';
    }
    html += '<div class="ckItem" data-item="' + esc(ap.id + '|' + it.id) + '">' +
      '<p>' + esc(it.item) + '</p>';

    if (it.tipo_resposta === 'ok_nok_na') {
      html += '<div class="seg">' +
        ['ok', 'nok', 'na'].map(v => '<button type="button" data-ck="' + esc(ap.id + '|' + it.id) + '" data-v="' + v +
          '" class="' + (resp === v ? 's-' + v : '') + '">' + (v === 'ok' ? 'OK' : v === 'nok' ? 'Não OK' : 'N.A.') + '</button>').join('') +
      '</div>';
      if (resp === 'nok') html += fotoHTML(ap, it, r);
    } else if (it.tipo_resposta === 'numero') {
      if (ehTemperatura(it.unidade)) {
        // Temperatura: toca no campo e abre a roleta (funciona com o dedo e sem sinal).
        html += '<div class="med"><button type="button" class="ckNum ckRoleta" data-num="' + esc(ap.id + '|' + it.id) + '" data-roleta="1">' +
          (numeroTexto(r.numero) || '<span class="fraco">0,0</span>') + '</button><b>' + esc(it.unidade || '') + '</b></div>';
      } else {
        html += '<div class="med"><input class="ckNum" data-num="' + esc(ap.id + '|' + it.id) + '" inputmode="decimal" ' +
          'placeholder="0,0" value="' + esc(numeroTexto(r.numero)) + '"><b>' + esc(it.unidade || '') + '</b></div>';
      }
    } else if (it.tipo_resposta === 'texto') {
      html += '<input class="ckTxt" data-txt="' + esc(ap.id + '|' + it.id) + '" placeholder="Escreva aqui" value="' + esc(r.texto) + '">';
    } else {
      // tipo 'foto' (por enquanto nenhum modelo usa, mas fica pronto)
      html += fotoHTML(ap, it, r);
    }
    return html + '</div>';
  }

  function corpoChecklist() {
    const aps = dados.aparelhos || [];
    if (!aps.length) {
      return '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('ok') + '</div>' +
        '<h2>Sem checklist</h2><p>Este serviço não tem aparelho cadastrado. Vá para as fotos.</p></div>';
    }
    if (apAtual >= aps.length) apAtual = 0;
    const ap = aps[apAtual];
    let grupo = null;
    const todos = (ap.itens || []);
    const mostrar = itensVisiveis(ap);
    const foraDoMes = todos.length - mostrar.length;
    const itens = mostrar.map(it => {
      const h = itemHTML(ap, it, grupo);
      grupo = it.grupo;
      return h;
    }).join('');

    return (aps.length > 1
      ? '<div class="abasAp">' + aps.map((a, i) =>
          '<button type="button" data-ap="' + i + '" class="' + (i === apAtual ? 'on' : '') + '">' +
          esc(a.codigo) + (a.local ? ' · ' + esc(a.local) : '') + '</button>').join('') + '</div>'
      : '') +
      '<div class="card" style="padding-top:6px">' +
        '<div class="rot" style="margin-top:8px">' + esc(ap.codigo) + ' · ' + esc(ap.tipo) +
          (ap.local ? ' · ' + esc(ap.local) : '') + '</div>' +
        (ap.modelo_checklist ? '<p class="dica" style="margin-top:0">Checklist do modelo ' + esc(ap.modelo_checklist) + ' · ' +
          (ehPmoc() ? (verTodos ? todos.length + ' itens no total' : mostrar.length + ' itens deste mês') : todos.length + ' itens') + '.</p>' : '') +
        (ehPmoc()
          ? '<div class="msg info" style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">' +
              '<span class="cresce">' + (verTodos
                ? 'Mostrando todos os itens do checklist.'
                : 'Mostrando só os itens que vencem neste mês (PMOC).') + '</span>' +
              '<button type="button" class="miniBt" id="sVerTodos">' +
                (verTodos ? 'Mostrar só os do mês' : 'Ver todos' + (foraDoMes ? ' (' + foraDoMes + ')' : '')) + '</button>' +
            '</div>'
          : '') +
        (itens || '<p class="dica">Nenhum item vence neste mês para este aparelho.</p>') +
      '</div>';
  }

  // ---------- passo 3: fotos ----------
  function fotosTodas() {
    const lista = [];
    const vistos = {};
    function poe(tipo, url, nome, antes) {
      if (!url || vistos[url]) return;
      vistos[url] = 1;
      lista.push({ tipo: tipo, url: url, nome: nome, antes: !!antes || ehAntes(nome) });
    }
    (dados.documentos || []).forEach(d => { if (d.tipo === 'foto') poe('foto', d.url, d.nome); });
    Fila.enviados(id).forEach(d => { if (d.tipo === 'foto') poe('foto', d.url, d.nome); });
    Fila.doServico(id).forEach(q => {
      if (q.tipo === 'foto' && q.dados.arquivo) poe('foto', q.dados.arquivo, q.dados.nome, q.dados.antes);
    });
    return lista;
  }

  function corpoFotos() {
    const fotos = fotosTodas();
    return '<div class="card">' +
      '<p class="dica" style="margin-top:0">Tire as fotos do fim do serviço: como ficou, a placa do aparelho, o que precisar. ' +
      'A foto de início já está guardada como "Antes do serviço". Elas vão para o Drive quando houver sinal.</p>' +
      (fotos.length
        ? '<div class="fotosGrid">' + fotos.map((f, i) =>
            '<figure><img src="' + esc(f.url) + '" alt="Foto ' + (i + 1) + '">' +
            '<figcaption>' + esc(f.antes ? 'Antes do serviço' : (f.nome || 'Foto ' + (i + 1))) + '</figcaption></figure>').join('') + '</div>'
        : '<div class="vazio" style="padding:26px 8px"><div class="vazioIco" aria-hidden="true">' + Icone.svg('foto') + '</div>' +
          '<p>Nenhuma foto ainda. A foto ajuda o cliente a entender o serviço.</p></div>') +
    '</div>' +
    '<button type="button" class="bt sec2" id="sTirarFoto">' + Icone.svg('camera') + ' Tirar foto</button>';
  }

  // ---------- passo 4: assinatura ----------
  function assinaturaAtual() {
    if (dados.servico && dados.servico.assinatura_url) return dados.servico.assinatura_url;
    const enviada = Fila.enviados(id).find(x => x.tipo === 'assinatura');
    if (enviada) return enviada.url;
    const naFila = Fila.doServico(id).find(x => x.tipo === 'assinatura');
    return naFila && naFila.dados.arquivo ? naFila.dados.arquivo : '';
  }

  function corpoAssinatura() {
    const atual = assinaturaAtual();
    return '<div class="card">' +
      '<p class="dica" style="margin-top:0">Peça para o cliente assinar com o dedo na tela. A assinatura vai junto com o relatório.</p>' +
      (atual
        ? '<div class="rot">Assinatura guardada</div><img class="assinaturaImg" src="' + esc(atual) + '" alt="Assinatura do cliente">'
        : '') +
      '<div class="assCanvasBox"><canvas id="sCanvas" aria-label="Assinatura do cliente"></canvas></div>' +
      '<p class="dica">' + (atual ? 'Se quiser, refaça a assinatura abaixo.' : 'Assine dentro do quadro branco.') + '</p>' +
    '</div>' +
    '<button type="button" class="bt sec2" id="sLimpar">Limpar a assinatura</button>';
  }

  // ---------- passo 5: concluir ----------
  function resumoChecklist() {
    let total = 0, feitos = 0;
    (dados.aparelhos || []).forEach(a => itensVisiveis(a).forEach(it => {
      total++;
      const r = respostas[chave(a, it)];
      if (r && (r.resposta || r.numero !== null && r.numero !== '' || r.texto || r.foto_url || r.foto_local)) feitos++;
    }));
    return { total: total, feitos: feitos };
  }

  function corpoConcluir() {
    const c = resumoChecklist();
    const fotos = fotosTodas().length;
    const pendentes = Object.keys(respostas).filter(k => respostas[k].pendente).length;
    return (pendentes
        ? '<div class="msg err" role="alert">Falta a foto de ' + pendentes + ' item' + (pendentes > 1 ? 's' : '') +
          ' marcado' + (pendentes > 1 ? 's' : '') + ' como Não OK. Volte ao checklist e tire a foto.</div>'
        : '') +
      '<div class="card">' +
      '<div class="linha"><div class="cresce"><b>Checklist</b><span>' + c.feitos + ' de ' + c.total + ' itens respondidos</span></div>' +
        '<span class="selo ' + (c.feitos === c.total && c.total ? 'ok' : 'atencao') + '">' + (c.feitos === c.total && c.total ? 'Completo' : 'Parcial') + '</span></div>' +
      '<div class="linha"><div class="cresce"><b>Fotos</b><span>' + fotos + ' foto' + (fotos === 1 ? '' : 's') + '</span></div></div>' +
      '<div class="linha"><div class="cresce"><b>Assinatura</b><span>' + (temAssinatura() ? 'assinada' : 'falta') + '</span></div>' +
        '<span class="selo ' + (temAssinatura() ? 'ok' : 'atencao') + '">' + (temAssinatura() ? 'OK' : 'Falta') + '</span></div>' +
    '</div>' +
    '<div class="card"><p class="dica" style="margin:0">Ao concluir, o serviço vai para <b>Concluído</b>. ' +
    'Fotos e assinatura aparecem no serviço do escritório (Documentos). O relatório é montado na hora ' +
    'pelo botão "Relatório (compartilhar)", na tela de serviço concluído.</p></div>';
  }

  // ---------- passo final ----------
  function corpoFeito() {
    const cli = dados.cliente || {};
    return '<div class="card centro">' +
      '<div class="qrCheck" aria-hidden="true">' + Icone.svg('ok') + '</div>' +
      '<h2>Serviço concluído</h2>' +
      '<p class="dica">' + esc(cli.nome || 'Cliente') + ' · ' + esc(dados.servico.descricao || 'serviço') + '</p>' +
      '<p class="dica">O relatório é montado aqui na tela, com o checklist, as fotos e a assinatura. ' +
        'Depois é só compartilhar pelo WhatsApp ou imprimir.</p>' +
    '</div>' +
    '<button type="button" class="bt pri" id="sRelatorio">' + Icone.svg('documento') + ' Relatório (compartilhar)</button>';
  }

  // ---------- rodapé ----------
  function rodape() {
    if (passo === 'feito') {
      return '<button type="button" class="bt pri" id="sVoltarHoje">Voltar para Hoje</button>';
    }
    if (passo === 'chegada') {
      const emCampo = dados.servico.etapa === 'em_campo' || Fila.doServico(id).some(a => a.tipo === 'comecar');
      const podeComecar = dados.servico.etapa === 'agendado' || dados.servico.etapa === 'em_campo';
      // Sem a foto de início, o botão de ir para o checklist fica travado.
      const podeIr = podeComecar && temFotoInicio();
      return (podeComecar
          ? '<button type="button" class="bt pri" id="sComecar"' + (podeIr ? '' : ' disabled') + '>' +
            (emCampo ? Icone.svg('play') + ' Ir para o checklist' : Icone.svg('check') + ' Cheguei · começar') + '</button>'
          : '') +
        '<button type="button" class="bt sec2" id="sVoltarHoje">Voltar para Hoje</button>';
    }
    if (passo === 'checklist') {
      return '<button type="button" class="bt pri" id="sProximo">Próximo: fotos ' + Icone.svg('seta') + '</button>' +
        '<button type="button" class="bt sec2" id="sVoltar">Voltar</button>';
    }
    if (passo === 'fotos') {
      return '<button type="button" class="bt pri" id="sProximo">Próximo: assinatura ' + Icone.svg('seta') + '</button>' +
        '<button type="button" class="bt sec2" id="sVoltar">Voltar</button>';
    }
    if (passo === 'assinatura') {
      return '<button type="button" class="bt pri" id="sProximo">Próximo: concluir ' + Icone.svg('seta') + '</button>' +
        '<button type="button" class="bt sec2" id="sVoltar">Voltar</button>';
    }
    return '<button type="button" class="bt pri" id="sConcluir">' + Icone.svg('check') + ' Concluir serviço</button>' +
      '<button type="button" class="bt sec2" id="sVoltar">Voltar</button>';
  }

  // Guarda no aparelho o serviço já com o que foi respondido, para reabrir sem sinal.
  // Só textos e links (as fotos grandes ficam na fila, não aqui).
  function cacheLocal() {
    if (!dados) return;
    try {
      const copia = JSON.parse(JSON.stringify(dados));
      (copia.aparelhos || []).forEach(a => (a.itens || []).forEach(it => {
        const r = respostas[chave(a, it)];
        if (!r) return;
        it.resposta = r.resposta;
        it.numero = r.numero;
        it.texto = r.texto;
        it.foto_url = r.foto_url;
      }));
      Fila.cacheSalvar('servico_' + id, copia);
    } catch (e) { /* cache é conveniência; nunca impede o serviço */ }
  }

  // ---------- desenho ----------
  function desenhar() {
    if (!el || !dados) return;
    const cli = dados.cliente || {};
    const aps = dados.aparelhos || [];
    const sub = aps.length
      ? aps[0].tipo + (aps[0].local ? ' · ' + aps[0].local : '') + (aps.length > 1 ? ' +' + (aps.length - 1) : '')
      : 'Serviço';
    let corpo;
    if (passo === 'feito') corpo = corpoFeito();
    else if (passo === 'chegada') corpo = corpoChegada();
    else if (passo === 'checklist') corpo = corpoChecklist();
    else if (passo === 'fotos') corpo = corpoFotos();
    else if (passo === 'assinatura') corpo = corpoAssinatura();
    else corpo = corpoConcluir();

    el.innerHTML =
      App.cabecalho(cli.nome || 'Cliente', sub) +
      '<div class="sTopo"><button type="button" id="sHoje">' + Icone.svg('setaEsq') + ' Hoje</button></div>' +
      (veioDoCache ? '<div class="msg info">Sem sinal: mostrando o que ficou guardado neste celular.</div>' : '') +
      (passo !== 'feito' ? barraPassos() : '') +
      corpo +
      (aviso ? '<div class="msg err" role="alert">' + esc(aviso) + '</div>' : '') +
      rodape() +
      statusFilaHTML();

    ligar();
    cacheLocal();
  }

  function ligar() {
    const on = (seletor, ev, fn) => {
      const x = el.querySelector(seletor);
      if (x) x.addEventListener(ev, fn);
    };

    on('#sHoje', 'click', () => App.ir('hoje'));
    on('#sVoltarHoje', 'click', () => App.ir('hoje'));

    // Chegada
    on('#sFotoAntes', 'click', () => { campoFoto('antes').value = ''; campoFoto('antes').click(); });
    on('#sLerEtiqueta', 'click', lerEtiqueta);
    on('#sComecar', 'click', () => {
      if (dados.servico.etapa !== 'agendado' && dados.servico.etapa !== 'em_campo') {
        aviso = 'Este serviço ainda não está agendado. Fale com o escritório.';
        desenhar();
        return;
      }
      if (!temFotoInicio()) {
        aviso = 'Tire a foto de como o aparelho estava antes de começar.';
        desenhar();
        return;
      }
      if (dados.servico.etapa === 'agendado') {
        Fila.add('comecar', id, {});
        dados.servico.etapa = 'em_campo';
      }
      vai('checklist');
    });

    // Checklist
    el.querySelectorAll('[data-ap]').forEach(b => b.addEventListener('click', () => {
      apAtual = Number(b.dataset.ap) || 0;
      salvarRascunho();
      desenhar();
    }));
    on('#sVerTodos', 'click', () => { verTodos = !verTodos; desenhar(); });
    el.querySelectorAll('[data-ck]').forEach(b => b.addEventListener('click', () => marcar(b.dataset.ck, b.dataset.v)));
    el.querySelectorAll('[data-foto]').forEach(b => b.addEventListener('click', () => {
      const [apId, itemId] = b.dataset.foto.split('|');
      pedindoFoto = { aparelho: apId, item: itemId };
      campoFoto('item').value = '';
      campoFoto('item').click();
    }));
    el.querySelectorAll('.ckNum').forEach(inp => {
      if (inp.dataset.roleta) return;   // campo da temperatura: quem manda é a roleta
      inp.addEventListener('input', () => { const r = respostas[inp.dataset.num]; if (r) r.numero = inp.value; });
      inp.addEventListener('change', () => gravarNumero(inp.dataset.num, inp.value));
    });
    // Toque no campo de temperatura abre a roleta (o "Outra" aceita decimal e fora da faixa).
    el.querySelectorAll('[data-roleta]').forEach(b =>
      b.addEventListener('click', () => abrirRoletaNumero(b.dataset.num)));
    el.querySelectorAll('.ckTxt').forEach(inp => {
      inp.addEventListener('input', () => { const r = respostas[inp.dataset.txt]; if (r) r.texto = inp.value; });
      inp.addEventListener('change', () => gravarTexto(inp.dataset.txt, inp.value));
    });

    // Fotos e assinatura
    on('#sTirarFoto', 'click', () => { campoFoto('geral').value = ''; campoFoto('geral').click(); });
    on('#sLimpar', 'click', () => { const c = el.querySelector('#sCanvas'); if (c && c._limpar) c._limpar(); });

    // Navegação
    on('#sProximo', 'click', () => {
      if (passo === 'checklist') return vai('fotos');
      if (passo === 'fotos') return vai('assinatura');
      if (passo === 'assinatura') return salvarAssinaturaEVai();
    });
    on('#sVoltar', 'click', () => {
      const i = PASSOS.findIndex(p => p.id === passo);
      if (i > 0) vai(PASSOS[i - 1].id);
    });
    on('#sConcluir', 'click', concluir);
    on('#sRelatorio', 'click', async () => {
      const b = el.querySelector('#sRelatorio');
      if (!b) return;
      const texto = b.textContent;
      b.disabled = true;
      b.textContent = 'Montando o relatório…';
      try {
        b.disabled = true;
        b.textContent = 'Enviando o que falta…';
        await App.ocupado(Fila.enviar(), 'Enviando o que falta…');
        const pend = Fila.doServico(id);
        if (pend.length) {
          throw new Error('Ainda há ' + pend.length + ' envio(s) guardado(s) neste celular. ' +
            'Conecte-se à internet e toque em "Enviar agora" antes de gerar o relatório.');
        }
        b.textContent = 'Montando o relatório…';
        await Docs.ver('relatorio', id);
      } catch (e) {
        aviso = e.message || 'Não deu para montar o relatório.';
        desenhar();
        return;
      }
      if (document.contains(b)) { b.disabled = false; b.textContent = texto; }
    });
    on('#sEnviar', 'click', () => Fila.enviar());
    on('#sRecadoOk', 'click', () => Fila.limparRecados());

    if (passo === 'assinatura') montarCanvas();
  }

  // ---------- checklist: gravar ----------
  function marcar(k, v) {
    const par = k.split('|');
    const ap = (dados.aparelhos || []).find(a => String(a.id) === par[0]);
    const it = ap && (ap.itens || []).find(i => String(i.id) === par[1]);
    if (!ap || !it) return;
    const r = respostas[k];
    if (!r) return;

    // "Não OK" pede foto: guarda a escolha como pendente e abre a câmera na hora.
    // Só vira resposta de verdade depois que a foto existir.
    if (v === 'nok' && !r.foto_url && !r.foto_local) {
      r.pendente = 'nok';
      pedindoFoto = { aparelho: ap.id, item: it.id };
      campoFoto('item').value = '';
      campoFoto('item').click();
      desenhar();
      return;
    }
    r.pendente = null;
    r.resposta = v;
    Fila.add('resposta', id, {
      aparelho_id: ap.id, item_id: it.id, resposta: v,
      numero: numeroOuNull(r.numero), texto: r.texto || null
    }, k);
    aviso = '';
    desenhar();
  }

  // Roleta de temperatura: o valor escolhido entra na fila como qualquer outra resposta
  // (assim funciona sem sinal e sobe sozinho quando o sinal volta).
  async function abrirRoletaNumero(k) {
    const par = k.split('|');
    const ap = (dados.aparelhos || []).find(a => String(a.id) === par[0]);
    const it = ap && (ap.itens || []).find(i => String(i.id) === par[1]);
    const r = respostas[k];
    if (!ap || !it || !r) return;
    const v = await App.roleta({
      min: -5, max: 50, passo: 1,
      valor: r.numero,
      unidade: it.unidade || '°C',
      titulo: 'Temperatura'
    });
    if (v === null || v === undefined) return;
    const n = Number(v);
    if (!isFinite(n)) return;
    r.numero = n;
    Fila.add('resposta', id, {
      aparelho_id: ap.id, item_id: Number(par[1]), resposta: null,
      numero: n, texto: r.texto || null
    }, k);
    aviso = '';
    desenhar();
  }

  function gravarNumero(k, texto) {
    const par = k.split('|');
    const ap = (dados.aparelhos || []).find(a => String(a.id) === par[0]);
    const r = respostas[k];
    if (!ap || !r) return;
    const n = texto === '' ? null : App.numero(texto);
    if (texto !== '' && !isFinite(n)) { aviso = 'Número inválido. Use vírgula para os decimais.'; desenhar(); return; }
    r.numero = texto === '' ? null : n;
    Fila.add('resposta', id, {
      aparelho_id: ap.id, item_id: Number(par[1]), resposta: null,
      numero: n, texto: r.texto || null
    }, k);
    aviso = '';
  }

  function gravarTexto(k, texto) {
    const par = k.split('|');
    const ap = (dados.aparelhos || []).find(a => String(a.id) === par[0]);
    const r = respostas[k];
    if (!ap || !r) return;
    r.texto = texto;
    Fila.add('resposta', id, {
      aparelho_id: ap.id, item_id: Number(par[1]), resposta: null,
      numero: numeroOuNull(r.numero), texto: texto || null
    }, k);
    aviso = '';
  }

  // ---------- assinatura ----------
  function montarCanvas() {
    const c = el.querySelector('#sCanvas');
    if (!c) return;
    const largura = Math.max(240, Math.round(c.clientWidth || 600));
    const altura = 220;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    c.width = Math.round(largura * dpr);
    c.height = Math.round(altura * dpr);
    c.style.height = altura + 'px';
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.lineWidth = 2.6;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    g.strokeStyle = '#22343c';
    g.fillStyle = '#ffffff';

    let desenhando = false, sujo = false;
    function fundo() {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, largura, altura);
      g.fillStyle = '#22343c';
    }
    fundo();

    function pos(ev) {
      const r = c.getBoundingClientRect();
      return { x: ev.clientX - r.left, y: ev.clientY - r.top };
    }
    c.addEventListener('pointerdown', ev => {
      ev.preventDefault();
      desenhando = true;
      sujo = true;
      const p = pos(ev);
      g.beginPath();
      g.moveTo(p.x, p.y);
      try { c.setPointerCapture(ev.pointerId); } catch (e) { /* navegador antigo */ }
    });
    c.addEventListener('pointermove', ev => {
      if (!desenhando) return;
      ev.preventDefault();
      const p = pos(ev);
      g.lineTo(p.x, p.y);
      g.stroke();
    });
    const fim = () => { desenhando = false; };
    c.addEventListener('pointerup', fim);
    c.addEventListener('pointercancel', fim);
    c.addEventListener('pointerleave', fim);

    c._sujo = () => sujo;
    c._limpar = () => { fundo(); sujo = false; };
  }

  function salvarAssinaturaEVai() {
    const c = el.querySelector('#sCanvas');
    if (c && c._sujo && c._sujo()) {
      try {
        const png = c.toDataURL('image/png');
        Fila.add('assinatura', id, { nome: 'assinatura.png', arquivo: png }, 'assinatura');
        assinou = true;
      } catch (e) {
        aviso = 'Não deu para guardar a assinatura. Tente de novo.';
        desenhar();
        return;
      }
    } else if (!temAssinatura()) {
      aviso = 'Peça a assinatura do cliente antes de concluir.';
      desenhar();
      return;
    }
    vai('concluir');
  }

  // ---------- etiqueta livre (cartela) no serviço ----------
  // Lê o QR: se estiver livre, o técnico escolhe o aparelho do cliente do serviço;
  // se já estiver ligado, abre a ficha, como hoje.
  function lerEtiqueta() {
    Camera.abrir({
      aoLer: async codigo => {
        let r = null;
        try { r = await BD.qrResumo(codigo); }
        catch (e) { aviso = e.message || 'Não deu para consultar a etiqueta.'; desenhar(); return; }
        if (!r) { aviso = 'Etiqueta ' + codigo + ' não encontrada.'; desenhar(); return; }
        if (!r.livre) { App.ir('aparelho', { codigo: codigo }); return; }
        Etiquetas.ligar(codigo, {
          clienteId: dados.cliente.id,
          aparelhos: dados.aparelhos || []
        });
      }
    });
  }

  // ---------- concluir ----------
  function concluir() {
    if (!temFotoInicio()) {
      passo = 'chegada';
      aviso = 'Tire a foto de como o aparelho estava antes de começar.';
      salvarRascunho();
      desenhar();
      window.scrollTo(0, 0);
      return;
    }
    const pendentes = Object.keys(respostas).filter(k => respostas[k].pendente).length;
    if (pendentes) {
      passo = 'checklist';
      aviso = 'Falta a foto de ' + pendentes + ' item' + (pendentes > 1 ? 's' : '') + ' marcado' + (pendentes > 1 ? 's' : '') + ' como Não OK.';
      salvarRascunho();
      desenhar();
      window.scrollTo(0, 0);
      return;
    }
    if (!temAssinatura()) {
      passo = 'assinatura';
      aviso = 'Peça a assinatura do cliente antes de concluir.';
      salvarRascunho();
      desenhar();
      window.scrollTo(0, 0);
      return;
    }
    Fila.add('concluir', id, {});
    dados.servico.etapa = 'concluido';
    vai('feito');
  }

  // ---------- abrir ----------
  async function abrir(elNovo, ctxNovo, args) {
    el = elNovo;
    ctx = ctxNovo;
    id = args && args.id;
    dados = null;
    veioDoCache = false;
    erro = '';
    aviso = '';
    passo = 'chegada';
    apAtual = 0;
    assinou = false;
    pedindoFoto = null;
    verTodos = false;

    el.innerHTML = App.cabecalho('Serviço', 'Buscando…') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('servicos') + '</div><p>Buscando o serviço…</p></div>';

    if (!id) {
      el.innerHTML = App.cabecalho('Serviço', 'NG Ar Condicionado') +
        '<div class="card"><div class="msg err" role="alert">Serviço não informado.</div></div>' +
        '<button type="button" class="bt pri" id="sVoltarHoje">Voltar para Hoje</button>';
      ligar();
      return;
    }

    Fila.ligar();
    const r = Fila.rascunhoLer(id);
    if (r && r.passo && r.passo !== 'feito') passo = r.passo;
    if (r && typeof r.apAtual === 'number') apAtual = r.apAtual;

    try {
      dados = await BD.tecnicoServico(id);
      Fila.cacheSalvar('servico_' + id, dados);
    } catch (e) {
      const guardado = Fila.cacheLer('servico_' + id);
      if (guardado) { dados = guardado; veioDoCache = true; }
      else {
        el.innerHTML = App.cabecalho('Serviço', 'NG Ar Condicionado') +
          '<div class="card"><div class="msg err" role="alert">' + esc(e.message || 'Não deu para abrir o serviço.') + '</div>' +
          '<p class="dica">Sem internet, um serviço que nunca foi aberto neste celular não aparece.</p></div>' +
          '<button type="button" class="bt pri" id="sVoltarHoje">Voltar para Hoje</button>';
        ligar();
        return;
      }
    }
    if (el !== elNovo) return;   // a pessoa já saiu da tela

    // A fila local pode ter "começado" ou "concluído" o serviço antes do banco responder.
    const acoes = Fila.doServico(id);
    if (dados.servico.etapa === 'agendado' && acoes.some(a => a.tipo === 'comecar')) dados.servico.etapa = 'em_campo';
    if (acoes.some(a => a.tipo === 'concluir')) dados.servico.etapa = 'concluido';

    // A foto de início vem primeiro: sem ela o serviço não anda para o checklist
    // (nem por rascunho antigo).
    if (dados.servico.etapa === 'concluido') passo = 'feito';
    else if (!temFotoInicio()) passo = 'chegada';
    else if (passo === 'chegada' && dados.servico.etapa === 'em_campo') passo = 'checklist';

    montarRespostas();
    desenhar();
  }

  function fechar() {
    el = null;
    ctx = null;
    Camera.fechar(true);   // se a câmera do QR estava aberta, fecha junto
    // Tira os campos de foto escondidos que ficaram no body.
    ['sFoto_item', 'sFoto_antes', 'sFoto_geral'].forEach(nome => {
      const x = document.getElementById(nome);
      if (x) x.remove();
    });
    Fila.desligar();
  }

  // A fila mudou: atualiza só o rodapé (nunca redesenha a assinatura no meio do desenho).
  Fila.escutar(r => {
    if (!el || !document.contains(el)) return;
    const box = el.querySelector('#sFilaStatus');
    if (box) box.outerHTML = statusFilaHTML(r);
    const b = el.querySelector('#sEnviar');
    if (b) b.addEventListener('click', () => Fila.enviar());
    const o = el.querySelector('#sRecadoOk');
    if (o) o.addEventListener('click', () => Fila.limparRecados());
  });

  App.registrar({
    id: 'servico',
    titulo: 'Serviço',
    menu: 'hoje',
    pode: u => u.papel === 'tecnico' || u.papel === 'escritorio',
    abrir: abrir,
    fechar: fechar
  });
})();
