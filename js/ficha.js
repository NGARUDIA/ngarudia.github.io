/* =====================================================================================
   ficha.js — a ficha completa de um aparelho (depois do login).
   Abre pelo QR da etiqueta (#a/NG-0042, livre ou ligada) ou por um link, e mostra:
     • tipo, local, cliente, situação, última e próxima manutenção;
     • as etiquetas ligadas (pode ter mais de uma) e o botão "Ligar etiqueta" (câmera).
       Só a pessoa liga etiqueta: o sistema nunca cria uma sozinho para o aparelho;
     • o histórico de serviços do aparelho;
     • para o escritório: soltar uma etiqueta ligada no aparelho errado.
   A RLS do banco decide o que cada papel vê: o cliente só abre o que é dele.
   ===================================================================================== */
const Ficha = (() => {
  // Nome da etapa e a cor do selo (as etapas vêm do banco em minúsculas).
  const ETAPA = {
    pedido: 'Pedido', orcamento: 'Orçamento', agendado: 'Agendado',
    em_campo: 'Em campo', concluido: 'Concluído', pago: 'Pago', cancelado: 'Cancelado'
  };
  const COR = {
    pedido: 'info', orcamento: 'atencao', agendado: 'info',
    em_campo: 'atencao', concluido: 'ok', pago: 'ok', cancelado: 'cinza'
  };

  // Histórico do aparelho: cada serviço com o que foi trocado (materiais do orçamento),
  // as fotos e a assinatura (links do Drive) e o relatório da visita, quando já foi feito.
  function historico(lista, docs) {
    if (!lista || !lista.length) {
      return '<div class="card"><p class="dica">Nenhum serviço registrado para este aparelho ainda.</p></div>';
    }
    const qtd = n => String(Math.round(Number(n || 1) * 1000) / 1000).replace('.', ',');
    return '<div class="card">' + lista.map(s => {
      const mats = (s.itens || []).filter(i => i.tipo === 'material');
      const meus = (docs || []).filter(d => d.servico_id === s.id && d.url && /^https:\/\//.test(d.url));
      const feito = s.etapa === 'concluido' || s.etapa === 'pago';
      return '<div class="histServ">' +
        '<div class="linha">' +
          '<div class="cresce">' +
            '<b>' + App.esc(s.descricao || ETAPA[s.etapa] || 'Serviço') + '</b>' +
            '<span>' + (s.data ? App.dataBR(s.data) : 'sem data') + ' · ' + App.esc(ETAPA[s.etapa] || s.etapa) +
              (s.etapa === 'cancelado' && s.cancelado_motivo ? ' · ' + App.esc(s.cancelado_motivo) : '') + '</span>' +
          '</div>' +
          '<span class="selo ' + (COR[s.etapa] || 'info') + '">' + App.esc(ETAPA[s.etapa] || s.etapa) + '</span>' +
        '</div>' +
        (mats.length
          ? '<div class="histMat">Peças e materiais: ' + mats.map(i => App.esc(qtd(i.quantidade || i.qtd) + ' ' + (i.unidade || 'un') + ' ' + i.descricao)).join(', ') + '</div>'
          : '') +
        ((meus.length || feito)
          ? '<div class="histFotos">' +
              (feito ? '<a href="#" data-relatorio="' + App.esc(s.id) + '">' + Icone.svg('documento') + ' Relatório</a>' : '') +
              meus.map((d, k) => '<a href="' + App.esc(d.url) + '" target="_blank" rel="noopener">' +
                Icone.svg(d.tipo === 'foto' ? 'foto' : 'documento') + ' ' +
                App.esc(d.tipo === 'assinatura' ? 'Assinatura' : d.tipo === 'foto' ? 'Foto ' + (k + 1) : (d.nome || 'Arquivo')) + '</a>').join('') +
            '</div>'
          : '') +
      '</div>';
    }).join('') + '</div>';
  }

  function desenha(el, ctx, a, servicos, etiquetas, docs) {
    const escritorio = ctx.usuario.papel === 'escritorio';
    const tecnico = ctx.usuario.papel === 'tecnico';
    const dias = App.diasAte(a.proxima);

    el.innerHTML =
      App.cabecalho(a.tipo, a.cliente + ' · ' + a.codigo) +
      '<div class="card centro">' +
        App.selo(a.situacao) +
        (a.local ? '<p class="dica">' + App.esc(a.local) + '</p>' : '') +
        App.anel(dias, a.situacao) +
        '<div class="qrDatas">' +
          '<div><span>Última manutenção</span><b>' + (a.ultima ? App.dataBR(a.ultima) : '—') + '</b></div>' +
          '<div style="text-align:right"><span>Próxima</span><b>' + (a.proxima ? App.dataBR(a.proxima) : '—') + '</b></div>' +
        '</div>' +
      '</div>' +
      ((escritorio || tecnico)
        ? '<div class="card">' +
            '<div class="linha"><div class="cresce"><b>Etiquetas do QR</b><span>' +
              (etiquetas.length
                ? etiquetas.length + (etiquetas.length === 1 ? ' etiqueta ligada' : ' etiquetas ligadas')
                : 'nenhuma etiqueta ligada ainda') +
            '</span></div></div>' +
            (etiquetas.length
              ? '<div class="etqLista">' + etiquetas.map(e => '<span class="etqChip">' + App.esc(e.codigo) + '</span>').join('') + '</div>'
              : '<p class="dica" style="margin-bottom:0">Leia uma etiqueta em branco da cartela e ligue a este aparelho.</p>') +
          '</div>' +
          '<button type="button" class="bt sec2" id="bLigarEtiqueta">' + Icone.svg('etiqueta') + ' ' +
            (etiquetas.length ? 'Ligar mais uma etiqueta (ler QR)' : 'Ligar etiqueta (ler QR)') + '</button>' +
          (escritorio && etiquetas.length
            ? '<button type="button" class="bt sec2" id="bSoltarEtiqueta">Soltar uma etiqueta ligada errado</button>'
            : '')
        : '') +
      '<div class="rot">Histórico</div>' +
      historico(servicos, docs) +
      (escritorio
        ? '<button type="button" class="bt sec2" id="bExcluirApa">Excluir este aparelho</button>'
        : '') +
      '<button type="button" class="bt sec2" id="bVoltar">Voltar</button>' +
      '<div id="mFicha" class="msg hide" role="alert"></div>';

    const bVoltar = el.querySelector('#bVoltar');
    if (bVoltar) bVoltar.addEventListener('click', () => App.ir(App.destinoDe(ctx.usuario.papel)));

    const bExcluir = el.querySelector('#bExcluirApa');
    if (bExcluir) bExcluir.addEventListener('click', () => App.excluirComAvisos({
      titulo: 'Excluir aparelho', nome: a.tipo + ' · ' + a.codigo + ' · ' + a.cliente,
      tabela: 'aparelhos', id: a.id,
      excluir: () => BD.aparelhoExcluir(a.id),
      depois: () => App.ir('clientes', { clienteId: a.cliente_id })
    }));

    const bLigar = el.querySelector('#bLigarEtiqueta');
    if (bLigar) {
      const m = el.querySelector('#mFicha');
      const erro = txt => { m.textContent = txt; m.className = 'msg err'; };
      bLigar.addEventListener('click', () => {
        m.className = 'msg hide';
        Camera.abrir({
          aoLer: async codigo => {
            let r = null;
            try { r = await BD.qrResumo(codigo); }
            catch (e) { erro(e.message || 'Não deu para consultar a etiqueta.'); return; }
            if (!r) { erro('Etiqueta ' + codigo + ' não encontrada.'); return; }
            if (!r.livre) {
              // Já está ligada a um aparelho: abre a ficha dele, como hoje.
              App.ir('aparelho', { codigo: codigo });
              return;
            }
            Etiquetas.ligar(codigo, {
              clienteId: a.cliente_id,
              aparelhos: [a],
              // A ficha por baixo já aparece com a etiqueta nova quando a janela fechar.
              aoFim: () => App.ir('aparelho', { codigo: a.codigo })
            });
          }
        });
      });
    }

    // Escritório: solta uma etiqueta que foi ligada no aparelho errado (ela volta a ficar livre).
    const bSoltar = el.querySelector('#bSoltarEtiqueta');
    if (bSoltar) bSoltar.addEventListener('click', () => {
      App.menuFlutuante(bSoltar, etiquetas.map(e => ({ v: e.codigo, t: e.codigo, d: 'volta a ficar livre' })), '', async cod => {
        const m = el.querySelector('#mFicha');
        try {
          await App.ocupado(BD.etiquetaSoltar(cod), 'Soltando a etiqueta…');
          App.ir('aparelho', { codigo: a.codigo });
        } catch (e) {
          m.textContent = e.message || 'Não deu para soltar a etiqueta.';
          m.className = 'msg err';
        }
      });
    });
  }

  async function abrir(el, ctx, args) {
    const codigo = String((args && args.codigo) || App.codigoDoHash() || '').toUpperCase();
    el.innerHTML = App.cabecalho('Aparelho ' + codigo, 'Buscando a ficha…') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('aparelhos') + '</div><p>Buscando o aparelho…</p></div>';

    let a;
    try {
      a = await BD.aparelhoPorCodigo(codigo);
    } catch (e) {
      el.innerHTML = App.cabecalho('Aparelho ' + codigo, 'NG Ar Condicionado') +
        '<div class="card"><div class="msg err" role="alert">' + App.esc(e.message || 'Não deu para abrir o aparelho.') + '</div></div>' +
        '<button type="button" class="bt sec2" id="bVoltar">Voltar</button>';
      const b = el.querySelector('#bVoltar');
      if (b) b.addEventListener('click', () => App.ir(App.destinoDe(ctx.usuario.papel)));
      return;
    }

    if (!a) {
      // Cliente logado que abriu o QR de um aparelho que não é dele: mostra o mesmo
      // resumo público da etiqueta (nunca a ficha de outro cliente).
      if (ctx.usuario.papel === 'cliente') { Qr.abrir(codigo); return; }
      el.innerHTML = App.cabecalho('Etiqueta ' + codigo, 'NG Ar Condicionado') +
        '<div class="card centro"><h2>Aparelho não encontrado</h2>' +
        '<p class="dica">Confira se o código da etiqueta está certo. Se o aparelho é de outro cliente, ele não aparece aqui.</p></div>' +
        '<button type="button" class="bt sec2" id="bVoltar">Voltar</button>';
      const b = el.querySelector('#bVoltar');
      if (b) b.addEventListener('click', () => App.ir(App.destinoDe(ctx.usuario.papel)));
      return;
    }

    let servicos = [];
    try { servicos = await BD.servicosDoAparelho(a.id); }
    catch (e) { /* sem histórico, a ficha continua útil */ }

    // As etiquetas ligadas (pode ter mais de uma). Cliente não precisa: ele não liga etiqueta.
    let etiquetas = [];
    if (ctx.usuario.papel !== 'cliente') {
      try { etiquetas = await BD.etiquetasDoAparelho(a.id); }
      catch (e) { /* sem o sql/11-etiquetas.sql a ficha continua abrindo */ }
    }

    let docs = [];
    try { docs = await BD.documentosDosServicos(servicos.map(s => s.id)); }
    catch (e) { /* sem fotos, o histórico continua */ }

    desenha(el, ctx, a, servicos, etiquetas, docs);
    el.querySelectorAll('[data-relatorio]').forEach(x => x.addEventListener('click', async ev => {
      ev.preventDefault();
      try { await Docs.ver('relatorio', x.dataset.relatorio); }
      catch (e) { alertaFicha(el, e.message || 'Não deu para abrir o relatório.'); }
    }));
  }

  function alertaFicha(el, texto) {
    let m = el.querySelector('#fMsgHist');
    if (!m) { m = document.createElement('div'); m.id = 'fMsgHist'; m.setAttribute('role', 'alert'); el.appendChild(m); }
    m.className = 'msg err'; m.textContent = texto;
  }

  // ---------- Etiquetas ----------
  // A impressão fica em js/etiquetas.js (a mesma folha da cartela em branco).
  async function imprimirEtiquetas(clienteId, clienteNome) {
    const lista = await BD.aparelhosDoCliente(clienteId);
    if (!lista.length) throw new Error('Este cliente ainda não tem aparelho para imprimir etiqueta.');
    await Etiquetas.imprimirAparelhos(lista, clienteNome + ' · ' + lista.length + ' etiqueta(s)');
  }

  App.registrar({
    id: 'aparelho',
    titulo: 'Aparelho',
    pode: () => true,   // qualquer pessoa logada; a RLS decide qual aparelho aparece
    abrir: abrir
  });

  // A ficha do cliente (clientes.js) usa o mesmo botão de etiquetas.
  return { etiquetas: imprimirEtiquetas };
})();
