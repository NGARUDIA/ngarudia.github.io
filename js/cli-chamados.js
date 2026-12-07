/* =====================================================================================
   cli-chamados.js — a tela Chamados do cliente (tarefa 06).
   Todos os chamados dele, do mais novo para o mais antigo: primeiro os que estão em
   andamento (inclusive orçamentos para aprovar) e depois os concluídos, cada um com a
   linha do tempo. O + abre um chamado novo.
   ===================================================================================== */
const CliChamados = (() => {
  const EM_ANDAMENTO = ['pedido', 'orcamento', 'agendado', 'em_campo'];
  let dados = null;
  const esc = App.esc;

  function aviso(el, txt, tipo) {
    const m = el.querySelector('#telaMsg');
    if (!m) return;
    m.textContent = txt || '';
    m.className = 'msg ' + (tipo || 'info') + (txt ? '' : ' hide');
  }

  function desenhar(el, ctx) {
    const aps = dados.aparelhos || [];
    const servicos = dados.servicos || [];
    const abertos = servicos.filter(s => EM_ANDAMENTO.indexOf(s.etapa) >= 0);
    const fechados = servicos.filter(s => EM_ANDAMENTO.indexOf(s.etapa) < 0);

    el.innerHTML =
      App.cabecalho('Chamados', 'Área do cliente') +
      '<div id="telaMsg" class="msg hide" role="alert"></div>' +
      (servicos.length
        ? (abertos.length ? '<div class="rot">Em andamento</div>' + abertos.map(s => Inicio.servicoHTML(s, aps)).join('') : '') +
          (fechados.length ? '<div class="rot">Concluídos</div>' + fechados.map(s => Inicio.servicoHTML(s, aps)).join('') : '')
        : '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('chamados') + '</div>' +
          '<h2>Nenhum chamado ainda</h2><p>Toque no + para abrir o primeiro.</p></div>') +
      '<button type="button" class="fab" id="cNovo" aria-label="Abrir chamado" title="Abrir chamado">' + Icone.svg('mais') + '</button>';

    el.querySelector('#cNovo').addEventListener('click', () =>
      Inicio.novoChamado(ctx, aps, txt => recarregar(el, ctx, txt)));
    Inicio.ligarAprovar(el, ctx, txt => recarregar(el, ctx, txt));
  }

  async function recarregar(el, ctx, txt) {
    try {
      dados = await BD.clienteArea(ctx.usuario.cliente_id);
      desenhar(el, ctx);
      if (txt) aviso(el, txt, 'ok');
    } catch (e) {
      aviso(el, e.message || 'Não deu para atualizar os chamados.', 'err');
      throw e;
    }
  }

  async function abrir(el, ctx) {
    dados = null;
    el.innerHTML = App.cabecalho('Chamados', 'Carregando…') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('chamados') + '</div><p>Buscando os seus chamados…</p></div>';
    try {
      dados = await BD.clienteArea(ctx.usuario.cliente_id);
      desenhar(el, ctx);
    } catch (e) {
      el.innerHTML = App.cabecalho('Chamados', 'Área do cliente') +
        '<div class="card"><div class="msg err" role="alert">' + esc(e.message || 'Não deu para abrir os chamados.') + '</div></div>' +
        '<button type="button" class="bt sec2" id="cTentar">Tentar de novo</button>';
      el.querySelector('#cTentar').addEventListener('click', () => App.ir('cli-chamados'));
    }
  }

  App.registrar({
    id: 'cli-chamados',
    titulo: 'Chamados',
    pode: u => u.papel === 'cliente',
    abrir: abrir
  });
})();
