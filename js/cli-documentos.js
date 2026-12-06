/* =====================================================================================
   cli-documentos.js — a tela Documentos do cliente (tarefa 06).
   Lista os PDFs dele (relatório, orçamento e recibo) e abre o link do Google Drive.
   Fotos e assinatura do serviço não aparecem aqui: o banco já entrega ao cliente
   só estes três tipos de documento (sql/08-cliente.sql).
   ===================================================================================== */
const CliDocumentos = (() => {
  const TIPO = { relatorio: 'Relatório', orcamento: 'Orçamento', recibo: 'Recibo' };
  const PDFS = ['relatorio', 'orcamento', 'recibo'];
  const esc = App.esc;

  function servicoDe(servicos, id) {
    return (servicos || []).find(s => s.id === id) || null;
  }

  async function abrir(el, ctx) {
    el.innerHTML = App.cabecalho('Documentos', 'Área do cliente') +
      '<div class="card vazio"><div class="ico" aria-hidden="true">📄</div><p>Buscando os seus documentos…</p></div>';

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

    // A regra do banco já limita; o filtro aqui é a segunda tranca (e evita foto solta).
    const docs = (dados.documentos || []).filter(d => PDFS.indexOf(d.tipo) >= 0);

    if (!docs.length) {
      el.innerHTML = App.cabecalho('Documentos', 'Área do cliente') +
        App.vazio('📄', 'Nenhum documento ainda', 'Quando a NG concluir um serviço, o relatório em PDF aparece aqui.');
      return;
    }

    el.innerHTML = App.cabecalho('Documentos', 'Área do cliente · ' + docs.length + ' documento' + (docs.length === 1 ? '' : 's')) +
      '<div class="card lista">' + docs.map(d => {
        const s = servicoDe(dados.servicos, d.servico_id) || {};
        const data = App.dataBR(s.data || d.criado_em);
        return '<a class="listaBt" href="' + esc(d.url) + '" target="_blank" rel="noopener">' +
          '<span class="icone info" aria-hidden="true">📄</span>' +
          '<span class="cresce"><b>' + esc(d.nome) + '</b>' +
            '<span>' + esc([TIPO[d.tipo] || 'Documento', s.descricao, data].filter(Boolean).join(' · ')) + '</span></span>' +
          '<span class="seta" aria-hidden="true">⬇️</span>' +
        '</a>';
      }).join('') + '</div>' +
      '<p class="dica centro">Toque no documento para abrir o PDF no Google Drive.</p>';
  }

  App.registrar({
    id: 'cli-documentos',
    titulo: 'Documentos',
    pode: u => u.papel === 'cliente',
    abrir: abrir
  });
})();
