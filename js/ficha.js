/* =====================================================================================
   ficha.js — a ficha completa de um aparelho (depois do login).
   Abre pelo QR da etiqueta (#a/NG-0042) ou por um link, e mostra:
     • tipo, local, cliente, situação, última e próxima manutenção;
     • o histórico de serviços do aparelho;
     • para o escritório: o botão "Imprimir etiquetas" (A4, todos os aparelhos do cliente).
   A RLS do banco decide o que cada papel vê: o cliente só abre o que é dele.
   ===================================================================================== */
const Ficha = (() => {
  // Nome da etapa e a cor do selo (as etapas vêm do banco em minúsculas).
  const ETAPA = {
    pedido: 'Pedido', orcamento: 'Orçamento', agendado: 'Agendado',
    em_campo: 'Em campo', concluido: 'Concluído', pago: 'Pago'
  };
  const COR = {
    pedido: 'info', orcamento: 'atencao', agendado: 'info',
    em_campo: 'atencao', concluido: 'ok', pago: 'ok'
  };

  function historico(lista) {
    if (!lista || !lista.length) {
      return '<div class="card"><p class="dica">Nenhum serviço registrado para este aparelho ainda.</p></div>';
    }
    return '<div class="card">' + lista.map(s =>
      '<div class="linha">' +
        '<div class="cresce">' +
          '<b>' + App.esc(s.descricao || ETAPA[s.etapa] || 'Serviço') + '</b>' +
          '<span>' + (s.data ? App.dataBR(s.data) : 'sem data') + ' · ' + App.esc(ETAPA[s.etapa] || s.etapa) + '</span>' +
        '</div>' +
        '<span class="selo ' + (COR[s.etapa] || 'info') + '">' + App.esc(ETAPA[s.etapa] || s.etapa) + '</span>' +
      '</div>'
    ).join('') + '</div>';
  }

  function desenha(el, ctx, a, servicos) {
    const escritorio = ctx.usuario.papel === 'escritorio';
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
      '<div class="rot">Histórico</div>' +
      historico(servicos) +
      (escritorio
        ? '<button type="button" class="bt pri" id="bEtiquetas">🏷️ Imprimir etiquetas</button>' +
          '<p class="dica centro">Imprime as etiquetas de todos os aparelhos deste cliente, em A4.</p>'
        : '') +
      '<button type="button" class="bt sec2" id="bVoltar">Voltar</button>' +
      '<div id="mFicha" class="msg hide" role="alert"></div>';

    const bVoltar = el.querySelector('#bVoltar');
    if (bVoltar) bVoltar.addEventListener('click', () => App.ir(App.destinoDe(ctx.usuario.papel)));

    const bEtq = el.querySelector('#bEtiquetas');
    if (bEtq) {
      bEtq.addEventListener('click', async () => {
        const m = el.querySelector('#mFicha');
        const erro = txt => { m.textContent = txt; m.className = 'msg err'; };
        m.className = 'msg hide';
        bEtq.disabled = true;
        try {
          await imprimirEtiquetas(a.cliente_id, a.cliente);
        } catch (e) {
          erro(e.message || 'Não deu para montar as etiquetas.');
        } finally {
          bEtq.disabled = false;
        }
      });
    }
  }

  async function abrir(el, ctx, args) {
    const codigo = String((args && args.codigo) || App.codigoDoHash() || '').toUpperCase();
    el.innerHTML = App.cabecalho('Aparelho ' + codigo, 'Buscando a ficha…') +
      '<div class="card vazio"><div class="ico" aria-hidden="true">❄️</div><p>Buscando o aparelho…</p></div>';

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

    desenha(el, ctx, a, servicos);
  }

  // ---------- Etiquetas ----------
  // Gera o QR no próprio navegador (biblioteca qrcode-generator, MIT). Nada sai para a internet.
  function qrImagem(texto, tamanho) {
    try {
      if (typeof qrcode !== 'function') return '';
      const q = qrcode(0, 'M');
      q.addData(String(texto));
      q.make();
      return q.createDataURL(tamanho || 8, 4);
    } catch (e) {
      return '';
    }
  }

  function etiqueta(a, base, empresa) {
    const url = base + '#a/' + encodeURIComponent(a.codigo);
    const qr = qrImagem(url, 8);
    const tel = empresa && (empresa.whatsapp || empresa.telefone);
    return '<div class="etq">' +
      '<div class="etqTopo"><span class="ng-logo etqLogo" data-marca></span>' +
      '<span class="etqCod">' + App.esc(a.codigo) + '</span></div>' +
      (qr ? '<img class="etqQr" alt="QR do aparelho ' + App.esc(a.codigo) + '" src="' + qr + '">'
          : '<div class="etqSemQr">QR indisponível</div>') +
      '<div class="etqInfo"><b>' + App.esc(a.tipo) + '</b>' +
      (a.local ? '<span>' + App.esc(a.local) + '</span>' : '') + '</div>' +
      '<div class="etqPe">' + App.esc((empresa && empresa.nome) || 'NG Ar Condicionado') +
      (tel ? ' · ' + App.esc(tel) : '') + '</div>' +
    '</div>';
  }

  async function imprimirEtiquetas(clienteId, clienteNome) {
    const lista = await BD.aparelhosDoCliente(clienteId);
    if (!lista.length) throw new Error('Este cliente ainda não tem aparelho para imprimir etiqueta.');
    let empresa = null;
    try { empresa = await BD.empresa(); } catch (e) { /* o rodapé fica só com o nome */ }

    // O QR aponta para o endereço onde a tela está aberta (GitHub Pages). Imprima pelo site publicado.
    const base = String(location.href).split('#')[0];
    const velho = document.getElementById('etiquetas');
    if (velho) velho.remove();

    const sec = document.createElement('section');
    sec.id = 'etiquetas';
    sec.innerHTML =
      '<div class="etqBarra">' +
        '<b>' + App.esc(clienteNome) + ' · ' + lista.length + ' etiqueta(s)</b>' +
        '<span><button type="button" class="bt pri" id="etqImprimir">Imprimir</button>' +
        '<button type="button" class="bt sec2" id="etqFechar">Fechar</button></span>' +
      '</div>' +
      '<div class="etqFolha">' + lista.map(a => etiqueta(a, base, empresa)).join('') + '</div>';

    document.body.appendChild(sec);
    Marca.desenhar(sec);   // desenha o logo dentro das etiquetas
    sec.querySelector('#etqImprimir').addEventListener('click', () => window.print());
    sec.querySelector('#etqFechar').addEventListener('click', () => sec.remove());

    // Abre a janela de impressão já montada; se cancelar, a prévia fica na tela.
    setTimeout(() => { try { window.print(); } catch (e) { /* navegador bloqueou: usa o botão */ } }, 200);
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
