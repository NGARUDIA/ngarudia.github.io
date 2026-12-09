/* =====================================================================================
   inicio.js — a tela inicial do cliente (tarefas 06 e 21).
   Mostra, de cima para baixo:
     • o resumo dos aparelhos (quantos em dia, vencendo ou atrasados);
     • "Para aprovar": os orçamentos esperando o "sim" (um toque aprova ou cancela);
     • "Seus serviços": todos, do mais novo para o mais velho, com filtro por data e
       os documentos de cada serviço (relatório/orçamento e os links do Drive);
     • o botão + para abrir um chamado.
   A tela se atualiza sozinha para o cliente ver o serviço virar "em campo".
   A RLS do banco garante que o cliente só vê o que é dele.
   ===================================================================================== */
const Inicio = (() => {
  // As etapas do serviço, na ordem em que aparecem na linha do tempo.
  const ETAPAS = [
    { id: 'pedido',    nome: 'Pedido' },
    { id: 'orcamento', nome: 'Orçamento' },
    { id: 'agendado',  nome: 'Agendado' },
    { id: 'em_campo',  nome: 'Em campo' },
    { id: 'concluido', nome: 'Concluído' }
  ];
  const COR = { pedido: 'ruim', orcamento: 'atencao', agendado: 'info', em_campo: 'atencao', concluido: 'ok', pago: 'ok', cancelado: 'cinza' };
  const NOME = { pedido: 'Pedido', orcamento: 'Orçamento', agendado: 'Agendado', em_campo: 'Em campo', concluido: 'Concluído', pago: 'Pago', cancelado: 'Cancelado' };

  let dados = null;   // { cliente, aparelhos, servicos, documentos }
  let elAtual = null;
  let ctxAtual = null;
  let dataFiltro = '';        // campo data de "Seus serviços" (vazio = todos)
  let timerAtualizar = null;
  let atualizando = false;
  const esc = App.esc;

  // Posição da etapa na linha do tempo. "Pago" fica no fim (serviço já concluído).
  function indiceEtapa(etapa) {
    if (etapa === 'pago') return ETAPAS.length - 1;
    const i = ETAPAS.findIndex(e => e.id === etapa);
    return i < 0 ? 0 : i;
  }

  function timeline(etapa) {
    const atual = indiceEtapa(etapa);
    return '<div class="tempo">' + ETAPAS.map((e, i) => {
      const classe = i < atual ? 'f' : (i === atual ? 'a' : '');
      return '<div class="p ' + classe + '"><i></i>' + esc(e.nome) + '</div>';
    }).join('') + '</div>';
  }

  function seloEtapa(etapa) {
    return '<span class="selo ' + (COR[etapa] || 'info') + '">' + esc(NOME[etapa] || etapa) + '</span>';
  }

  // "NG-0001 · Sala 1; NG-0002 · Recepção"
  function aparelhosTexto(ids, lista) {
    return (ids || []).map(id => {
      const a = (lista || []).find(x => x.id === id);
      return a ? a.codigo + (a.local ? ' · ' + a.local : '') : '';
    }).filter(Boolean).join('; ');
  }

  function recado(s) {
    if (s.etapa === 'pedido') return 'Recebemos o seu chamado. O escritório vai entrar em contato.';
    if (s.etapa === 'agendado') {
      return s.data ? 'Marcado para ' + App.dataBR(s.data) + '.' : 'Aprovado! O escritório vai marcar o dia.';
    }
    if (s.etapa === 'em_campo') return 'O técnico já está no local.';
    if (s.etapa === 'concluido') {
      return 'Serviço concluído' + (s.data ? ' em ' + App.dataBR(s.data) : '') + '. O relatório está no cartão.';
    }
    if (s.etapa === 'pago') return 'Serviço concluído e pago.';
    if (s.etapa === 'cancelado') {
      return 'Serviço cancelado' + (s.cancelado_motivo ? ': ' + s.cancelado_motivo : '.');
    }    return '';
  }

  function resumoAparelhos(lista) {
    const n = { 'em dia': 0, 'vence logo': 0, 'atrasado': 0 };
    (lista || []).forEach(a => { if (n[a.situacao] !== undefined) n[a.situacao]++; });
    const total = (lista || []).length;
    const partes = [];
    if (n['em dia']) partes.push(n['em dia'] + ' em dia');
    if (n['vence logo']) partes.push(n['vence logo'] + (n['vence logo'] === 1 ? ' vence logo' : ' vencem logo'));
    if (n['atrasado']) partes.push(n['atrasado'] + (n['atrasado'] === 1 ? ' atrasado' : ' atrasados'));
    const cor = n.atrasado ? 'ruim' : (n['vence logo'] ? 'atencao' : 'ok');
    return {
      total: total,
      cor: cor,
      texto: partes.length ? partes.join(' · ') : 'Nenhum aparelho cadastrado. Fale com o escritório.'
    };
  }

  // Os documentos guardados daquele serviço (PDFs e fotos do Drive).
  function documentosDoServico(s) {
    return ((dados && dados.documentos) || []).filter(d => d.servico_id === s.id);
  }

  // Cada serviço mostra os documentos dele: o que a tela monta na hora (relatório/orçamento)
  // e os links que já existirem (Drive).
  function documentosHTML(s) {
    const links = documentosDoServico(s);
    const botoes = [];
    if (s.etapa === 'concluido' || s.etapa === 'pago') {
      botoes.push('<button type="button" class="miniBt" data-doc="relatorio" data-id="' + esc(s.id) + '">' +
        Icone.svg('documento') + ' Ver relatório</button>');
    }
    if (s.etapa === 'orcamento') {
      botoes.push('<button type="button" class="miniBt" data-doc="orcamento" data-id="' + esc(s.id) + '">' +
        Icone.svg('documento') + ' Ver orçamento</button>');
    }
    if (!botoes.length && !links.length) return '';
    return '<div class="docsSrv">' +
      (botoes.length ? '<div class="etapaBt">' + botoes.join('') + '</div>' : '') +
      links.map(d => '<a class="listaBt" href="' + esc(d.url) + '" target="_blank" rel="noopener">' +
        '<span class="cresce"><b>' + esc(d.nome || d.tipo) + '</b>' +
          '<span>' + esc(App.dataBR(d.criado_em)) + '</span></span>' +
        '<span class="seta" aria-hidden="true">' + Icone.svg('baixar') + '</span></a>').join('') +
    '</div>';
  }

  // Um orçamento esperando o "sim" do cliente.
  function orcamentoHTML(s, aps) {
    const todos = Array.isArray(s.itens) ? s.itens : [];
    const soTotal = todos.some(i => i && i.tipo === 'total');   // orçamento só com o valor total
    const itens = todos.filter(i => i && i.tipo !== 'total' && i.tipo !== 'obs');
    const obs = todos.find(i => i && i.tipo === 'obs');
    const valorDe = i => (Number(i && i.valor) || 0) * (Number(i && (i.quantidade || i.qtd)) || 1);
    const total = todos.reduce((t, i) => t + valorDe(i), 0);
    return '<div class="card">' +
      '<div class="linha">' +
        '<div class="icone atencao" aria-hidden="true">' + Icone.svg('documento') + '</div>' +
        '<div class="cresce"><b>Orçamento · ' + esc(s.descricao || 'serviço') + '</b>' +
          '<span>' + esc(aps || 'Sem aparelho informado') + '</span></div>' +
      '</div>' +
      (itens.length
        ? '<div class="orcItens">' + itens.map(i =>
            '<div class="orcItem"><span>' + esc(i.descricao || 'Item') +
              (Number(i.quantidade || i.qtd) > 1 ? ' (' + esc(String(i.quantidade || i.qtd).replace('.', ',')) + ')' : '') + '</span>' +
            (soTotal ? '' : '<b>' + esc(App.dinheiro(valorDe(i))) + '</b>') + '</div>').join('') + '</div>' +
          '<p class="total">Total: ' + esc(App.dinheiro(total)) + '</p>' +
          (obs ? '<p class="dica"><b>Observação:</b> ' + esc(obs.descricao) + '</p>' : '')
        : '<p class="dica">O escritório explicou o serviço por telefone. Aprove para começar.</p>') +
      '<div class="msg hide" role="alert"></div>' +
      '<button type="button" class="bt pri" data-aprovar="' + esc(s.id) + '">Aprovar este orçamento</button>' +
      '<button type="button" class="miniBt" data-doc="orcamento" data-id="' + esc(s.id) + '">' + Icone.svg('documento') + ' Ver orçamento</button>' +
      '<div class="etapaBt">' +
        '<button type="button" class="miniBt" data-share="' + esc(s.acompanhar || '') + '">Compartilhar andamento</button>' +
        '<button type="button" class="miniBt" data-cancelar="' + esc(s.id) + '">Cancelar pedido</button>' +
      '</div>' +
    '</div>';
  }

  // Um serviço em andamento (ou já concluído/cancelado), com a linha do tempo e os documentos.
  function servicoHTML(s, lista) {
    const aps = aparelhosTexto(s.aparelhos, lista);
    if (s.etapa === 'orcamento') return orcamentoHTML(s, aps);
    const cancelado = s.etapa === 'cancelado';
    return '<div class="card">' +
      '<div class="linha">' +
        '<div class="cresce"><b>' + esc(s.descricao || 'Chamado') + '</b>' +
          '<span>' + esc(aps || 'Sem aparelho informado') + (s.data ? ' · ' + App.dataBR(s.data) : '') + '</span></div>' +
        seloEtapa(s.etapa) +
      '</div>' +
      (cancelado ? '' : timeline(s.etapa)) +
      '<p class="recado">' + esc(recado(s)) + '</p>' +
      documentosHTML(s) +
      (s.etapa === 'pedido'
        ? '<button type="button" class="miniBt" data-cancelar="' + esc(s.id) + '">Cancelar pedido</button>'
        : '') +
      (!cancelado && s.acompanhar
        ? '<button type="button" class="miniBt" data-share="' + esc(s.acompanhar) + '">Compartilhar andamento</button>'
        : '') +
    '</div>';
  }

  function aviso(el, txt, tipo) {
    const m = el.querySelector('#telaMsg');
    if (!m) return;
    m.textContent = txt || '';
    m.className = 'msg ' + (tipo || 'info') + (txt ? '' : ' hide');
  }

  // ---------- a tela ----------
  // A data que identifica o serviço no filtro: a marcada ou, sem ela, a de criação.
  function dataDoServico(s) {
    return String(s.data || s.criado_em || '').slice(0, 10);
  }

  function servicosFiltrados() {
    let lista = (dados.servicos || []).slice();
    // O orçamento aparece em "Para aprovar" (com o botão de aprovar). Aqui ficam os outros,
    // para o cliente não ver o mesmo cartão duas vezes.
    lista = lista.filter(s => s.etapa !== 'orcamento');
    if (dataFiltro) lista = lista.filter(s => dataDoServico(s) === dataFiltro);
    // Do mais novo para o mais antigo.
    return lista.sort((a, b) => String(dataDoServico(b)).localeCompare(String(dataDoServico(a))));
  }

  function desenhar(el, ctx) {
    const cliente = dados.cliente || { nome: ctx.usuario.nome };
    const aps = dados.aparelhos || [];
    const resumo = resumoAparelhos(aps);
    const orcamentos = (dados.servicos || []).filter(s => s.etapa === 'orcamento');
    const servicos = servicosFiltrados();

    el.innerHTML =
      App.cabecalho(cliente.nome || 'Olá', 'Área do cliente') +
      '<div id="telaMsg" class="msg hide" role="alert"></div>' +
      '<button type="button" class="card resumoAp" id="bAparelhos">' +
        '<div class="linha">' +
          '<div class="icone ' + resumo.cor + '" aria-hidden="true">' + Icone.svg('aparelhos') + '</div>' +
          '<div class="cresce"><b>' + resumo.total + ' aparelho' + (resumo.total === 1 ? '' : 's') + '</b>' +
            '<span>' + esc(resumo.texto) + '</span></div>' +
          '<span class="seta" aria-hidden="true">' + Icone.svg('seta') + '</span>' +
        '</div>' +
      '</button>' +
      (orcamentos.length
        ? '<div class="rot">Para aprovar</div>' + orcamentos.map(s => orcamentoHTML(s, aparelhosTexto(s.aparelhos, aps))).join('')
        : '') +
      '<div class="rot">Seus serviços</div>' +
      '<div class="busca"><input id="iData" type="date" value="' + esc(dataFiltro) + '" aria-label="Achar serviço pela data"></div>' +
      (servicos.length
        ? servicos.map(s => servicoHTML(s, aps)).join('')
        : '<div class="card"><p class="dica">Nenhum serviço' + (dataFiltro ? ' nesta data' : '') +
          '. Toque no + para abrir um.</p></div>') +
      '<button type="button" class="fab" id="iNovo" aria-label="Abrir chamado" title="Abrir chamado">' + Icone.svg('mais') + '</button>';

    el.querySelector('#bAparelhos').addEventListener('click', () => App.ir('cli-aparelhos'));
    el.querySelector('#iData').addEventListener('change', ev => {
      dataFiltro = ev.target.value || '';
      desenhar(el, ctx);
    });
    el.querySelector('#iNovo').addEventListener('click', () =>
      novoChamado(ctx, aps, txt => recarregar(el, ctx, txt)));
    ligarAprovar(el, ctx, txt => recarregar(el, ctx, txt));
  }

  async function recarregar(el, ctx, txt) {
    try {
      dados = await BD.clienteArea(ctx.usuario.cliente_id);
      desenhar(el, ctx);
      if (txt) aviso(el, txt, 'ok');
    } catch (e) {
      aviso(el, e.message || 'Não deu para atualizar a tela.', 'err');
      throw e;
    }
  }

  // ---------- atualização sozinha (30 s e quando volta para a aba) ----------
  // O serviço vira "em campo" no banco: sem isso, o cliente só veria ao recarregar a página.
  async function atualizarSilencioso() {
    if (!elAtual || !document.contains(elAtual)) return;
    if (document.hidden || atualizando || !ctxAtual) return;
    // Janela aberta por cima (aprovar, chamado novo) não pode perder o que foi digitado.
    if (document.querySelector('.janelaFundo')) return;
    atualizando = true;
    try {
      const d = await BD.clienteArea(ctxAtual.usuario.cliente_id);
      if (!elAtual || !document.contains(elAtual)) return;
      dados = d;
      desenhar(elAtual, ctxAtual);
    } catch (e) {
      // Sem sinal: continua o que está na tela; a próxima volta tenta de novo.
    } finally {
      atualizando = false;
    }
  }

  function aoVoltarParaAba() {
    if (document.visibilityState === 'visible') atualizarSilencioso();
  }

  function ligarAtualizacao() {
    desligarAtualizacao();
    timerAtualizar = setInterval(atualizarSilencioso, 30000);
    document.addEventListener('visibilitychange', aoVoltarParaAba);
  }

  function desligarAtualizacao() {
    if (timerAtualizar) { clearInterval(timerAtualizar); timerAtualizar = null; }
    document.removeEventListener('visibilitychange', aoVoltarParaAba);
  }

  async function abrir(el, ctx) {
    elAtual = el;
    ctxAtual = ctx;
    dados = null;
    desligarAtualizacao();
    el.innerHTML = App.cabecalho('Área do cliente', 'Carregando…') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('inicio') + '</div><p>Buscando os seus dados…</p></div>';
    try {
      dados = await BD.clienteArea(ctx.usuario.cliente_id);
      desenhar(el, ctx);
      ligarAtualizacao();
    } catch (e) {
      el.innerHTML = App.cabecalho('Área do cliente', 'NG Ar Condicionado') +
        '<div class="card"><div class="msg err" role="alert">' + esc(e.message || 'Não deu para abrir a sua área.') + '</div></div>' +
        '<button type="button" class="bt sec2" id="iTentar">Tentar de novo</button>';
      el.querySelector('#iTentar').addEventListener('click', () => App.ir('inicio'));
    }
  }

  // ---------- aprovar, cancelar e abrir documentos (usado também pela tela de Chamados) ----------
  function ligarAprovar(el, ctx, recarregarTela) {
    el.querySelectorAll('[data-aprovar]').forEach(b => {
      b.addEventListener('click', async () => {
        const card = b.closest('.card');
        const m = card && card.querySelector('.msg');
        const antes = b.textContent;
        b.disabled = true;
        b.textContent = 'Aprovando…';
        if (m) { m.className = 'msg info'; m.textContent = 'Aprovando…'; }
        try {
          await BD.servicoAprovar(b.dataset.aprovar);
          await recarregarTela('Orçamento aprovado! O escritório já foi avisado.');
        } catch (e) {
          if (m) { m.className = 'msg err'; m.textContent = e.message || 'Não deu para aprovar agora.'; }
          b.disabled = false;
          b.textContent = antes;
        }
      });
    });

    // Cancelar pedido: só pedido/orçamento (o banco também confere). Confirma antes.
    el.querySelectorAll('[data-cancelar]').forEach(b => {
      b.addEventListener('click', () => {
        const j = App.janela(
          '<h2>Cancelar pedido</h2>' +
          '<p>Quer cancelar este pedido? Se já tiver dúvida, fale com o escritório da NG antes.</p>' +
          '<div class="etapaBt">' +
            '<button type="button" class="bt sec2" id="cNao">Voltar</button>' +
            '<button type="button" class="bt pri" id="cSim">Cancelar pedido</button>' +
          '</div>'
        );
        j.el.querySelector('#cNao').addEventListener('click', j.fechar);
        j.el.querySelector('#cSim').addEventListener('click', async () => {
          const sim = j.el.querySelector('#cSim');
          sim.disabled = true;
          try {
            await App.ocupado(BD.servicoCancelar(b.dataset.cancelar, ''), 'Cancelando…');
            j.fechar();
            await recarregarTela('Pedido cancelado. Se precisar, abra um chamado novo.');
          } catch (e) {
            j.fechar();
            aviso(el, e.message || 'Não deu para cancelar agora.', 'err');
          }
        });
      });
    });

    // Documentos montados na hora (relatório/orçamento).
    el.querySelectorAll('[data-doc]').forEach(b => {
      b.addEventListener('click', async () => {
        const card = b.closest('.card');
        const m = card && card.querySelector('.msg');
        b.disabled = true;
        try {
          await Docs.ver(b.dataset.doc, b.dataset.id);
        } catch (e) {
          if (m) { m.className = 'msg err'; m.textContent = e.message || 'Não deu para montar o documento.'; }
        } finally {
          b.disabled = false;
        }
      });
    });

    // Compartilhar o andamento (link público, sem login).
    el.querySelectorAll('[data-share]').forEach(b => {
      b.addEventListener('click', async () => {
        if (!b.dataset.share) return;
        const card = b.closest('.card');
        const m = card && card.querySelector('.msg');
        try {
          const r = await Acomp.compartilhar(b.dataset.share);
          if (m) { m.className = 'msg ok'; m.textContent = r === 'copiado' ? 'Link copiado.' : 'Link compartilhado.'; }
        } catch (e) {
          if (m) { m.className = 'msg err'; m.textContent = e.message || 'Não deu para compartilhar o link.'; }
        }
      });
    });
  }

  // ---------- abrir chamado (botão +) ----------
  // "depois" é a função da tela que recarrega os dados e mostra o recado.
  function novoChamado(ctx, aparelhos, depois) {
    if (!aparelhos || !aparelhos.length) {
      const vazio = App.janela(
        '<h2>Abrir chamado</h2>' +
        '<p class="dica">Você ainda não tem aparelho cadastrado. Fale com o escritório para cadastrar o seu aparelho e depois abrir o chamado.</p>' +
        '<button type="button" class="bt sec2" id="cFechar">Fechar</button>'
      );
      vazio.el.querySelector('#cFechar').addEventListener('click', vazio.fechar);
      return;
    }

    const j = App.janela(
      '<h2>Abrir chamado</h2>' +
      '<p class="dica">Escolha o aparelho e conte o que está acontecendo.</p>' +
      '<label for="cAp">Aparelho</label>' +
      '<select id="cAp">' + aparelhos.map(a =>
        '<option value="' + esc(a.id) + '">' + esc(a.codigo + ' · ' + a.tipo + (a.local ? ' (' + a.local + ')' : '')) + '</option>'
      ).join('') + '</select>' +
      '<label for="cDesc">O que está acontecendo</label>' +
      '<textarea id="cDesc" maxlength="4000" placeholder="Ex.: não está gelando; está pingando água; faz barulho…"></textarea>' +
      '<div class="msg hide" role="alert"></div>' +
      '<button type="button" class="bt pri" id="cOk">Abrir chamado</button>' +
      '<button type="button" class="bt sec2" id="cFechar">Cancelar</button>'
    );
    const msg = j.el.querySelector('.msg');
    const b = j.el.querySelector('#cOk');
    const campo = j.el.querySelector('#cDesc');

    function erro(txt) { msg.className = 'msg err'; msg.textContent = txt; }

    j.el.querySelector('#cFechar').addEventListener('click', j.fechar);
    b.addEventListener('click', async () => {
      const descricao = campo.value.trim();
      const aparelhoId = j.el.querySelector('#cAp').value;
      if (!aparelhoId) return erro('Escolha o aparelho.');
      if (descricao.length < 3) return erro('Conte o que está acontecendo (pelo menos 3 letras).');
      b.disabled = true;
      b.textContent = 'Abrindo…';
      try {
        await BD.clienteChamadoCriar({
          cliente_id: ctx.usuario.cliente_id,
          aparelho_id: aparelhoId,
          descricao: descricao
        });
        j.fechar();
        try { await depois('Chamado aberto! O escritório já foi avisado.'); }
        catch (e) { /* a própria tela já mostrou o recado de erro */ }
      } catch (e) {
        erro(e.message || 'Não deu para abrir o chamado. Tente de novo.');
        b.disabled = false;
        b.textContent = 'Abrir chamado';
      }
    });
  }

  App.registrar({
    id: 'inicio',
    titulo: 'Início',
    pode: u => u.papel === 'cliente',
    abrir: abrir,
    fechar: () => { desligarAtualizacao(); elAtual = null; atualizando = false; }
  });

  // As telas de Chamados e Aparelhos do cliente usam estas peças.
  return { servicoHTML, ligarAprovar, novoChamado, timeline, seloEtapa, aparelhosTexto };
})();
