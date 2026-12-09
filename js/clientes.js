/* =====================================================================================
   clientes.js — a tela de clientes do escritório.
   • Lista com busca e o cadastro curto: nome, telefone e endereço.
   • Ficha do cliente: dados, contrato/plano (mensal ou PMOC, com valor, datas, vencimento,
     ART/TRT e aparelhos incluídos), aparelhos, "Criar acesso" e as etiquetas.
   • O botão "Contrato" monta o documento A4 com as cláusulas de Configurações > Textos.
   O cliente nunca precisa de e-mail: o login é só o usuário (usuario@ng-ar.invalid).
   A conta de acesso é criada pelo ajudante (tarefa 07); enquanto ele não existe, o
   cadastro do acesso fica pronto e a tela avisa.
   ===================================================================================== */
const Clientes = (() => {
  const PLANO = { nenhum: 'Sem plano', mensal: 'Mensal', PMOC: 'PMOC' };
  // As etapas do serviço (todas, inclusive cancelado) para o histórico da ficha.
  const ETAPA = {
    pedido: 'Pedido', orcamento: 'Orçamento', agendado: 'Agendado',
    em_campo: 'Em campo', concluido: 'Concluído', pago: 'Pago', cancelado: 'Cancelado'
  };
  const ETAPA_COR = {
    pedido: 'info', orcamento: 'atencao', agendado: 'info',
    em_campo: 'atencao', concluido: 'ok', pago: 'ok', cancelado: 'cinza'
  };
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
  // ---------- CPF / CNPJ (sql/23) ----------
  // Guardado só com números; aqui confere os dígitos verificadores e mostra com pontos.
  function soNumeros(t) { return String(t || '').replace(/\D/g, ''); }
  function cpfValido(n) {
    if (!/^\d{11}$/.test(n) || /^(\d)\1+$/.test(n)) return false;
    for (let t = 9; t < 11; t++) {
      let soma = 0;
      for (let i = 0; i < t; i++) soma += Number(n[i]) * (t + 1 - i);
      if (((soma * 10) % 11) % 10 !== Number(n[t])) return false;
    }
    return true;
  }
  function cnpjValido(n) {
    if (!/^\d{14}$/.test(n) || /^(\d)\1+$/.test(n)) return false;
    const dv = len => {
      const pesos = len === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
      const soma = pesos.reduce((t, p, i) => t + p * Number(n[i]), 0);
      const r = soma % 11;
      return r < 2 ? 0 : 11 - r;
    };
    return dv(12) === Number(n[12]) && dv(13) === Number(n[13]);
  }
  function documentoTexto(d) {
    const n = soNumeros(d);
    if (n.length === 11) return n.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
    if (n.length === 14) return n.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5');
    return n;
  }

  function formCliente(c) {
    const novo = !c;
    const v = c || { nome: '', telefone: '', endereco: '', genero: '', pessoa: 'fisica', contato_local: '' };
    const j = App.janela(
      '<h2>' + (novo ? 'Novo cliente' : esc(c.nome)) + '</h2>' +
      '<label for="cNome">Nome</label><input id="cNome" data-maiuscula value="' + esc(v.nome || '') + '">' +
      '<div class="grid2">' +
        '<div><label for="cPessoa">Pessoa</label><select id="cPessoa">' +
          '<option value="fisica"' + (v.pessoa !== 'juridica' ? ' selected' : '') + '>Física (pessoa)</option>' +
          '<option value="juridica"' + (v.pessoa === 'juridica' ? ' selected' : '') + '>Jurídica (empresa)</option>' +
        '</select></div>' +
        '<div id="cGeneroBox"><label for="cGenero">Gênero</label><select id="cGenero">' +
          '<option value=""' + (!v.genero ? ' selected' : '') + '>Não informar</option>' +
          '<option value="masculino"' + (v.genero === 'masculino' ? ' selected' : '') + '>Masculino (Sr.)</option>' +
          '<option value="feminino"' + (v.genero === 'feminino' ? ' selected' : '') + '>Feminino (Sra.)</option>' +
        '</select></div>' +
      '</div>' +
      '<div id="cContatoBox"><label for="cContato">Contato no local (quem recebe a equipe)</label>' +
        '<input id="cContato" placeholder="Ex.: Maria" value="' + esc(v.contato_local || '') + '">' +
        '<p class="dica" style="margin-top:4px">As mensagens e os documentos saúdam este contato, não a empresa.</p></div>' +
      '<label for="cDoc" id="cDocRot">CPF</label><input id="cDoc" inputmode="numeric" placeholder="só números" value="' + esc(documentoTexto(v.documento)) + '">' +
      '<label for="cTel">Telefone (WhatsApp)</label><input id="cTel" inputmode="tel" value="' + esc(v.telefone || '') + '">' +
      '<label for="cEnd">Endereço</label><input id="cEnd" data-maiuscula value="' + esc(v.endereco || '') + '">' +
      '<p class="dica">O plano (mensal ou PMOC), o valor, as datas e os aparelhos ficam em "Contrato", na ficha do cliente.</p>' +
      '<div class="msg hide" id="cMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="cSalvar">Salvar</button>' +
      '<button type="button" class="bt sec2" id="cFechar">Cancelar</button>'
    );
    const msg = j.el.querySelector('#cMsg');
    // Empresa: sem gênero, mas com o contato no local. Pessoa: o contrário.
    const pessoaSel = j.el.querySelector('#cPessoa');
    function pintaPessoa() {
      const emp = pessoaSel.value === 'juridica';
      j.el.querySelector('#cGeneroBox').classList.toggle('hide', emp);
      j.el.querySelector('#cContatoBox').classList.toggle('hide', !emp);
      j.el.querySelector('#cDocRot').textContent = emp ? 'CNPJ' : 'CPF';
      j.el.querySelector('#cDoc').placeholder = emp ? '00.000.000/0000-00' : '000.000.000-00';
    }
    const docEl = j.el.querySelector('#cDoc');
    docEl.addEventListener('blur', () => { docEl.value = documentoTexto(docEl.value); });
    pessoaSel.addEventListener('change', pintaPessoa);
    pintaPessoa();

    j.el.querySelector('#cFechar').addEventListener('click', j.fechar);

    j.el.querySelector('#cSalvar').addEventListener('click', async () => {
      const nome = j.el.querySelector('#cNome').value.trim();
      if (nome.length < 2) { msg.textContent = 'Escreva o nome do cliente.'; msg.className = 'msg err'; return; }
      const doc = soNumeros(docEl.value);
      const emp = pessoaSel.value === 'juridica';
      if (doc && !(emp ? cnpjValido(doc) : cpfValido(doc))) {
        msg.textContent = emp
          ? (doc.length === 11 ? 'Isso parece um CPF. Para empresa, use o CNPJ (14 números) ou troque para Física.' : 'CNPJ inválido. Confira os 14 números.')
          : (doc.length === 14 ? 'Isso parece um CNPJ. Troque "Pessoa" para Jurídica.' : 'CPF inválido. Confira os 11 números.');
        msg.className = 'msg err';
        return;
      }
      const b = j.el.querySelector('#cSalvar');
      b.disabled = true;
      try {
        const salvo = await BD.clienteSalvar({
          documento: doc,
          id: c ? c.id : null,
          nome: nome,
          telefone: j.el.querySelector('#cTel').value,
          endereco: j.el.querySelector('#cEnd').value,
          pessoa: pessoaSel.value,
          genero: pessoaSel.value === 'juridica' ? '' : j.el.querySelector('#cGenero').value,
          contato_local: pessoaSel.value === 'juridica' ? j.el.querySelector('#cContato').value : ''
        });
        j.fechar();
        recadoDepois(novo
          ? 'Cliente cadastrado. Agora cadastre os aparelhos e defina o contrato.'
          : 'Dados do cliente salvos.', 'ok');
        App.ir('clientes', { clienteId: salvo.id });
      } catch (e) {
        msg.textContent = e.message || 'Não deu para salvar o cliente.';
        msg.className = 'msg err';
        b.disabled = false;
      }
    });
  }

  // ---------- contrato (o plano do cliente) ----------
  // É aqui que o escritório diz o tipo, o valor, as datas, o vencimento, a ART/TRT e
  // quais aparelhos entram no plano. O documento A4 ("Contrato") sai da ficha.
  function formContrato(c, aps) {
    const v = c || {};
    const noPlano = {};
    (v.aparelhos_plano || []).forEach(id => { noPlano[id] = true; });
    const lista = aps || [];
    const j = App.janela(
      '<h2>Contrato · ' + esc(v.nome || 'Cliente') + '</h2>' +
      '<p class="dica" style="margin-top:0">O plano do cliente é o contrato. Sem plano, o cliente paga por serviço.</p>' +
      '<label for="ctPlano">Plano</label><select id="ctPlano">' +
        Object.keys(PLANO).map(k => '<option value="' + k + '"' + ((v.plano || 'nenhum') === k ? ' selected' : '') + '>' + esc(PLANO[k]) + '</option>').join('') +
      '</select>' +
      '<div id="ctDados">' +
        '<div class="grid2">' +
          '<div><label for="ctValor">Valor do plano (R$)</label><input id="ctValor" inputmode="decimal" placeholder="0,00" value="' +
            esc(v.valor_plano === null || v.valor_plano === undefined ? '' : String(v.valor_plano).replace('.', ',')) + '"></div>' +
          '<div><label for="ctDia">Dia do vencimento</label><input id="ctDia" inputmode="numeric" placeholder="10" value="' +
            esc(v.dia_vencimento === null || v.dia_vencimento === undefined ? '' : v.dia_vencimento) + '"></div>' +
        '</div>' +
        '<div class="grid2">' +
          '<div><label for="ctInicio">Início</label><input id="ctInicio" type="date" value="' + esc(String(v.contrato_inicio || '').slice(0, 10)) + '"></div>' +
          '<div><label for="ctFim">Fim (vazio = sem prazo)</label><input id="ctFim" type="date" value="' + esc(String(v.contrato_fim || '').slice(0, 10)) + '"></div>' +
        '</div>' +
        '<label for="ctArt">ART / TRT</label><input id="ctArt" placeholder="Número da ART ou do TRT" value="' + esc(v.art_trt || '') + '">' +
        '<label for="ctObs">Observações do contrato</label><textarea id="ctObs" rows="3">' + esc(v.contrato_obs || '') + '</textarea>' +
        '<div class="rot">Aparelhos incluídos no plano</div>' +
        (lista.length
          ? lista.map(a => '<label class="cbLinha"><input type="checkbox" data-apa value="' + esc(a.id) + '"' + (noPlano[a.id] ? ' checked' : '') + '>' +
              '<span><b>' + esc(a.codigo) + ' · ' + esc(a.tipo) + '</b>' + esc(a.local || 'Sem local') + '</span></label>').join('')
          : '<p class="dica">Este cliente ainda não tem aparelho cadastrado. Cadastre os aparelhos primeiro.</p>') +
        '<p class="dica">No PMOC, só os aparelhos marcados entram no plano e nos documentos.</p>' +
      '</div>' +
      '<div class="msg hide" id="ctMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="ctSalvar">Salvar contrato</button>' +
      '<button type="button" class="bt sec2" id="ctFechar">Cancelar</button>'
    );

    const plano = j.el.querySelector('#ctPlano');
    const valor = j.el.querySelector('#ctValor');
    const dia = j.el.querySelector('#ctDia');
    const ini = j.el.querySelector('#ctInicio');
    const fim = j.el.querySelector('#ctFim');
    const art = j.el.querySelector('#ctArt');
    const obs = j.el.querySelector('#ctObs');
    const dados = j.el.querySelector('#ctDados');
    const msg = j.el.querySelector('#ctMsg');

    function pinta() {
      const sem = plano.value === 'nenhum';
      dados.style.opacity = sem ? .55 : 1;
      [valor, dia, ini, fim, art, obs].forEach(x => { x.disabled = sem; });
      j.el.querySelectorAll('[data-apa]').forEach(x => { x.disabled = sem; });
    }
    plano.addEventListener('change', pinta);
    pinta();
    j.el.querySelector('#ctFechar').addEventListener('click', j.fechar);

    j.el.querySelector('#ctSalvar').addEventListener('click', async () => {
      const p = plano.value;
      const sem = p === 'nenhum';
      const valorNum = App.numero(valor.value);
      const diaNum = App.numero(dia.value);
      if (!sem && valor.value.trim() && (!isFinite(valorNum) || valorNum < 0)) {
        msg.textContent = 'Confira o valor do plano.'; msg.className = 'msg err'; return;
      }
      if (!sem && dia.value.trim() && (!isFinite(diaNum) || diaNum < 1 || diaNum > 31 || Math.round(diaNum) !== diaNum)) {
        msg.textContent = 'O dia do vencimento vai de 1 a 31.'; msg.className = 'msg err'; return;
      }
      if (!sem && ini.value && fim.value && fim.value < ini.value) {
        msg.textContent = 'O fim do contrato não pode ser antes do início.'; msg.className = 'msg err'; return;
      }
      const escolhidos = Array.from(j.el.querySelectorAll('[data-apa]'))
        .filter(x => x.checked).map(x => x.value);
      const b = j.el.querySelector('#ctSalvar');
      b.disabled = true;
      try {
        await BD.contratoSalvar({
          id: c.id,
          plano: p,
          valor_plano: valor.value.trim() ? valorNum : null,
          contrato_inicio: ini.value || null,
          contrato_fim: fim.value || null,
          dia_vencimento: dia.value.trim() ? Math.round(diaNum) : null,
          art_trt: art.value,
          contrato_obs: obs.value,
          aparelhos_plano: sem ? [] : escolhidos
        });
        j.fechar();
        recadoDepois(sem ? 'O cliente está sem plano.' : 'Contrato salvo.', 'ok');
        App.ir('clientes', { clienteId: c.id });
      } catch (e) {
        msg.textContent = e.message || 'Não deu para salvar o contrato.';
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
      '<label for="aLocal">Onde fica (local)</label><input id="aLocal" data-maiuscula placeholder="Sala, recepção, quarto…">' +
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
        recadoDepois('Aparelho ' + r.codigo + ' cadastrado. A etiqueta de QR é ligada pelo técnico, lendo uma etiqueta em branco da cartela.', 'ok');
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
        await App.ocupado(BD.ajudante('criarConta', { login: usuario, senha: senha }), 'Criando a conta…');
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
      await App.ocupado(BD.ajudante('criarConta', { login: pes.usuario, senha: senha }), 'Criando a conta…');
      recadoDepois('Conta de acesso criada para ' + pes.usuario + '.', 'ok');
      App.ir('clientes', { clienteId: c.id });
      mostraAcesso(pes.usuario, senha, 'Conta criada. No primeiro acesso o cliente cria a própria senha.');
    } catch (e) {
      recadoDepois(e.message || 'Não deu para criar a conta.', 'err');
      App.ir('clientes', { clienteId: c.id });
    }
  }

  // Sem o ajudante, a senha do cliente é trocada no próprio Supabase. O e-mail é falso
  // (@ng-ar.invalid), então "Send password recovery" nunca chega: use Reset password ou
  // exclua o usuário e crie de novo.
  function mostraResetCliente(pes) {
    const email = String(pes.usuario || '').trim().toLowerCase() + CFG.DOMINIO_CONTA;
    const j = App.janela(
      '<h2>Redefinir senha do cliente</h2>' +
      '<p>Sem o ajudante ligado, a senha é trocada no próprio Supabase:</p>' +
      '<div class="cfgPassos">' +
        '<p><b>1.</b> Abra o Supabase e vá em <b>Authentication &gt; Users</b>.</p>' +
        '<p><b>2.</b> Ache o e-mail <b>' + esc(email) + '</b>.</p>' +
        '<p><b>3.</b> Abra o usuário e use <b>Reset password</b> (ou o menu do usuário) para definir a senha nova.</p>' +
        '<p><b>4.</b> Se não aparecer a opção de redefinir, use <b>Delete user</b> e crie de novo com ' +
          '<b>Add user</b> e <b>Auto Confirm User</b> e a senha nova.</p>' +
      '</div>' +
      '<p class="dica">Não use <b>Send password recovery</b>: o endereço ' + esc(CFG.DOMINIO_CONTA) +
        ' é só um nome de usuário, não é uma caixa de e-mail de verdade.</p>' +
      '<p class="dica">Ao criar de novo com o mesmo e-mail, o banco liga a conta ao cliente sozinho.</p>' +
      '<button type="button" class="bt pri" id="aEntendi">Entendi</button>'
    );
    j.el.querySelector('#aEntendi').addEventListener('click', j.fechar);
  }

  function resetSenhaCliente(pes) {
    if (!pes) return;
    if (!BD.ajudanteLigado) { mostraResetCliente(pes); return; }
    const senha = senhaProvisoria();
    App.ocupado(BD.ajudante('redefinirSenha', { usuario_id: pes.id, senha: senha }), 'Gerando a senha…')
      .then(() => mostraAcesso(pes.usuario, senha, 'Passe a senha provisória. No próximo acesso o sistema pede para trocar.'))
      .catch(e => recadoDepois(e.message || 'Não deu para redefinir a senha.', 'err'));
  }

  async function ativarAcessoCliente(c, pes, novo, botao) {
    botao.disabled = true;
    try {
      await BD.clienteAcessoAtivar(pes.id, novo);
      recadoDepois(novo ? 'Acesso do cliente ativado.' : 'Acesso do cliente desativado. O histórico continua.', 'ok');
      App.ir('clientes', { clienteId: c.id });
    } catch (e) {
      botao.disabled = false;
      recadoDepois(e.message || 'Não deu para alterar o acesso.', 'err');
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
      '<div class="usuario">' + esc(pes.usuario) +
        (pes.ativo ? '' : '<span class="selo ruim" style="margin-left:8px">Desativado</span>') + '</div>' +
      '<p class="dica">' + (pronto
        ? 'Conta criada. A senha provisória foi mostrada na hora de criar.'
        : 'Conta ainda não criada: ' + (BD.ajudanteLigado
            ? 'use o botão abaixo. O sistema gera uma senha nova.'
            : 'o ajudante (tarefa 07) precisa estar ligado para criar o login.')) + '</p></div>' +
      // Os mesmos botões da Equipe: senha nova e ativar/desativar o acesso.
      '<div class="acessoBts">' +
        '<button type="button" class="miniBt" id="bSenhaCli">Redefinir senha</button>' +
        '<button type="button" class="miniBt" id="bAtivarCli" data-novo="' + (pes.ativo ? '0' : '1') + '">' +
          (pes.ativo ? 'Desativar acesso' : 'Ativar acesso') + '</button>' +
      '</div>' +
      (pronto || !BD.ajudanteLigado ? '' : '<button type="button" class="bt sec2" id="bCriarConta">Criar a conta</button>');
  }

  function linhaInfo(rotulo, valor) {
    return '<div class="linha"><div class="cresce"><b>' + esc(rotulo) + '</b><span>' + esc(valor || '—') + '</span></div></div>';
  }

  // Onde está o contrato assinado (PDF ou foto guardada no Drive pelo ajudante).
  function assinadoHTML(c) {
    if (!c.contrato_assinado_url) {
      return '<div class="linha"><div class="cresce"><b>Contrato assinado</b>' +
        '<span>Ainda não guardado. Toque em "Guardar contrato assinado" e escolha o PDF ou tire uma foto.</span></div></div>';
    }
    const quando = c.contrato_assinado_em ? ' · guardado em ' + App.dataBR(String(c.contrato_assinado_em).slice(0, 10)) : '';
    return '<a class="linha toque" href="' + esc(c.contrato_assinado_url) + '" target="_blank" rel="noopener">' +
      '<div class="cresce"><b>Contrato assinado</b><span>' + esc(c.contrato_assinado_nome || 'Abrir arquivo') + quando + '</span></div>' +
      '<span class="selo ok">Abrir</span></a>';
  }

  // Lê o arquivo escolhido: PDF vai como está; foto é reduzida (2000 px) para subir rápido.
  function lerContrato(file) {
    return new Promise((ok, falha) => {
      if (file.size > 15 * 1024 * 1024) { falha(new Error('O arquivo é grande demais (mais de 15 MB).')); return; }
      const fr = new FileReader();
      fr.onerror = () => falha(new Error('Não deu para ler o arquivo. Tente outro.'));
      fr.onload = () => {
        if (/pdf$/i.test(file.type) || /\.pdf$/i.test(file.name || '')) {
          ok(String(fr.result).replace(/^data:[^;]*;/, 'data:application/pdf;'));
          return;
        }
        const img = new Image();
        img.onerror = () => falha(new Error('Envie um PDF ou uma foto (JPG ou PNG).'));
        img.onload = () => {
          try {
            const escala = Math.min(1, 2000 / (Math.max(img.width, img.height) || 1));
            const cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.round(img.width * escala));
            cv.height = Math.max(1, Math.round(img.height * escala));
            cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
            ok(cv.toDataURL('image/jpeg', 0.8));
          } catch (e) { falha(new Error('Não deu para preparar a foto.')); }
        };
        img.src = fr.result;
      };
      fr.readAsDataURL(file);
    });
  }

  function guardarAssinado(c, bt, m) {
    const inp = document.createElement('input');
    inp.type = 'file';
    inp.accept = 'application/pdf,image/*';
    inp.addEventListener('change', async () => {
      const file = inp.files && inp.files[0];
      if (!file) return;
      m.className = 'msg hide';
      const txt = bt.innerHTML;
      bt.disabled = true; bt.textContent = 'Enviando…';
      try {
        await BD.contratoAssinadoSalvar(c.id, await lerContrato(file));
        recado = { txt: 'Contrato assinado guardado na pasta do cliente no Drive.', tipo: 'ok' };
        App.ir('clientes', { clienteId: c.id });
      } catch (e) {
        m.textContent = e.semAjudante ? 'O ajudante não está ligado: não dá para guardar o arquivo agora.'
          : (e.message || 'Não deu para guardar o contrato.');
        m.className = 'msg err';
        bt.disabled = false; bt.innerHTML = txt;
      }
    });
    inp.click();
  }

  // O bloco do contrato na ficha: o mesmo plano do cliente, só que por extenso.
  function planoHTML(c, aps) {
    const plano = c.plano || 'nenhum';
    if (plano === 'nenhum') {
      return '<div class="linha"><div class="cresce"><b>Sem plano</b><span>O cliente paga por serviço. Toque em "Editar contrato" para criar um plano mensal ou PMOC.</span></div></div>';
    }
    const incluidos = (aps || []).filter(a => (c.aparelhos_plano || []).indexOf(a.id) >= 0);
    return '' +
      linhaInfo('Plano', PLANO[plano] || plano) +
      linhaInfo('Valor', c.valor_plano !== null && c.valor_plano !== undefined ? App.dinheiro(c.valor_plano) + (/PMOC|mensal/i.test(plano) ? ' por mês' : '') : '') +
      linhaInfo('Início', c.contrato_inicio ? App.dataBR(c.contrato_inicio) : '') +
      linhaInfo('Fim', c.contrato_fim ? App.dataBR(c.contrato_fim) : 'sem prazo') +
      linhaInfo('Vencimento', c.dia_vencimento ? 'todo dia ' + c.dia_vencimento : '') +
      linhaInfo('ART / TRT', c.art_trt || '') +
      linhaInfo('Aparelhos no plano', incluidos.length
        ? incluidos.length + ' · ' + incluidos.map(a => a.codigo).join(', ')
        : 'nenhum marcado ainda') +
      (c.contrato_obs ? linhaInfo('Observações', c.contrato_obs) : '');
  }

  function historicoServicos(lista) {
    if (!lista || !lista.length) {
      return '<p class="dica" style="margin:0">Nenhum serviço registrado para este cliente ainda.</p>';
    }
    return '<div class="lista" style="padding:0">' + lista.map(s => {
      const nome = ETAPA[s.etapa] || s.etapa;
      const motivo = s.etapa === 'cancelado' && s.cancelado_motivo
        ? ' · ' + esc(s.cancelado_motivo) : '';
      // Tocar no serviço abre a janela dele no Quadro (orçamento, etapa, documentos…).
      return '<button type="button" class="linha toque" data-servico="' + esc(s.id) + '">' +
        '<div class="cresce"><b>' + esc(s.descricao || 'Serviço') + '</b>' +
          '<span>' + (s.data ? App.dataBR(s.data) : 'sem data') + ' · ' + esc(nome) + motivo + '</span></div>' +
        '<span class="selo ' + (ETAPA_COR[s.etapa] || 'info') + '">' + esc(nome) + '</span>' +
        '<span class="seta" aria-hidden="true">›</span>' +
      '</button>';
    }).join('') + '</div>';
  }

  async function ficha(el, id) {
    el.innerHTML = App.cabecalho('Cliente', 'Buscando…') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('clientes') + '</div><p>Buscando o cliente…</p></div>';

    let c, aps, pes, servicos;
    try {
      c = await BD.cliente(id);
      if (!c) return erroTela(el, 'Cliente não encontrado.');
      aps = await BD.aparelhosDoCliente(id);
      pes = await BD.pessoaDoCliente(id);
      servicos = await BD.servicosDoCliente(id);
    } catch (e) {
      return erroTela(el, e.message || 'Não deu para abrir o cliente.');
    }

    // Rodada 22: cada assunto num bloco com título (o Irving achou tudo "junto e confuso").
    const bloco = (ico, titulo, extra, corpo, acoes) =>
      '<div class="card bloco">' +
        '<div class="blocoTit">' + Icone.svg(ico) + esc(titulo) + (extra ? '<em>' + esc(extra) + '</em>' : '') + '</div>' +
        '<div class="blocoCorpo">' + corpo + '</div>' +
        (acoes ? '<div class="blocoAcoes">' + acoes + '</div>' : '') +
      '</div>';
    const zap = String(c.telefone || '').replace(/\D/g, '');
    const plano = c.plano && c.plano !== 'nenhum' ? (PLANO[c.plano] || c.plano) : 'Sem plano';

    el.innerHTML =
      App.cabecalho('Ficha do cliente', 'Clientes') +
      '<div class="card cliTopo">' +
        '<div class="linha">' +
          '<span class="avatar cliAvatar" aria-hidden="true">' + esc(App.iniciais ? App.iniciais(c.nome) : String(c.nome || '?').slice(0, 2).toUpperCase()) + '</span>' +
          '<div class="cresce"><b>' + esc(c.nome) + '</b>' +
            '<span>' + esc(c.pessoa === 'juridica' ? 'Empresa' : 'Pessoa física') + ' · ' + esc(plano) +
              ' · ' + aps.length + ' aparelho' + (aps.length === 1 ? '' : 's') + '</span></div>' +
        '</div>' +
        '<div class="cliAtalhos">' +
          (zap ? '<a class="miniBt" target="_blank" rel="noopener" href="https://wa.me/' + esc(zap.length <= 11 ? '55' + zap : zap) + '">' + Icone.svg('whatsapp') + ' WhatsApp</a>' : '') +
          (zap ? '<a class="miniBt" href="tel:' + esc(zap) + '">' + Icone.svg('telefone') + ' Ligar</a>' : '') +
          (c.endereco ? '<a class="miniBt" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(c.endereco) + '">' + Icone.svg('mapa') + ' Mapa</a>' : '') +
        '</div>' +
      '</div>' +
      bloco('clientes', 'Dados do cliente', '',
        linhaInfo('Telefone', c.telefone) +
        linhaInfo('Endereço', c.endereco) +
        linhaInfo('Pessoa', c.pessoa === 'juridica' ? 'Jurídica (empresa)' : 'Física') +
        linhaInfo(c.pessoa === 'juridica' ? 'CNPJ' : 'CPF', c.documento ? documentoTexto(c.documento) : 'não informado') +
        (c.pessoa === 'juridica'
          ? linhaInfo('Contato no local', c.contato_local)
          : linhaInfo('Tratamento', c.genero === 'masculino' ? 'Sr.' : c.genero === 'feminino' ? 'Sra.' : 'não informado')),
        '<button type="button" class="bt sec2" id="bEditar">Editar dados</button>') +
      bloco('documento', 'Contrato / plano', plano,
        planoHTML(c, aps) + assinadoHTML(c),
        '<button type="button" class="bt sec2" id="bContrato">Editar contrato</button>' +
        '<button type="button" class="bt sec2" id="bAssinado">' + Icone.svg('documento') + ' ' +
          (c.contrato_assinado_url ? 'Trocar contrato assinado' : 'Guardar contrato assinado') + '</button>' +
        (c.plano !== 'nenhum' && c.plano
          ? '<button type="button" class="bt sec2" id="bDocContrato">' + Icone.svg('documento') + ' Contrato em PDF</button>'
          : '') +
        (c.plano === 'PMOC'
          ? '<button type="button" class="bt sec2" id="bPmoc">' + Icone.svg('checagem') + ' Abrir PMOC</button>'
          : '')) +
      bloco('aparelhos', 'Aparelhos', String(aps.length),
        aps.length
          ? '<div class="lista" style="padding:0">' + aps.map(linhaAparelho).join('') + '</div>'
          : '<p class="dica" style="margin:0">Nenhum aparelho cadastrado ainda.</p>',
        '<button type="button" class="bt pri" id="bNovoApa">+ Adicionar aparelho</button>') +
      bloco('servicos', 'Serviços', String((servicos || []).length),
        historicoServicos(servicos), '') +
      bloco('eu', 'Acesso à área do cliente', '',
        acessoHTML(pes), '') +
      '<div class="cliPerigo">' +
        '<button type="button" class="bt sec2" id="bExcluirCli">Excluir este cliente</button>' +
        '<p class="dica centro">Antes de excluir, o sistema mostra o que usa este cliente.</p>' +
      '</div>' +
      '<button type="button" class="bt sec2" id="bVoltar">Voltar para a lista</button>' +
      '<div id="mCliente" class="msg hide" role="alert"></div>';

    const m = el.querySelector('#mCliente');
    if (recado) { m.textContent = recado.txt; m.className = 'msg ' + recado.tipo; recado = null; }

    el.querySelectorAll('[data-codigo]').forEach(b => b.addEventListener('click', () => {
      App.ir('aparelho', { codigo: b.dataset.codigo });
    }));

    el.querySelector('#bVoltar').addEventListener('click', () => App.ir('clientes'));
    el.querySelector('#bExcluirCli').addEventListener('click', () => App.excluirComAvisos({
      titulo: 'Excluir cliente', nome: c.nome, tabela: 'clientes', id: c.id,
      excluir: () => BD.clienteExcluir(c.id),
      depois: () => App.ir('clientes')
    }));
    el.querySelector('#bEditar').addEventListener('click', () => formCliente(c));
    el.querySelector('#bNovoApa').addEventListener('click', () => formAparelho(c.id));
    el.querySelector('#bContrato').addEventListener('click', () => formContrato(c, aps));
    const bAssinado = el.querySelector('#bAssinado');
    bAssinado.addEventListener('click', () => guardarAssinado(c, bAssinado, m));
    el.querySelectorAll('[data-servico]').forEach(b => b.addEventListener('click', () => {
      App.ir('quadro', { servicoId: b.dataset.servico });
    }));

    const bDocContrato = el.querySelector('#bDocContrato');
    if (bDocContrato) bDocContrato.addEventListener('click', async () => {
      m.className = 'msg hide';
      bDocContrato.disabled = true;
      try {
        await Docs.verContrato(c.id);
      } catch (e) {
        m.textContent = e.message || 'Não deu para montar o contrato.';
        m.className = 'msg err';
      } finally {
        bDocContrato.disabled = false;
      }
    });

    const bPmoc = el.querySelector('#bPmoc');
    if (bPmoc) bPmoc.addEventListener('click', () => App.ir('pmoc', { clienteId: c.id }));

    const bAcesso = el.querySelector('#bAcesso');
    if (bAcesso) bAcesso.addEventListener('click', () => criarAcesso(c, bAcesso));

    const bCriarConta = el.querySelector('#bCriarConta');
    if (bCriarConta) bCriarConta.addEventListener('click', () => criarContaExistente(c, pes, bCriarConta));

    const bSenhaCli = el.querySelector('#bSenhaCli');
    if (bSenhaCli) bSenhaCli.addEventListener('click', () => resetSenhaCliente(pes));

    const bAtivarCli = el.querySelector('#bAtivarCli');
    if (bAtivarCli) bAtivarCli.addEventListener('click', () =>
      ativarAcessoCliente(c, pes, bAtivarCli.dataset.novo === '1', bAtivarCli));

  }

  App.registrar({
    id: 'clientes',
    titulo: 'Clientes',
    pode: u => u.papel === 'escritorio',
    abrir: (el, ctx, args) => (args && args.clienteId) ? ficha(el, args.clienteId) : lista(el)
  });

  return { TIPOS, PLANO };
})();
