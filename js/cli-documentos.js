/* =====================================================================================
   cli-documentos.js — a tela Documentos do cliente (tarefas 06 e 08).
   Duas partes:
     • os documentos que o cliente pode abrir na hora: o RELATÓRIO dos serviços concluídos
       e o ORÇAMENTO dos serviços que estão em orçamento. São montados pela tela (js/docs.js),
       com o mesmo visual do escritório;
     • os links do Google Drive que já existirem em documentos (relatório/orçamento/recibo
       antigos) continuam aparecendo, como antes.
   A regra de quem vê o quê é do banco: o cliente só recebe os serviços e os PDFs dele.
   ===================================================================================== */
const CliDocumentos = (() => {
  const TIPO = { relatorio: 'Relatório', orcamento: 'Orçamento', recibo: 'Recibo' };
  const esc = App.esc;

  function dataDe(s) { return App.dataBR(s.data || s.criado_em); }

  function totalDe(s) {
    return (s.itens || []).reduce((t, i) => t + (Number(i.valor) || 0) * (Number(i.quantidade || i.qtd || 1) || 1), 0);
  }

  // Uma linha clicável que monta o documento na hora (não é link: chama o Docs.ver).
  function linhaDocumento(s, tipo) {
    const total = totalDe(s);
    return '<button type="button" class="listaBt" data-doc="' + tipo + '" data-id="' + esc(s.id) + '">' +
      '<span class="icone info" aria-hidden="true">' + Icone.svg('documento') + '</span>' +
      '<span class="cresce"><b>' + esc(s.descricao || TIPO[tipo]) + '</b>' +
        '<span>' + esc([dataDe(s), total ? App.dinheiro(total) : ''].filter(Boolean).join(' · ')) + '</span></span>' +
      '<span class="miniBt">Ver ' + (tipo === 'relatorio' ? 'relatório' : 'orçamento') + '</span>' +
    '</button>';
  }

  function bloco(titulo, lista, tipo) {
    if (!lista.length) return '';
    return '<div class="rot">' + esc(titulo) + '</div>' +
      '<div class="card lista">' + lista.map(s => linhaDocumento(s, tipo)).join('') + '</div>';
  }

  function blocoDrive(docs, servicos) {
    if (!docs.length) return '';
    return '<div class="rot">Arquivos no Drive</div><div class="card lista">' + docs.map(d => {
      const s = (servicos || []).find(x => x.id === d.servico_id) || {};
      const data = App.dataBR(s.data || s.criado_em || d.criado_em);
      return '<a class="listaBt" href="' + esc(d.url) + '" target="_blank" rel="noopener">' +
        '<span class="icone atencao" aria-hidden="true">' + Icone.svg('clipe') + '</span>' +
        '<span class="cresce"><b>' + esc(d.nome) + '</b>' +
          '<span>' + esc([TIPO[d.tipo] || 'Documento', s.descricao, data].filter(Boolean).join(' · ')) + '</span></span>' +
        '<span class="seta" aria-hidden="true">' + Icone.svg('baixar') + '</span>' +
      '</a>';
    }).join('') + '</div>';
  }

  async function abrir(el, ctx) {
    el.innerHTML = App.cabecalho('Documentos', 'Área do cliente') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('documentos') + '</div><p>Buscando os seus documentos…</p></div>';

    let dados;
    try {
      dados = await BD.clienteArea(ctx.usuario.cliente_id);
    } catch (e) {
      el.innerHTML = App.cabecalho('Documentos', 'Área do cliente') +
        '<div class="card"><div class="msg err" role="alert">' + esc(e.message || 'Não deu para buscar os documentos.') + '</div></div>' +
        '<button type="button" class="bt sec2" id="dTentar">Tentar de novo</button>';
      el.querySelector('#dTentar').addEventListener('click', () => App.ir('cli-documentos'));
      return;
    }

    const servicos = dados.servicos || [];
    const concluidos = servicos.filter(s => s.etapa === 'concluido' || s.etapa === 'pago');
    const orcamentos = servicos.filter(s => s.etapa === 'orcamento');
    const drive = (dados.documentos || []).filter(d => d.url);

    const partes = bloco('Serviços concluídos', concluidos, 'relatorio') +
      bloco('Orçamentos', orcamentos, 'orcamento') +
      blocoDrive(drive, servicos);

    if (!partes) {
      el.innerHTML = App.cabecalho('Documentos', 'Área do cliente') +
        App.vazio('documentos', 'Nenhum documento ainda',
          'Quando a NG concluir um serviço ou enviar um orçamento, ele aparece aqui.');
      return;
    }

    const quantos = concluidos.length + orcamentos.length + drive.length;
    el.innerHTML = App.cabecalho('Documentos', 'Área do cliente · ' + quantos + ' documento' + (quantos === 1 ? '' : 's')) +
      partes +
      '<div id="dMsg" class="msg hide" role="alert"></div>' +
      '<p class="dica centro">Toque em "Ver relatório" ou "Ver orçamento" para abrir a impressão. ' +
        'No celular, escolha "Salvar como PDF" para guardar.</p>';

    const msg = el.querySelector('#dMsg');
    el.querySelectorAll('[data-doc]').forEach(b => b.addEventListener('click', async () => {
      const rotulo = b.querySelector('.miniBt');
      const antes = rotulo ? rotulo.textContent : '';
      b.disabled = true;
      if (rotulo) rotulo.textContent = 'Montando…';
      msg.className = 'msg hide';
      try {
        await Docs.ver(b.dataset.doc, b.dataset.id);
      } catch (e) {
        msg.textContent = e.message || 'Não deu para montar o documento.';
        msg.className = 'msg err';
      } finally {
        b.disabled = false;
        if (rotulo) rotulo.textContent = antes;
      }
    }));
  }

  App.registrar({
    id: 'cli-documentos',
    titulo: 'Documentos',
    pode: u => u.papel === 'cliente',
    abrir: abrir
  });
})();
