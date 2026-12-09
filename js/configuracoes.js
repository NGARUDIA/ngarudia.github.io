/* =====================================================================================
   configuracoes.js — a tela Configurações do escritório (tarefa 12).
   Seis abas (Estoque entrou na 2026-12-09.2), tudo salvando na hora (sem botão de salvar):
     • Empresa      — dados da NG, logo, validade/condições e rodapé dos documentos;
     • Equipe       — pessoas do escritório e técnicos, com criar, ativar/desativar e senha;
     • Checklists   — os modelos por tipo de aparelho (item, grupo, resposta, ordem…);
     • Preços       — serviços e valores usados como sugestão no orçamento do quadro;
     • Textos       — cláusulas do contrato e o rodapé dos documentos.
   Só o escritório entra (a RLS do banco é a tranca de verdade).
   ===================================================================================== */
const Configuracoes = (() => {
  const esc = App.esc;

  const ABAS = [
    { id: 'empresa',   nome: 'Empresa',   ico: 'predio' },
    { id: 'acessos',   nome: 'Acessos',   ico: 'clientes' },
    { id: 'checklists', nome: 'Checklists', ico: 'checagem' },
    { id: 'precos',    nome: 'Preços',    ico: 'dinheiro' },
    { id: 'estoque',   nome: 'Estoque',   ico: 'etiqueta' },
    { id: 'textos',    nome: 'Textos',    ico: 'documento' }
  ];
  const PAPEIS = { escritorio: 'Escritório', tecnico: 'Técnico', cliente: 'Cliente' };
  const TIPOS_RESPOSTA = [
    ['ok_nok_na', 'OK / Não OK / N.A.'],
    ['numero', 'Número com unidade'],
    ['texto', 'Texto'],
    ['foto', 'Foto']
  ];
  const PERIODOS = ['Mensal', 'Bimestral', 'Trimestral', 'Semestral', 'Anual'];
  // "Vale para" das cláusulas, como no sistema antigo (Clausulas.gs).
  const VALE_PARA = [
    ['Todos', 'Todos os contratos'],
    ['Serviço único', 'Serviço único'],
    ['Contínuo', 'Contínuo (mensal, PMOC…)'],
    ['PMOC', 'Só PMOC']
  ];

  let elAtual = null;
  let aba = 'empresa';
  let dados = null;          // { empresa, equipe, tipos, modelos, precos, clausulas }
  let tipoSel = null;        // checklist aberto na aba Checklists
  let pendenteEmp = {};      // campos da empresa ainda não gravados
  let esperas = {};          // debounce por campo/item (salva na hora sem 1 pedido por letra)
  let statusTxt = '';
  let statusTipo = 'ok';
  let filtroAcesso = 'todos';   // Todos · Escritório · Técnico · Cliente
  let buscaAcesso = '';

  // ---------- peças pequenas ----------
  function status(txt, tipo) {
    statusTxt = txt || '';
    statusTipo = tipo || 'ok';
    const s = elAtual && elAtual.querySelector('#cfgStatus');
    if (!s) return;
    s.textContent = statusTxt;
    s.className = 'cfgStatus ' + (statusTxt ? (statusTipo === 'err' ? 'err' : 'ok') : 'hide');
  }

  function agenda(chave, fn, ms) {
    clearTimeout(esperas[chave]);
    esperas[chave] = setTimeout(() => {
      delete esperas[chave];
      fn();
    }, ms || 650);
  }

  function numeroTexto(v) {
    const n = Number(v);
    return isFinite(n) && n ? String(n).replace('.', ',') : '';
  }

  function senhaProvisoria() {
    const n = new Uint32Array(1);
    try { crypto.getRandomValues(n); } catch (e) { n[0] = Math.floor(Math.random() * 1000000000); }
    return 'NG' + String(n[0] % 1000000).padStart(6, '0');
  }

  function usuarioDe(nome) {
    const base = App.normaliza(nome).replace(/[^a-z0-9]+/g, '').slice(0, 24);
    return base.length >= 2 ? base : '';
  }

  function opcoes(lista, atual) {
    return lista.map(x => {
      const v = Array.isArray(x) ? x[0] : x;
      const n = Array.isArray(x) ? x[1] : x;
      return '<option value="' + esc(v) + '"' + (String(atual) === String(v) ? ' selected' : '') + '>' + esc(n) + '</option>';
    }).join('');
  }

  // Opções do menu flutuante (o mesmo do resto do sistema) a partir das listas acima.
  function listaMenu(lista) {
    return lista.map(x => ({ v: Array.isArray(x) ? x[0] : x, t: Array.isArray(x) ? x[1] : x }));
  }
  function rotuloResposta(v) {
    const achou = TIPOS_RESPOSTA.find(x => x[0] === v);
    return achou ? achou[1] : (v || 'OK / Não OK / N.A.');
  }

  function confirmar(titulo, texto, rotulo, aoConfirmar) {
    const j = App.janela(
      '<h2>' + esc(titulo) + '</h2>' +
      '<p>' + esc(texto) + '</p>' +
      '<div class="etapaBt">' +
        '<button type="button" class="bt sec2" id="cNao">Cancelar</button>' +
        '<button type="button" class="bt pri" id="cSim">' + esc(rotulo) + '</button>' +
      '</div>'
    );
    j.el.querySelector('#cNao').addEventListener('click', j.fechar);
    j.el.querySelector('#cSim').addEventListener('click', async () => {
      const b = j.el.querySelector('#cSim');
      b.disabled = true;
      try {
        await aoConfirmar();
        j.fechar();
      } catch (e) {
        b.disabled = false;
        status(e.message || 'Não deu para fazer isso.', 'err');
      }
    });
  }

  // ---------- abrir e carregar ----------
  async function abrir(el, ctx, args) {
    elAtual = el;
    editando = false;
    if (args && args.aba && ABAS.some(a => a.id === args.aba)) aba = args.aba;
    el.innerHTML = App.cabecalho('Configurações', 'Escritório') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('config') + '</div>' +
      '<p>Buscando as configurações…</p></div>';
    try {
      const [emp, eq, tipos, modelos, precos, clausulas] = await Promise.all([
        BD.empresa(), BD.pessoasTodas(), BD.tiposChecklist(),
        BD.modelosTodos(), BD.precos(), BD.clausulas()
      ]);
      dados = {
        empresa: emp || { nome: 'NG Ar Condicionado' },
        equipe: eq || [],
        tipos: tipos || [],
        modelos: modelos || [],
        precos: precos || [],
        clausulas: clausulas || []
      };
      juntarTipos();
      if (!tipoSel || !dados.tipos.some(t => t.nome === tipoSel)) {
        tipoSel = dados.tipos.length ? dados.tipos[0].nome : null;
      }
      status('', 'ok');
      render();
    } catch (e) {
      const m = String(e.message || e);
      const faltaSql = /does not exist|relation|schema cache|não existe/i.test(m);
      erroTela(el, faltaSql
        ? 'A tela Configurações precisa que o sql/13-configuracoes.sql já tenha rodado no Supabase. (' + m + ')'
        : (m || 'Não deu para buscar as configurações.'));
    }
  }

  function erroTela(el, txt) {
    el.innerHTML = App.cabecalho('Configurações', 'Escritório') +
      '<div class="card"><div class="msg err" role="alert">' + esc(txt) + '</div></div>' +
      '<button type="button" class="bt sec2" id="cfgTentar">Tentar de novo</button>';
    el.querySelector('#cfgTentar').addEventListener('click', () => App.ir('config'));
  }

  function juntarTipos() {
    const vistos = {};
    dados.tipos.forEach(t => { vistos[t.nome] = true; });
    dados.modelos.forEach(m => {
      if (!vistos[m.modelo]) {
        dados.tipos.push({ nome: m.modelo, ordem: 100 });
        vistos[m.modelo] = true;
      }
    });
    dados.tipos.sort((a, b) => (Number(a.ordem) - Number(b.ordem)) || a.nome.localeCompare(b.nome, 'pt-BR'));
  }

  // Trava de edição (pedido do Irving): Empresa, Checklists, Preços e Textos salvam na hora,
  // então os campos abrem travados e só liberam com a chave "Editar". Toda vez que a tela
  // abre, volta travado.
  const ABAS_TRAVADAS = ['empresa', 'checklists', 'precos', 'textos'];
  let editando = false;

  function render() {
    if (!elAtual) return;
    const travavel = ABAS_TRAVADAS.indexOf(aba) >= 0;
    const corpo = '<div class="cfgAbas" role="tablist">' +
      ABAS.map(a => '<button type="button" data-aba="' + a.id + '"' +
        (aba === a.id ? ' class="on"' : '') + '>' + Icone.svg(a.ico) + esc(a.nome) + '</button>').join('') +
      '</div>' +
      '<div id="cfgStatus" class="cfgStatus ' + (statusTxt ? (statusTipo === 'err' ? 'err' : 'ok') : 'hide') + '">' + esc(statusTxt) + '</div>' +
      (travavel
        ? '<label class="cfgEditar' + (editando ? ' on' : '') + '"><input type="checkbox" id="cfgEditar"' + (editando ? ' checked' : '') + '>' +
            '<span class="chave" aria-hidden="true"></span>' +
            '<span>' + (editando ? 'Editando: as mudanças salvam na hora' : 'Travado para não mudar sem querer. Ligue para editar.') + '</span></label>'
        : '') +
      '<fieldset class="cfgTrava" id="cfgCampos"' + (travavel && !editando ? ' disabled' : '') + '><div id="cfgCorpo"></div></fieldset>';

    elAtual.innerHTML = App.cabecalho('Configurações', 'Escritório') + corpo;
    elAtual.querySelectorAll('[data-aba]').forEach(b => b.addEventListener('click', () => {
      aba = b.dataset.aba;
      render();
    }));
    const chave = elAtual.querySelector('#cfgEditar');
    if (chave) chave.addEventListener('change', () => {
      editando = chave.checked;
      const fs = elAtual.querySelector('#cfgCampos');
      if (fs) fs.disabled = !editando;
      const rot = chave.closest('.cfgEditar');
      rot.classList.toggle('on', editando);
      rot.querySelector('span:last-child').textContent = editando
        ? 'Editando: as mudanças salvam na hora' : 'Travado para não mudar sem querer. Ligue para editar.';
    });

    if (aba === 'empresa') renderEmpresa();
    else if (aba === 'acessos') renderAcessos();
    else if (aba === 'checklists') renderChecklists();
    else if (aba === 'precos') renderPrecos();
    else if (aba === 'estoque') renderEstoque();
    else renderTextos();
  }

  function corpoEl() { return elAtual.querySelector('#cfgCorpo'); }

  // ---------- EMPRESA ----------
  function campoEmp(rotulo, campo, valor, tipo, dica) {
    return '<label for="emp' + campo + '">' + esc(rotulo) + '</label>' +
      '<input id="emp' + campo + '" data-emp="' + campo + '" type="' + (tipo || 'text') + '" value="' + esc(valor || '') + '">' +
      (dica ? '<p class="dica">' + esc(dica) + '</p>' : '');
  }

  function renderEmpresa() {
    const e = dados.empresa || {};
    const n = Number(e.validade_orcamento) || 7;
    const corpo = corpoEl();
    corpo.innerHTML =
      // O espaço do Drive fica no topo: o alerta precisa aparecer sem rolar a tela.
      '<div class="card" id="cfgDrive"><p class="dica" style="margin:0">Conferindo o espaço do Drive…</p></div>' +
      '<p class="dica cfgRecado">' + Icone.svg('globo') + ' Telefone, WhatsApp, endereço e Instagram aparecem no site.</p>' +
      '<div class="card">' +
        campoEmp('Nome da empresa', 'nome', e.nome) +
        '<div class="grid2">' +
          '<div>' + campoEmp('CNPJ', 'cnpj', e.cnpj) + '</div>' +
          '<div>' + campoEmp('Telefone', 'telefone', e.telefone, 'tel') + '</div>' +
        '</div>' +
        '<div class="grid2">' +
          '<div>' + campoEmp('WhatsApp (só números com DDD)', 'whatsapp', e.whatsapp, 'tel') + '</div>' +
          '<div>' + campoEmp('E-mail', 'email', e.email, 'email') + '</div>' +
        '</div>' +
        campoEmp('Endereço', 'endereco', e.endereco) +
        campoEmp('Atendimento (horários)', 'atendimento', e.atendimento, 'text', 'Ex.: Segunda a sexta, das 8h às 18h. Aparece no site.') +
        '<div class="grid2">' +
          '<div>' + campoEmp('Instagram', 'instagram', e.instagram, 'text', '@ da NG') + '</div>' +
          '<div>' + campoEmp('PIX (chave)', 'pix', e.pix, 'text', 'Aparece no orçamento, no recibo e na cobrança.') + '</div>' +
        '</div>' +
        '<div class="grid2">' +
          '<div>' + campoEmp('Cidade do PIX', 'pix_cidade', e.pix_cidade, 'text', 'Ex.: UBERLANDIA (o QR Code não aceita acento).') + '</div>' +
          '<div>' + campoEmp('WhatsApp do contador', 'whatsapp_contador', e.whatsapp_contador, 'tel', 'Só números com DDD.') + '</div>' +
        '</div>' +
        '<div class="grid2">' +
          '<div>' + campoEmp('Cidade (recibo e documentos)', 'cidade', e.cidade || 'Uberlândia', 'text', 'Sai no recibo: "Uberlândia, 7 de dezembro de 2026".') + '</div>' +
          '<div>' + campoEmp('Responsável técnico', 'responsavel_tecnico', e.responsavel_tecnico, 'text', 'Assina o relatório.') + '</div>' +
        '</div>' +
        campoEmp('Registro do responsável técnico (CFT/CREA)', 'registro_rt', e.registro_rt, 'text', 'Aparece embaixo do nome no relatório.') +
        '<label>Validade do orçamento</label>' +
        '<button type="button" class="cfgValidade" id="cfgValidade">' + n + ' dias ' + Icone.svg('baixo') + '</button>' +
        '<p class="dica">Toque para escolher na roleta. Vale para os próximos orçamentos.</p>' +
        '<label for="empCondicoes">Condições do orçamento</label>' +
        '<textarea id="empCondicoes" data-emp="condicoes">' + esc(e.condicoes || '') + '</textarea>' +
        '<label for="empRodape">Rodapé dos documentos</label>' +
        '<textarea id="empRodape" data-emp="rodape">' + esc(e.rodape || '') + '</textarea>' +
        '<p class="dica">Sai no pé do relatório, do orçamento e do recibo.</p>' +
      '</div>' +
      '<div class="rot">Logo</div>' +
      '<div class="card cfgLogoCard">' +
        (e.logo_url
          ? '<img class="cfgLogo" src="' + esc(e.logo_url) + '" alt="Logo da empresa">'
          : '<div class="cfgLogoVazio">' + Icone.svg('foto') + '<span>Sem logo</span></div>') +
        '<input type="file" id="cfgLogoArq" accept="image/*" class="hide">' +
        '<button type="button" class="bt sec2" id="cfgLogoBt">' + Icone.svg('enviar') + ' Enviar logo</button>' +
        (e.logo_url ? '<button type="button" class="bt sec2" id="cfgLogoTirar">Tirar logo</button>' : '') +
        '<p class="dica">A imagem é diminuída aqui no navegador e guardada no banco (até 150 KB).</p>' +
      '</div>';

    corpo.querySelectorAll('[data-emp]').forEach(campo => {
      campo.addEventListener('input', () => {
        const k = campo.dataset.emp;
        if (k === 'nome' && campo.value.trim().length < 2) {
          status('O nome da empresa precisa de pelo menos 2 letras.', 'err');
          return;
        }
        dados.empresa[k] = campo.value;
        pendenteEmp[k] = campo.value;
        status('Salvando…', 'ok');
        agenda('emp', salvarEmpresa);
      });
    });

    corpo.querySelector('#cfgValidade').addEventListener('click', async () => {
      const v = await App.roleta({
        min: 1, max: 90, passo: 1, valor: n, unidade: 'dias',
        titulo: 'Validade do orçamento'
      });
      if (v === null) return;
      dados.empresa.validade_orcamento = v;
      pendenteEmp.validade_orcamento = v;
      status('Salvando…', 'ok');
      agenda('emp', salvarEmpresa, 10);
      renderEmpresa();
    });

    ligaLogo();
    espacoDrive();
  }

  // ---------- Espaço do Drive (fotos e assinaturas) ----------
  // As fotos do técnico vão para o Drive da conta do ajudante. Se ele encher, o Google recusa
  // os arquivos e eles ficam presos na fila do celular. O alerta aparece a partir de 80%.
  function bytesTexto(b) {
    const gb = Number(b || 0) / 1073741824;
    if (gb >= 1) return gb.toFixed(gb >= 10 ? 0 : 1).replace('.', ',') + ' GB';
    return Math.round(Number(b || 0) / 1048576) + ' MB';
  }

  async function espacoDrive() {
    const box = elAtual && elAtual.querySelector('#cfgDrive');
    if (!box) return;
    if (!BD.ajudanteLigado) {
      box.innerHTML = '<p class="dica" style="margin:0">O ajudante (Google) ainda não está ligado.</p>';
      return;
    }
    let r;
    try { r = await BD.ajudante('espacoDrive', {}); }
    catch (e) {
      box.innerHTML = '<p class="dica" style="margin:0">Não deu para conferir o Drive agora. ' +
        (/desconhecida/i.test(e.message || '') ? 'Falta publicar a versão nova do ajudante.' : esc(e.message || '')) + '</p>';
      return;
    }
    if (!document.contains(box)) return;
    const limite = Number(r && r.limite) || 0;
    if (!limite) {
      box.innerHTML = '<div class="linha"><div class="cresce"><b>' + bytesTexto(r && r.usado) + ' usados</b>' +
        '<span>Esta conta do Google não tem limite de espaço.</span></div></div>';
      return;
    }
    const pct = Number(r.pct) || 0;
    const nivel = pct >= 95 ? 'ruim' : pct >= 80 ? 'atencao' : '';
    box.innerHTML =
      (nivel
        ? '<div class="msg ' + (nivel === 'ruim' ? 'err' : 'atencao') + '" role="alert" style="margin-top:0">' +
            (nivel === 'ruim'
              ? 'O Drive está quase cheio. As fotos do técnico podem parar de subir. Libere espaço ou aumente o plano do Google.'
              : 'O Drive já passou de 80%. Vale liberar espaço ou aumentar o plano do Google logo.') +
          '</div>'
        : '') +
      '<div class="linha"><div class="cresce"><b>Espaço do Drive: ' + bytesTexto(r.usado) + ' de ' + bytesTexto(limite) + '</b>' +
        '<span>' + String(pct).replace('.', ',') + '% usado · sobram ' + bytesTexto(r.livre) + '</span></div></div>' +
      '<div class="barraUso ' + nivel + '"><i style="width:' + Math.min(100, pct) + '%"></i></div>' +
      '<p class="dica" style="margin-top:6px">Fotos e assinaturas dos serviços ficam neste Drive.</p>';
  }

  function ligaLogo() {
    const b = elAtual.querySelector('#cfgLogoBt');
    const arq = elAtual.querySelector('#cfgLogoArq');
    const tirar = elAtual.querySelector('#cfgLogoTirar');
    if (!b || !arq) return;
    b.addEventListener('click', () => arq.click());
    arq.addEventListener('change', async () => {
      const f = arq.files && arq.files[0];
      arq.value = '';
      if (!f) return;
      status('Preparando a imagem…', 'ok');
      try {
        const url = await imagemPequena(f);
        dados.empresa.logo_url = url;
        b.disabled = true;
        await BD.empresaSalvar({ logo_url: url });
        try { Docs.limparCache(); } catch (e) { /* a tela funciona sem o cache */ }
        status('Logo salvo.', 'ok');
        renderEmpresa();
      } catch (e) {
        status(e.message || 'Não deu para usar a imagem.', 'err');
        b.disabled = false;
      }
    });
    if (tirar) tirar.addEventListener('click', async () => {
      tirar.disabled = true;
      try {
        await BD.empresaSalvar({ logo_url: null });
        dados.empresa.logo_url = null;
        try { Docs.limparCache(); } catch (e) { /* sem cache */ }
        status('Logo tirado.', 'ok');
        renderEmpresa();
      } catch (e) {
        status(e.message || 'Não deu para tirar o logo.', 'err');
        tirar.disabled = false;
      }
    });
  }

  // Deixa a imagem pequena (data URL) sem passar de ~150 KB, direto no navegador.
  function imagemPequena(file) {
    return new Promise((ok, erro) => {
      if (!file || !/^image\//.test(String(file.type || ''))) {
        return erro(new Error('Escolha um arquivo de imagem (PNG, JPG…).'));
      }
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        const limite = 150 * 1024;
        let maxLado = Math.min(600, Math.max(img.naturalWidth, img.naturalHeight) || 600);
        let qualidade = 0.85;

        function desenhar(lado, q) {
          let w = img.naturalWidth, h = img.naturalHeight;
          if (w >= h && w > lado) { h = Math.round(h * lado / w); w = lado; }
          else if (h > w && h > lado) { w = Math.round(w * lado / h); h = lado; }
          const c = document.createElement('canvas');
          c.width = Math.max(1, w);
          c.height = Math.max(1, h);
          const ctx = c.getContext('2d');
          // Fundo branco: o logo pode ter transparência e o JPEG não guarda transparência.
          ctx.fillStyle = '#fff';
          ctx.fillRect(0, 0, c.width, c.height);
          ctx.drawImage(img, 0, 0, c.width, c.height);
          return c.toDataURL('image/jpeg', q);
        }

        let data = desenhar(maxLado, qualidade);
        while (data.length > limite && qualidade > 0.45) {
          qualidade -= 0.1;
          data = desenhar(maxLado, qualidade);
        }
        while (data.length > limite && maxLado > 160) {
          maxLado = Math.round(maxLado * 0.8);
          qualidade = 0.8;
          data = desenhar(maxLado, qualidade);
        }
        if (data.length > limite) {
          return erro(new Error('A imagem ficou grande demais mesmo depois de diminuir. Use uma foto menor.'));
        }
        ok(data);
      };
      img.onerror = () => { URL.revokeObjectURL(url); erro(new Error('Não deu para ler a imagem.')); };
      img.src = url;
    });
  }

  async function salvarEmpresa() {
    const campos = Object.assign({}, pendenteEmp);
    pendenteEmp = {};
    if (!Object.keys(campos).length) return;
    try {
      status('Salvando…', 'ok');
      await BD.empresaSalvar(campos);
      try { Docs.limparCache(); } catch (e) { /* sem cache */ }
      try { Pix.limparCache(); } catch (e) { /* sem cache */ }
      status('Salvo.', 'ok');
    } catch (e) {
      Object.keys(campos).forEach(k => { if (!(k in pendenteEmp)) pendenteEmp[k] = campos[k]; });
      status(e.message || 'Não deu para salvar os dados da empresa.', 'err');
    }
  }

  // ---------- ACESSOS (equipe + clientes num lugar só) ----------
  const CHIPS_ACESSO = [
    ['todos', 'Todos'], ['escritorio', 'Escritório'], ['tecnico', 'Técnico'], ['cliente', 'Cliente']
  ];

  function pessoasAcesso() {
    const alvo = App.normaliza(buscaAcesso).trim();
    return (dados.equipe || []).filter(p => {
      if (filtroAcesso !== 'todos' && p.papel !== filtroAcesso) return false;
      if (!alvo) return true;
      return App.normaliza([p.nome, p.usuario, p.cliente_nome].filter(Boolean).join(' ')).indexOf(alvo) >= 0;
    });
  }

  function linhaAcesso(p, eu) {
    const souEu = eu && p.id === eu.id;
    const tipo = PAPEIS[p.papel] || p.papel;
    const cliente = p.papel === 'cliente' && p.cliente_nome ? ' · ' + p.cliente_nome : '';
    const ehCliente = p.papel === 'cliente';
    return '<div class="cfgPessoa ' + (p.ativo ? '' : 'cfgOff') + '">' +
      '<div class="cresce"><b>' + esc(p.nome) + '</b>' +
        '<span>' + esc(p.usuario) + ' · ' + esc(tipo) + esc(cliente) +
        (p.trocar_senha ? ' · senha provisória' : '') +
        (p.auth_id ? '' : ' · conta ainda não criada') + '</span></div>' +
      (p.ativo ? '<span class="selo ok">Ativo</span>' : '<span class="selo ruim">Desativado</span>') +
      '<button type="button" class="miniBt" data-senha="' + esc(p.id) + '">Redefinir senha</button>' +
      '<button type="button" class="miniBt" data-ativar="' + esc(p.id) + '" data-novo="' + (p.ativo ? '0' : '1') + '"' +
        (souEu && p.ativo ? ' disabled title="Você não pode desativar o seu próprio usuário"' : '') + '>' +
        (p.ativo ? 'Desativar' : 'Ativar') + '</button>' +
      (ehCliente
        ? (p.cliente_id
            ? '<button type="button" class="miniBt" data-abrir-cliente="' + esc(p.cliente_id) + '">Abrir cliente</button>'
            : '')
        : '<button type="button" class="miniBt" data-tipo="' + esc(p.id) + '"' +
            (souEu ? ' disabled title="Você não pode trocar o seu próprio tipo"' : '') + '>Trocar tipo</button>') +
    '</div>';
  }

  function renderAcessos() {
    const eu = App.ctx() && App.ctx().usuario;
    const corpo = corpoEl();
    corpo.innerHTML =
      '<div class="busca">' +
        '<input id="acBusca" type="search" placeholder="Buscar por nome, usuário ou cliente" value="' + esc(buscaAcesso) + '" aria-label="Buscar acesso">' +
        '<button type="button" class="bt pri" id="cfgNovaPessoa">+ Nova pessoa</button>' +
      '</div>' +
      '<div class="cfgAbas" role="tablist">' +
        CHIPS_ACESSO.map(x => '<button type="button" data-acesso="' + x[0] + '"' +
          (filtroAcesso === x[0] ? ' class="on"' : '') + '>' + esc(x[1]) + '</button>').join('') +
      '</div>' +
      '<div id="acLista"></div>' +
      '<p class="dica centro">Desativar não apaga ninguém: os serviços e o histórico continuam.</p>';

    function pintaLista() {
      const lista = pessoasAcesso();
      const box = corpo.querySelector('#acLista');
      box.innerHTML = '<div class="card lista">' +
        (lista.length
          ? lista.map(p => linhaAcesso(p, eu)).join('')
          : '<p class="dica">Ninguém encontrado com esse filtro.</p>') +
        '</div>';
      ligarLinhas(box);
    }

    corpo.querySelector('#acBusca').addEventListener('input', ev => {
      buscaAcesso = ev.target.value;
      pintaLista();
    });
    corpo.querySelectorAll('[data-acesso]').forEach(b => b.addEventListener('click', () => {
      filtroAcesso = b.dataset.acesso;
      corpo.querySelectorAll('[data-acesso]').forEach(x => x.classList.toggle('on', x === b));
      pintaLista();
    }));
    corpo.querySelector('#cfgNovaPessoa').addEventListener('click', formPessoa);
    pintaLista();
  }

  function ligarLinhas(box) {
    box.querySelectorAll('[data-ativar]').forEach(b => b.addEventListener('click', () => {
      const p = (dados.equipe || []).find(x => x.id === b.dataset.ativar);
      if (!p) return;
      const novo = b.dataset.novo === '1';
      if (!novo) {
        confirmar('Desativar acesso',
          'Desativar ' + p.nome + '? Essa pessoa não consegue mais entrar, mas o histórico dela continua.',
          'Desativar', () => mudarAtivo(p, false));
      } else {
        mudarAtivo(p, true);
      }
    }));

    box.querySelectorAll('[data-senha]').forEach(b => b.addEventListener('click', () => {
      const p = (dados.equipe || []).find(x => x.id === b.dataset.senha);
      if (p) redefinirSenha(p);
    }));

    box.querySelectorAll('[data-tipo]').forEach(b => b.addEventListener('click', () => {
      const p = (dados.equipe || []).find(x => x.id === b.dataset.tipo);
      if (!p) return;
      App.menuFlutuante(b, [
        { v: 'escritorio', t: 'Escritório', d: 'Vê e cuida de tudo' },
        { v: 'tecnico', t: 'Técnico', d: 'Vê só os serviços dele' }
      ], p.papel, async v => {
        if (v === p.papel) return;
        try {
          await App.ocupado(BD.pessoaPapel(p.id, v), 'Trocando o tipo…');
          p.papel = v;
          render();
          status(p.nome + ' agora é ' + (PAPEIS[v] || v) + '.', 'ok');
        } catch (e) {
          status(e.message || 'Não deu para trocar o tipo.', 'err');
        }
      });
    }));

    box.querySelectorAll('[data-abrir-cliente]').forEach(b => b.addEventListener('click', () => {
      App.ir('clientes', { clienteId: b.dataset.abrirCliente });
    }));
  }

  async function recarregarEquipe() {
    dados.equipe = await BD.pessoasTodas();
  }

  async function mudarAtivo(p, novo) {
    try {
      if (p.papel === 'cliente') await BD.clienteAcessoAtivar(p.id, novo);
      else await BD.equipeAtivar(p.id, novo);
      p.ativo = novo;
      render();
      status(novo ? 'Acesso ativado.' : 'Acesso desativado. O histórico continua.', 'ok');
    } catch (e) {
      status(e.message || 'Não deu para alterar o acesso.', 'err');
    }
  }

  function formPessoa() {
    const j = App.janela(
      '<h2>Nova pessoa</h2>' +
      '<label for="pNome">Nome</label><input id="pNome" data-maiuscula placeholder="Nome de quem vai entrar">' +
      '<label for="pUsuario">Usuário</label><input id="pUsuario" autocapitalize="none" spellcheck="false" placeholder="ex.: thais">' +
      '<p class="dica">Só letras minúsculas, números, ponto, traço ou sublinhado (2 a 30).</p>' +
      '<label for="pPapel">Papel</label><select id="pPapel">' +
        '<option value="escritorio">Escritório</option><option value="tecnico">Técnico</option>' +
      '</select>' +
      '<div class="msg hide" id="pMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="pSalvar">Cadastrar</button>' +
      '<button type="button" class="bt sec2" id="pFechar">Cancelar</button>'
    );
    const nome = j.el.querySelector('#pNome');
    const usuario = j.el.querySelector('#pUsuario');
    const msg = j.el.querySelector('#pMsg');
    let mexeuUsuario = false;

    nome.addEventListener('input', () => {
      if (!mexeuUsuario) usuario.value = usuarioDe(nome.value);
    });
    usuario.addEventListener('input', () => { mexeuUsuario = true; });
    j.el.querySelector('#pFechar').addEventListener('click', j.fechar);

    j.el.querySelector('#pSalvar').addEventListener('click', async () => {
      const n = nome.value.trim();
      const u = usuario.value.trim().toLowerCase();
      if (n.length < 2) { msg.textContent = 'Escreva o nome da pessoa.'; msg.className = 'msg err'; return; }
      if (!/^[a-z0-9._-]{2,30}$/.test(u)) {
        msg.textContent = 'Usuário inválido. Use letras minúsculas, números, ponto, traço ou sublinhado.';
        msg.className = 'msg err';
        return;
      }
      const b = j.el.querySelector('#pSalvar');
      b.disabled = true;
      let nova;
      try {
        nova = await BD.equipeNova({ nome: n, usuario: u, papel: j.el.querySelector('#pPapel').value });
      } catch (e) {
        msg.textContent = e.message || 'Não deu para cadastrar a pessoa.';
        msg.className = 'msg err';
        b.disabled = false;
        return;
      }
      j.fechar();
      try { await recarregarEquipe(); } catch (e) { /* a tela recarrega no próximo abrir */ }
      render();
      status('Pessoa cadastrada: ' + n + '.', 'ok');

      if (nova.auth_id) {
        status('Pessoa cadastrada. Ela já tinha conta de acesso; use "Redefinir senha" se precisar.', 'ok');
        return;
      }
      if (!BD.ajudanteLigado) {
        mostraPassos(nova.usuario, 'A pessoa foi cadastrada. Falta criar a conta de acesso no Supabase:');
        return;
      }
      const senha = senhaProvisoria();
      try {
        await App.ocupado(BD.ajudante('criarConta', { login: nova.usuario, senha: senha }), 'Criando a conta…');
        mostraSenha(nova.usuario, senha, 'Conta criada. No primeiro acesso o sistema pede para a pessoa trocar a senha.');
      } catch (e) {
        mostraPassos(nova.usuario, 'A pessoa foi cadastrada, mas a conta não foi criada: ' +
          (e.message || 'erro no ajudante') + '.');
      }
    });
  }

  function mostraSenha(usuario, senha, texto) {
    const j = App.janela(
      '<h2>Acesso de ' + esc(usuario) + '</h2>' +
      '<p>Passe o usuário e a senha provisória:</p>' +
      '<div class="acesso">' +
        '<span class="dica">Usuário</span><div class="usuario">' + esc(usuario) + '</div>' +
        '<span class="dica">Senha provisória</span><div class="senha">' + esc(senha) + '</div>' +
      '</div>' +
      '<p class="dica">' + esc(texto) + '</p>' +
      '<button type="button" class="bt pri" id="aEntendi">Entendi</button>'
    );
    j.el.querySelector('#aEntendi').addEventListener('click', j.fechar);
  }

  function mostraPassos(usuario, texto) {
    const email = String(usuario || '').trim().toLowerCase() + '@ng-ar.invalid';
    const j = App.janela(
      '<h2>Conta de acesso</h2>' +
      '<p>' + esc(texto) + '</p>' +
      '<div class="cfgPassos">' +
        '<p><b>1.</b> Abra o Supabase e entre no projeto da NG.</p>' +
        '<p><b>2.</b> Vá em <b>Authentication &gt; Users &gt; Add user</b>.</p>' +
        '<p><b>3.</b> E-mail <b>' + esc(email) + '</b> e uma senha provisória.</p>' +
        '<p><b>4.</b> Marque <b>Auto Confirm User</b> e salve.</p>' +
      '</div>' +
      '<p class="dica">O banco liga a conta à pessoa sozinho. No primeiro acesso ela troca a senha.</p>' +
      '<button type="button" class="bt pri" id="aEntendi">Entendi</button>'
    );
    j.el.querySelector('#aEntendi').addEventListener('click', j.fechar);
  }

  function mostraResetSemAjudante(p) {
    const email = String(p.usuario || '').trim().toLowerCase() + '@ng-ar.invalid';
    const j = App.janela(
      '<h2>Redefinir senha</h2>' +
      '<p>Sem o ajudante ligado, a senha é trocada no próprio Supabase:</p>' +
      '<div class="cfgPassos">' +
        '<p><b>1.</b> Abra o Supabase e vá em <b>Authentication &gt; Users</b>.</p>' +
        '<p><b>2.</b> Ache o e-mail <b>' + esc(email) + '</b>.</p>' +
        '<p><b>3.</b> Abra o usuário e use a opção de definir/redefinir a senha.</p>' +
      '</div>' +
      '<p class="dica">Não use "enviar e-mail": esse endereço @ng-ar.invalid não existe de verdade. ' +
        'Se precisar, exclua esse usuário e crie de novo com <b>Add user</b> e <b>Auto Confirm User</b>.</p>' +
      '<button type="button" class="bt pri" id="aEntendi">Entendi</button>'
    );
    j.el.querySelector('#aEntendi').addEventListener('click', j.fechar);
  }

  async function redefinirSenha(p) {
    if (!BD.ajudanteLigado) {
      mostraResetSemAjudante(p);
      return;
    }
    const senha = senhaProvisoria();
    status('Gerando a senha…', 'ok');
    try {
      await App.ocupado(BD.ajudante('redefinirSenha', { usuario_id: p.id, senha: senha }), 'Gerando a senha…');
      status('Senha nova gerada.', 'ok');
      mostraSenha(p.usuario, senha, 'Passe a senha provisória. No próximo acesso o sistema pede para trocar.');
    } catch (e) {
      status(e.message || 'Não deu para redefinir a senha.', 'err');
    }
  }

  // ---------- CHECKLISTS ----------
  function renderChecklists() {
    const corpo = corpoEl();
    const itens = dados.modelos
      .filter(m => m.modelo === tipoSel)
      .sort((a, b) => (Number(a.ordem) - Number(b.ordem)) || (Number(a.id) - Number(b.id)));

    const grupos = [];
    itens.forEach(m => {
      let g = grupos.find(x => x.nome === m.grupo);
      if (!g) { g = { nome: m.grupo, itens: [] }; grupos.push(g); }
      g.itens.push(m);
    });
    grupos.sort((a, b) => (Number(a.itens[0].ordem) - Number(b.itens[0].ordem)) || a.nome.localeCompare(b.nome, 'pt-BR'));

    corpo.innerHTML =
      '<div class="cfgTipos">' +
        dados.tipos.map(t => '<button type="button" data-tipo="' + esc(t.nome) + '"' +
          (t.nome === tipoSel ? ' class="on"' : '') + '>' + esc(t.nome) + '</button>').join('') +
        '<button type="button" class="cfgTipoNovo" id="cfgNovoTipo">+ Novo tipo de aparelho</button>' +
      '</div>' +
      (tipoSel
        ? '<div class="cfgTipoCab">' +
            '<div class="cresce"><b>' + esc(tipoSel) + '</b><span>' + itens.length + ' itens</span></div>' +
            '<button type="button" class="bt sec2" id="cfgItemNovo">+ Adicionar item</button>' +
          '</div>' +
          (grupos.length
            ? grupos.map(g => grupoChecklistHTML(g)).join('')
            : '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('checagem') + '</div>' +
              '<p>Este tipo ainda não tem item. Toque em "+ Adicionar item".</p></div>')
        : '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('checagem') + '</div>' +
          '<p>Nenhum tipo de checklist ainda. Toque em "+ Novo tipo de aparelho".</p></div>');

    corpo.querySelectorAll('[data-tipo]').forEach(b => b.addEventListener('click', () => {
      tipoSel = b.dataset.tipo;
      renderChecklists();
    }));
    corpo.querySelector('#cfgNovoTipo').addEventListener('click', formNovoTipo);
    const bItem = corpo.querySelector('#cfgItemNovo');
    if (bItem) bItem.addEventListener('click', () => formItem(grupos.length ? grupos[0].nome : ''));

    corpo.querySelectorAll('[data-grupo-item]').forEach(b => b.addEventListener('click', () => {
      formItem(b.dataset.grupoItem);
    }));

    ligaItensChecklist();
  }

  function grupoChecklistHTML(g) {
    return '<div class="cfgGrupo">' +
      '<div class="cfgGrupoCab"><b>' + esc(g.nome) + '</b>' +
        '<button type="button" class="miniBt" data-grupo-item="' + esc(g.nome) + '">+ item neste grupo</button></div>' +
      g.itens.map((m, i) => itemChecklistHTML(m, i, g.itens.length)).join('') +
    '</div>';
  }

  function itemChecklistHTML(m, i, total) {
    return '<div class="cfgItem ' + (m.ativo ? '' : 'cfgOff') + '" data-item="' + esc(m.id) + '">' +
      '<div class="cfgSetas">' +
        '<button type="button" class="cfgSeta" data-sobe="' + esc(m.id) + '"' + (i === 0 ? ' disabled' : '') + ' title="Subir">' + Icone.svg('cima') + '</button>' +
        '<button type="button" class="cfgSeta" data-desce="' + esc(m.id) + '"' + (i === total - 1 ? ' disabled' : '') + ' title="Descer">' + Icone.svg('baixo') + '</button>' +
      '</div>' +
      '<div class="cfgItemCorpo">' +
        '<textarea class="cfgItemTexto" rows="2" data-campo="item" data-id="' + esc(m.id) + '">' + esc(m.item) + '</textarea>' +
        '<div class="cfgItemLinha">' +
          '<label class="cfgMini">Resposta' +
            '<button type="button" class="cfgMenu" data-campo="tipo_resposta" data-id="' + esc(m.id) + '">' +
              esc(rotuloResposta(m.tipo_resposta)) + Icone.svg('baixo') + '</button>' +
          '</label>' +
          (m.tipo_resposta === 'numero'
            ? '<label class="cfgMini">Unidade' +
                '<input data-campo="unidade" data-id="' + esc(m.id) + '" value="' + esc(m.unidade || '') + '" placeholder="°C, A, psi">' +
              '</label>'
            : '') +
          '<label class="cfgMini">Periodicidade' +
            '<button type="button" class="cfgMenu" data-campo="periodicidade" data-id="' + esc(m.id) + '">' +
              esc(m.periodicidade || 'Mensal') + Icone.svg('baixo') + '</button>' +
          '</label>' +
          '<label class="cfgAtivo"><input type="checkbox" data-campo="ativo" data-id="' + esc(m.id) + '"' + (m.ativo ? ' checked' : '') + '>' +
            '<span class="chave" aria-hidden="true"></span> Ativo</label>' +
        '</div>' +
      '</div>' +
      '<button type="button" class="itemX" data-excluir="' + esc(m.id) + '" title="Excluir item">' + Icone.svg('fechar') + '</button>' +
    '</div>';
  }

  function itemChecklist(id) {
    return dados.modelos.find(x => String(x.id) === String(id));
  }

  function ligaItensChecklist() {
    const corpo = corpoEl();
    corpo.querySelectorAll('[data-campo]').forEach(campo => {
      const m = itemChecklist(campo.dataset.id);
      if (!m) return;
      const k = campo.dataset.campo;
      if (campo.type === 'checkbox') {
        campo.addEventListener('change', () => {
          m[k] = campo.checked;
          const linha = campo.closest('.cfgItem');
          if (linha) linha.classList.toggle('cfgOff', !m[k]);
          salvarModelo(m);
        });
      } else if (campo.tagName === 'BUTTON') {
        // Resposta e periodicidade: menu flutuante no lugar do <select> do navegador.
        campo.addEventListener('click', () => {
          const lista = k === 'tipo_resposta' ? listaMenu(TIPOS_RESPOSTA) : listaMenu(PERIODOS);
          App.menuFlutuante(campo, lista, m[k], v => {
            m[k] = v;
            if (k === 'tipo_resposta' && v !== 'numero') m.unidade = null;
            salvarModelo(m);
            // Muda a resposta (campo de unidade aparece/some) ou o texto do próprio botão.
            renderChecklists();
          });
        });
      } else {
        campo.addEventListener('input', () => {
          m[k] = campo.value;
          status('Salvando…', 'ok');
          agenda('mod' + m.id, () => salvarModelo(m));
        });
      }
    });

    corpo.querySelectorAll('[data-sobe]').forEach(b => b.addEventListener('click', () => moverItem(itemChecklist(b.dataset.sobe), -1)));
    corpo.querySelectorAll('[data-desce]').forEach(b => b.addEventListener('click', () => moverItem(itemChecklist(b.dataset.desce), 1)));
    corpo.querySelectorAll('[data-excluir]').forEach(b => b.addEventListener('click', () => excluirItem(itemChecklist(b.dataset.excluir))));
  }

  async function salvarModelo(m) {
    if (!m) return;
    try {
      const r = await BD.modeloSalvar({
        id: m.id, modelo: m.modelo, ordem: m.ordem, grupo: m.grupo,
        item: m.item, tipo_resposta: m.tipo_resposta, unidade: m.unidade,
        periodicidade: m.periodicidade, ativo: m.ativo
      });
      Object.assign(m, r);
      status('Salvo.', 'ok');
    } catch (e) {
      status(e.message || 'Não deu para salvar o item do checklist.', 'err');
      await recarregarChecklists();
    }
  }

  async function recarregarChecklists() {
    dados.modelos = await BD.modelosTodos();
    dados.tipos = await BD.tiposChecklist();
    juntarTipos();
    if (!tipoSel || !dados.tipos.some(t => t.nome === tipoSel)) {
      tipoSel = dados.tipos.length ? dados.tipos[0].nome : null;
    }
    renderChecklists();
  }

  async function moverItem(m, dir) {
    if (!m) return;
    const grupo = dados.modelos
      .filter(x => x.modelo === m.modelo && x.grupo === m.grupo)
      .sort((a, b) => (Number(a.ordem) - Number(b.ordem)) || (Number(a.id) - Number(b.id)));
    const i = grupo.indexOf(m);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= grupo.length) return;
    const alvo = grupo[j];
    let salvar = null;
    if (Number(m.ordem) === Number(alvo.ordem)) {
      // Ordem repetida (dados antigos): renumera o modelo inteiro e depois troca.
      salvar = dados.modelos.filter(x => x.modelo === m.modelo)
        .sort((a, b) => (Number(a.ordem) - Number(b.ordem)) || (Number(a.id) - Number(b.id)));
      salvar.forEach((x, k) => { x.ordem = (k + 1) * 10; });
    }
    const t = m.ordem;
    m.ordem = alvo.ordem;
    alvo.ordem = t;
    try {
      await Promise.all((salvar || [m, alvo]).map(x => BD.modeloSalvar(x)));
      status('Ordem salva.', 'ok');
    } catch (e) {
      status(e.message || 'Não deu para mudar a ordem.', 'err');
    }
    await recarregarChecklists();
  }

  // Mostra o que usa o item antes de excluir (função o_que_depende, tarefa 17).
  function excluirItem(m) {
    if (!m) return;
    App.excluirComAvisos({
      titulo: 'Excluir item do checklist', nome: m.item, tabela: 'modelos', id: m.id,
      excluir: async () => {
        const r = await BD.checklistItemExcluir(m.id);
        if (r && r.desativado) {
          m.ativo = false;
          status('Este item já foi respondido, por isso ficou inativo (o histórico é mantido).', 'ok');
        } else {
          dados.modelos = dados.modelos.filter(x => x.id !== m.id);
          status('Item excluído.', 'ok');
        }
      },
      depois: renderChecklists
    });
  }

  function formNovoTipo() {
    const j = App.janela(
      '<h2>Novo tipo de aparelho</h2>' +
      '<p class="dica">O checklist é escolhido pelo tipo do aparelho. Se o nome for igual ao tipo do cadastro ' +
        '(ex.: VRF / multi-split), os aparelhos desse tipo passam a usar este checklist.</p>' +
      '<label for="tNome">Nome do tipo</label><input id="tNome" placeholder="Ex.: VRF / multi-split">' +
      '<div class="msg hide" id="tMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="tSalvar">Criar tipo</button>' +
      '<button type="button" class="bt sec2" id="tFechar">Cancelar</button>'
    );
    const msg = j.el.querySelector('#tMsg');
    j.el.querySelector('#tFechar').addEventListener('click', j.fechar);
    j.el.querySelector('#tSalvar').addEventListener('click', async () => {
      const nome = j.el.querySelector('#tNome').value.trim();
      if (nome.length < 2) { msg.textContent = 'Escreva o nome do tipo.'; msg.className = 'msg err'; return; }
      const b = j.el.querySelector('#tSalvar');
      b.disabled = true;
      try {
        const t = await BD.tipoChecklistCriar(nome);
        dados.tipos.push(t);
        juntarTipos();
        tipoSel = t.nome;
        j.fechar();
        renderChecklists();
        status('Tipo criado. Agora adicione os itens.', 'ok');
      } catch (e) {
        msg.textContent = e.message || 'Não deu para criar o tipo.';
        msg.className = 'msg err';
        b.disabled = false;
      }
    });
  }

  function gruposDoTipo() {
    const vistos = {};
    const lista = [];
    dados.modelos.filter(m => m.modelo === tipoSel).forEach(m => {
      if (!vistos[m.grupo]) { vistos[m.grupo] = true; lista.push(m.grupo); }
    });
    return lista;
  }

  function formItem(grupoIni) {
    const grupos = gruposDoTipo();
    const j = App.janela(
      '<h2>Novo item do checklist</h2>' +
      '<label for="iGrupo">Grupo</label>' +
      '<input id="iGrupo" list="iGrupos" value="' + esc(grupoIni || (grupos[0] || 'Condicionador')) + '" placeholder="Condicionador, Medições…">' +
      '<datalist id="iGrupos">' + grupos.map(g => '<option value="' + esc(g) + '">').join('') + '</datalist>' +
      '<label for="iTexto">Item</label>' +
      '<textarea id="iTexto" placeholder="Ex.: Lavar ou trocar os filtros de ar"></textarea>' +
      '<div class="grid2">' +
        '<div><label for="iResposta">Tipo de resposta</label>' +
          '<button type="button" class="cfgMenu cheio" id="iResposta" data-valor="ok_nok_na">' +
            esc(rotuloResposta('ok_nok_na')) + Icone.svg('baixo') + '</button></div>' +
        '<div><label for="iPeriodo">Periodicidade</label>' +
          '<button type="button" class="cfgMenu cheio" id="iPeriodo" data-valor="Mensal">Mensal' + Icone.svg('baixo') + '</button></div>' +
      '</div>' +
      '<label for="iUnidade">Unidade (só para número)</label><input id="iUnidade" placeholder="°C, A, psi">' +
      '<label class="cfgAtivo"><input type="checkbox" id="iAtivo" checked><span class="chave" aria-hidden="true"></span> Ativo</label>' +
      '<div class="msg hide" id="iMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="iSalvar">Adicionar item</button>' +
      '<button type="button" class="bt sec2" id="iFechar">Cancelar</button>'
    );
    const msg = j.el.querySelector('#iMsg');
    j.el.querySelector('#iFechar').addEventListener('click', j.fechar);

    // Os dois botões abrem o menu flutuante do sistema (sem <select> nativo).
    [['#iResposta', TIPOS_RESPOSTA], ['#iPeriodo', PERIODOS]].forEach(([sel, lista]) => {
      const b = j.el.querySelector(sel);
      b.addEventListener('click', () => {
        App.menuFlutuante(b, listaMenu(lista), b.dataset.valor, v => {
          b.dataset.valor = v;
          b.innerHTML = esc(sel === '#iResposta' ? rotuloResposta(v) : v) + Icone.svg('baixo');
        });
      });
    });

    j.el.querySelector('#iSalvar').addEventListener('click', async () => {
      const grupo = j.el.querySelector('#iGrupo').value.trim();
      const texto = j.el.querySelector('#iTexto').value.trim();
      if (grupo.length < 2) { msg.textContent = 'Escreva o grupo do item.'; msg.className = 'msg err'; return; }
      if (texto.length < 2) { msg.textContent = 'Escreva o texto do item.'; msg.className = 'msg err'; return; }
      const resp = j.el.querySelector('#iResposta').dataset.valor;
      const maior = dados.modelos.filter(m => m.modelo === tipoSel)
        .reduce((t, m) => Math.max(t, Number(m.ordem) || 0), 0);
      const b = j.el.querySelector('#iSalvar');
      b.disabled = true;
      try {
        const novo = await BD.modeloSalvar({
          modelo: tipoSel, ordem: maior + 1, grupo: grupo, item: texto,
          tipo_resposta: resp,
          unidade: resp === 'numero' ? j.el.querySelector('#iUnidade').value : null,
          periodicidade: j.el.querySelector('#iPeriodo').dataset.valor,
          ativo: j.el.querySelector('#iAtivo').checked
        });
        dados.modelos.push(novo);
        j.fechar();
        renderChecklists();
        status('Item adicionado.', 'ok');
      } catch (e) {
        msg.textContent = e.message || 'Não deu para adicionar o item.';
        msg.className = 'msg err';
        b.disabled = false;
      }
    });
  }

  // ---------- PREÇOS ----------
  // O filtro não vai para o banco: é só para a pessoa achar mais rápido na lista.
  let filtroPreco = 'todos';

  function renderPrecos() {
    const corpo = corpoEl();
    const todos = dados.precos || [];
    const lista = todos.filter(p => filtroPreco === 'todos' || (p.tipo === 'material' ? 'material' : 'servico') === filtroPreco);
    const conta = t => todos.filter(p => (p.tipo === 'material' ? 'material' : 'servico') === t).length;

    corpo.innerHTML =
      '<p class="dica">Estes valores aparecem como sugestão quando o escritório monta o orçamento no quadro: ' +
        'ao digitar o nome, a lista aparece e o toque preenche a descrição, o tipo, a unidade e o valor. ' +
        'No material, a quantidade multiplica pelo valor.</p>' +
      '<div class="cfgTipos cfgFiltroPreco">' +
        '<button type="button" data-filtro="todos" class="' + (filtroPreco === 'todos' ? 'on' : '') + '">Todos (' + todos.length + ')</button>' +
        '<button type="button" data-filtro="servico" class="' + (filtroPreco === 'servico' ? 'on' : '') + '">Serviços (' + conta('servico') + ')</button>' +
        '<button type="button" data-filtro="material" class="' + (filtroPreco === 'material' ? 'on' : '') + '">Materiais (' + conta('material') + ')</button>' +
      '</div>' +
      '<div class="card" id="cfgPrecos">' +
        (lista.length
          ? lista.map(precoHTML).join('')
          : '<p class="dica">' + (todos.length
              ? 'Nada neste filtro.'
              : 'Nenhum preço ainda. Toque em "+ Adicionar preço".') + '</p>') +
      '</div>' +
      '<button type="button" class="bt sec2" id="cfgPrecoNovo">+ Adicionar preço ou material</button>';

    corpo.querySelectorAll('[data-filtro]').forEach(b => b.addEventListener('click', () => {
      filtroPreco = b.dataset.filtro;
      renderPrecos();
    }));

    const caixa = corpo.querySelector('#cfgPrecos');
    caixa.querySelectorAll('.cfgPreco').forEach((linha, i) => {
      const p = lista[i];
      if (!p) return;
      const nome = linha.querySelector('.cfgPrecoNome');
      const valor = linha.querySelector('.cfgPrecoValor');
      const tipo = linha.querySelector('.cfgPrecoTipo');
      const unidade = linha.querySelector('.cfgPrecoUnidade');
      nome.addEventListener('input', () => {
        p.servico = nome.value;
        status('Salvando…', 'ok');
        agenda('preco' + (p.id || 'novo' + i), () => salvarPreco(p));
      });
      valor.addEventListener('input', () => {
        const n = App.numero(valor.value);
        if (valor.value.trim() && !isFinite(n)) {
          status('Confira o valor do preço.', 'err');
          return;
        }
        p.valor = isFinite(n) ? n : 0;
        status('Salvando…', 'ok');
        agenda('preco' + (p.id || 'novo' + i), () => salvarPreco(p));
      });
      tipo.addEventListener('change', () => {
        p.tipo = tipo.value === 'material' ? 'material' : 'servico';
        status('Salvando…', 'ok');
        agenda('preco' + (p.id || 'novo' + i), () => salvarPreco(p));
      });
      unidade.addEventListener('input', () => {
        p.unidade = unidade.value.trim() || 'un';
        status('Salvando…', 'ok');
        agenda('preco' + (p.id || 'novo' + i), () => salvarPreco(p));
      });
      linha.querySelector('[data-excluir]').addEventListener('click', () => excluirPreco(p));
    });

    corpo.querySelector('#cfgPrecoNovo').addEventListener('click', () => {
      const maior = dados.precos.reduce((t, p) => Math.max(t, Number(p.ordem) || 0), 0);
      dados.precos.push({
        id: null, servico: '', valor: 0, ordem: maior + 10,
        tipo: filtroPreco === 'material' ? 'material' : 'servico', unidade: 'un'
      });
      renderPrecos();
      const campos = corpoEl().querySelectorAll('.cfgPrecoNome');
      const ultimo = campos[campos.length - 1];
      if (ultimo) ultimo.focus();
    });
  }

  function precoHTML(p, i) {
    const tipo = p.tipo === 'material' ? 'material' : 'servico';
    return '<div class="cfgPreco"' + (p.id ? '' : ' data-novo="1"') + '>' +
      '<div class="cfgPrecoLinha">' +
        '<input class="cfgPrecoNome" data-maiuscula value="' + esc(p.servico || '') + '" placeholder="Nome (ex.: Higienização de split)" aria-label="Nome do preço">' +
        '<input class="cfgPrecoValor" inputmode="decimal" value="' + esc(numeroTexto(p.valor)) + '" placeholder="0,00" aria-label="Valor">' +
      '</div>' +
      '<div class="cfgPrecoLinha cfgPrecoBaixo">' +
        '<select class="cfgPrecoTipo" aria-label="Tipo">' +
          '<option value="servico"' + (tipo === 'servico' ? ' selected' : '') + '>Serviço</option>' +
          '<option value="material"' + (tipo === 'material' ? ' selected' : '') + '>Material</option>' +
        '</select>' +
        '<input class="cfgPrecoUnidade" value="' + esc(p.unidade || 'un') + '" placeholder="un" aria-label="Unidade (un, m, kg…)" maxlength="12">' +
        '<button type="button" class="itemX" data-excluir="' + esc(p.id || '') + '" title="Excluir preço">' + Icone.svg('fechar') + '</button>' +
      '</div>' +
    '</div>';
  }

  async function salvarPreco(p) {
    if (!p) return;
    const nome = String(p.servico || '').trim();
    if (nome.length < 2) {
      if (p.id) status('O nome do preço precisa de pelo menos 2 letras.', 'err');
      else status('', 'ok');
      return;
    }
    try {
      const r = await BD.precoSalvar({
        id: p.id, servico: nome, valor: p.valor, ordem: p.ordem,
        tipo: p.tipo === 'material' ? 'material' : 'servico',
        unidade: String(p.unidade || 'un').trim() || 'un'
      });
      if (!p.id) p.id = r.id;
      p.servico = nome;
      status('Salvo.', 'ok');
      // O quadro usa a mesma lista: pede para ele buscar de novo na próxima atualização.
      if (typeof Quadro !== 'undefined' && Quadro.recarregarPrecos) Quadro.recarregarPrecos();
    } catch (e) {
      status(e.message || 'Não deu para salvar o preço.', 'err');
    }
  }

  async function excluirPreco(p) {
    if (!p) return;
    if (!p.id) {
      dados.precos = dados.precos.filter(x => x !== p);
      renderPrecos();
      return;
    }
    App.excluirComAvisos({
      titulo: 'Excluir preço', nome: p.servico, tabela: 'precos', id: p.id,
      excluir: async () => {
        await BD.precoExcluir(p.id);
        dados.precos = dados.precos.filter(x => x !== p);
        status('Preço excluído.', 'ok');
      },
      depois: renderPrecos
    });
  }

  // ---------- ESTOQUE (sql/22) ----------
  // O estoque fica nos materiais da aba Preços. Aqui: quanto tem, o mínimo para o alerta,
  // entrada (compra), saída/ajuste e o histórico. Quando um serviço é concluído, os materiais
  // do orçamento saem sozinhos (o banco faz isso).
  function qtdTxt(n) { return String(Math.round(Number(n) * 1000) / 1000).replace('.', ','); }

  function renderEstoque() {
    const corpo = corpoEl();
    const mats = (dados.precos || []).filter(p => p.tipo === 'material' && p.id);
    const semColuna = mats.length && mats.every(p => !('estoque' in p));
    if (semColuna) {
      corpo.innerHTML = '<div class="msg err">O estoque precisa do sql/22-estoque-avisos.sql no Supabase.</div>';
      return;
    }
    const comCtrl = mats.filter(p => p.estoque !== null && p.estoque !== undefined);
    const semCtrl = mats.filter(p => p.estoque === null || p.estoque === undefined);
    const linha = p => {
      const baixo = p.estoque_minimo !== null && p.estoque_minimo !== undefined && Number(p.estoque) <= Number(p.estoque_minimo);
      return '<button type="button" class="linha toque" data-mat="' + esc(String(p.id)) + '">' +
        '<div class="cresce"><b>' + esc(p.servico) + '</b><span>' +
          (p.estoque_minimo !== null && p.estoque_minimo !== undefined ? 'mínimo ' + esc(qtdTxt(p.estoque_minimo)) + ' ' + esc(p.unidade || 'un') : 'sem mínimo') +
        '</span></div>' +
        '<span class="selo ' + (baixo ? 'ruim' : 'ok') + '">' + esc(qtdTxt(p.estoque)) + ' ' + esc(p.unidade || 'un') + '</span>' +
        '<span class="seta" aria-hidden="true">›</span></button>';
    };
    corpo.innerHTML =
      '<p class="dica">O estoque vale para os <b>materiais</b> da aba Preços (gás, capacitor, tubulação…). ' +
        'Quando um serviço é concluído, o que está no orçamento sai do estoque sozinho; se ele for cancelado depois, volta. ' +
        'Toque num material para dar entrada, ajustar ou ver o histórico.</p>' +
      '<div class="card">' + (comCtrl.length ? comCtrl.map(linha).join('')
        : '<p class="dica" style="margin:0">Nenhum material com estoque ainda. Escolha um abaixo para começar a controlar.</p>') + '</div>' +
      (semCtrl.length
        ? '<div class="rot">Materiais sem controle de estoque</div><div class="card">' + semCtrl.map(p =>
            '<button type="button" class="linha toque" data-mat="' + esc(String(p.id)) + '"><div class="cresce"><b>' + esc(p.servico) + '</b>' +
            '<span>Toque para começar a controlar</span></div><span class="seta" aria-hidden="true">›</span></button>').join('') + '</div>'
        : '') +
      (mats.length ? '' : '<p class="dica">Cadastre os materiais na aba Preços (tipo Material) e volte aqui.</p>');
    corpo.querySelectorAll('[data-mat]').forEach(b => b.addEventListener('click', () => {
      const p = mats.find(x => String(x.id) === b.dataset.mat);
      if (p) janelaEstoque(p);
    }));
  }

  async function janelaEstoque(p) {
    const un = p.unidade || 'un';
    const temCtrl = p.estoque !== null && p.estoque !== undefined;
    const j = App.janela(
      '<h2>' + esc(p.servico) + '</h2>' +
      '<p class="dica">' + (temCtrl ? 'Tem <b>' + esc(qtdTxt(p.estoque)) + ' ' + esc(un) + '</b> no estoque.' : 'Ainda sem controle: comece dando entrada no que tem hoje.') + '</p>' +
      '<label for="eQtd">Quantidade (' + esc(un) + ')</label><input id="eQtd" inputmode="decimal" placeholder="0">' +
      '<label for="eMot">Motivo (opcional)</label><input id="eMot" placeholder="Ex.: compra na loja X, perda, contagem">' +
      '<div class="grid2" style="margin-top:12px">' +
        '<button type="button" class="bt pri" id="eEntra">+ Entrada</button>' +
        '<button type="button" class="bt sec2" id="eSai"' + (temCtrl ? '' : ' disabled') + '>− Saída / ajuste</button>' +
      '</div>' +
      '<label for="eMin">Mínimo para o alerta de "acabando" (' + esc(un) + ')</label>' +
      '<div class="grid2"><input id="eMin" inputmode="decimal" placeholder="vazio = sem alerta" value="' +
        esc(p.estoque_minimo !== null && p.estoque_minimo !== undefined ? qtdTxt(p.estoque_minimo) : '') + '">' +
        '<button type="button" class="bt sec2" id="eMinSalvar"' + (temCtrl ? '' : ' disabled') + '>Salvar mínimo</button></div>' +
      '<div id="eMsg" class="msg hide" role="alert"></div>' +
      '<div class="rot">Últimos movimentos</div><div id="eHist" class="card"><p class="dica" style="margin:0">Buscando…</p></div>');
    const m = j.el.querySelector('#eMsg');
    const erro = e => { m.textContent = e.message || 'Não deu para salvar.'; m.className = 'msg err'; };
    async function mover(sinal) {
      const n = App.numero(j.el.querySelector('#eQtd').value);
      if (!isFinite(n) || n <= 0) { erro(new Error('Informe a quantidade.')); return; }
      try {
        const saldo = await BD.estoqueMover(p.id, sinal * n, j.el.querySelector('#eMot').value);
        p.estoque = Number(saldo);
        j.fechar ? j.fechar() : j.el.remove();
        status('Estoque de ' + p.servico + ': ' + qtdTxt(p.estoque) + ' ' + un + '.', 'ok');
        if (typeof Quadro !== 'undefined' && Quadro.recarregarPrecos) Quadro.recarregarPrecos();
        renderEstoque();
      } catch (e) { erro(e); }
    }
    j.el.querySelector('#eEntra').addEventListener('click', () => mover(1));
    j.el.querySelector('#eSai').addEventListener('click', () => mover(-1));
    j.el.querySelector('#eMinSalvar').addEventListener('click', async () => {
      const v = j.el.querySelector('#eMin').value.trim();
      const n = v ? App.numero(v) : null;
      if (v && (!isFinite(n) || n < 0)) { erro(new Error('Confira o mínimo.')); return; }
      try {
        await BD.estoqueMinimo(p.id, n);
        p.estoque_minimo = n;
        m.textContent = 'Mínimo salvo.'; m.className = 'msg ok';
        renderEstoque();
      } catch (e) { erro(e); }
    });
    try {
      const movs = await BD.estoqueMovs(p.id);
      j.el.querySelector('#eHist').innerHTML = movs.length
        ? movs.map(x => '<div class="linha"><div class="cresce"><b>' + (x.quantidade > 0 ? '+' : '−') + esc(qtdTxt(Math.abs(x.quantidade))) + ' ' + esc(un) + '</b>' +
            '<span>' + esc(App.dataBR(String(x.criado_em).slice(0, 10))) + (x.motivo ? ' · ' + esc(x.motivo) : '') + '</span></div>' +
            (x.saldo !== null ? '<span class="dica" style="margin:0">ficou ' + esc(qtdTxt(x.saldo)) + '</span>' : '') + '</div>').join('')
        : '<p class="dica" style="margin:0">Nenhum movimento ainda.</p>';
    } catch (e) {
      j.el.querySelector('#eHist').innerHTML = '<p class="dica" style="margin:0">' + esc(e.message || 'Não deu para buscar o histórico.') + '</p>';
    }
  }

  // ---------- TEXTOS ----------
  function renderTextos() {
    const e = dados.empresa || {};
    const corpo = corpoEl();
    corpo.innerHTML =
      '<div class="card">' +
        '<label for="txtRodape">Rodapé dos documentos</label>' +
        '<textarea id="txtRodape" data-emp="rodape">' + esc(e.rodape || '') + '</textarea>' +
        '<p class="dica">Sai no pé do relatório, do orçamento e do recibo.</p>' +
      '</div>' +
      '<div class="rot">Cláusulas do contrato</div>' +
      '<p class="dica">No texto você pode usar <b>{CLIENTE}</b>, <b>{VALOR}</b>, <b>{INICIO}</b> e os outros campos do ' +
        'modelo antigo ({VALOR_EXTENSO}, {PERIODO}, {DIA_VENCIMENTO}, {FIM}, {ATE}, {ART}, {RESPONSAVEL_TECNICO}…). ' +
        'O <b>{SERVICOS}</b> coloca a lista dos aparelhos do plano. Em "Vale para" escolha se ela sai no serviço único, ' +
        'no contrato contínuo (mensal/PMOC), só no PMOC ou em todos.</p>' +
      '<div id="cfgClausulas">' +
        (dados.clausulas.length
          ? dados.clausulas.map(clausulaHTML).join('')
          : '<div class="card"><p class="dica">Nenhuma cláusula ainda.</p></div>') +
      '</div>' +
      '<button type="button" class="bt sec2" id="cfgClausulaNova">+ Nova cláusula</button>';

    const rodape = corpo.querySelector('#txtRodape');
    rodape.addEventListener('input', () => {
      dados.empresa.rodape = rodape.value;
      pendenteEmp.rodape = rodape.value;
      status('Salvando…', 'ok');
      agenda('emp', salvarEmpresa);
    });

    const caixa = corpo.querySelector('#cfgClausulas');
    caixa.querySelectorAll('.cfgClausula').forEach(bloco => {
      const c = dados.clausulas.find(x => String(x.id) === String(bloco.dataset.id));
      if (!c) return;
      const titulo = bloco.querySelector('.cfgClausulaTitulo');
      const texto = bloco.querySelector('.cfgClausulaTexto');
      const ativo = bloco.querySelector('.cfgClausulaAtivo');
      const vale = bloco.querySelector('.cfgClausulaVale');
      titulo.addEventListener('input', () => {
        c.titulo = titulo.value;
        status('Salvando…', 'ok');
        agenda('cla' + c.id, () => salvarClausula(c));
      });
      texto.addEventListener('input', () => {
        c.texto = texto.value;
        status('Salvando…', 'ok');
        agenda('cla' + c.id, () => salvarClausula(c));
      });
      ativo.addEventListener('change', () => {
        c.ativo = ativo.checked;
        bloco.classList.toggle('cfgOff', !c.ativo);
        salvarClausula(c);
      });
      if (vale) vale.addEventListener('change', () => {
        c.vale_para = vale.value;
        status('Salvando…', 'ok');
        salvarClausula(c);
      });
      bloco.querySelector('[data-sobe]').addEventListener('click', () => moverClausula(c, -1));
      bloco.querySelector('[data-desce]').addEventListener('click', () => moverClausula(c, 1));
      bloco.querySelector('[data-excluir]').addEventListener('click', () => {
        App.excluirComAvisos({
          titulo: 'Excluir cláusula', nome: c.titulo, tabela: 'clausulas', id: c.id,
          excluir: async () => {
            await BD.clausulaExcluir(c.id);
            dados.clausulas = dados.clausulas.filter(x => x !== c);
            status('Cláusula excluída.', 'ok');
          },
          depois: renderTextos
        });
      });
    });

    corpo.querySelector('#cfgClausulaNova').addEventListener('click', formClausula);
  }

  function clausulaHTML(c) {
    return '<div class="card cfgClausula ' + (c.ativo ? '' : 'cfgOff') + '" data-id="' + esc(c.id) + '">' +
      '<div class="cfgClausulaTopo">' +
        '<input class="cfgClausulaTitulo" value="' + esc(c.titulo || '') + '" placeholder="Título da cláusula">' +
        '<label class="cfgMini">Vale para' +
          '<select class="cfgClausulaVale">' + opcoes(VALE_PARA, c.vale_para || 'Todos') + '</select>' +
        '</label>' +
        '<label class="cfgAtivo"><input type="checkbox" class="cfgClausulaAtivo"' + (c.ativo ? ' checked' : '') + '> Ativo</label>' +
        '<span class="cfgSetasHorizontal">' +
          '<button type="button" class="cfgSeta" data-sobe title="Subir">' + Icone.svg('cima') + '</button>' +
          '<button type="button" class="cfgSeta" data-desce title="Descer">' + Icone.svg('baixo') + '</button>' +
        '</span>' +
        '<button type="button" class="itemX" data-excluir title="Excluir cláusula">' + Icone.svg('fechar') + '</button>' +
      '</div>' +
      '<textarea class="cfgClausulaTexto" rows="4" placeholder="Texto da cláusula">' + esc(c.texto || '') + '</textarea>' +
    '</div>';
  }

  async function salvarClausula(c) {
    const titulo = String(c.titulo || '').trim();
    const texto = String(c.texto || '').trim();
    if (titulo.length < 2 || texto.length < 3) {
      status('A cláusula precisa de título e texto.', 'err');
      return;
    }
    try {
      await BD.clausulaSalvar({
        id: c.id, ordem: c.ordem, titulo: titulo, texto: texto, ativo: c.ativo,
        vale_para: c.vale_para || 'Todos'
      });
      c.titulo = titulo;
      c.texto = texto;
      status('Salvo.', 'ok');
    } catch (e) {
      status(e.message || 'Não deu para salvar a cláusula.', 'err');
    }
  }

  async function moverClausula(c, dir) {
    const lista = dados.clausulas.slice()
      .sort((a, b) => (Number(a.ordem) - Number(b.ordem)) || (Number(a.id) - Number(b.id)));
    const i = lista.indexOf(c);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= lista.length) return;
    const alvo = lista[j];
    let salvar = null;
    if (Number(c.ordem) === Number(alvo.ordem)) {
      lista.forEach((x, k) => { x.ordem = (k + 1) * 10; });
      salvar = lista;
    }
    const t = c.ordem;
    c.ordem = alvo.ordem;
    alvo.ordem = t;
    try {
      await Promise.all((salvar || [c, alvo]).map(x => BD.clausulaSalvar(x)));
      await recarregarClausulas();
      renderTextos();
      status('Ordem salva.', 'ok');
    } catch (e) {
      status(e.message || 'Não deu para mudar a ordem.', 'err');
    }
  }

  async function recarregarClausulas() {
    dados.clausulas = await BD.clausulas();
  }

  function formClausula() {
    const maior = dados.clausulas.reduce((t, c) => Math.max(t, Number(c.ordem) || 0), 0);
    const j = App.janela(
      '<h2>Nova cláusula</h2>' +
      '<label for="claTitulo">Título</label><input id="claTitulo" placeholder="Ex.: Da garantia">' +
      '<label for="claVale">Vale para</label><select id="claVale">' + opcoes(VALE_PARA, 'Todos') + '</select>' +
      '<label for="claTexto">Texto</label><textarea id="claTexto" rows="5" placeholder="No texto pode usar {CLIENTE}, {VALOR} e {INICIO}."></textarea>' +
      '<div class="msg hide" id="claMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="claSalvar">Criar cláusula</button>' +
      '<button type="button" class="bt sec2" id="claFechar">Cancelar</button>'
    );
    const msg = j.el.querySelector('#claMsg');
    j.el.querySelector('#claFechar').addEventListener('click', j.fechar);
    j.el.querySelector('#claSalvar').addEventListener('click', async () => {
      const titulo = j.el.querySelector('#claTitulo').value.trim();
      const texto = j.el.querySelector('#claTexto').value.trim();
      const vale = j.el.querySelector('#claVale').value;
      if (titulo.length < 2 || texto.length < 3) {
        msg.textContent = 'Escreva o título e o texto da cláusula.';
        msg.className = 'msg err';
        return;
      }
      const b = j.el.querySelector('#claSalvar');
      b.disabled = true;
      try {
        const r = await BD.clausulaSalvar({ ordem: maior + 10, titulo: titulo, texto: texto, ativo: true, vale_para: vale });
        dados.clausulas.push({ id: r.id, ordem: maior + 10, titulo: titulo, texto: texto, ativo: true, vale_para: vale });
        j.fechar();
        renderTextos();
        status('Cláusula criada.', 'ok');
      } catch (e) {
        msg.textContent = e.message || 'Não deu para criar a cláusula.';
        msg.className = 'msg err';
        b.disabled = false;
      }
    });
  }

  App.registrar({
    id: 'config',
    titulo: 'Configurações',
    pode: u => u.papel === 'escritorio',
    abrir: abrir
  });

  return { abas: () => ABAS };
})();
