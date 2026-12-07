/* =====================================================================================
   clientes.js — a tela de clientes do escritório.
   • Lista com busca e o cadastro curto: nome, telefone, endereço e plano (com valor).
   • Ficha do cliente: dados, aparelhos (tipo vem da lista dos 11 tipos do sistema),
     botão "Criar acesso" (usuário e senha provisória para o cliente) e as etiquetas.
   O cliente nunca precisa de e-mail: o login é só o usuário (usuario@ng-ar.invalid).
   A conta de acesso é criada pelo ajudante (tarefa 07); enquanto ele não existe, o
   cadastro do acesso fica pronto e a tela avisa.
   ===================================================================================== */
const Clientes = (() => {
  const PLANO = { nenhum: 'Sem plano', mensal: 'Mensal', PMOC: 'PMOC' };
  // Os 11 tipos são os mesmos do banco (03-operacao.sql). Se mudar lá, muda aqui também.
  const TIPOS = [
    'Split hi-wall (de parede)',
    'Split dutado (splitão)',
    'Self contained (gabinete)',
    'ACJ (de janela)',
    'Split piso-teto',
    'Split cassete (de teto)',
    'Chiller',
    'Fan coil',
    'Climatizador evaporativo',
    'VRF / multi-split',
    'Outro'
  ];

  let busca = '';
  let recado = null;   // mensagem para mostrar quando a ficha abrir de novo

  const esc = App.esc;

  function recadoDepois(txt, tipo) { recado = { txt: txt, tipo: tipo || 'ok' }; }

  function erroTela(el, txt) {
    el.innerHTML = App.cabecalho('Clientes', 'Escritório') +
      '<div class="card"><div class="msg err" role="alert">' + esc(txt) + '</div></div>' +
      '<button type="button" class="bt sec2" id="bTentar">Tentar de novo</button>';
    el.querySelector('#bTentar').addEventListener('click', () => App.ir('clientes'));
  }

  // ---------- lista ----------
  async function lista(el) {
    el.innerHTML = App.cabecalho('Clientes', 'Escritório') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('clientes') + '</div><p>Buscando os clientes…</p></div>';

    let rows;
    try { rows = await BD.clientes(); }
    catch (e) { return erroTela(el, e.message || 'Não deu para buscar os clientes.'); }

    el.innerHTML = App.cabecalho('Clientes', 'Escritório') +
      '<div class="busca">' +
        '<input id="lBusca" type="search" placeholder="Buscar cliente pelo nome" value="' + esc(busca) + '" aria-label="Buscar cliente">' +
        '<button type="button" class="bt pri" id="lNovo">+ Novo cliente</button>' +
      '</div>' +
      '<div id="lLista"></div>';

    const campo = el.querySelector('#lBusca');
    const caixa = el.querySelector('#lLista');

    function pinta() {
      const alvo = App.normaliza(busca);
      const itens = rows.filter(c => !alvo || App.normaliza(c.nome + ' ' + (c.telefone || '')).indexOf(alvo) >= 0);
      caixa.innerHTML = itens.length
        ? '<div class="card lista">' + itens.map(c =>
            '<button type="button" class="listaBt" data-id="' + esc(c.id) + '">' +
              '<span class="cresce"><b>' + esc(c.nome) + '</b>' +
              '<span>' + esc([c.telefone, PLANO[c.plano] || c.plano].filter(Boolean).join(' · ')) + '</span></span>' +
              '<span class="seta" aria-hidden="true">' + Icone.svg('seta') + '</span>' +
            '</button>').join('') + '</div>'
        : (rows.length
            ? '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('lupa') + '</div><p>Nenhum cliente com esse nome.</p></div>'
            : '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('clientes') + '</div>' +
              '<h2>Nenhum cliente ainda</h2><p>Toque em "+ Novo cliente" para começar.</p></div>');
      caixa.querySelectorAll('[data-id]').forEach(b => {
        b.addEventListener('click', () => App.ir('clientes', { clienteId: b.dataset.id }));
      });
    }

    campo.addEventListener('input', () => { busca = campo.value; pinta(); });
    el.querySelector('#lNovo').addEventListener('click', () => formCliente(null));
    pinta();
  }

  // ---------- cadastro curto do cliente ----------
  function formCliente(c) {
    const novo = !c;
    const v = c || { nome: '', telefone: '', endereco: '', plano: 'nenhum', valor_plano: null };
    const j = App.janela(
      '<h2>' + (novo ? 'Novo cliente' : esc(c.nome)) + '</h2>' +
      '<label for="cNome">Nome</label><input id="cNome" value="' + esc(v.nome || '') + '">' +
      '<label for="cTel">Telefone (WhatsApp)</label><input id="cTel" inputmode="tel" value="' + esc(v.telefone || '') + '">' +
      '<label for="cEnd">Endereço</label><input id="cEnd" value="' + esc(v.endereco || '') + '">' +
      '<div class="grid2">' +
        '<div><label for="cPlano">Plano</label><select id="cPlano">' +
          Object.keys(PLANO).map(k => '<option value="' + k + '"' + (v.plano === k ? ' selected' : '') + '>' + esc(PLANO[k]) + '</option>').join('') +
        '</select></div>' +
        '<div><label for="cValor">Valor do plano (R$)</label><input id="cValor" inputmode="decimal" placeholder="0,00" value="' +
          esc(v.valor_plano === null || v.valor_plano === undefined ? '' : String(v.valor_plano).replace('.', ',')) + '"></div>' +
      '</div>' +
      '<div class="msg hide" id="cMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="cSalvar">Salvar</button>' +
      '<button type="button" class="bt sec2" id="cFechar">Cancelar</button>'
    );
    const plano = j.el.querySelector('#cPlano');
    const valor = j.el.querySelector('#cValor');
    const msg = j.el.querySelector('#cMsg');

    function pintaValor() {
      const sem = plano.value === 'nenhum';
      valor.disabled = sem;
      valor.style.opacity = sem ? .55 : 1;
      if (sem) valor.value = '';
    }
    plano.addEventListener('change', pintaValor);
    pintaValor();

    j.el.querySelector('#cFechar').addEventListener('click', j.fechar);

    j.el.querySelector('#cSalvar').addEventListener('click', async () => {
      const nome = j.el.querySelector('#cNome').value.trim();
      if (nome.length < 2) { msg.textContent = 'Escreva o nome do cliente.'; msg.className = 'msg err'; return; }
      const valorNum = App.numero(valor.value);
      if (!valor.disabled && valor.value.trim() && (!isFinite(valorNum) || valorNum < 0)) {
        msg.textContent = 'Confira o valor do plano.'; msg.className = 'msg err'; return;
      }
      const b = j.el.querySelector('#cSalvar');
      b.disabled = true;
      try {
        const salvo = await BD.clienteSalvar({
          id: c ? c.id : null,
          nome: nome,
          telefone: j.el.querySelector('#cTel').value,
          endereco: j.el.querySelector('#cEnd').value,
          plano: plano.value,
          valor_plano: valor.disabled || !valor.value.trim() ? null : valorNum
        });
        j.fechar();
        recadoDepois(novo ? 'Cliente cadastrado. Agora cadastre os aparelhos dele.' : 'Dados do cliente salvos.', 'ok');
        App.ir('clientes', { clienteId: salvo.id });
      } catch (e) {
        msg.textContent = e.message || 'Não deu para salvar o cliente.';
        msg.className = 'msg err';
        b.disabled = false;
      }
    });
  }

  // ---------- aparelho novo (dentro do cliente) ----------
  function formAparelho(clienteId) {
    const j = App.janela(
      '<h2>Novo aparelho</h2>' +
      '<label for="aTipo">Tipo</label><select id="aTipo">' +
        TIPOS.map(t => '<option value="' + esc(t) + '">' + esc(t) + '</option>').join('') +
      '</select>' +
      '<div class="grid2">' +
        '<div><label for="aMarca">Marca</label><input id="aMarca" placeholder="LG, Samsung…"></div>' +
        '<div><label for="aModelo">Modelo</label><input id="aModelo"></div>' +
      '</div>' +
      '<div class="grid2">' +
        '<div><label for="aBtus">BTUs</label><input id="aBtus" inputmode="numeric" placeholder="12000"></div>' +
        '<div><label for="aInt">Manutenção a cada (meses)</label><input id="aInt" inputmode="numeric" value="6"></div>' +
      '</div>' +
      '<label for="aLocal">Onde fica (local)</label><input id="aLocal" placeholder="Sala, recepção, quarto…">' +
      '<div class="msg hide" id="aMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="aSalvar">Salvar aparelho</button>' +
      '<button type="button" class="bt sec2" id="aFechar">Cancelar</button>'
    );
    const msg = j.el.querySelector('#aMsg');
    j.el.querySelector('#aFechar').addEventListener('click', j.fechar);

    j.el.querySelector('#aSalvar').addEventListener('click', async () => {
      const btus = App.numero(j.el.querySelector('#aBtus').value);
      const intervalo = App.numero(j.el.querySelector('#aInt').value);
      if (j.el.querySelector('#aBtus').value.trim() && (!isFinite(btus) || btus <= 0)) {
        msg.textContent = 'Confira os BTUs.'; msg.className = 'msg err'; return;
      }
      if (!isFinite(intervalo) || intervalo < 1 || intervalo > 120) {
        msg.textContent = 'O intervalo de manutenção vai de 1 a 120 meses.'; msg.className = 'msg err'; return;
      }
      const b = j.el.querySelector('#aSalvar');
      b.disabled = true;
      try {
        const r = await BD.aparelhoCriar({
          cliente_id: clienteId,
          tipo: j.el.querySelector('#aTipo').value,
          marca: j.el.querySelector('#aMarca').value,
          modelo: j.el.querySelector('#aModelo').value,
          btus: j.el.querySelector('#aBtus').value.trim() ? btus : null,
          local: j.el.querySelector('#aLocal').value,
          intervalo_meses: intervalo
        });
        j.fechar();
        recadoDepois('Aparelho ' + r.codigo + ' cadastrado. A etiqueta já pode ser impressa.', 'ok');
        App.ir('clientes', { clienteId: clienteId });
      } catch (e) {
        msg.textContent = e.message || 'Não deu para salvar o aparelho.';
        msg.className = 'msg err';
        b.disabled = false;
      }
    });
  }

  // ---------- criar acesso do cliente ----------
  function usuarioDe(nome) {
    const base = App.normaliza(nome).replace(/[^a-z0-9]+/g, '').slice(0, 24);
    return base.length >= 2 ? base : 'cliente';
  }

  function senhaProvisoria() {
    const n = new Uint32Array(1);
    try { crypto.getRandomValues(n); } catch (e) { n[0] = Math.floor(Math.random() * 1000000000); }
    return 'NG' + String(n[0] % 1000000).padStart(6, '0');
  }

  async function usuarioLivre(nome) {
    const tomados = await BD.usuariosTomados();
    const usados = {};
    tomados.forEach(u => { usados[String(u).toLowerCase()] = true; });
    const base = usuarioDe(nome);
    let u = base;
    for (let i = 2; usados[u] && i < 100; i++) u = (base + i).slice(0, 30);
    return u;
  }

  function mostraAcesso(usuario, senha, situacao) {
    const j = App.janela(
      '<h2>Acesso do cliente</h2>' +
      '<p>' + (senha ? 'Passe para o cliente:' : 'O usuário do cliente já está reservado:') + '</p>' +
      '<div class="acesso">' +
        '<span class="dica">Usuário</span><div class="usuario">' + esc(usuario) + '</div>' +
        (senha
          ? '<span class="dica">Senha provisória</span><div class="senha">' + esc(senha) + '</div>'
          : '<p class="dica" style="margin:8px 0 0">A senha provisória aparece quando o ajudante estiver ligado.</p>') +
      '</div>' +
      '<p class="dica">' + esc(situacao) + '</p>' +
      '<button type="button" class="bt pri" data-n>Entendi</button>'
    );
    j.el.querySelector('[data-n]').addEventListener('click', j.fechar);
  }

  async function criarAcesso(c, botao) {
    botao.disabled = true;
    let usuario;
    try {
      usuario = await usuarioLivre(c.nome);
      await BD.pessoaCriarCliente({ usuario: usuario, nome: c.nome, cliente_id: c.id });
    } catch (e) {
      recadoDepois(e.message || 'Não deu para criar o acesso.', 'err');
      App.ir('clientes', { clienteId: c.id });
      return;
    }

    let senha = null;
    let situacao = 'O ajudante (tarefa 07) ainda não está ligado. O usuário já fica reservado; a conta e a senha de verdade são criadas quando ele existir. Abra o cliente e use "Criar a conta".';
    if (BD.ajudanteLigado) {
      senha = senhaProvisoria();
      try {
        await BD.ajudante('criarConta', { login: usuario, senha: senha });
        situacao = 'Conta criada. No primeiro acesso o sistema pede para o cliente criar a própria senha.';
      } catch (e) {
        senha = null;
        situacao = 'O cadastro do acesso ficou pronto, mas a conta não foi criada: ' + (e.message || 'erro no ajudante') +
          '. Abra o cliente de novo e use "Criar a conta".';
      }
    }
    recadoDepois('Acesso do cliente: ' + usuario + '.', 'ok');
    App.ir('clientes', { clienteId: c.id });
    mostraAcesso(usuario, senha, situacao);
  }

  async function criarContaExistente(c, pes, botao) {
    botao.disabled = true;
    const senha = senhaProvisoria();
    try {
      await BD.ajudante('criarConta', { login: pes.usuario, senha: senha });
      recadoDepois('Conta de acesso criada para ' + pes.usuario + '.', 'ok');
      App.ir('clientes', { clienteId: c.id });
      mostraAcesso(pes.usuario, senha, 'Conta criada. No primeiro acesso o cliente cria a própria senha.');
    } catch (e) {
      recadoDepois(e.message || 'Não deu para criar a conta.', 'err');
      App.ir('clientes', { clienteId: c.id });
    }
  }

  // ---------- ficha do cliente ----------
  function linhaAparelho(a) {
    return '<button type="button" class="listaBt" data-codigo="' + esc(a.codigo) + '">' +
      '<span class="cresce"><b>' + esc(a.tipo) + '</b>' +
      '<span>' + esc(a.codigo) + (a.local ? ' · ' + esc(a.local) : '') + '</span></span>' +
      App.selo(a.situacao) +
    '</button>';
  }

  function acessoHTML(pes) {
    if (!pes) {
      return '<div class="acesso"><b>Acesso do cliente</b>' +
        '<p class="dica">O cliente entra com usuário e senha; não precisa de e-mail.</p></div>' +
        '<button type="button" class="bt pri" id="bAcesso">Criar acesso</button>';
    }
    const pronto = !!pes.auth_id;
    return '<div class="acesso"><b>Acesso do cliente</b>' +
      '<p class="dica" style="margin:4px 0 0">Usuário</p>' +
      '<div class="usuario">' + esc(pes.usuario) + '</div>' +
      '<p class="dica">' + (pronto
        ? 'Conta criada. A senha provisória foi mostrada na hora de criar.'
        : 'Conta ainda não criada: ' + (BD.ajudanteLigado
            ? 'use o botão abaixo. O sistema gera uma senha nova.'
            : 'o ajudante (tarefa 07) precisa estar ligado para criar o login.')) + '</p></div>' +
      (pronto || !BD.ajudanteLigado ? '' : '<button type="button" class="bt sec2" id="bCriarConta">Criar a conta</button>');
  }

  async function ficha(el, id) {
    el.innerHTML = App.cabecalho('Cliente', 'Buscando…') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('clientes') + '</div><p>Buscando o cliente…</p></div>';

    let c, aps, pes;
    try {
      c = await BD.cliente(id);
      if (!c) return erroTela(el, 'Cliente não encontrado.');
      aps = await BD.aparelhosDoCliente(id);
      pes = await BD.pessoaDoCliente(id);
    } catch (e) {
      return erroTela(el, e.message || 'Não deu para abrir o cliente.');
    }

    el.innerHTML =
      App.cabecalho(c.nome, 'Cliente') +
      '<div class="card">' +
        '<div class="linha"><div class="cresce"><b>Telefone</b><span>' + esc(c.telefone || '—') + '</span></div></div>' +
        '<div class="linha"><div class="cresce"><b>Endereço</b><span>' + esc(c.endereco || '—') + '</span></div></div>' +
        '<div class="linha"><div class="cresce"><b>Plano</b><span>' +
          esc(PLANO[c.plano] || c.plano) +
          (c.valor_plano !== null && c.valor_plano !== undefined
            ? ' · ' + App.dinheiro(c.valor_plano)
            : '') +
        '</span></div></div>' +
      '</div>' +
      '<button type="button" class="bt sec2" id="bEditar">Editar dados do cliente</button>' +
      '<div class="rot">Aparelhos (' + aps.length + ')</div>' +
      (aps.length
        ? '<div class="card lista">' + aps.map(linhaAparelho).join('') + '</div>'
        : '<div class="card"><p class="dica">Nenhum aparelho cadastrado ainda.</p></div>') +
      '<button type="button" class="bt sec2" id="bNovoApa">+ Adicionar aparelho</button>' +
      '<div class="rot">Acesso</div>' +
      acessoHTML(pes) +
      '<div class="rot">Etiquetas</div>' +
      '<button type="button" class="bt sec2" id="bEtiquetas">' + Icone.svg('etiqueta') + ' Imprimir etiquetas</button>' +
      '<p class="dica centro">A4 com o QR, o código, o logo e o telefone da NG.</p>' +
      '<button type="button" class="bt sec2" id="bVoltar">Voltar para a lista</button>' +
      '<div id="mCliente" class="msg hide" role="alert"></div>';

    const m = el.querySelector('#mCliente');
    if (recado) { m.textContent = recado.txt; m.className = 'msg ' + recado.tipo; recado = null; }

    el.querySelectorAll('[data-codigo]').forEach(b => b.addEventListener('click', () => {
      App.ir('aparelho', { codigo: b.dataset.codigo });
    }));

    el.querySelector('#bVoltar').addEventListener('click', () => App.ir('clientes'));
    el.querySelector('#bEditar').addEventListener('click', () => formCliente(c));
    el.querySelector('#bNovoApa').addEventListener('click', () => formAparelho(c.id));

    const bAcesso = el.querySelector('#bAcesso');
    if (bAcesso) bAcesso.addEventListener('click', () => criarAcesso(c, bAcesso));

    const bCriarConta = el.querySelector('#bCriarConta');
    if (bCriarConta) bCriarConta.addEventListener('click', () => criarContaExistente(c, pes, bCriarConta));

    const bEtq = el.querySelector('#bEtiquetas');
    bEtq.addEventListener('click', async () => {
      m.className = 'msg hide';
      bEtq.disabled = true;
      try {
        await Ficha.etiquetas(c.id, c.nome);
      } catch (e) {
        m.textContent = e.message || 'Não deu para montar as etiquetas.';
        m.className = 'msg err';
      } finally {
        bEtq.disabled = false;
      }
    });
  }

  App.registrar({
    id: 'clientes',
    titulo: 'Clientes',
    pode: u => u.papel === 'escritorio',
    abrir: (el, ctx, args) => (args && args.clienteId) ? ficha(el, args.clienteId) : lista(el)
  });

  return { TIPOS, PLANO };
})();
