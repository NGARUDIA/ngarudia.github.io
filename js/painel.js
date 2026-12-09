/* =====================================================================================
   painel.js — Painel do mês do escritório: um resumo para bater o olho.
     • dinheiro do mês: entrou, saiu, saldo, a receber (com atrasados) e a pagar;
     • serviços: quantos em cada etapa e os PARADOS (pedido/orçamento sem mexer há 3 dias,
       agendado ou em campo com a data já passada, concluído esperando pagamento há 7 dias);
     • "A avisar": quantos clientes estão com manutenção vencendo (abre a lista do WhatsApp);
     • estoque acabando (material com estoque no mínimo ou abaixo).
   Só lê: tudo vem das mesmas leituras do Quadro, do Financeiro e da tabela de preços.
   ===================================================================================== */
const Painel = (() => {
  const esc = App.esc;
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const ETAPAS = [
    { id: 'pedido', nome: 'Pedido' }, { id: 'orcamento', nome: 'Orçamento' }, { id: 'agendado', nome: 'Agendado' },
    { id: 'em_campo', nome: 'Em campo' }, { id: 'concluido', nome: 'Concluído' }
  ];
  let elAtual = null;
  let mes = '';

  function hojeISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function diasDesde(iso) {
    if (!iso) return 0;
    return Math.floor((Date.now() - new Date(iso).getTime()) / 86400000);
  }
  function soma(lista) { return (lista || []).reduce((t, x) => t + (Number(x.valor) || 0), 0); }
  function valorItens(itens) {
    return (itens || []).reduce((t, i) => t + (Number(i.valor) || 0) * (Number(i.quantidade || i.qtd || 1) || 1), 0);
  }
  function mesTexto(m) { return MESES[Number(m.slice(5, 7)) - 1] + ' de ' + m.slice(0, 4); }
  function mudaMes(m, n) {
    const d = new Date(Number(m.slice(0, 4)), Number(m.slice(5, 7)) - 1 + n, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  }

  // Por que o serviço está parado (ou '' se não está).
  function parado(s, hoje) {
    if ((s.etapa === 'pedido' || s.etapa === 'orcamento') && diasDesde(s.atualizado_em || s.criado_em) >= 3) {
      return (s.etapa === 'pedido' ? 'Pedido' : 'Orçamento') + ' sem resposta há ' + diasDesde(s.atualizado_em || s.criado_em) + ' dias';
    }
    if ((s.etapa === 'agendado' || s.etapa === 'em_campo') && s.data && s.data < hoje) {
      return (s.etapa === 'agendado' ? 'Agendado' : 'Em campo') + ' para ' + App.dataBR(s.data) + ' e não concluído';
    }
    if (s.etapa === 'concluido' && diasDesde(s.atualizado_em || s.criado_em) >= 7) {
      return 'Concluído há ' + diasDesde(s.atualizado_em || s.criado_em) + ' dias e ainda não pago';
    }
    return '';
  }

  function desenhar(d) {
    const hoje = hojeISO();
    const pagos = (d.dinheiro.doMes || []).filter(x => x.pago);
    const entrou = soma(pagos.filter(x => x.tipo === 'entrada'));
    const saiu = soma(pagos.filter(x => x.tipo !== 'entrada'));
    const abertos = d.dinheiro.abertos || [];
    const aReceber = soma(abertos.filter(x => x.tipo === 'entrada'));
    const aPagar = soma(abertos.filter(x => x.tipo !== 'entrada'));
    const atrasados = abertos.filter(x => x.tipo === 'entrada' && App.diasAte(x.dia) < 0);
    const servs = d.quadro.servicos || [];
    const concluidos = servs.filter(s => s.etapa === 'concluido');
    const aCobrar = concluidos.reduce((t, s) => t + valorItens(s.itens), 0);
    const cli = id => ((d.quadro.clientes || []).find(c => c.id === id) || {}).nome || 'Cliente';
    const parados = servs.map(s => ({ s: s, por: parado(s, hoje) })).filter(x => x.por);
    const grupos = d.avisar ? Lembretes.calcular(d.avisar) : null;
    const nAvisar = grupos ? grupos.filter(g => !g.aviso).length : null;
    const acabando = (d.precos || []).filter(p => p.tipo === 'material' && p.estoque !== null && p.estoque !== undefined &&
      p.estoque_minimo !== null && p.estoque_minimo !== undefined && Number(p.estoque) <= Number(p.estoque_minimo));
    const pct = entrou + saiu > 0 ? Math.round((entrou / (entrou + saiu)) * 100) : 50;

    elAtual.innerHTML = App.cabecalho('Painel do mês', 'Escritório') +
      '<div class="card finTopo">' +
        '<div class="finMes"><button type="button" id="pAnt" aria-label="Mês anterior">‹</button>' +
          '<b>' + esc(mesTexto(mes)) + '</b>' +
          '<button type="button" id="pProx" aria-label="Próximo mês">›</button></div>' +
        '<div class="finSaldo ' + (entrou - saiu < 0 ? 'neg' : 'pos') + '"><span>Saldo do mês</span><b>' + esc(App.dinheiro(entrou - saiu)) + '</b></div>' +
        '<div class="finKpis">' +
          '<div class="finKpi ent"><span>' + Icone.svg('entrada') + ' Entrou</span><b>' + esc(App.dinheiro(entrou)) + '</b></div>' +
          '<div class="finKpi sai"><span>' + Icone.svg('saida') + ' Saiu</span><b>' + esc(App.dinheiro(saiu)) + '</b></div>' +
        '</div>' +
        '<div class="finBarra" aria-hidden="true"><i style="width:' + pct + '%"></i></div>' +
        '<div class="finAberto">' +
          '<span>A receber <b>' + esc(App.dinheiro(aReceber)) + '</b></span>' +
          '<span>A pagar <b>' + esc(App.dinheiro(aPagar)) + '</b></span>' +
          (atrasados.length ? '<span class="selo ruim">' + atrasados.length + ' atrasado' + (atrasados.length > 1 ? 's' : '') + '</span>' : '') +
        '</div>' +
      '</div>' +

      '<div class="painelGrade">' +
        '<button type="button" class="kpi painelKpi" id="pAvisar"><span>A avisar (WhatsApp)</span><b>' +
          (nAvisar === null ? '—' : nAvisar) + '</b><small>' + (nAvisar === null ? 'precisa do sql/22' : 'manutenção vencendo') + '</small></button>' +
        '<div class="kpi painelKpi"><span>Concluídos a cobrar</span><b>' + concluidos.length + '</b><small>' + esc(App.dinheiro(aCobrar)) + '</small></div>' +
        '<div class="kpi painelKpi' + (parados.length ? ' alerta' : '') + '"><span>Serviços parados</span><b>' + parados.length + '</b><small>veja a lista abaixo</small></div>' +
        '<button type="button" class="kpi painelKpi' + (acabando.length ? ' alerta' : '') + '" id="pEstoque"><span>Estoque acabando</span><b>' + acabando.length + '</b><small>' +
          (acabando.length ? esc(acabando.slice(0, 2).map(p => p.servico).join(', ')) : 'tudo certo') + '</small></button>' +
      '</div>' +

      '<div class="card bloco"><div class="blocoTit">' + Icone.svg('quadro') + 'Serviços abertos por etapa</div><div class="blocoCorpo">' +
        '<div class="painelEtapas">' + ETAPAS.map(e => '<div><b>' + servs.filter(s => s.etapa === e.id).length + '</b><span>' + esc(e.nome) + '</span></div>').join('') + '</div>' +
      '</div></div>' +

      '<div class="card bloco"><div class="blocoTit">' + Icone.svg('hoje') + 'Parados</div><div class="blocoCorpo">' +
        (parados.length
          ? parados.map(x => '<button type="button" class="linha toque" data-servico="' + esc(x.s.id) + '">' +
              '<div class="cresce"><b>' + esc(cli(x.s.cliente_id)) + '</b><span>' + esc(x.por) + (x.s.descricao ? ' · ' + esc(x.s.descricao) : '') + '</span></div>' +
              '<span class="seta" aria-hidden="true">›</span></button>').join('')
          : '<p class="dica" style="margin:0">Nenhum serviço parado. 👍</p>') +
      '</div></div>' +

      (acabando.length
        ? '<div class="card bloco"><div class="blocoTit">' + Icone.svg('etiqueta') + 'Estoque acabando</div><div class="blocoCorpo">' +
            acabando.map(p => '<div class="linha"><div class="cresce"><b>' + esc(p.servico) + '</b><span>Tem ' +
              esc(String(Number(p.estoque)).replace('.', ',')) + ' ' + esc(p.unidade || 'un') + ' · mínimo ' +
              esc(String(Number(p.estoque_minimo)).replace('.', ',')) + '</span></div><span class="selo ruim">Comprar</span></div>').join('') +
          '</div></div>'
        : '');

    elAtual.querySelector('#pAnt').addEventListener('click', () => { mes = mudaMes(mes, -1); abrir(elAtual); });
    elAtual.querySelector('#pProx').addEventListener('click', () => { mes = mudaMes(mes, 1); abrir(elAtual); });
    elAtual.querySelector('#pAvisar').addEventListener('click', () => App.ir('lembretes'));
    elAtual.querySelector('#pEstoque').addEventListener('click', () => App.ir('config', { aba: 'estoque' }));
    elAtual.querySelectorAll('[data-servico]').forEach(b => b.addEventListener('click', () =>
      App.ir('quadro', { servicoId: b.dataset.servico })));
  }

  async function abrir(el) {
    elAtual = el;
    if (!mes) mes = hojeISO().slice(0, 7);
    el.innerHTML = App.cabecalho('Painel do mês', 'Buscando…') + '<div class="card vazio"><p>Montando o painel…</p></div>';
    try {
      const [dinheiro, quadro, precos, avisar] = await Promise.all([
        BD.dinheiroMes(mes), BD.quadroDados(), BD.precos().catch(() => []),
        Lembretes.carregar().catch(() => null)   // sem o sql/22, o painel funciona sem esta parte
      ]);
      if (elAtual !== el) return;
      desenhar({ dinheiro: dinheiro, quadro: quadro, precos: precos, avisar: avisar });
    } catch (e) {
      el.innerHTML = App.cabecalho('Painel do mês', 'Escritório') + '<div class="msg err">' + esc(e.message || 'Não deu para montar o painel.') + '</div>';
    }
  }

  App.registrar({
    id: 'painel',
    titulo: 'Painel do mês',
    menu: 'quadro',
    pode: u => u.papel === 'escritorio',
    abrir: abrir,
    fechar: () => { elAtual = null; }
  });
  return {};
})();
