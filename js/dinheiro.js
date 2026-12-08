/* =====================================================================================
   dinheiro.js — a tela Financeiro do escritório (tarefa 13).
   Simples para a Thais:
     • topo: mês atual com ‹ ›, Entradas, Saídas e Saldo (o olhinho esconde os valores);
     • botões grandes Entrada e Saída;
     • lista do mês: a receber e a pagar em cima (com atraso destacado), pagos embaixo;
     • tocar no lançamento abre a janela para editar, marcar pago, cobrar no PIX, gerar
       recibo ou excluir (com confirmação dentro do app);
     • relatório do contador (mês ou ano), documento A4 e planilha CSV.
   A conta fixa e a entrada do serviço Pago são criadas pelas funções do banco
   (sql/14-financeiro.sql), para não duplicar com clique duplo.
   ===================================================================================== */
const Dinheiro = (() => {
  const esc = App.esc;
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
    'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  // Lista curta de categorias. A pessoa pode digitar outra; as já usadas entram na lista.
  const CATEGORIAS = ['Serviço', 'Contrato', 'Venda de peças', 'Material e peças', 'Combustível',
    'Ferramentas', 'Salários e diárias', 'Aluguel e contas', 'Impostos e taxas',
    'Retirada dos sócios', 'Outros'];
  const FORMAS = ['PIX', 'Dinheiro', 'Cartão', 'Boleto', 'Transferência'];

  let elAtual = null;
  let mes = null;             // "2026-12"
  let dados = null;           // { mes, doMes, abertos }
  let verValores = false;     // começa escondido, como no sistema antigo
  let avisoTxt = '';
  let avisoTipo = 'ok';
  let pedido = 0;             // evita que um mês antigo apague a tela do mês novo

  // ---------- datas ----------
  function hojeISO() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') +
      '-' + String(d.getDate()).padStart(2, '0');
  }

  function mesAtual() { return hojeISO().slice(0, 7); }

  function ultimoDia(m) {
    const p = /^(\d{4})-(\d{2})$/.exec(String(m || ''));
    if (!p) return 31;
    return new Date(Date.UTC(Number(p[1]), Number(p[2]), 0)).getUTCDate();
  }

  function nomeMes(m) {
    const p = /^(\d{4})-(\d{2})$/.exec(String(m || ''));
    if (!p) return m;
    return MESES[Number(p[2]) - 1] + ' de ' + p[1];
  }

  function capitaliza(s) { return s ? s.charAt(0).toUpperCase() + s.slice(1) : s; }

  function mudarMes(delta) {
    const p = /^(\d{4})-(\d{2})$/.exec(String(mes || ''));
    if (!p) return;
    let ano = Number(p[1]), n = Number(p[2]) + delta;
    if (n < 1) { n = 12; ano--; }
    if (n > 12) { n = 1; ano++; }
    mes = ano + '-' + String(n).padStart(2, '0');
    avisoTxt = '';
    carregar();
  }

  // ---------- números ----------
  function numeroTexto(v) {
    const n = Number(v);
    return isFinite(n) && n ? String(n).replace('.', ',') : '';
  }

  function valorHTML(v) {
    return verValores ? App.dinheiro(v) : 'R$ ••••';
  }

  function soma(lista) {
    return (lista || []).reduce((t, x) => t + (Number(x.valor) || 0), 0);
  }

  function redondo(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  function ehEntrada(d) { return d.tipo === 'entrada'; }

  function atrasado(d) { return !d.pago && App.diasAte(d.dia) < 0; }

  function situacaoDe(d) {
    if (d.pago) return ehEntrada(d) ? 'Recebido' : 'Pago';
    return ehEntrada(d) ? 'A receber' : 'A pagar';
  }

  // ---------- aviso da tela ----------
  function avisoHTML() {
    return '<div id="finMsg" class="msg ' + (avisoTxt ? (avisoTipo === 'err' ? 'err' : 'ok') : 'hide') +
      '" role="alert">' + esc(avisoTxt) + '</div>';
  }

  function avisar(txt, tipo) {
    avisoTxt = txt || '';
    avisoTipo = tipo || 'ok';
    const m = elAtual && elAtual.querySelector('#finMsg');
    if (!m) return;
    m.textContent = avisoTxt;
    m.className = 'msg ' + (avisoTxt ? avisoTipo : 'hide');
  }

  // ---------- dados ----------
  async function carregar() {
    if (!elAtual) return;
    const meu = ++pedido;
    elAtual.innerHTML = App.cabecalho('Financeiro', 'Escritório') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('dinheiro') + '</div>' +
      '<p>Buscando o financeiro…</p></div>';
    try {
      const novo = await BD.dinheiroMes(mes);
      if (meu !== pedido) return;
      dados = novo;
      desenhar();
    } catch (e) {
      if (meu !== pedido) return;
      const m = String(e.message || e);
      const faltaSql = /does not exist|relation|schema cache|coluna|column/i.test(m);
      erroTela(faltaSql
        ? 'A tela Financeiro precisa que o sql/14-financeiro.sql já tenha rodado no Supabase. (' + m + ')'
        : (m || 'Não deu para buscar o financeiro.'));
    }
  }

  function erroTela(txt) {
    elAtual.innerHTML = App.cabecalho('Financeiro', 'Escritório') +
      '<div class="card"><div class="msg err" role="alert">' + esc(txt) + '</div></div>' +
      '<button type="button" class="bt sec2" id="finTentar">Tentar de novo</button>';
    elAtual.querySelector('#finTentar').addEventListener('click', carregar);
  }

  // ---------- peças da tela ----------
  // Rodada 22 (visual): o saldo em destaque, entradas e saídas embaixo com uma barra que
  // mostra a proporção entre as duas, e o que ainda está em aberto (a receber / a pagar).
  function kpisHTML() {
    const pagosMes = (dados.doMes || []).filter(d => d.pago);
    const entradas = soma(pagosMes.filter(ehEntrada));
    const saidas = soma(pagosMes.filter(d => !ehEntrada(d)));
    const saldo = entradas - saidas;
    const abertos = dados.abertos || [];
    const aReceber = soma(abertos.filter(ehEntrada));
    const aPagar = soma(abertos.filter(d => !ehEntrada(d)));
    const atrasados = abertos.filter(atrasado).length;
    const pct = entradas + saidas > 0 ? Math.round((entradas / (entradas + saidas)) * 100) : 50;
    return '<div class="finSaldo ' + (saldo < 0 ? 'neg' : 'pos') + '">' +
        '<span>Saldo do mês</span><b>' + esc(valorHTML(saldo)) + '</b>' +
      '</div>' +
      '<div class="finKpis">' +
        '<div class="finKpi ent"><span>' + Icone.svg('entrada') + ' Entradas</span><b>' + esc(valorHTML(entradas)) + '</b></div>' +
        '<div class="finKpi sai"><span>' + Icone.svg('saida') + ' Saídas</span><b>' + esc(valorHTML(saidas)) + '</b></div>' +
      '</div>' +
      '<div class="finBarra" aria-hidden="true"><i style="width:' + pct + '%"></i></div>' +
      '<div class="finAberto">' +
        '<span>A receber <b>' + esc(valorHTML(aReceber)) + '</b></span>' +
        '<span>A pagar <b>' + esc(valorHTML(aPagar)) + '</b></span>' +
        (atrasados ? '<span class="selo ruim">' + atrasados + ' atrasado' + (atrasados > 1 ? 's' : '') + '</span>' : '') +
      '</div>';
  }

  function linhaHTML(d) {
    const ent = ehEntrada(d);
    const atras = atrasado(d);
    const partes = [d.categoria || 'Sem categoria', d.forma_pagamento || '', App.dataBR(d.dia)]
      .filter(Boolean);
    if (d.conta_fixa) partes.push('Conta fixa');
    return '<button type="button" class="finItem' + (atras ? ' atrasado' : '') + '" data-id="' + esc(d.id) + '">' +
      '<span class="finIco ' + (ent ? 'ent' : 'sai') + '" aria-hidden="true">' +
        Icone.svg(ent ? 'entrada' : 'saida') + '</span>' +
      '<span class="cresce"><b>' + esc(d.descricao) + '</b>' +
        '<span>' + esc(partes.join(' · ')) + '</span></span>' +
      '<span class="finValor ' + (ent ? 'ent' : 'sai') + '">' + (ent ? '+' : '−') + ' ' +
        esc(valorHTML(d.valor)) + '</span>' +
      (atras ? '<span class="selo ruim">Atrasado</span>' : '') +
      (!d.pago ? '<span class="selo ' + (ent ? 'info' : 'atencao') + '">' +
        (ent ? 'A receber' : 'A pagar') + '</span>' : '') +
    '</button>';
  }

  function secaoHTML(titulo, lista, ico, tom) {
    const total = soma(lista);
    return '<div class="card bloco finBloco ' + (tom || '') + '">' +
        '<div class="blocoTit">' + Icone.svg(ico || 'dinheiro') + esc(titulo) +
          '<em>' + lista.length + (lista.length ? ' · ' + esc(valorHTML(total)) : '') + '</em></div>' +
        '<div class="finLista">' +
          (lista.length ? lista.map(linhaHTML).join('') : '<p class="finVazio">Nada aqui.</p>') +
        '</div>' +
      '</div>';
  }

  function desenhar() {
    if (!elAtual) return;
    const doMes = dados.doMes || [];
    const abertos = dados.abertos || [];
    const aReceber = abertos.filter(d => ehEntrada(d)).sort((a, b) => String(a.dia).localeCompare(String(b.dia)));
    const aPagar = abertos.filter(d => !ehEntrada(d)).sort((a, b) => String(a.dia).localeCompare(String(b.dia)));
    const pagos = doMes.filter(d => d.pago)
      .sort((a, b) => String(b.dia).localeCompare(String(a.dia)) || (Number(b.id) - Number(a.id)));

    elAtual.innerHTML = App.cabecalho('Financeiro', 'Escritório') +
      '<div class="card finTopo">' +
        '<div class="finMes">' +
          '<button type="button" data-mes="-1" aria-label="Mês anterior">' + Icone.svg('setaEsq') + '</button>' +
          '<b>' + esc(capitaliza(nomeMes(mes))) + '</b>' +
          '<button type="button" data-mes="1" aria-label="Mês seguinte">' + Icone.svg('seta') + '</button>' +
        '</div>' +
        '<div class="finOlhoLinha">' +
          '<span>Valores do mês</span>' +
          '<button type="button" class="finOlho" id="finOlho">' +
            Icone.svg(verValores ? 'olhoFechado' : 'olho') + ' ' +
            (verValores ? 'Esconder' : 'Mostrar') + '</button>' +
        '</div>' +
        kpisHTML() +
      '</div>' +
      '<div class="finAcoes">' +
        '<button type="button" class="bt finEnt" id="finEntrada">' + Icone.svg('entrada') + ' Entrada</button>' +
        '<button type="button" class="bt finSai" id="finSaida">' + Icone.svg('saida') + ' Saída</button>' +
      '</div>' +
      avisoHTML() +
      secaoHTML('A receber', aReceber, 'entrada', 'ent') +
      secaoHTML('A pagar', aPagar, 'saida', 'sai') +
      secaoHTML('Pagos em ' + nomeMes(mes), pagos, 'ok', 'pago') +
      '<button type="button" class="bt sec2" id="finContador">' +
        Icone.svg('documento') + ' Relatório do contador</button>' +
      '<p class="dica centro">Toque em um lançamento para editar, marcar como pago, ' +
        'cobrar no PIX, gerar o recibo ou excluir.</p>' +
      '<p class="dica centro">O olhinho esconde os valores da tela. Ele começa escondido ' +
        'toda vez que você entra.</p>';

    elAtual.querySelectorAll('[data-mes]').forEach(b =>
      b.addEventListener('click', () => mudarMes(Number(b.dataset.mes) || 0)));
    elAtual.querySelector('#finOlho').addEventListener('click', () => {
      verValores = !verValores;
      desenhar();
    });
    elAtual.querySelector('#finEntrada').addEventListener('click', () => abrirForm(null, 'entrada'));
    elAtual.querySelector('#finSaida').addEventListener('click', () => abrirForm(null, 'saida'));
    elAtual.querySelector('#finContador').addEventListener('click', abrirContador);
    elAtual.querySelectorAll('.finItem').forEach(b => b.addEventListener('click', () => {
      const d = [].concat(dados.doMes || [], dados.abertos || []).find(x => String(x.id) === b.dataset.id);
      if (d) abrirForm(d);
    }));
  }

  // ---------- janela de confirmação (sem confirm() do navegador) ----------
  function confirmar(titulo, texto, rotulo, aoConfirmar) {
    const j = App.janela(
      '<h2>' + esc(titulo) + '</h2>' +
      '<p>' + esc(texto) + '</p>' +
      '<div class="msg hide" id="cMsg" role="alert"></div>' +
      '<div class="etapaBt">' +
        '<button type="button" class="bt sec2" id="cNao">Cancelar</button>' +
        '<button type="button" class="bt pri" id="cSim">' + esc(rotulo) + '</button>' +
      '</div>'
    );
    const msg = j.el.querySelector('#cMsg');
    j.el.querySelector('#cNao').addEventListener('click', j.fechar);
    j.el.querySelector('#cSim').addEventListener('click', async () => {
      const b = j.el.querySelector('#cSim');
      b.disabled = true;
      try {
        await aoConfirmar();
        j.fechar();
      } catch (e) {
        b.disabled = false;
        msg.textContent = e.message || 'Não deu para fazer isso.';
        msg.className = 'msg err';
      }
    });
  }

  // ---------- lista de categorias ----------
  function categorias() {
    const vistos = {};
    const lista = [];
    CATEGORIAS.forEach(c => { vistos[c] = true; lista.push(c); });
    [].concat((dados && dados.doMes) || [], (dados && dados.abertos) || []).forEach(d => {
      const c = String(d.categoria || '').trim();
      if (c && !vistos[c]) { vistos[c] = true; lista.push(c); }
    });
    return lista;
  }

  // ---------- formulário de Entrada / Saída ----------
  function abrirForm(original, tipo) {
    const novo = !(original && original.id);
    const d = original ? Object.assign({}, original) : {
      tipo: tipo || 'entrada',
      dia: hojeISO(),
      pago: true,
      conta_fixa: false,
      categoria: '',
      forma_pagamento: ''
    };
    let tipoAtual = d.tipo === 'saida' ? 'saida' : 'entrada';

    const j = App.janela(
      '<h2>' + (novo ? 'Novo lançamento' : 'Editar lançamento') + '</h2>' +
      '<div class="finSeg" id="fTipo">' +
        '<button type="button" data-tipo="entrada" class="' + (tipoAtual === 'entrada' ? 'on ent' : '') + '">' +
          Icone.svg('entrada') + ' Entrada</button>' +
        '<button type="button" data-tipo="saida" class="' + (tipoAtual === 'saida' ? 'on sai' : '') + '">' +
          Icone.svg('saida') + ' Saída</button>' +
      '</div>' +
      '<label for="fDia">Data</label>' +
      '<input id="fDia" type="date" value="' + esc(String(d.dia || hojeISO()).slice(0, 10)) + '">' +
      '<label for="fDesc">Descrição</label>' +
      '<input id="fDesc" maxlength="300" placeholder="Ex.: Higienização do split da recepção" value="' +
        esc(d.descricao || '') + '">' +
      '<label for="fCat">Categoria</label>' +
      '<input id="fCat" list="fCats" maxlength="60" placeholder="Escolha ou escreva" value="' +
        esc(d.categoria || '') + '">' +
      '<datalist id="fCats">' + categorias().map(c => '<option value="' + esc(c) + '">').join('') + '</datalist>' +
      '<div class="grid2">' +
        '<div><label for="fValor">Valor</label>' +
          '<input id="fValor" inputmode="decimal" placeholder="0,00" value="' + esc(numeroTexto(d.valor)) + '"></div>' +
        '<div><label for="fForma">Forma de pagamento</label>' +
          '<select id="fForma"><option value="">— não informada —</option>' +
            FORMAS.map(f => '<option value="' + esc(f) + '"' + (d.forma_pagamento === f ? ' selected' : '') + '>' +
              esc(f) + '</option>').join('') +
          '</select></div>' +
      '</div>' +
      '<label class="cfgAtivo"><input type="checkbox" id="fPago"' +
        ((novo ? true : d.pago) ? ' checked' : '') + '> <span id="fPagoTxt">Já foi recebido</span></label>' +
      '<label class="cfgAtivo"><input type="checkbox" id="fFixa"' + (d.conta_fixa ? ' checked' : '') +
        '> Conta fixa (repete todo mês)</label>' +
      '<p class="dica" id="fDicaFixa">Conta fixa: quando este lançamento é pago, o do mês seguinte ' +
        'é criado sozinho, em aberto.</p>' +
      '<div class="msg hide" id="fMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="fSalvar">Salvar</button>' +
      (!novo
        ? '<div class="finAcoes2">' +
            '<button type="button" class="bt sec2' + (d.pago ? ' hide' : '') + '" id="fPagar">' +
              (d.pago ? '' : (ehEntrada(d) ? Icone.svg('ok') + ' Recebi agora' : Icone.svg('ok') + ' Paguei agora')) +
            '</button>' +
            '<button type="button" class="bt sec2' + ((ehEntrada(d) && !d.pago) ? '' : ' hide') + '" id="fPix">' +
              Icone.svg('dinheiro') + ' Cobrar no PIX</button>' +
            '<button type="button" class="bt sec2' + ((ehEntrada(d) && d.pago) ? '' : ' hide') + '" id="fRecibo">' +
              Icone.svg('recibo') + ' Recibo</button>' +
          '</div>' +
          '<button type="button" class="bt sec2 finExcluir" id="fExcluir">Excluir</button>'
        : '') +
      '<button type="button" class="bt sec2" id="fFechar">Fechar</button>'
    );

    const msg = j.el.querySelector('#fMsg');
    const inpPago = j.el.querySelector('#fPago');
    const inpPix = j.el.querySelector('#fPix');
    const inpRecibo = j.el.querySelector('#fRecibo');
    const btPagar = j.el.querySelector('#fPagar');
    const descEl = j.el.querySelector('#fDesc');
    const valorEl = j.el.querySelector('#fValor');
    const formaEl = j.el.querySelector('#fForma');

    function atualizaTipo() {
      j.el.querySelectorAll('#fTipo [data-tipo]').forEach(b => {
        const on = b.dataset.tipo === tipoAtual;
        b.className = on ? ('on ' + (tipoAtual === 'entrada' ? 'ent' : 'sai')) : '';
      });
      j.el.querySelector('#fPagoTxt').textContent = tipoAtual === 'entrada' ? 'Já foi recebido' : 'Já foi pago';
      if (btPagar) {
        btPagar.classList.toggle('hide', inpPago.checked);
        btPagar.innerHTML = Icone.svg('ok') + (tipoAtual === 'entrada' ? ' Recebi agora' : ' Paguei agora');
      }
      if (inpPix) inpPix.classList.toggle('hide', !(tipoAtual === 'entrada' && !inpPago.checked));
      if (inpRecibo) inpRecibo.classList.toggle('hide', !(tipoAtual === 'entrada' && inpPago.checked));
    }

    j.el.querySelectorAll('#fTipo [data-tipo]').forEach(b => b.addEventListener('click', () => {
      tipoAtual = b.dataset.tipo;
      atualizaTipo();
    }));
    inpPago.addEventListener('change', atualizaTipo);
    atualizaTipo();

    function lerCampos() {
      const valor = App.numero(valorEl.value);
      const desc = descEl.value.trim();
      const dia = j.el.querySelector('#fDia').value || '';
      if (!dia) throw new Error('Escolha a data do lançamento.');
      if (desc.length < 2) throw new Error('Escreva a descrição do lançamento.');
      if (!isFinite(valor) || !(valor > 0)) throw new Error('O valor precisa ser maior que zero.');
      return {
        tipo: tipoAtual,
        dia: dia,
        descricao: desc,
        valor: valor,
        categoria: j.el.querySelector('#fCat').value.trim(),
        forma_pagamento: formaEl.value || null,
        conta_fixa: j.el.querySelector('#fFixa').checked,
        pago: inpPago.checked
      };
    }

    async function salvarForm(forcarPago) {
      let campos;
      try { campos = lerCampos(); } catch (e) {
        msg.textContent = e.message;
        msg.className = 'msg err';
        return;
      }
      if (forcarPago) campos.pago = true;
      const b = j.el.querySelector('#fSalvar');
      b.disabled = true;
      try {
        let id = d.id;
        let r = null;
        if (novo) {
          const criado = await BD.dinheiroSalvar(campos);
          id = criado.id;
        } else {
          await BD.dinheiroSalvar(Object.assign({ id: d.id }, campos));
        }
        // A marcação "pago" passa pela função do banco: é ela que cria a conta fixa seguinte.
        if (campos.pago && (!d.id || !d.pago || forcarPago || campos.conta_fixa)) {
          r = await BD.dinheiroPagar(id, true);
        } else if (!campos.pago && d.id && d.pago) {
          await BD.dinheiroPagar(id, false);
        }
        j.fechar();
        avisoTxt = forcarPago
          ? (campos.tipo === 'entrada' ? 'Recebimento confirmado.' : 'Pagamento confirmado.')
          : 'Lançamento salvo.';
        if (r && r.proximo) {
          avisoTxt += ' Conta fixa: o lançamento do mês seguinte foi criado em aberto.';
        }
        avisoTipo = 'ok';
        await carregar();
      } catch (e) {
        b.disabled = false;
        msg.textContent = e.message || 'Não deu para salvar o lançamento.';
        msg.className = 'msg err';
      }
    }

    j.el.querySelector('#fSalvar').addEventListener('click', () => salvarForm(false));
    j.el.querySelector('#fFechar').addEventListener('click', j.fechar);

    if (btPagar) btPagar.addEventListener('click', () => salvarForm(true));

    if (inpPix) inpPix.addEventListener('click', async () => {
      let valor;
      try { valor = App.numero(valorEl.value); } catch (e) { valor = NaN; }
      if (!isFinite(valor) || !(valor > 0)) {
        msg.textContent = 'O valor precisa ser maior que zero.';
        msg.className = 'msg err';
        return;
      }
      inpPix.disabled = true;
      try {
        let contato = null;
        if (d.servico_id) {
          try { contato = await BD.clienteDoServico(d.servico_id); } catch (e) { contato = null; }
        }
        await Pix.cobrar({
          valor: valor,
          descricao: descEl.value.trim() || d.descricao || 'o serviço',
          contato: contato
        });
      } catch (e) {
        msg.textContent = e.message || 'Não deu para gerar o PIX.';
        msg.className = 'msg err';
      } finally {
        inpPix.disabled = false;
      }
    });

    if (inpRecibo) inpRecibo.addEventListener('click', async () => {
      let campos;
      try { campos = lerCampos(); } catch (e) {
        msg.textContent = e.message;
        msg.className = 'msg err';
        return;
      }
      inpRecibo.disabled = true;
      try {
        // Lançamento ligado a um serviço: o recibo é o mesmo do serviço (Docs.recibo).
        if (d.servico_id) {
          try {
            await Docs.ver('recibo', d.servico_id, { forma: campos.forma_pagamento || '' });
            return;
          } catch (e) {
            // Serviço apagado ou sem acesso: cai no recibo do próprio lançamento.
          }
        }
        await Docs.reciboLancamento(campos);
      } catch (e) {
        msg.textContent = e.message || 'Não deu para montar o recibo.';
        msg.className = 'msg err';
      } finally {
        inpRecibo.disabled = false;
      }
    });

    const btExcluir = j.el.querySelector('#fExcluir');
    if (btExcluir) btExcluir.addEventListener('click', () => {
      confirmar('Excluir lançamento',
        'Excluir "' + (descEl.value.trim() || 'este lançamento') + '"? Não tem volta.',
        'Excluir', async () => {
          await BD.dinheiroExcluir(d.id);
          j.fechar();
          avisoTxt = 'Lançamento excluído.';
          avisoTipo = 'ok';
          await carregar();
        });
    });
  }

  // ---------- relatório do contador ----------
  function csvCampo(v) {
    return '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
  }

  function porChave(lista, chave) {
    const mapa = {};
    (lista || []).forEach(l => {
      const k = String(l[chave] || '').trim() || (chave === 'categoria' ? 'Sem categoria' : 'Não informado');
      mapa[k] = redondo((mapa[k] || 0) + (Number(l.valor) || 0));
    });
    return Object.keys(mapa).map(k => [k, mapa[k]]).sort((a, b) => b[1] - a[1]);
  }

  function montarRelatorio(periodo, linhas) {
    const anual = String(periodo).length === 4;
    const pagas = linhas.filter(l => l.pago);
    const entradas = redondo(soma(pagas.filter(ehEntrada)));
    const saidas = redondo(soma(pagas.filter(l => !ehEntrada(l))));
    const rel = {
      periodo: periodo,
      anual: anual,
      titulo: anual ? 'ano de ' + periodo : nomeMes(periodo),
      linhas: linhas.slice().sort((a, b) => String(a.dia).localeCompare(String(b.dia))),
      entradas: entradas,
      saidas: saidas,
      resultado: redondo(entradas - saidas),
      aReceber: redondo(soma(linhas.filter(l => ehEntrada(l) && !l.pago))),
      aPagar: redondo(soma(linhas.filter(l => !ehEntrada(l) && !l.pago))),
      catEnt: porChave(pagas.filter(ehEntrada), 'categoria'),
      catSai: porChave(pagas.filter(l => !ehEntrada(l)), 'categoria'),
      formas: porChave(pagas.filter(ehEntrada), 'forma_pagamento')
    };
    if (anual) {
      rel.meses = MESES.map((nome, i) => {
        const prefixo = periodo + '-' + String(i + 1).padStart(2, '0');
        const ls = pagas.filter(l => String(l.dia || '').slice(0, 7) === prefixo);
        const e = redondo(soma(ls.filter(ehEntrada)));
        const s = redondo(soma(ls.filter(l => !ehEntrada(l))));
        return { nome: capitaliza(nome), entradas: e, saidas: s, resultado: redondo(e - s) };
      });
    }
    return rel;
  }

  function baixarCSV(rel) {
    const cab = ['Data', 'Entrada ou saída', 'Descrição', 'Categoria', 'Forma de pagamento', 'Valor', 'Situação'];
    const linhas = [cab].concat((rel.linhas || []).map(l => [
      App.dataBR(l.dia),
      ehEntrada(l) ? 'Entrada' : 'Saída',
      l.descricao || '',
      l.categoria || 'Sem categoria',
      l.forma_pagamento || '',
      Number(l.valor || 0).toFixed(2).replace('.', ','),
      situacaoDe(l)
    ]));
    const texto = linhas.map(l => l.map(csvCampo).join(';')).join('\r\n');
    const blob = new Blob(['\ufeff' + texto + '\r\n'], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'contador-ng-' + rel.periodo + '.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => { try { URL.revokeObjectURL(url); } catch (e) { /* nada */ } }, 1500);
  }

  function zapNumero(tel) {
    let d = String(tel || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.length <= 11) d = '55' + d;
    return d;
  }

  function abrirContador() {
    const anos = [];
    const anoHoje = new Date().getFullYear();
    for (let a = anoHoje + 1; a >= anoHoje - 6; a--) anos.push(a);
    let tipo = 'mes';
    const mesIni = mes || mesAtual();

    const j = App.janela(
      '<h2>Relatório do contador</h2>' +
      '<p class="dica">Escolha o mês ou o ano. O documento abre para imprimir ou salvar em PDF ' +
        'e a planilha é baixada no formato CSV.</p>' +
      '<div class="finSeg" id="rcTipo">' +
        '<button type="button" data-rc="mes" class="on ent">Mês</button>' +
        '<button type="button" data-rc="ano">Ano</button>' +
      '</div>' +
      '<div id="rcMesBox">' +
        '<label for="rcMes">Mês</label>' +
        '<input id="rcMes" type="month" value="' + esc(mesIni) + '">' +
      '</div>' +
      '<div id="rcAnoBox" class="hide">' +
        '<label for="rcAno">Ano</label>' +
        '<select id="rcAno">' + anos.map(a => '<option value="' + a + '"' +
          (String(a) === String(anoHoje) ? ' selected' : '') + '>' + a + '</option>').join('') + '</select>' +
      '</div>' +
      '<div class="msg hide" id="rcMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="rcDoc">Gerar documento (A4)</button>' +
      '<button type="button" class="bt sec2" id="rcCsv">Baixar planilha (CSV)</button>' +
      '<button type="button" class="bt sec2" id="rcZap">' + Icone.svg('whatsapp') +
        ' Mandar para o contador</button>' +
      '<button type="button" class="bt sec2" id="rcFechar">Fechar</button>'
    );
    const msg = j.el.querySelector('#rcMsg');
    const mesBox = j.el.querySelector('#rcMesBox');
    const anoBox = j.el.querySelector('#rcAnoBox');

    function periodo() {
      return tipo === 'ano' ? String(j.el.querySelector('#rcAno').value) : String(j.el.querySelector('#rcMes').value);
    }

    j.el.querySelectorAll('#rcTipo [data-rc]').forEach(b => b.addEventListener('click', () => {
      tipo = b.dataset.rc;
      j.el.querySelectorAll('#rcTipo [data-rc]').forEach(x =>
        x.className = x.dataset.rc === tipo ? ('on ' + (tipo === 'mes' ? 'ent' : 'sai')) : '');
      mesBox.classList.toggle('hide', tipo !== 'mes');
      anoBox.classList.toggle('hide', tipo !== 'ano');
    }));

    async function comPeriodo(fn) {
      msg.className = 'msg hide';
      const p = periodo();
      if (!p) {
        msg.textContent = 'Escolha o mês ou o ano.';
        msg.className = 'msg err';
        return;
      }
      try {
        const linhas = await BD.dinheiroPeriodo(p);
        return await fn(montarRelatorio(p, linhas), p);
      } catch (e) {
        msg.textContent = e.message || 'Não deu para montar o relatório.';
        msg.className = 'msg err';
      }
    }

    async function comBotao(b, texto, fn) {
      const antes = b.innerHTML;
      b.disabled = true;
      b.textContent = texto;
      try { return await fn(); }
      finally { if (document.contains(b)) { b.disabled = false; b.innerHTML = antes; } }
    }

    j.el.querySelector('#rcDoc').addEventListener('click', () => comBotao(j.el.querySelector('#rcDoc'), 'Montando…',
      () => comPeriodo(async rel => { await Docs.relatorioContador(rel); })));

    j.el.querySelector('#rcCsv').addEventListener('click', () => comBotao(j.el.querySelector('#rcCsv'), 'Gerando…',
      () => comPeriodo(async rel => {
        baixarCSV(rel);
        msg.textContent = 'Planilha baixada: contador-ng-' + rel.periodo + '.csv';
        msg.className = 'msg ok';
      })));

    j.el.querySelector('#rcZap').addEventListener('click', () => comBotao(j.el.querySelector('#rcZap'), 'Abrindo…',
      () => comPeriodo(async rel => {
        const emp = await BD.empresa();
        const num = zapNumero(emp && emp.whatsapp_contador);
        if (!num) {
          msg.textContent = 'Cadastre o WhatsApp do contador em Configurações > Empresa.';
          msg.className = 'msg err';
          return;
        }
        const texto = Mensagens.texto('contador', {
          empresa: emp, titulo: rel.titulo, entradas: rel.entradas, saidas: rel.saidas, resultado: rel.resultado
        });
        const w = window.open('https://wa.me/' + num + '?text=' + encodeURIComponent(texto), '_blank');
        if (!w) {
          msg.textContent = 'O navegador bloqueou a janela do WhatsApp. Libere os pop-ups e tente de novo.';
          msg.className = 'msg err';
        }
      })));

    j.el.querySelector('#rcFechar').addEventListener('click', j.fechar);
  }

  // ---------- abrir a tela ----------
  async function abrir(el) {
    elAtual = el;
    mes = mesAtual();
    verValores = false;   // como no sistema antigo: todo dia começa escondido
    avisoTxt = '';
    avisoTipo = 'ok';
    await carregar();
  }

  function fechar() {
    elAtual = null;
    pedido++;
  }

  App.registrar({
    id: 'dinheiro',
    titulo: 'Financeiro',
    pode: u => u.papel === 'escritorio',
    abrir: abrir,
    fechar: fechar
  });

  return { mesAtual: mesAtual };
})();
