/* =====================================================================================
   bd.js — TODA conversa com o Supabase passa por aqui (login, sair, ler a pessoa logada).
   As telas não chamam o Supabase direto: chamam BD.algumaCoisa().
   Por quê: um lugar só para traduzir os erros para português.
   Precisa da biblioteca supabase-js (carregada no index.html, versão fixa) e do config.js.
   ===================================================================================== */
const BD = (() => {
  // O config.js desta entrega tem valores de exemplo. Enquanto não forem trocados, nem cria
  // o cliente: assim a tela mostra "falta configurar" em vez de um erro estranho de rede.
  const configurado = !/COLOQUE_AQUI/.test(String(CFG.SUPABASE_URL) + String(CFG.SUPABASE_CHAVE_PUBLICA));
  const temLib = typeof supabase !== 'undefined';
  let cli = null;

  if (configurado && temLib) {
    // O cliente guarda a sessão no navegador (localStorage) e renova o token sozinho.
    cli = supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_CHAVE_PUBLICA, {
      auth: { persistSession: true, autoRefreshToken: true, storageKey: 'ng-sessao' }
    });
  }

  function precisa() {
    if (!cli) throw new Error('A ligação com o banco ainda não está configurada.');
  }

  // "Fulano " → "fulano@ng-ar.invalid" (a conta técnica; a pessoa nunca vê isso).
  function emailDe(login) {
    return String(login || '').trim().toLowerCase() + CFG.DOMINIO_CONTA;
  }

  // Erros do Supabase/rede → mensagem em português para a pessoa.
  function traduz(e) {
    const m = String((e && (e.message || e.error_description || e.msg)) || e || '');
    let txt = m;
    if (/invalid login credentials/i.test(m)) txt = 'Usuário ou senha incorretos.';
    else if (/rate limit|too many/i.test(m)) txt = 'Muitas tentativas seguidas. Espere alguns minutos e tente de novo.';
    else if (/duplicate key|unique constraint/i.test(m)) txt = 'Já existe um cadastro com esse nome. Confira a lista e escolha outro.';
    else if (/failed to fetch|networkerror|load failed/i.test(m)) txt = 'Sem conexão com o banco. Confira a internet e tente de novo.';
    else if (/should be different/i.test(m)) txt = 'A senha nova precisa ser diferente da senha atual.';
    else if (/password should be at least|weak password|weak_password/i.test(m)) txt = 'Senha fraca. Use pelo menos 8 letras e números.';
    else if (/jwt expired|invalid jwt|session.*(missing|not found)/i.test(m)) txt = 'Sua sessão venceu. Entre de novo.';
    const erro = new Error(txt);
    erro.original = m;
    erro.credenciais = /invalid login credentials/i.test(m);
    // A fila do técnico usa isto: erro de internet fica guardado para tentar de novo;
    // erro de regra (ex.: "não é seu") não adianta repetir.
    erro.rede = /failed to fetch|networkerror|load failed|fetch failed|network request failed|err_internet|offline/i.test(m);
    return erro;
  }

  // A linha de pessoas de quem está logado (nome, papel, cliente). A RLS deixa cada um ler a sua.
  // Filtra por auth_id porque o escritório também pode ler as outras pessoas.
  async function pessoa(uid) {
    precisa();
    if (!uid) throw new Error('Sua sessão não tem identificação. Entre de novo.');
    const { data, error } = await cli.from('pessoas')
      .select('id,usuario,nome,papel,cliente_id,trocar_senha')
      .eq('auth_id', uid)
      .maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Seu acesso ainda não está liberado. Fale com o escritório.');
    return data;
  }

  // Login: confere a senha no Supabase Auth e depois busca a pessoa (o papel decide a tela).
  async function entrar(login, senha) {
    precisa();
    const { data, error } = await cli.auth.signInWithPassword({ email: emailDe(login), password: senha });
    if (error) throw traduz(error);
    try {
      return { usuario: await pessoa(data.user.id) };
    } catch (e) {
      // Senha certa, mas a pessoa está desativada ou sem cadastro: não deixa a sessão aberta à toa.
      await sair();
      throw e;
    }
  }

  // Ao abrir a página: se já há sessão guardada no navegador, devolve o contexto; senão, null.
  async function retomar() {
    precisa();
    const { data } = await cli.auth.getSession();
    if (!data || !data.session) return null;
    try {
      return { usuario: await pessoa(data.session.user.id) };
    } catch (e) {
      await sair();
      throw e;
    }
  }

  // Sair só deste navegador (os outros aparelhos da pessoa continuam como estão).
  async function sair() {
    if (!cli) return;
    try { await cli.auth.signOut({ scope: 'local' }); } catch (e) { /* sem internet: a sessão local é apagada assim mesmo */ }
  }

  // ---------- Página pública do QR (sem login) ----------
  // Resumo do aparelho pelo código da etiqueta. Devolve null se o código não existe.
  async function qrResumo(codigo) {
    precisa();
    const { data, error } = await cli.rpc('aparelho_qr', { codigo: String(codigo || '').trim() });
    if (error) throw traduz(error);
    return data;
  }

  // Abre o chamado pelo QR: o aparelho já vai identificado pelo código.
  async function qrChamado(codigo, nome, telefone, descricao) {
    precisa();
    const { data, error } = await cli.rpc('abrir_chamado_qr', {
      codigo: String(codigo || '').trim(),
      nome: String(nome || '').trim(),
      telefone: String(telefone || '').trim(),
      descricao: String(descricao || '').trim()
    });
    if (error) throw traduz(error);
    return data;
  }

  // ---------- Site da frente (tarefa 11) ----------
  // Dados públicos da empresa para o site. A função do banco devolve só o que pode aparecer
  // (nunca o PIX). Sem banco, a tela mantém os textos que já tem.
  async function siteDados() {
    precisa();
    const { data, error } = await cli.rpc('site_dados');
    if (error) throw traduz(error);
    return data || null;
  }

  // O "Fale conosco" do site vira um Pedido no quadro (função pública do banco).
  async function pedidoSite(nome, telefone, descricao) {
    precisa();
    const { data, error } = await cli.rpc('pedido_site', {
      nome: String(nome || '').trim(),
      telefone: String(telefone || '').trim(),
      descricao: String(descricao || '').trim()
    });
    if (error) throw traduz(error);
    return data;
  }

  // ---------- Ficha do aparelho (depois do login) ----------
  // A visão já traz a situação, a última e a próxima. A RLS decide o que cada um vê.
  // O código pode ser o do aparelho (NG-0001) ou o da etiqueta ligada a ele (tarefa 09).
  async function aparelhoPorCodigo(codigo) {
    precisa();
    const campos = 'id,codigo,cliente_id,cliente,tipo,local,intervalo_meses,ultima,proxima,situacao';
    const v = String(codigo || '').trim().toUpperCase();
    const { data, error } = await cli.from('v_aparelho_situacao')
      .select(campos)
      .eq('codigo', v)
      .maybeSingle();
    if (error) throw traduz(error);
    if (data) return data;

    // Não achou pelo código do aparelho: tenta o código da etiqueta (11-etiquetas.sql).
    let id = null;
    try { id = await codigoAparelho(v); } catch (e) { id = null; }
    if (!id) return null;
    const r = await cli.from('v_aparelho_situacao').select(campos).eq('id', id).maybeSingle();
    if (r.error) throw traduz(r.error);
    return r.data;
  }

  // Código da etiqueta (livre ou ligada) ou do aparelho → id do aparelho. A função do banco
  // confere quem pede (o cliente só acha o aparelho dele).
  async function codigoAparelho(codigo) {
    precisa();
    const { data, error } = await cli.rpc('codigo_aparelho', { p_codigo: String(codigo || '').trim() });
    if (error) throw traduz(error);
    return data || null;
  }

  // ---------- Etiquetas em branco (tarefa 09) ----------
  // Só o escritório gera; a função do banco confere o papel.
  async function etiquetasGerar(qtd) {
    precisa();
    const { data, error } = await cli.rpc('etiquetas_gerar', { p_qtd: Number(qtd) });
    if (error) throw traduz(error);
    return data;
  }

  async function etiquetaVincular(codigo, aparelhoId, trocar) {
    precisa();
    const { data, error } = await cli.rpc('etiqueta_vincular', {
      p_codigo: String(codigo || '').trim(),
      p_aparelho: aparelhoId,
      p_trocar: !!trocar
    });
    if (error) throw traduz(error);
    return data;
  }

  // As etiquetas ainda sem aparelho (para reimprimir a cartela).
  async function etiquetasLivres() {
    precisa();
    const { data, error } = await cli.from('etiquetas')
      .select('codigo,lote')
      .is('aparelho_id', null)
      .eq('ativa', true)
      .order('codigo');
    if (error) throw traduz(error);
    return data || [];
  }

  // As etiquetas ligadas a um aparelho (rodada 22: pode ter mais de uma). Lista vazia = nenhuma.
  async function etiquetasDoAparelho(aparelhoId) {
    precisa();
    const { data, error } = await cli.from('etiquetas')
      .select('codigo,vinculada_em')
      .eq('aparelho_id', aparelhoId)
      .order('vinculada_em', { ascending: true });
    if (error) throw traduz(error);
    return data || [];
  }
  // Compatibilidade: a primeira etiqueta (ou null).
  async function etiquetaDoAparelho(aparelhoId) {
    const l = await etiquetasDoAparelho(aparelhoId);
    return l[0] || null;
  }

  // Solta uma etiqueta ligada no aparelho errado (só o escritório; o banco confere).
  async function etiquetaSoltar(codigo) {
    precisa();
    const { data, error } = await cli.rpc('etiqueta_soltar', { p_codigo: String(codigo || '') });
    if (error) throw traduz(error);
    return data;
  }

  // Histórico do aparelho: os serviços em que ele aparece, do mais novo para o mais antigo.
  async function servicosDoAparelho(aparelhoId) {
    precisa();
    const { data, error } = await cli.from('servicos')
      .select('id,etapa,data,descricao,origem,cancelado_motivo,cancelado_em,itens')
      .contains('aparelhos', [aparelhoId])
      .order('data', { ascending: false, nullsFirst: false });
    if (error) throw traduz(error);
    return data || [];
  }

  // Fotos, assinatura e relatório de vários serviços (o histórico do aparelho).
  async function documentosDosServicos(ids) {
    precisa();
    if (!ids || !ids.length) return [];
    const { data, error } = await cli.from('documentos')
      .select('id,servico_id,tipo,nome,url,criado_em').in('servico_id', ids).order('criado_em');
    if (error) throw traduz(error);
    return data || [];
  }

  // Todos os aparelhos de um cliente (para imprimir as etiquetas de uma vez).
  async function aparelhosDoCliente(clienteId) {
    precisa();
    const { data, error } = await cli.from('v_aparelho_situacao')
      .select('id,codigo,tipo,local,situacao,proxima')
      .eq('cliente_id', clienteId)
      .order('codigo');
    if (error) throw traduz(error);
    return data || [];
  }

  // Dados da NG para o cabeçalho dos documentos e o rodapé das etiquetas.
  async function empresa() {
    precisa();
    const { data, error } = await cli.from('empresa')
      .select('nome,cnpj,telefone,whatsapp,email,endereco,instagram,pix,pix_cidade,whatsapp_contador,logo_url,rodape,validade_orcamento,condicoes,cidade,responsavel_tecnico,registro_rt,atendimento')
      .eq('id', 1)
      .maybeSingle();
    if (error) throw traduz(error);
    return data || null;
  }

  // Salva só os campos que vieram (a tela Configurações manda um pedaço por vez).
  async function empresaSalvar(campos) {
    precisa();
    const permitidos = ['nome', 'cnpj', 'telefone', 'whatsapp', 'email', 'endereco', 'instagram',
      'pix', 'pix_cidade', 'whatsapp_contador', 'logo_url', 'rodape', 'validade_orcamento', 'condicoes',
      'cidade', 'responsavel_tecnico', 'registro_rt', 'atendimento'];
    const limpos = {};
    permitidos.forEach(k => {
      if (Object.prototype.hasOwnProperty.call(campos || {}, k)) limpos[k] = campos[k];
    });
    if (Object.prototype.hasOwnProperty.call(limpos, 'nome')) limpos.nome = String(limpos.nome || '').trim();
    if (Object.prototype.hasOwnProperty.call(limpos, 'validade_orcamento')) {
      limpos.validade_orcamento = Number(limpos.validade_orcamento) || 7;
    }
    const { data, error } = await cli.from('empresa').update(limpos).eq('id', 1).select('id').maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para salvar os dados da empresa. Confira se você está no escritório.');
    return data;
  }

  // ---------- Configurações: equipe, preços, cláusulas e checklists (tarefa 12) ----------
  async function equipe() {
    precisa();
    const { data, error } = await cli.from('pessoas')
      .select('id,nome,usuario,papel,ativo,auth_id,trocar_senha')
      .in('papel', ['escritorio', 'tecnico'])
      .order('papel')
      .order('nome');
    if (error) throw traduz(error);
    return data || [];
  }

  async function equipeNova(d) {
    precisa();
    const { data, error } = await cli.rpc('equipe_nova', {
      p_nome: String(d.nome || '').trim(),
      p_usuario: String(d.usuario || '').trim().toLowerCase(),
      p_papel: d.papel
    });
    if (error) throw traduz(error);
    return data;
  }

  async function equipeAtivar(id, ativo) {
    precisa();
    const { data, error } = await cli.rpc('equipe_ativar', { p_id: id, p_ativo: !!ativo });
    if (error) throw traduz(error);
    return data;
  }

  async function precos() {
    precisa();
    const busca = campos => cli.from('precos').select(campos).order('tipo').order('ordem').order('servico');
    let { data, error } = await busca('id,servico,valor,ordem,tipo,unidade,estoque,estoque_minimo');
    // Enquanto o sql/22 não rodar, as colunas do estoque não existem: segue sem elas.
    if (error && /estoque/i.test(error.message || '')) ({ data, error } = await busca('id,servico,valor,ordem,tipo,unidade'));
    if (error) throw traduz(error);
    return data || [];
  }

  async function precoSalvar(d) {
    precisa();
    const campos = {
      servico: String(d.servico || '').trim(),
      valor: Number(d.valor) || 0
    };
    if (d.ordem !== undefined && d.ordem !== null) campos.ordem = Number(d.ordem) || 0;
    // Tipo e unidade existem desde o sql/15-ajustes.sql. Enquanto ele não rodar, a tela
    // manda os campos mesmo assim e o banco recusa; a mensagem em português avisa.
    if (d.tipo !== undefined) campos.tipo = d.tipo === 'material' ? 'material' : 'servico';
    if (d.unidade !== undefined) campos.unidade = String(d.unidade || '').trim() || 'un';
    const q = d.id
      ? cli.from('precos').update(campos).eq('id', d.id)
      : cli.from('precos').insert(campos);
    const { data, error } = await q.select('id').maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para salvar o preço. Confira se você está no escritório.');
    return data;
  }

  async function precoExcluir(id) {
    precisa();
    const { data, error } = await cli.from('precos').delete().eq('id', id).select('id').maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para apagar o preço. Atualize a tela.');
    return data;
  }

  async function clausulas() {
    precisa();
    const { data, error } = await cli.from('clausulas')
      .select('id,ordem,titulo,texto,ativo,vale_para')
      .order('ordem')
      .order('id');
    if (error) throw traduz(error);
    return data || [];
  }

  async function clausulaSalvar(d) {
    precisa();
    const campos = {
      ordem: Number(d.ordem) || 0,
      titulo: String(d.titulo || '').trim(),
      texto: String(d.texto || '').trim(),
      ativo: d.ativo !== false,
      // "Vale para": Todos · Serviço único · Contínuo · PMOC (como no sistema antigo).
      vale_para: String(d.vale_para || 'Todos')
    };
    const q = d.id
      ? cli.from('clausulas').update(campos).eq('id', d.id)
      : cli.from('clausulas').insert(campos);
    const { data, error } = await q.select('id').maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para salvar a cláusula. Confira se você está no escritório.');
    return data;
  }

  async function clausulaExcluir(id) {
    precisa();
    const { data, error } = await cli.from('clausulas').delete().eq('id', id).select('id').maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para apagar a cláusula. Atualize a tela.');
    return data;
  }

  async function tiposChecklist() {
    precisa();
    const { data, error } = await cli.from('tipos_checklist')
      .select('nome,ordem')
      .order('ordem')
      .order('nome');
    if (error) throw traduz(error);
    return data || [];
  }

  async function tipoChecklistCriar(nome) {
    precisa();
    const { data, error } = await cli.from('tipos_checklist')
      .insert({ nome: String(nome || '').trim(), ordem: 100 })
      .select('nome,ordem')
      .maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para criar o tipo de checklist.');
    return data;
  }

  async function modelosTodos() {
    precisa();
    const { data, error } = await cli.from('modelos')
      .select('id,modelo,ordem,grupo,item,tipo_resposta,unidade,periodicidade,ativo')
      .order('modelo')
      .order('ordem')
      .order('id');
    if (error) throw traduz(error);
    return data || [];
  }

  async function modeloSalvar(d) {
    precisa();
    const campos = {
      modelo: String(d.modelo || '').trim(),
      ordem: Number(d.ordem) || 1,
      grupo: String(d.grupo || '').trim(),
      item: String(d.item || '').trim(),
      tipo_resposta: d.tipo_resposta,
      unidade: d.unidade ? String(d.unidade).trim() : null,
      periodicidade: d.periodicidade,
      ativo: d.ativo !== false
    };
    const q = d.id
      ? cli.from('modelos').update(campos).eq('id', d.id)
      : cli.from('modelos').insert(campos);
    const { data, error } = await q
      .select('id,modelo,ordem,grupo,item,tipo_resposta,unidade,periodicidade,ativo')
      .maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para salvar o item do checklist. Confira se você está no escritório.');
    return data;
  }

  async function checklistItemExcluir(id) {
    precisa();
    const { data, error } = await cli.rpc('checklist_item_excluir', { p_id: id });
    if (error) throw traduz(error);
    return data;
  }

  // ---------- Clientes (escritório) ----------
  // A lista é simples de propósito: o cadastro completo é a tarefa 04.
  async function clientes() {
    precisa();
    const { data, error } = await cli.from('clientes')
      .select('id,nome,telefone,plano')
      .order('nome');
    if (error) throw traduz(error);
    return data || [];
  }

  async function cliente(id) {
    precisa();
    const base = 'id,nome,telefone,endereco,plano,valor_plano,' +
      'contrato_inicio,contrato_fim,dia_vencimento,art_trt,contrato_obs,aparelhos_plano,' +
      'genero,pessoa,contato_local,contrato_assinado_url,contrato_assinado_nome,contrato_assinado_em';
    const busca = campos => cli.from('clientes').select(campos).eq('id', id).maybeSingle();
    let { data, error } = await busca(base + ',documento');
    // Enquanto o sql/23 não rodar, a coluna do CPF/CNPJ não existe: segue sem ela.
    if (error && /documento/i.test(error.message || '')) ({ data, error } = await busca(base));
    if (error) throw traduz(error);
    return data;
  }

  // O contrato é o plano do cliente (não existe tabela de contratos): salva só o que veio.
  async function contratoSalvar(d) {
    precisa();
    const campos = {};
    if ('plano' in (d || {})) campos.plano = ['nenhum', 'mensal', 'PMOC'].indexOf(d.plano) >= 0 ? d.plano : 'nenhum';
    if ('valor_plano' in (d || {})) {
      campos.valor_plano = d.valor_plano === '' || d.valor_plano === null || d.valor_plano === undefined
        ? null : Number(d.valor_plano);
    }
    if ('contrato_inicio' in (d || {})) campos.contrato_inicio = d.contrato_inicio || null;
    if ('contrato_fim' in (d || {})) campos.contrato_fim = d.contrato_fim || null;
    if ('dia_vencimento' in (d || {})) {
      campos.dia_vencimento = d.dia_vencimento === '' || d.dia_vencimento === null || d.dia_vencimento === undefined
        ? null : Math.round(Number(d.dia_vencimento));
    }
    if ('art_trt' in (d || {})) campos.art_trt = String(d.art_trt || '').trim() || null;
    if ('contrato_obs' in (d || {})) campos.contrato_obs = String(d.contrato_obs || '').trim() || null;
    if ('aparelhos_plano' in (d || {})) campos.aparelhos_plano = Array.isArray(d.aparelhos_plano) ? d.aparelhos_plano : [];
    const { data, error } = await cli.from('clientes').update(campos).eq('id', d.id).select('id').maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para salvar o contrato. Confira se você está no escritório.');
    return data;
  }

  // ---------- PMOC (tarefa 15) ----------
  // A lista e a ficha do PMOC vêm de funções do banco (só o escritório chama):
  // a tela não precisa juntar cliente + aparelhos + checklist + meses sozinha.
  async function pmocClientes() {
    precisa();
    const { data, error } = await cli.rpc('pmoc_clientes');
    if (error) throw traduz(error);
    return data || [];
  }

  async function pmocDados(clienteId, mes) {
    precisa();
    const m = /^(\d{4})-(\d{2})/.exec(String(mes || ''));
    const { data, error } = await cli.rpc('pmoc_dados', {
      p_cliente: clienteId,
      p_mes: m ? m[1] + '-' + m[2] + '-01' : null
    });
    if (error) throw traduz(error);
    return data;
  }

  // Troca o checklist de um aparelho (vazio = volta ao checklist do tipo).
  async function aparelhoChecklist(aparelhoId, modelo) {
    precisa();
    const { data, error } = await cli.from('aparelhos')
      .update({ modelo_checklist: modelo ? String(modelo).trim() : null })
      .eq('id', aparelhoId)
      .select('id')
      .maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para trocar o checklist do aparelho.');
    return data;
  }

  // A periodicidade de um item só para este contrato (vazio = a do checklist do tipo).
  async function planoItemPeriodo(clienteId, itemId, periodicidade) {
    precisa();
    if (!periodicidade) {
      const { data, error } = await cli.from('plano_itens')
        .delete().eq('cliente_id', clienteId).eq('item_id', Number(itemId))
        .select('item_id').maybeSingle();
      if (error) throw traduz(error);
      return data || null;
    }
    if (['Mensal', 'Bimestral', 'Trimestral', 'Semestral', 'Anual'].indexOf(periodicidade) < 0) {
      throw new Error('Periodicidade inválida.');
    }
    const { data, error } = await cli.from('plano_itens')
      .upsert({ cliente_id: clienteId, item_id: Number(itemId), periodicidade: periodicidade },
        { onConflict: 'cliente_id,item_id' })
      .select('item_id').maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para salvar a periodicidade do item.');
    return data;
  }

  // ---------- Escritório: quadro de serviços ----------
  // Uma leitura só para o quadro inteiro: serviços (menos pagos e cancelados), clientes, aparelhos
  // (com a situação) e a equipe. Assim a tela não fica pedindo pedaço por pedaço.
  // Um serviço só, com os mesmos campos do quadro (para abrir um pago ou cancelado pela ficha do cliente).
  async function servicoQuadro(id) {
    precisa();
    const { data, error } = await cli.from('servicos')
      .select('id,etapa,cliente_id,aparelhos,tecnico_id,data,descricao,itens,origem,contato_nome,contato_telefone,criado_em,acompanhar,cancelado_motivo')
      .eq('id', id).maybeSingle();
    if (error) throw traduz(error);
    return data;
  }

  async function quadroDados() {
    precisa();
    const [s, c, a, p, d] = await Promise.all([
      cli.from('servicos')
        .select('id,etapa,cliente_id,aparelhos,tecnico_id,data,descricao,itens,origem,contato_nome,contato_telefone,criado_em,atualizado_em,acompanhar,cancelado_motivo')
        .not('etapa', 'in', '(pago,cancelado)')
        .order('criado_em', { ascending: true }),
      cli.from('clientes').select('id,nome,telefone,genero,pessoa,contato_local').order('nome'),
      cli.from('v_aparelho_situacao')
        .select('id,codigo,cliente_id,cliente,tipo,local,proxima,situacao')
        .order('codigo'),
      cli.from('pessoas').select('id,nome,papel,ativo').in('papel', ['escritorio', 'tecnico']).order('nome'),
      // Relatório, fotos e assinatura que o técnico mandou (aparecem na janela do serviço).
      cli.from('documentos').select('id,servico_id,tipo,nome,url,criado_em').order('criado_em')
    ]);
    const erro = s.error || c.error || a.error || p.error || d.error;
    if (erro) throw traduz(erro);
    return {
      servicos: s.data || [],
      clientes: c.data || [],
      aparelhos: a.data || [],
      equipe: p.data || [],
      documentos: d.data || []
    };
  }

  // Serviço novo entra sempre como 'pedido' (origem escritório). Data e técnico podem ir vazios.
  async function servicoCriar(d) {
    precisa();
    const novo = {
      etapa: 'pedido',
      cliente_id: d.cliente_id,
      aparelhos: d.aparelhos || [],
      tecnico_id: d.tecnico_id || null,
      data: d.data || null,
      descricao: String(d.descricao || '').trim(),
      itens: [],
      origem: 'escritorio'
    };
    const { data, error } = await cli.from('servicos').insert(novo).select('id').maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para criar o serviço. Confira se você está no escritório.');
    return data;
  }

  // Grava só o que veio em "campos" (etapa, itens, data, técnico, descrição…).
  // O banco devolve a linha alterada; se a RLS barrar, vem vazio e viramos erro em português.
  async function servicoSalvar(id, campos) {
    precisa();
    const { data, error } = await cli.from('servicos')
      .update(campos)
      .eq('id', id)
      .select('id')
      .maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para salvar o serviço (ele pode ter sido apagado, ou você não tem acesso).');
    return data;
  }

  // ---------- Escritório: clientes e aparelhos ----------
  async function clienteSalvar(d) {
    precisa();
    // Só os dados do cadastro. O plano/contrato é salvo por contratoSalvar (tela do contrato).
    const campos = {
      nome: String(d.nome || '').trim(),
      telefone: String(d.telefone || '').trim() || null,
      endereco: String(d.endereco || '').trim() || null,
      // Tratamento das mensagens e documentos ("Sr. Aldo"). Empresa é saudada pelo contato no local.
      genero: d.genero === 'masculino' || d.genero === 'feminino' ? d.genero : null,
      pessoa: d.pessoa === 'juridica' ? 'juridica' : 'fisica',
      contato_local: String(d.contato_local || '').trim() || null
    };
    // CPF/CNPJ (sql/23): só números. Só vai quando a tela mandou (campo existe).
    if (d.documento !== undefined) campos.documento = String(d.documento || '').replace(/\D/g, '') || null;
    const q = d.id
      ? cli.from('clientes').update(campos).eq('id', d.id)
      : cli.from('clientes').insert(campos);
    const { data, error } = await q.select('id').maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para salvar o cliente. Confira se você está no escritório.');
    return data;
  }

  // Cadastra o aparelho; o código NG-0001 sai sozinho do banco.
  async function aparelhoCriar(d) {
    precisa();
    const campos = {
      cliente_id: d.cliente_id,
      tipo: d.tipo,
      marca: String(d.marca || '').trim() || null,
      modelo: String(d.modelo || '').trim() || null,
      btus: d.btus === '' || d.btus === null || d.btus === undefined ? null : Number(d.btus),
      local: String(d.local || '').trim() || null,
      intervalo_meses: Number(d.intervalo_meses) || 6
    };
    const { data, error } = await cli.from('aparelhos').insert(campos).select('id,codigo').maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para salvar o aparelho.');
    return data;
  }

  // Todos os aparelhos (tela Aparelhos do escritório), já com cliente e situação.
  async function aparelhosTodos() {
    precisa();
    const { data, error } = await cli.from('v_aparelho_situacao')
      .select('id,codigo,cliente_id,cliente,tipo,local,proxima,situacao')
      .order('codigo');
    if (error) throw traduz(error);
    return data || [];
  }

  // ---------- Financeiro (tarefa 13) ----------
  // A RLS de "dinheiro" deixa só o escritório ler e gravar. Aqui a tela pede o mês e recebe
  // também o que ficou em aberto de meses anteriores, para nada esquecido sumir da lista.
  const CAMPOS_DINHEIRO = 'id,tipo,dia,descricao,valor,categoria,pago,forma_pagamento,' +
    'conta_fixa,conta_fixa_pai,servico_id';

  function ultimoDiaDoMes(ano, mes) {
    // Date.UTC(ano, mes, 0) = último dia do mês "mes" (1 a 12).
    return new Date(Date.UTC(Number(ano), Number(mes), 0)).getUTCDate();
  }

  async function dinheiroMes(mes) {
    precisa();
    const m = /^(\d{4})-(\d{2})$/.exec(String(mes || ''));
    if (!m) throw new Error('Mês inválido. Atualize a tela.');
    const ini = m[1] + '-' + m[2] + '-01';
    const fim = m[1] + '-' + m[2] + '-' + String(ultimoDiaDoMes(m[1], m[2])).padStart(2, '0');
    const [doMes, abertos] = await Promise.all([
      cli.from('dinheiro').select(CAMPOS_DINHEIRO).gte('dia', ini).lte('dia', fim).order('dia'),
      cli.from('dinheiro').select(CAMPOS_DINHEIRO).eq('pago', false).lte('dia', fim).order('dia')
    ]);
    const erro = doMes.error || abertos.error;
    if (erro) throw traduz(erro);
    return { mes: mes, doMes: doMes.data || [], abertos: abertos.data || [] };
  }

  // ---------- Estoque (sql/22): fica nos materiais da tabela de preços ----------
  async function estoqueMover(precoId, qtd, motivo) {
    precisa();
    const { data, error } = await cli.rpc('estoque_mover', { p_preco: precoId, p_qtd: qtd, p_motivo: motivo || '' });
    if (error) throw traduz(error);
    return data;
  }
  async function estoqueMinimo(precoId, minimo) {
    precisa();
    const { error } = await cli.rpc('estoque_minimo', { p_preco: precoId, p_minimo: minimo });
    if (error) throw traduz(error);
  }
  async function estoqueMovs(precoId) {
    precisa();
    const { data, error } = await cli.from('estoque_mov')
      .select('id,quantidade,saldo,motivo,servico_id,criado_em')
      .eq('preco_id', precoId).order('criado_em', { ascending: false }).limit(30);
    if (error) throw traduz(error);
    return data || [];
  }

  // ---------- Avisos de manutenção (sql/22): quem já foi lembrado pelo WhatsApp ----------
  async function avisos(desde) {
    precisa();
    const { data, error } = await cli.from('avisos')
      .select('id,cliente_id,aparelhos,tipo,enviado_em')
      .gte('enviado_em', desde).order('enviado_em', { ascending: false });
    if (error) throw traduz(error);
    return data || [];
  }
  async function avisoRegistrar(d) {
    precisa();
    const { data, error } = await cli.from('avisos').insert({
      cliente_id: d.cliente_id, aparelhos: d.aparelhos || [], tipo: d.tipo === 'pmoc' ? 'pmoc' : 'manutencao',
      texto: String(d.texto || '').slice(0, 2000)
    }).select('id,cliente_id,aparelhos,tipo,enviado_em').maybeSingle();
    if (error) throw traduz(error);
    return data;
  }
  async function avisoApagar(id) {
    precisa();
    const { error } = await cli.from('avisos').delete().eq('id', id);
    if (error) throw traduz(error);
  }

  // Lançamentos de um período ("2026-12" ou "2026"), para o relatório do contador.
  async function dinheiroPeriodo(periodo) {
    precisa();
    const p = String(periodo || '').trim();
    if (!/^\d{4}(-\d{2})?$/.test(p)) throw new Error('Escolha o mês ou o ano do relatório.');
    const anual = p.length === 4;
    const ini = anual ? p + '-01-01' : p + '-01';
    const fim = anual ? p + '-12-31'
      : p + '-' + String(ultimoDiaDoMes(p.slice(0, 4), p.slice(5, 7))).padStart(2, '0');
    const { data, error } = await cli.from('dinheiro')
      .select(CAMPOS_DINHEIRO).gte('dia', ini).lte('dia', fim).order('dia');
    if (error) throw traduz(error);
    return data || [];
  }

  async function dinheiroSalvar(d) {
    precisa();
    const campos = {
      tipo: d.tipo === 'saida' ? 'saida' : 'entrada',
      dia: String(d.dia || '').slice(0, 10),
      descricao: String(d.descricao || '').trim(),
      valor: Number(d.valor) || 0,
      categoria: d.categoria ? String(d.categoria).trim() : null,
      forma_pagamento: d.forma_pagamento || null,
      conta_fixa: !!d.conta_fixa
    };
    if (!campos.dia) throw new Error('Escolha a data do lançamento.');
    if (campos.descricao.length < 2) throw new Error('Escreva a descrição do lançamento.');
    if (!(campos.valor > 0)) throw new Error('O valor precisa ser maior que zero.');
    const q = d.id
      ? cli.from('dinheiro').update(campos).eq('id', d.id)
      // Lançamento novo nasce em aberto; se a pessoa marcou pago, a função dinheiro_pagar
      // confirma e cuida da conta fixa (assim a regra fica num lugar só).
      : cli.from('dinheiro').insert(Object.assign(campos, { pago: false }));
    const { data, error } = await q.select('id').maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para salvar o lançamento. Confira se você está no escritório.');
    return data;
  }

  async function dinheiroExcluir(id) {
    precisa();
    const { data, error } = await cli.from('dinheiro').delete().eq('id', id).select('id').maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para excluir o lançamento. Atualize a tela.');
    return data;
  }

  async function dinheiroPagar(id, pago) {
    precisa();
    const { data, error } = await cli.rpc('dinheiro_pagar', { p_id: id, p_pago: !!pago });
    if (error) throw traduz(error);
    return data;
  }

  async function servicoPago(servicoId) {
    precisa();
    const { data, error } = await cli.rpc('servico_pago', { p_servico: servicoId });
    if (error) throw traduz(error);
    return data;
  }

  // Cliente do serviço (nome e telefone) para a saudação e o WhatsApp do PIX.
  async function clienteDoServico(servicoId) {
    precisa();
    const s = await cli.from('servicos').select('cliente_id').eq('id', servicoId).maybeSingle();
    if (s.error) throw traduz(s.error);
    if (!s.data) return null;
    const c = await cli.from('clientes').select('id,nome,telefone,genero,pessoa,contato_local').eq('id', s.data.cliente_id).maybeSingle();
    if (c.error) throw traduz(c.error);
    return c.data || null;
  }

  // ---------- Escritório: acesso do cliente ----------
  // O cliente não usa e-mail: o "login" é o usuário e a conta técnica é usuario@ng-ar.invalid.
  async function pessoaDoCliente(clienteId) {
    precisa();
    const { data, error } = await cli.from('pessoas')
      .select('id,usuario,nome,ativo,auth_id,trocar_senha')
      .eq('cliente_id', clienteId)
      .order('criado_em')
      .limit(1);
    if (error) throw traduz(error);
    return (data && data[0]) || null;
  }

  async function usuariosTomados() {
    precisa();
    const { data, error } = await cli.from('pessoas').select('usuario');
    if (error) throw traduz(error);
    return (data || []).map(r => r.usuario);
  }

  // Ativar/desativar o acesso do cliente (a pessoa com papel "cliente").
  // É a mesma ideia do equipe_ativar, mas só mexe em pessoa de cliente.
  async function clienteAcessoAtivar(id, ativo) {
    precisa();
    const { data, error } = await cli.from('pessoas')
      .update({ ativo: !!ativo })
      .eq('id', id)
      .eq('papel', 'cliente')
      .select('id,usuario,ativo')
      .maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para alterar o acesso. Confira se você está no escritório.');
    return data;
  }

  async function pessoaCriarCliente(d) {
    precisa();
    const { data, error } = await cli.from('pessoas')
      .insert({ usuario: d.usuario, nome: d.nome, papel: 'cliente', cliente_id: d.cliente_id })
      .select('id,usuario,auth_id')
      .maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para criar o acesso. Confira se você está no escritório.');
    return data;
  }

  // ---------- Cliente: a área dele (tarefa 06) ----------
  // Uma leitura só para a tela inicial: dados do cliente, aparelhos, serviços e documentos.
  // A RLS do banco é quem garante que vem só o que é desta pessoa.
  async function clienteArea(clienteId) {
    precisa();
    if (!clienteId) throw new Error('Seu acesso ainda não está ligado a um cliente. Fale com o escritório.');
    const [c, a, s, d] = await Promise.all([
      cli.from('clientes')
        .select('id,nome,telefone,endereco,plano')
        .eq('id', clienteId)
        .maybeSingle(),
      cli.from('v_aparelho_situacao')
        .select('id,codigo,cliente_id,cliente,tipo,local,intervalo_meses,ultima,proxima,situacao')
        .eq('cliente_id', clienteId)
        .order('codigo'),
      cli.from('servicos')
        .select('id,etapa,cliente_id,aparelhos,data,descricao,itens,origem,criado_em,acompanhar,cancelado_motivo,cancelado_em')
        .eq('cliente_id', clienteId)
        .order('criado_em', { ascending: false }),
      // A regra do banco já limita o cliente aos PDFs dos serviços dele.
      cli.from('documentos')
        .select('id,servico_id,tipo,nome,url,criado_em')
        .order('criado_em', { ascending: false })
    ]);
    const erro = c.error || a.error || s.error || d.error;
    if (erro) throw traduz(erro);
    return {
      cliente: c.data || null,
      aparelhos: a.data || [],
      servicos: s.data || [],
      documentos: d.data || []
    };
  }

  // Aprovar o orçamento com um toque: a função do banco muda a etapa e tira a data.
  async function servicoAprovar(servicoId) {
    precisa();
    const { data, error } = await cli.rpc('orcamento_aprovar', { servico_id: servicoId });
    if (error) throw traduz(error);
    return data;
  }

  // O cliente abre um chamado: entra como Pedido, origem cliente, com o aparelho escolhido.
  async function clienteChamadoCriar(d) {
    precisa();
    const novo = {
      etapa: 'pedido',
      cliente_id: d.cliente_id,
      aparelhos: d.aparelho_id ? [d.aparelho_id] : [],
      descricao: String(d.descricao || '').trim(),
      itens: [],
      origem: 'cliente'
    };
    const { data, error } = await cli.from('servicos').insert(novo).select('id').maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para abrir o chamado. Confira se o aparelho é seu e tente de novo.');
    return data;
  }

  // ---------- Técnico: a agenda do dia e o serviço aberto ----------
  // As regras de quem vê o quê ficam no banco (RLS): aqui já vem só o que é da pessoa.
  async function agendaTecnico(tecnicoId) {
    precisa();
    const { data: servicos, error } = await cli.from('servicos')
      .select('id,etapa,cliente_id,aparelhos,tecnico_id,data,descricao,itens,origem,criado_em')
      .eq('tecnico_id', tecnicoId)
      .in('etapa', ['agendado', 'em_campo'])
      .order('data', { ascending: true, nullsFirst: false })
      .order('criado_em', { ascending: true });
    if (error) throw traduz(error);

    const lista = servicos || [];
    const clientesIds = Array.from(new Set(lista.map(s => s.cliente_id)));
    const aparelhosIds = Array.from(new Set([].concat.apply([], lista.map(s => s.aparelhos || []))));

    // Uma leitura para os clientes e outra para os aparelhos do dia (poucos registros).
    const [c, a] = await Promise.all([
      clientesIds.length
        ? cli.from('clientes').select('id,nome,telefone,endereco,plano').in('id', clientesIds)
        : Promise.resolve({ data: [] }),
      aparelhosIds.length
        ? cli.from('aparelhos').select('id,codigo,tipo,local,cliente_id').in('id', aparelhosIds)
        : Promise.resolve({ data: [] })
    ]);
    const erro = c.error || a.error;
    if (erro) throw traduz(erro);

    return { servicos: lista, clientes: c.data || [], aparelhos: a.data || [] };
  }

  // Tudo o que a tela do serviço precisa, numa leitura só (função do 07-tecnico.sql).
  async function tecnicoServico(servicoId) {
    precisa();
    const { data, error } = await cli.rpc('tecnico_servico', { p_servico: servicoId });
    if (error) throw traduz(error);
    return data;
  }

  // Tudo o que um documento (relatório, orçamento ou recibo) precisa, numa leitura só.
  // A função do banco (10-documentos.sql) confere quem pede: escritório, técnico dono ou o
  // cliente do serviço. É o mesmo caminho para a tela do técnico e para a área do cliente.
  async function documentoDados(servicoId) {
    precisa();
    const { data, error } = await cli.rpc('documento_dados', { p_servico: servicoId });
    if (error) throw traduz(error);
    // O tratamento (Sr./Sra.) e o contato no local vêm do cadastro. Se não der para ler (ex.: o
    // técnico não abre a tabela de clientes), o documento sai no neutro, que nunca erra.
    if (data && data.cliente && data.cliente.id) {
      try {
        const x = await cli.from('clientes').select('genero,pessoa,contato_local').eq('id', data.cliente.id).maybeSingle();
        if (x.data) Object.assign(data.cliente, x.data);
      } catch (e) { /* segue sem o tratamento */ }
    }
    return data;
  }

  // ---------- Terceira lista de ajustes (tarefa 21, sql/19) ----------
  // Cancelar não apaga: o banco guarda o motivo e a data. Serviço pago não cancela.
  async function servicoCancelar(servicoId, motivo) {
    precisa();
    const m = motivo === null || motivo === undefined ? '' : String(motivo).trim();
    const { data, error } = await cli.rpc('servico_cancelar', {
      p_servico: servicoId,
      p_motivo: m || null
    });
    if (error) throw traduz(error);
    return data;
  }

  // Troca o tipo de uma pessoa da equipe: escritório ⇄ técnico (o banco confere).
  async function pessoaPapel(id, papel) {
    precisa();
    const { data, error } = await cli.rpc('pessoa_papel', { p_id: id, p_papel: papel });
    if (error) throw traduz(error);
    return data;
  }

  // "Já troquei a minha senha": o banco para de pedir a troca no próximo acesso.
  async function senhaTrocada() {
    precisa();
    const { data, error } = await cli.rpc('senha_trocada');
    if (error) throw traduz(error);
    return data;
  }

  // A própria pessoa troca a senha no Supabase Auth e avisa o banco.
  async function minhaSenha(nova) {
    precisa();
    const senha = String(nova || '');
    if (senha.length < 8) throw new Error('A senha nova precisa de pelo menos 8 letras.');
    const { data, error } = await cli.auth.updateUser({ password: senha });
    if (error) throw traduz(error);
    const r = await cli.rpc('senha_trocada');
    if (r.error) throw traduz(r.error);
    return data;
  }

  // Página pública do andamento: devolve o serviço com o nome coberto e sem endereço, ou null.
  async function acompanhar(codigo) {
    precisa();
    const { data, error } = await cli.rpc('servico_acompanhar', { p_codigo: String(codigo || '').trim() });
    if (error) throw traduz(error);
    return data || null;
  }

  // Troca o código do link de acompanhamento (o link antigo para de funcionar).
  async function servicoNovoLink(servicoId) {
    precisa();
    const { data, error } = await cli.rpc('servico_novo_link', { p_servico: servicoId });
    if (error) throw traduz(error);
    return data;
  }

  // Todos os acessos num lugar só (Configurações > Acessos): equipe e clientes.
  async function pessoasTodas() {
    precisa();
    const [p, c] = await Promise.all([
      cli.from('pessoas')
        .select('id,nome,usuario,papel,ativo,auth_id,trocar_senha,cliente_id')
        .order('papel')
        .order('nome'),
      cli.from('clientes').select('id,nome').order('nome')
    ]);
    const erro = p.error || c.error;
    if (erro) throw traduz(erro);
    const nomes = {};
    (c.data || []).forEach(x => { nomes[x.id] = x.nome; });
    return (p.data || []).map(x => Object.assign({}, x, {
      cliente_nome: x.cliente_id ? (nomes[x.cliente_id] || '') : ''
    }));
  }

  // A tela "Serviços" do técnico: todos os serviços dele, menos os cancelados.
  async function servicosTecnico(tecnicoId) {
    precisa();
    const { data: servicos, error } = await cli.from('servicos')
      .select('id,etapa,cliente_id,aparelhos,tecnico_id,data,descricao,itens,origem,criado_em')
      .eq('tecnico_id', tecnicoId)
      .neq('etapa', 'cancelado')
      .order('data', { ascending: false, nullsFirst: false })
      .order('criado_em', { ascending: false })
      .limit(300);
    if (error) throw traduz(error);

    const lista = servicos || [];
    const clientesIds = Array.from(new Set(lista.map(s => s.cliente_id)));
    const aparelhosIds = Array.from(new Set([].concat.apply([], lista.map(s => s.aparelhos || []))));

    const [c, a] = await Promise.all([
      clientesIds.length
        ? cli.from('clientes').select('id,nome,telefone,endereco,plano').in('id', clientesIds)
        : Promise.resolve({ data: [] }),
      aparelhosIds.length
        ? cli.from('aparelhos').select('id,codigo,tipo,local,cliente_id').in('id', aparelhosIds)
        : Promise.resolve({ data: [] })
    ]);
    const erro = c.error || a.error;
    if (erro) throw traduz(erro);

    return { servicos: lista, clientes: c.data || [], aparelhos: a.data || [] };
  }

  // Histórico de serviços de um cliente (a ficha mostra "Cancelado" com o motivo).
  async function servicosDoCliente(clienteId) {
    precisa();
    const { data, error } = await cli.from('servicos')
      .select('id,etapa,data,descricao,origem,criado_em,cancelado_motivo,cancelado_em')
      .eq('cliente_id', clienteId)
      .order('criado_em', { ascending: false });
    if (error) throw traduz(error);
    return data || [];
  }

  // ---------- Excluir com avisos (tarefa 17) ----------
  // O que usa o registro: { pode, bloqueio, avisos[] }. tabela: clientes, aparelhos,
  // tipos_checklist, modelos (item de checklist), precos ou clausulas.
  async function oQueDepende(tabela, id) {
    precisa();
    const { data, error } = await cli.rpc('o_que_depende', { p_tabela: tabela, p_id: String(id) });
    if (error) throw traduz(error);
    return data || { pode: true, bloqueio: null, avisos: [] };
  }

  async function clienteExcluir(id) {
    precisa();
    const { data, error } = await cli.from('clientes').delete().eq('id', id).select('id').maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para excluir o cliente. Atualize a tela.');
    return data;
  }

  async function aparelhoExcluir(id) {
    precisa();
    const { data, error } = await cli.from('aparelhos').delete().eq('id', id).select('id').maybeSingle();
    if (error) throw traduz(error);
    if (!data) throw new Error('Não deu para excluir o aparelho. Atualize a tela.');
    return data;
  }

  async function tecnicoComecar(servicoId) {
    precisa();
    const { data, error } = await cli.rpc('tecnico_comecar', { p_servico: servicoId });
    if (error) throw traduz(error);
    return data;
  }

  async function tecnicoConcluir(servicoId) {
    precisa();
    const { data, error } = await cli.rpc('tecnico_concluir', { p_servico: servicoId });
    if (error) throw traduz(error);
    return data;
  }

  // Grava (ou troca) um item do checklist. O banco confere serviço, aparelho, item e a foto do "Não OK".
  async function tecnicoResponder(d) {
    precisa();
    const { data, error } = await cli.rpc('tecnico_responder', {
      p_servico: d.servico_id,
      p_aparelho: d.aparelho_id || null,
      p_item: d.item_id,
      p_resposta: d.resposta || null,
      p_numero: d.numero === '' || d.numero === null || d.numero === undefined ? null : Number(d.numero),
      p_texto: d.texto || null,
      p_foto: d.foto_url || null
    });
    if (error) throw traduz(error);
    return data;
  }

  // Foto ou assinatura: o ajudante guarda no Drive e escreve o link em documentos.
  // O arquivo vai como data URL ("data:image/jpeg;base64,...").
  async function arquivoSalvar(servicoId, tipo, nome, arquivo) {
    const r = await ajudante('arquivoSalvar', {
      servico_id: servicoId, tipo: tipo, nome: nome || 'arquivo', arquivo: arquivo
    });
    if (!r || !r.url) throw new Error('O ajudante não devolveu o link do arquivo.');
    return r;
  }

  // ---------- Ajudante (Apps Script) ----------
  // Ligado só quando o Irving preencher o AJUDANTE_URL (tarefa 07).
  const ajudanteLigado = !/COLOQUE_AQUI/.test(String(CFG.AJUDANTE_URL));
  // Contrato assinado (PDF ou foto) do cliente: o ajudante guarda no Drive e grava o link.
  async function contratoAssinadoSalvar(clienteId, arquivo) {
    return ajudante('contratoSalvar', { cliente_id: clienteId, arquivo: arquivo });
  }

  async function ajudante(acao, dados) {
    if (!ajudanteLigado) {
      const e = new Error('O ajudante ainda não está ligado (tarefa 07).');
      e.semAjudante = true;   // a fila guarda o arquivo para quando ele existir
      throw e;
    }
    const { data } = await cli.auth.getSession();
    const corpo = Object.assign({}, dados || {}, {
      acao: acao,
      token: data && data.session ? data.session.access_token : ''
    });
    let r;
    try {
      // text/plain evita a "pergunta prévia" do navegador (CORS), que o Apps Script não responde.
      r = await fetch(CFG.AJUDANTE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify(corpo)
      });
    } catch (e) {
      const err = new Error('O Google não respondeu agora. Tente de novo em alguns minutos.');
      err.rede = true;   // sem internet: a fila tenta de novo depois
      throw err;
    }
    let j;
    try { j = await r.json(); } catch (e) { throw new Error('Resposta estranha do ajudante. Tente de novo.'); }
    if (!j || j.ok !== true) throw new Error((j && j.erro) || 'O ajudante recusou o pedido.');
    return j.dados;
  }

  return {
    cli, configurado, temLib, ajudanteLigado, emailDe, traduz, entrar, retomar, sair,
    qrResumo, qrChamado, aparelhoPorCodigo, codigoAparelho, servicosDoAparelho, aparelhosDoCliente, empresa,
    empresaSalvar, equipe, equipeNova, equipeAtivar, precos, precoSalvar, precoExcluir,
    clausulas, clausulaSalvar, clausulaExcluir, tiposChecklist, tipoChecklistCriar,
    modelosTodos, modeloSalvar, checklistItemExcluir,
    siteDados, pedidoSite,
    etiquetasGerar, etiquetaVincular, etiquetasLivres, etiquetaDoAparelho, etiquetasDoAparelho, etiquetaSoltar,
    clientes, cliente, quadroDados, servicoCriar, servicoSalvar,
    clienteSalvar, contratoSalvar, aparelhoCriar, aparelhosTodos,
    pmocClientes, pmocDados, aparelhoChecklist, planoItemPeriodo,
    dinheiroMes, dinheiroPeriodo, dinheiroSalvar, dinheiroExcluir, dinheiroPagar,
    servicoPago, clienteDoServico,
    pessoaDoCliente, usuariosTomados, pessoaCriarCliente, clienteAcessoAtivar,
    clienteArea, servicoAprovar, clienteChamadoCriar,
    agendaTecnico, tecnicoServico, tecnicoComecar, tecnicoConcluir, tecnicoResponder,
    documentoDados, arquivoSalvar, contratoAssinadoSalvar, ajudante,
    oQueDepende, clienteExcluir, aparelhoExcluir,
    servicoCancelar, pessoaPapel, senhaTrocada, minhaSenha, acompanhar, servicoNovoLink,
    pessoasTodas, servicosTecnico, servicosDoCliente, servicoQuadro,
    estoqueMover, estoqueMinimo, estoqueMovs, avisos, avisoRegistrar, avisoApagar, documentosDosServicos
  };
})();
