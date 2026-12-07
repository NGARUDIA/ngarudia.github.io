/* =====================================================================================
   inicio.js — a tela inicial do cliente (tarefa 06).
   Mostra, de cima para baixo:
     • o resumo dos aparelhos (quantos em dia, vencendo ou atrasados);
     • os chamados abertos, cada um com a linha do tempo das etapas;
     • os orçamentos esperando aprovação (um toque aprova);
     • os relatórios recentes em PDF (abre o link do Drive).
   O botão + abre um chamado escolhendo o aparelho.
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
  const ABERTOS = ['pedido', 'agendado', 'em_campo'];
  const COR = { pedido: 'ruim', orcamento: 'atencao', agendado: 'info', em_campo: 'atencao', concluido: 'ok', pago: 'ok' };
  const NOME = { pedido: 'Pedido', orcamento: 'Orçamento', agendado: 'Agendado', em_campo: 'Em campo', concluido: 'Concluído', pago: 'Pago' };

  let dados = null;   // { cliente, aparelhos, servicos, documentos }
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
      return 'Serviço concluído' + (s.data ? ' em ' + App.dataBR(s.data) : '') + '. O relatório aparece em Documentos.';
    }
    if (s.etapa === 'pago') return 'Serviço concluído e pago.';
    return '';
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

  function servicoDe(id) {
    return (dados.servicos || []).find(s => s.id === id) || null;
  }

  function dataDoDocumento(d) {
    const s = servicoDe(d.servico_id);
    return App.dataBR((s && s.data) || d.criado_em);
  }

  // Um orçamento esperando o "sim" do cliente.
  function orcamentoHTML(s, aps) {
    const itens = Array.isArray(s.itens) ? s.itens : [];
    const total = itens.reduce((t, i) => t + (Number(i && i.valor) || 0), 0);
    return '<div class="card">' +
      '<div class="linha">' +
        '<div class="icone atencao" aria-hidden="true">' + Icone.svg('documento') + '</div>' +
        '<div class="cresce"><b>Orçamento · ' + esc(s.descricao || 'serviço') + '</b>' +
          '<span>' + esc(aps || 'Sem aparelho informado') + '</span></div>' +
      '</div>' +
      (itens.length
        ? '<div class="orcItens">' + itens.map(i =>
            '<div class="orcItem"><span>' + esc(i.descricao || 'Item') + '</span>' +
            '<b>' + esc(App.dinheiro(Number(i.valor) || 0)) + '</b></div>').join('') + '</div>' +
          '<p class="total">Total: ' + esc(App.dinheiro(total)) + '</p>'
        : '<p class="dica">O escritório explicou o serviço por telefone. Aprove para começar.</p>') +
      '<div class="msg hide" role="alert"></div>' +
      '<button type="button" class="bt pri" data-aprovar="' + esc(s.id) + '">Aprovar este orçamento</button>' +
    '</div>';
  }

  // Um serviço em andamento (ou já concluído), com a linha do tempo.
  function servicoHTML(s, lista) {
    const aps = aparelhosTexto(s.aparelhos, lista);
    if (s.etapa === 'orcamento') return orcamentoHTML(s, aps);
    return '<div class="card">' +
      '<div class="linha">' +
        '<div class="cresce"><b>' + esc(s.descricao || 'Chamado') + '</b>' +
          '<span>' + esc(aps || 'Sem aparelho informado') + (s.data ? ' · ' + App.dataBR(s.data) : '') + '</span></div>' +
        seloEtapa(s.etapa) +
      '</div>' +
      timeline(s.etapa) +
      '<p class="recado">' + esc(recado(s)) + '</p>' +
    '</div>';
  }

  function relatoriosHTML(lista) {
    if (!lista.length) {
      return '<div class="card"><p class="dica">Quando um serviço for concluído, o relatório em PDF aparece aqui.</p></div>';
    }
    return '<div class="card lista">' + lista.map(d =>
      '<a class="listaBt" href="' + esc(d.url) + '" target="_blank" rel="noopener">' +
        '<span class="icone info" aria-hidden="true">' + Icone.svg('documento') + '</span>' +
        '<span class="cresce"><b>' + esc(d.nome) + '</b>' +
          '<span>' + esc([(servicoDe(d.servico_id) || {}).descricao, dataDoDocumento(d)].filter(Boolean).join(' · ')) + '</span></span>' +
        '<span class="seta" aria-hidden="true">' + Icone.svg('baixar') + '</span>' +
      '</a>').join('') + '</div>';
  }

  function aviso(el, txt, tipo) {
    const m = el.querySelector('#telaMsg');
    if (!m) return;
    m.textContent = txt || '';
    m.className = 'msg ' + (tipo || 'info') + (txt ? '' : ' hide');
  }

  // ---------- a tela ----------
  function desenhar(el, ctx) {
    const cliente = dados.cliente || { nome: ctx.usuario.nome };
    const aps = dados.aparelhos || [];
    const resumo = resumoAparelhos(aps);
    const abertos = (dados.servicos || []).filter(s => ABERTOS.indexOf(s.etapa) >= 0);
    const orcamentos = (dados.servicos || []).filter(s => s.etapa === 'orcamento');
    const relatorios = (dados.documentos || []).filter(d => d.tipo === 'relatorio').slice(0, 3);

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
      '<div class="rot">Seu chamado</div>' +
      (abertos.length
        ? abertos.map(s => servicoHTML(s, aps)).join('')
        : '<div class="card"><p class="dica">Nenhum chamado aberto agora. Toque no + para abrir um.</p></div>') +
      (orcamentos.length
        ? '<div class="rot">Para aprovar</div>' + orcamentos.map(s => orcamentoHTML(s, aparelhosTexto(s.aparelhos, aps))).join('')
        : '') +
      '<div class="rot">Relatórios recentes</div>' +
      relatoriosHTML(relatorios) +
      '<button type="button" class="fab" id="iNovo" aria-label="Abrir chamado" title="Abrir chamado">' + Icone.svg('mais') + '</button>';

    el.querySelector('#bAparelhos').addEventListener('click', () => App.ir('cli-aparelhos'));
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

  async function abrir(el, ctx) {
    dados = null;
    el.innerHTML = App.cabecalho('Área do cliente', 'Carregando…') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('inicio') + '</div><p>Buscando os seus dados…</p></div>';
    try {
      dados = await BD.clienteArea(ctx.usuario.cliente_id);
      desenhar(el, ctx);
    } catch (e) {
      el.innerHTML = App.cabecalho('Área do cliente', 'NG Ar Condicionado') +
        '<div class="card"><div class="msg err" role="alert">' + esc(e.message || 'Não deu para abrir a sua área.') + '</div></div>' +
        '<button type="button" class="bt sec2" id="iTentar">Tentar de novo</button>';
      el.querySelector('#iTentar').addEventListener('click', () => App.ir('inicio'));
    }
  }

  // ---------- aprovar (usado também pela tela de Chamados) ----------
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
    abrir: abrir
  });

  // As telas de Chamados e Aparelhos do cliente usam estas peças.
  return { servicoHTML, ligarAprovar, novoChamado, timeline, seloEtapa, aparelhosTexto };
})();
