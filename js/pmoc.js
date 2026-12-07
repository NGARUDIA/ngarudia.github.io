/* =====================================================================================
   pmoc.js — a tela do PMOC do escritório (tarefa 15).
   • Lista os clientes com plano PMOC.
   • Abre um cliente: aparelhos do plano (marcar/desmarcar), o checklist de cada aparelho,
     o calendário de 12 meses (o que vence em cada mês) e os registros já feitos por mês.
   • Trocar o checklist de um aparelho e a periodicidade de um item só para aquele contrato.
   • Botões para o Plano PMOC e o Relatório do mês (documentos A4 montados em js/docs.js).
   Quem controla o prazo é o técnico, manualmente (decisão do Irving): aqui nada vence ou
   atrasa sozinho; a tela só mostra o calendário e o que já foi feito.
   As regras (quem pode abrir, o que vence em cada mês) ficam no banco (sql/16-pmoc.sql).
   ===================================================================================== */
const Pmoc = (() => {
  const esc = App.esc;
  const PLANO = { mensal: 'Mensal', PMOC: 'PMOC' };
  const PERIODOS = ['Mensal', 'Bimestral', 'Trimestral', 'Semestral', 'Anual'];
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  // A mesma regra do banco: o item vence no mês k se k for múltiplo da periodicidade.
  const PER_MESES = { Mensal: 1, Bimestral: 2, Trimestral: 3, Semestral: 6, Anual: 12 };

  let elAtual = null;
  let dados = null;       // o que pmoc_dados() devolveu
  let tipos = [];         // nomes dos checklists (Configurações > Checklists)
  let apAtual = 0;
  let mesSel = '';        // "aaaa-mm" escolhido na lista de meses (vazio = o mês do banco)
  let recado = null;

  // ---------- peças pequenas ----------
  function mesTexto(ref) {
    const m = /^(\d{4})-(\d{2})/.exec(String(ref || ''));
    return m ? MESES[Number(m[2]) - 1] + ' de ' + m[1] : '';
  }

  function dataBR(iso) { return App.dataBR(iso); }

  function venceNoMes(periodicidade, k) {
    const n = PER_MESES[periodicidade] || 1;
    return k >= 0 && k % n === 0;
  }

  // Os 12 meses do plano, contados do mês do início do contrato (ou deste mês, se vazio).
  function mesesDoContrato(inicio) {
    const m = /^(\d{4})-(\d{2})/.exec(String(inicio || ''));
    const hoje = new Date();
    const ano = m ? Number(m[1]) : hoje.getFullYear();
    const mes = m ? Number(m[2]) : hoje.getMonth() + 1;
    const lista = [];
    for (let i = 0; i < 12; i++) {
      const d = new Date(Date.UTC(ano, mes - 1 + i, 1));
      const a = d.getUTCFullYear(), mm = d.getUTCMonth() + 1;
      lista.push({
        k: i,
        ref: a + '-' + String(mm).padStart(2, '0'),
        txt: MESES[mm - 1].slice(0, 3) + '/' + String(a).slice(2)
      });
    }
    return lista;
  }

  function linha(rotulo, valor) {
    return '<div class="linha"><div class="cresce"><b>' + esc(rotulo) + '</b><span>' + esc(valor || '—') + '</span></div></div>';
  }

  function resultadoTexto(it) {
    if (it.numero !== null && it.numero !== undefined && it.numero !== '') {
      return String(it.numero).replace('.', ',') + (it.unidade ? ' ' + it.unidade : '');
    }
    if (it.resposta === 'ok') return 'OK';
    if (it.resposta === 'nok') return 'Não OK';
    if (it.resposta === 'na') return 'N.A.';
    if (it.tipo_resposta === 'texto' && it.texto) return it.texto;
    if (it.foto_url) return 'Foto';
    return '—';
  }

  function classeResultado(it) {
    if (it.resposta === 'nok') return 'ruim';
    if (it.resposta === 'ok' || (it.numero !== null && it.numero !== undefined && it.numero !== '')) return 'ok';
    return '';
  }

  function opcoesPeriodo(it) {
    return '<option value=""' + (!it.alterado ? ' selected' : '') + '>Padrão (' + esc(it.padrao) + ')</option>' +
      PERIODOS.map(p => '<option value="' + p + '"' +
        (it.alterado && it.periodicidade === p ? ' selected' : '') + '>' + p + '</option>').join('');
  }

  function recarregar() {
    if (!dados) return;
    const id = dados.cliente.id;
    return BD.pmocDados(id, mesSel || null)
      .then(d => { dados = d; render(); })
      .catch(e => { recado = { txt: e.message || 'Não deu para atualizar o PMOC.', tipo: 'err' }; render(); });
  }

  // ---------- lista dos clientes com PMOC ----------
  async function lista(el) {
    elAtual = el;
    dados = null;
    el.innerHTML = App.cabecalho('PMOC', 'Escritório') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('checagem') + '</div>' +
      '<p>Buscando os clientes com PMOC…</p></div>';

    let rows;
    try { rows = await BD.pmocClientes(); }
    catch (e) {
      el.innerHTML = App.cabecalho('PMOC', 'Escritório') +
        '<div class="card"><div class="msg err" role="alert">' +
          esc(/function|does not exist|schema cache|could not find/i.test(String(e.message || ''))
            ? 'A tela do PMOC precisa que o sql/16-pmoc.sql já tenha rodado no Supabase. (' + (e.message || e) + ')'
            : (e.message || 'Não deu para buscar os clientes do PMOC.')) +
        '</div></div>' +
        '<button type="button" class="bt sec2" id="pTentar">Tentar de novo</button>';
      const b = el.querySelector('#pTentar');
      if (b) b.addEventListener('click', () => App.ir('pmoc'));
      return;
    }

    el.innerHTML = App.cabecalho('PMOC', 'Escritório · ' + rows.length + ' cliente(s)') +
      (rows.length
        ? '<div class="card lista">' + rows.map(c =>
            '<button type="button" class="listaBt" data-id="' + esc(c.id) + '">' +
              '<span class="cresce"><b>' + esc(c.nome) + '</b>' +
                '<span>' + esc([
                  c.contrato_inicio ? 'desde ' + dataBR(c.contrato_inicio) : 'sem início',
                  c.aparelhos + ' aparelho' + (Number(c.aparelhos) === 1 ? '' : 's') + ' no plano',
                  c.meses + ' mês' + (Number(c.meses) === 1 ? '' : 'es') + ' registrado' + (Number(c.meses) === 1 ? '' : 's'),
                  c.valor_plano !== null && c.valor_plano !== undefined ? App.dinheiro(c.valor_plano) + '/mês' : ''
                ].filter(Boolean).join(' · ')) + '</span></span>' +
              '<span class="seta" aria-hidden="true">' + Icone.svg('seta') + '</span>' +
            '</button>').join('') + '</div>'
        : '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('checagem') + '</div>' +
            '<h2>Nenhum cliente com PMOC</h2><p>Abra um cliente, toque em "Editar contrato" e escolha o plano PMOC.</p></div>' +
          '<button type="button" class="bt sec2" id="pClientes">Ir para Clientes</button>') +
      '<p class="dica centro">O plano do cliente é o contrato. O PMOC não controla prazo sozinho: fica aqui o calendário e o que já foi feito.</p>';

    el.querySelectorAll('[data-id]').forEach(b =>
      b.addEventListener('click', () => App.ir('pmoc', { clienteId: b.dataset.id })));
    const bc = el.querySelector('#pClientes');
    if (bc) bc.addEventListener('click', () => App.ir('clientes'));
  }

  // ---------- ficha do PMOC de um cliente ----------
  async function detalhe(el, clienteId) {
    elAtual = el;
    el.innerHTML = App.cabecalho('PMOC', 'Buscando…') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('checagem') + '</div>' +
      '<p>Buscando o PMOC do cliente…</p></div>';

    let d;
    try {
      const [dd, tt] = await Promise.all([
        BD.pmocDados(clienteId, mesSel || null),
        tipos.length ? Promise.resolve(tipos) : BD.tiposChecklist()
      ]);
      d = dd;
      tipos = tt || [];
    } catch (e) {
      el.innerHTML = App.cabecalho('PMOC', 'Escritório') +
        '<div class="card"><div class="msg err" role="alert">' + esc(e.message || 'Não deu para abrir o PMOC.') + '</div></div>' +
        '<button type="button" class="bt sec2" id="pVoltar">Voltar para a lista</button>';
      const b = el.querySelector('#pVoltar');
      if (b) b.addEventListener('click', () => App.ir('pmoc'));
      return;
    }
    if (el !== elAtual) return;

    dados = d;
    if (mesSel && dados.mes && dados.mes.ref !== mesSel) mesSel = dados.mes.ref;
    if (!mesSel && dados.mes) mesSel = dados.mes.ref;
    render();
  }

  // ---------- desenho da ficha ----------
  function render() {
    if (!elAtual || !dados) return;
    const c = dados.cliente || {};
    const aps = dados.aparelhos || [];
    const noPlano = aps.filter(a => a.no_plano);
    if (apAtual >= noPlano.length) apAtual = 0;
    const ap = noPlano[apAtual] || null;
    const meses = mesesDoContrato(c.contrato_inicio);
    const ref = dados.mes && dados.mes.ref ? dados.mes.ref : '';
    const servicos = dados.servicos || [];

    const planCard =
      '<div class="card">' +
        linha('Plano', PLANO[c.plano] || c.plano) +
        linha('Valor', c.valor_plano !== null && c.valor_plano !== undefined ? App.dinheiro(c.valor_plano) + ' por mês' : '') +
        linha('Início', c.contrato_inicio ? dataBR(c.contrato_inicio) : 'sem data') +
        linha('Fim', c.contrato_fim ? dataBR(c.contrato_fim) : 'sem prazo') +
        linha('Vencimento', c.dia_vencimento ? 'todo dia ' + c.dia_vencimento : '') +
        linha('ART / TRT', c.art_trt || 'não informada') +
        (c.contrato_obs ? linha('Observações', c.contrato_obs) : '') +
      '</div>' +
      (!c.contrato_inicio
        ? '<div class="msg info" role="status">Este contrato está sem data de início. O calendário está contando a partir deste mês. ' +
          'Para contar do começo, preencha o início em "Editar contrato", na ficha do cliente.</div>'
        : '') +
      '<button type="button" class="bt sec2" id="pFicha">' + Icone.svg('clientes') + ' Abrir a ficha do cliente (contrato e aparelhos)</button>';

    const apsCard =
      '<div class="card">' +
        (aps.length
          ? aps.map(a =>
              '<div class="pmocApa' + (a.no_plano ? '' : ' off') + '">' +
                '<label class="cbLinha"><input type="checkbox" data-plano="' + esc(a.id) + '"' + (a.no_plano ? ' checked' : '') + '>' +
                  '<span><b>' + esc(a.codigo) + ' · ' + esc(a.tipo) + '</b>' +
                    esc([a.local, a.marca, a.modelo, a.btus ? a.btus + ' BTUs' : ''].filter(Boolean).join(' · ') || 'Sem detalhes') +
                  '</span></label>' +
                (a.no_plano
                  ? '<div class="pmocApaCheck"><label class="cfgMini">Checklist' +
                      '<select data-check="' + esc(a.id) + '">' +
                        '<option value=""' + (!a.modelo_checklist ? ' selected' : '') + '>Padrão do tipo (' + esc(a.checklist) + ')</option>' +
                        tipos.map(t => '<option value="' + esc(t.nome) + '"' +
                          (a.modelo_checklist === t.nome ? ' selected' : '') + '>' + esc(t.nome) + '</option>').join('') +
                        (a.modelo_checklist && !tipos.some(t => t.nome === a.modelo_checklist)
                          ? '<option value="' + esc(a.modelo_checklist) + '" selected>' + esc(a.modelo_checklist) + '</option>' : '') +
                      '</select></label></div>'
                  : '') +
              '</div>').join('')
          : '<p class="dica">Este cliente não tem aparelho cadastrado. Cadastre na ficha do cliente.</p>') +
      '</div>' +
      '<p class="dica">Marque os aparelhos que entram no PMOC. Cada um usa o checklist do tipo; se quiser, troque o checklist só deste aparelho.</p>';

    const abas = noPlano.length
      ? '<div class="abasAp">' + noPlano.map((a, i) =>
          '<button type="button" data-ap="' + i + '" class="' + (i === apAtual ? 'on' : '') + '">' +
          esc(a.codigo) + (a.local ? ' · ' + esc(a.local) : '') + '</button>').join('') + '</div>'
      : '';

    const calCard = ap
      ? '<div class="card pmocCalCard">' +
          '<div class="rot" style="margin-top:0">' + esc(ap.codigo) + ' · ' + esc(ap.tipo) +
            (ap.local ? ' · ' + esc(ap.local) : '') + ' · checklist ' + esc(ap.checklist) + '</div>' +
          (ap.itens && ap.itens.length
            ? calendarioHTML(ap, meses)
            : '<p class="dica">Este checklist não tem itens. Cadastre em Configurações > Checklists.</p>') +
        '</div>'
      : '<div class="card"><p class="dica">Marque pelo menos um aparelho no plano para ver o checklist e o calendário.</p></div>';

    elAtual.innerHTML =
      App.cabecalho('PMOC', c.nome || 'Cliente') +
      '<div class="sTopo"><button type="button" id="pVoltar">' + Icone.svg('setaEsq') + ' PMOC</button></div>' +
      (recado ? '<div class="msg ' + (recado.tipo === 'err' ? 'err' : 'ok') + '" role="alert">' + esc(recado.txt) + '</div>' : '') +
      planCard +
      '<div class="rot">Aparelhos do plano</div>' + apsCard +
      '<div class="rot">Checklist e calendário de 12 meses</div>' + abas + calCard +
      '<div class="etapaBt">' +
        '<button type="button" class="bt pri" id="pPlano">' + Icone.svg('documento') + ' Plano PMOC (A4)</button>' +
        '<button type="button" class="bt sec2" id="pRelatorio">' + Icone.svg('documento') + ' Relatório do mês (A4)</button>' +
      '</div>' +
      '<p class="dica centro">O plano fica no local, à disposição da fiscalização. O relatório do mês junta o que foi feito no mês escolhido abaixo.</p>' +
      mesesHTML(ref) +
      servicosHTML(servicos, ref);

    recado = null;
    ligar(ref);
  }

  function calendarioHTML(ap, meses) {
    let grupo = null;
    const itens = (ap.itens || []).slice().sort((a, b) => Number(a.ordem) - Number(b.ordem));
    return '<div class="pmocCalWrap"><table class="pmocCal">' +
      '<tr><th>Atividade</th><th>Per.</th>' + meses.map(m => '<th class="m">' + esc(m.txt) + '</th>').join('') + '</tr>' +
      itens.map(it => {
        let html = '';
        if (it.grupo !== grupo) {
          grupo = it.grupo;
          html += '<tr class="grp"><td colspan="' + (meses.length + 2) + '">' + esc(grupo) + '</td></tr>';
        }
        html += '<tr>' +
          '<td>' + esc(it.item) + (it.unidade ? ' <small>(' + esc(it.unidade) + ')</small>' : '') + '</td>' +
          '<td class="per"><select class="pmocPer" data-item="' + esc(it.id) + '" aria-label="Periodicidade de ' + esc(it.item) + '">' +
            opcoesPeriodo(it) + '</select></td>' +
          meses.map(m => '<td class="m">' + (venceNoMes(it.periodicidade, m.k) ? '<span class="pmocPonto">●</span>' : '') + '</td>').join('') +
        '</tr>';
        return html;
      }).join('') +
    '</table></div>' +
    '<p class="dica">● = mês em que a atividade é feita. A conta começa no mês do início do contrato. ' +
      'Em "Per." você pode trocar a periodicidade só para este contrato (Padrão = a do checklist do tipo).</p>';
  }

  function mesesHTML(ref) {
    const lista = dados.meses || [];
    return '<div class="rot">Registros por mês</div>' +
      (lista.length
        ? '<div class="cfgTipos pmocMeses">' + lista.map(m =>
            '<button type="button" data-mes="' + esc(m.ref) + '" class="' + (m.ref === ref ? 'on' : '') + '">' +
              esc(mesTexto(m.ref)) + ' <small>(' + m.itens + ')</small></button>').join('') + '</div>'
        : '<div class="card"><p class="dica">Nenhum mês registrado ainda. Os meses aparecem quando um serviço deste cliente é concluído.</p></div>');
  }

  function servicosHTML(servicos, ref) {
    if (!servicos.length) {
      return '<div class="card"><p class="dica">Nenhum serviço concluído em ' + esc(mesTexto(ref)) + '.</p></div>';
    }
    return '<div class="rot">Registros de ' + esc(mesTexto(ref)) + '</div>' +
      servicos.map(s => {
        const total = (s.aparelhos || []).reduce((t, a) => t + ((a.itens || []).length), 0);
        const noks = (s.aparelhos || []).reduce((t, a) => t + (a.itens || []).filter(it => it.resposta === 'nok').length, 0);
        return '<div class="card">' +
          '<div class="linha"><div class="cresce"><b>' + esc(dataBR(s.data) || 'sem data') + ' · ' + esc(s.tecnico || 'sem técnico') + '</b>' +
            '<span>' + esc(s.descricao || 'serviço') + ' · ' + total + ' item' + (total === 1 ? '' : 's') +
              (noks ? ' · ' + noks + ' com problema' : (total ? ' · tudo em ordem' : '')) + '</span></div>' +
            '<button type="button" class="miniBt" data-servico="' + esc(s.id) + '">Abrir serviço</button></div>' +
          ((s.aparelhos || []).length
            ? (s.aparelhos || []).map(a =>
                '<div class="pmocResAp">' +
                  '<b>' + esc(a.codigo) + ' · ' + esc(a.tipo) + (a.no_plano ? '' : ' · fora do plano') + '</b>' +
                  ((a.itens || []).length
                    ? (a.itens || []).map(it =>
                        '<div class="pmocResIt"><span>' + esc(it.item) + '</span>' +
                          '<b class="' + classeResultado(it) + '">' + esc(resultadoTexto(it)) + '</b></div>').join('')
                    : '<p class="dica">Nenhum item respondido neste aparelho.</p>') +
                '</div>').join('')
            : '<p class="dica">Serviço sem aparelho.</p>') +
        '</div>';
      }).join('');
  }

  // ---------- ações ----------
  function ligar(ref) {
    const on = (seletor, ev, fn) => {
      const x = elAtual.querySelector(seletor);
      if (x) x.addEventListener(ev, fn);
    };

    on('#pVoltar', 'click', () => App.ir('pmoc'));
    on('#pFicha', 'click', () => App.ir('clientes', { clienteId: dados.cliente.id }));

    // Plano (marcar/desmarcar aparelhos) — salva na hora e recarrega o PMOC.
    elAtual.querySelectorAll('[data-plano]').forEach(x => x.addEventListener('change', async () => {
      const ids = Array.from(elAtual.querySelectorAll('[data-plano]'))
        .filter(c => c.checked).map(c => c.value);
      try {
        await BD.contratoSalvar({ id: dados.cliente.id, aparelhos_plano: ids });
        recado = { txt: 'Aparelhos do plano salvos.', tipo: 'ok' };
        await recarregar();
      } catch (e) {
        recado = { txt: e.message || 'Não deu para salvar os aparelhos do plano.', tipo: 'err' };
        render();
      }
    }));

    // Checklist de um aparelho (vazio = padrão do tipo).
    elAtual.querySelectorAll('[data-check]').forEach(x => x.addEventListener('change', async () => {
      try {
        await BD.aparelhoChecklist(x.dataset.check, x.value || null);
        recado = { txt: x.value ? 'Checklist do aparelho trocado para ' + x.value + '.' : 'O aparelho voltou ao checklist do tipo.', tipo: 'ok' };
        await recarregar();
      } catch (e) {
        recado = { txt: e.message || 'Não deu para trocar o checklist do aparelho.', tipo: 'err' };
        render();
      }
    }));

    // Periodicidade de um item só neste contrato.
    elAtual.querySelectorAll('.pmocPer').forEach(x => x.addEventListener('change', async () => {
      try {
        await BD.planoItemPeriodo(dados.cliente.id, x.dataset.item, x.value || null);
        recado = { txt: 'Periodicidade do item salva para este contrato.', tipo: 'ok' };
        await recarregar();
      } catch (e) {
        recado = { txt: e.message || 'Não deu para salvar a periodicidade do item.', tipo: 'err' };
        render();
      }
    }));

    elAtual.querySelectorAll('[data-ap]').forEach(b => b.addEventListener('click', () => {
      apAtual = Number(b.dataset.ap) || 0;
      render();
    }));

    elAtual.querySelectorAll('[data-mes]').forEach(b => b.addEventListener('click', async () => {
      mesSel = b.dataset.mes;
      await recarregar();
    }));

    elAtual.querySelectorAll('[data-servico]').forEach(b => b.addEventListener('click', () => {
      App.ir('servico', { id: b.dataset.servico });
    }));

    on('#pPlano', 'click', async () => {
      const b = elAtual.querySelector('#pPlano');
      b.disabled = true;
      try { await Docs.verPlanoPmoc(dados.cliente.id); }
      catch (e) { recado = { txt: e.message || 'Não deu para montar o Plano PMOC.', tipo: 'err' }; render(); }
      finally { if (document.contains(b)) b.disabled = false; }
    });

    on('#pRelatorio', 'click', async () => {
      const b = elAtual.querySelector('#pRelatorio');
      b.disabled = true;
      try { await Docs.verRelatorioPmoc(dados.cliente.id, ref || mesSel); }
      catch (e) { recado = { txt: e.message || 'Não deu para montar o relatório do mês.', tipo: 'err' }; render(); }
      finally { if (document.contains(b)) b.disabled = false; }
    });
  }

  async function abrir(el, ctx, args) {
    elAtual = el;
    const id = args && args.clienteId;
    if (!id) { lista(el); return; }
    // Cliente diferente (ou primeira abertura): começa no mês de hoje e no primeiro aparelho.
    if (!dados || !dados.cliente || dados.cliente.id !== id) {
      dados = null;
      apAtual = 0;
      mesSel = '';
    }
    await detalhe(el, id);
  }

  function fechar() {
    elAtual = null;
    dados = null;
    recado = null;
  }

  App.registrar({
    id: 'pmoc',
    titulo: 'PMOC',
    pode: u => u.papel === 'escritorio',
    abrir: abrir,
    fechar: fechar
  });
})();
