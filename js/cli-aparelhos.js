/* =====================================================================================
   cli-aparelhos.js — a tela Aparelhos do cliente (tarefa 06).
   Lista só os aparelhos dele, com a situação (em dia, vence logo, atrasado) e a próxima
   manutenção. Tocar abre a ficha do aparelho, que já mostra o histórico.
   A RLS do banco é quem separa os aparelhos de cada cliente.
   ===================================================================================== */
const CliAparelhos = (() => {
  const esc = App.esc;

  async function abrir(el, ctx) {
    el.innerHTML = App.cabecalho('Aparelhos', 'Área do cliente') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('aparelhos') + '</div><p>Buscando os seus aparelhos…</p></div>';

    let lista;
    try {
      lista = await BD.aparelhosDoCliente(ctx.usuario.cliente_id);
    } catch (e) {
      el.innerHTML = App.cabecalho('Aparelhos', 'Área do cliente') +
        '<div class="card"><div class="msg err" role="alert">' + esc(e.message || 'Não deu para buscar os aparelhos.') + '</div></div>' +
        '<button type="button" class="bt sec2" id="aTentar">Tentar de novo</button>';
      el.querySelector('#aTentar').addEventListener('click', () => App.ir('cli-aparelhos'));
      return;
    }

    if (!lista.length) {
      el.innerHTML = App.cabecalho('Aparelhos', 'Área do cliente') +
        App.vazio('aparelhos', 'Nenhum aparelho ainda', 'O escritório cadastra os seus aparelhos. Depois eles aparecem aqui.');
      return;
    }

    el.innerHTML = App.cabecalho('Aparelhos', 'Área do cliente · ' + lista.length + ' aparelho' + (lista.length === 1 ? '' : 's')) +
      '<div class="card lista">' + lista.map(a =>
        '<button type="button" class="listaBt" data-codigo="' + esc(a.codigo) + '">' +
          '<span class="cresce"><b>' + esc(a.codigo) + ' · ' + esc(a.tipo) + '</b>' +
            '<span>' + esc([a.local, a.proxima ? 'próxima ' + App.dataBR(a.proxima) : 'sem data marcada'].filter(Boolean).join(' · ')) + '</span></span>' +
          App.selo(a.situacao) +
        '</button>').join('') + '</div>' +
      '<p class="dica centro">Toque em um aparelho para ver o histórico das manutenções.</p>';

    el.querySelectorAll('[data-codigo]').forEach(b => {
      b.addEventListener('click', () => App.ir('aparelho', { codigo: b.dataset.codigo }));
    });
  }

  App.registrar({
    id: 'cli-aparelhos',
    titulo: 'Aparelhos',
    pode: u => u.papel === 'cliente',
    abrir: abrir
  });
})();
