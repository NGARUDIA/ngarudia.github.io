/* =====================================================================================
   tecnico.js — as telas que faltavam do técnico (tarefa 21).
     • Serviços: todos os serviços da pessoa (menos cancelado), com filtro por data e busca;
     • Eu: nome, usuário, tipo, trocar a própria senha, tema, site, sobre e sair.
   A tela "Eu" também é aberta pelo menu da pessoa (toque no nome, no alto) para o
   escritório e o cliente. A RLS do banco continua decidindo o que cada um vê.
   ===================================================================================== */
const Tecnico = (() => {
  const esc = App.esc;

  const ETAPA = {
    pedido: 'Pedido', orcamento: 'Orçamento', agendado: 'Agendado',
    em_campo: 'Em campo', concluido: 'Concluído', pago: 'Pago', cancelado: 'Cancelado'
  };
  const COR = {
    pedido: 'ruim', orcamento: 'atencao', agendado: 'info',
    em_campo: 'atencao', concluido: 'ok', pago: 'ok', cancelado: 'cinza'
  };

  function seloEtapa(etapa) {
    return '<span class="selo ' + (COR[etapa] || 'info') + '">' + esc(ETAPA[etapa] || etapa) + '</span>';
  }

  // A etapa que a tela mostra: a do banco, mas já com o que está guardado na fila do celular.
  function etapaLocal(s) {
    if (typeof Fila === 'undefined') return s.etapa;
    const acoes = Fila.doServico(s.id);
    if (acoes.some(a => a.tipo === 'concluir')) return 'concluido';
    if (acoes.some(a => a.tipo === 'comecar')) return 'em_campo';
    return s.etapa;
  }

  // =====================================================================================
  // SERVIÇOS
  // =====================================================================================
  const lista = {
    el: null,
    ctx: null,
    dados: null,       // { servicos, clientes, aparelhos }
    data: '',          // campo data (vazio = todos)
    busca: '',
    erro: ''
  };

  function clienteDe(id) {
    return ((lista.dados && lista.dados.clientes) || []).find(c => c.id === id) || {};
  }

  function aparelhosDe(s) {
    return ((s.aparelhos || [])
      .map(id => ((lista.dados && lista.dados.aparelhos) || []).find(a => a.id === id))
      .filter(Boolean));
  }

  function dataDoServico(s) {
    return String(s.data || s.criado_em || '').slice(0, 10);
  }

  function filtrados() {
    const alvo = App.normaliza(lista.busca).trim();
    return ((lista.dados && lista.dados.servicos) || []).filter(s => {
      if (lista.data && dataDoServico(s) !== lista.data) return false;
      if (!alvo) return true;
      const cli = clienteDe(s.cliente_id);
      return App.normaliza([cli.nome, s.descricao].filter(Boolean).join(' ')).indexOf(alvo) >= 0;
    });
  }

  function linha(s) {
    const cli = clienteDe(s.cliente_id);
    const aps = aparelhosDe(s);
    const detalhe = [
      s.descricao || 'Serviço',
      s.data ? App.dataBR(s.data) : 'sem data',
      aps.length ? aps.length + ' aparelho' + (aps.length > 1 ? 's' : '') : ''
    ].filter(Boolean).join(' · ');
    const etapa = etapaLocal(s);
    return '<button type="button" class="listaBt" data-serv="' + esc(s.id) + '">' +
      '<div class="cresce"><b>' + esc(cli.nome || 'Cliente') + '</b>' +
        '<span>' + esc(detalhe) + '</span></div>' +
      seloEtapa(etapa) +
      '<span class="seta" aria-hidden="true">' + Icone.svg('seta') + '</span>' +
    '</button>';
  }

  function desenharLista() {
    if (!lista.el) return;
    const corpo = lista.el.querySelector('#tecCorpo');
    if (!corpo) return;

    if (!lista.dados) {
      corpo.innerHTML = '<div class="card"><div class="msg err" role="alert">' +
        esc(lista.erro || 'Não deu para buscar os seus serviços.') + '</div></div>' +
        '<button type="button" class="bt sec2" id="tecTentar">Tentar de novo</button>';
      const b = corpo.querySelector('#tecTentar');
      if (b) b.addEventListener('click', () => abrirServicos(lista.el, lista.ctx));
      return;
    }

    const itens = filtrados();
    corpo.innerHTML =
      '<div class="busca">' +
        '<input id="tecData" type="date" value="' + esc(lista.data) + '" aria-label="Filtrar pela data">' +
        '<input id="tecBusca" type="search" value="' + esc(lista.busca) + '" placeholder="Cliente ou serviço" aria-label="Buscar serviço">' +
      '</div>' +
      '<div class="rot">' + itens.length + ' serviço' + (itens.length === 1 ? '' : 's') +
        (lista.data || lista.busca ? ' com o filtro' : '') + '</div>' +
      (itens.length
        ? '<div class="card lista" style="padding-top:4px;padding-bottom:4px">' + itens.map(linha).join('') + '</div>'
        : '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('servicos') + '</div>' +
          '<h2>Nenhum serviço</h2><p>' +
            (lista.data || lista.busca
              ? 'Nada encontrado com esse filtro. Limpe a data e a busca para ver todos.'
              : 'Quando o escritório marcar um serviço para você, ele aparece aqui.') +
          '</p></div>');

    corpo.querySelector('#tecData').addEventListener('change', ev => {
      lista.data = ev.target.value || '';
      desenharLista();
    });
    corpo.querySelector('#tecBusca').addEventListener('input', ev => {
      lista.busca = ev.target.value;
      desenharLista();
      // O campo é redesenhado: devolve o foco e o cursor para quem está digitando.
      const campo = lista.el.querySelector('#tecBusca');
      if (campo) {
        campo.focus();
        try { campo.setSelectionRange(campo.value.length, campo.value.length); } catch (e) { /* sem seleção */ }
      }
    });
    corpo.querySelectorAll('[data-serv]').forEach(b =>
      b.addEventListener('click', () => App.ir('servico', { id: b.dataset.serv })));
  }

  async function abrirServicos(el, ctx) {
    lista.el = el;
    lista.ctx = ctx;
    lista.erro = '';
    el.innerHTML = App.cabecalho('Serviços', 'Todos os seus serviços') +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('servicos') + '</div>' +
      '<p>Buscando os serviços…</p></div>';
    try {
      lista.dados = await BD.servicosTecnico(ctx.usuario.id);
    } catch (e) {
      lista.dados = null;
      lista.erro = e.message || 'Não deu para buscar os serviços.';
    }
    if (lista.el !== el) return;
    el.innerHTML = App.cabecalho('Serviços', 'Todos os seus serviços') +
      '<div id="tecCorpo"></div>';
    desenharLista();
  }

  // =====================================================================================
  // EU (minha conta)
  // =====================================================================================
  const eu = { el: null, ctx: null, msg: '' };
  const PAPEL = { escritorio: 'Escritório', tecnico: 'Técnico', cliente: 'Cliente' };

  function avisoEu() {
    const m = eu.el && eu.el.querySelector('#euMsg');
    if (!m) return;
    m.textContent = eu.msg || '';
    m.className = 'msg ' + (eu.msg ? 'ok' : 'hide');
  }

  function desenharEu() {
    if (!eu.el) return;
    const u = eu.ctx.usuario;
    const escuro = Tema.atual() === 'escuro';
    eu.el.innerHTML =
      App.cabecalho('Eu', 'A sua conta') +
      (u.trocar_senha
        ? '<div class="msg atencao" role="alert">Troque a senha provisória. Toque em "Trocar minha senha".</div>'
        : '') +
      '<div class="card">' +
        '<div class="linha">' +
          '<span class="avatar" aria-hidden="true">' + esc(iniciais(u.nome)) + '</span>' +
          '<div class="cresce"><b>' + esc(u.nome || u.usuario) + '</b>' +
            '<span>' + esc(u.usuario) + ' · ' + esc(PAPEL[u.papel] || u.papel) + '</span></div>' +
        '</div>' +
      '</div>' +
      '<div id="euMsg" class="msg hide" role="status"></div>' +
      '<button type="button" class="bt pri" id="euSenha">' + Icone.svg('config') + ' Trocar minha senha</button>' +
      '<button type="button" class="bt sec2" id="euTema">Tema ' + (escuro ? 'claro' : 'escuro') + '</button>' +
      '<button type="button" class="bt sec2" id="euSite">' + Icone.svg('globo') + ' Ver o site</button>' +
      '<button type="button" class="bt sec2" id="euSobre">Sobre o sistema</button>' +
      '<button type="button" class="bt sec2" id="euSair">' + Icone.svg('sair') + ' Sair</button>';

    eu.el.querySelector('#euSenha').addEventListener('click', formSenha);
    eu.el.querySelector('#euTema').addEventListener('click', () => {
      Tema.alterna();
      desenharEu();
      eu.msg = '';
      avisoEu();
    });
    eu.el.querySelector('#euSite').addEventListener('click', () => App.verSite());
    eu.el.querySelector('#euSobre').addEventListener('click', () => App.sobre());
    eu.el.querySelector('#euSair').addEventListener('click', () => Login.sair());
    avisoEu();
  }

  // As iniciais para o avatar redondo (igual ao cabeçalho, mas aqui sem depender dele).
  function iniciais(nome) {
    return String(nome || '').trim().split(/\s+/).slice(0, 2).map(p => p[0] || '').join('').toUpperCase();
  }

  function formSenha() {
    const j = App.janela(
      '<h2>Trocar minha senha</h2>' +
      '<p class="dica">Use pelo menos 8 letras. A senha nova passa a valer no próximo acesso.</p>' +
      '<label for="sNova">Senha nova</label>' +
      '<input id="sNova" type="password" autocomplete="new-password">' +
      '<label for="sRepete">Repita a senha nova</label>' +
      '<input id="sRepete" type="password" autocomplete="new-password">' +
      '<div class="msg hide" id="sMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="sSalvar">Trocar a senha</button>' +
      '<button type="button" class="bt sec2" id="sFechar">Cancelar</button>'
    );
    const nova = j.el.querySelector('#sNova');
    const repete = j.el.querySelector('#sRepete');
    const m = j.el.querySelector('#sMsg');
    const b = j.el.querySelector('#sSalvar');
    function erro(txt) { m.className = 'msg err'; m.textContent = txt; }

    j.el.querySelector('#sFechar').addEventListener('click', j.fechar);
    b.addEventListener('click', async () => {
      const s = nova.value;
      if (s.length < 8) return erro('A senha nova precisa de pelo menos 8 letras.');
      if (s !== repete.value) return erro('As duas senhas não são iguais.');
      m.className = 'msg info';
      m.textContent = 'Trocando a senha…';
      b.disabled = true;
      try {
        await App.ocupado(BD.minhaSenha(s), 'Trocando a senha…');
        // O banco já marcou "senha trocada"; a tela atualiza o aviso sem pedir de novo.
        eu.ctx.usuario.trocar_senha = false;
        j.fechar();
        desenharEu();
        eu.msg = 'Senha trocada. Use a senha nova no próximo acesso.';
        avisoEu();
      } catch (e) {
        b.disabled = false;
        erro(e.message || 'Não deu para trocar a senha. Confira a internet e tente de novo.');
      }
    });
    nova.focus();
  }

  async function abrirEu(el, ctx) {
    eu.el = el;
    eu.ctx = ctx;
    eu.msg = '';
    desenharEu();
  }

  // =====================================================================================
  App.registrar({
    id: 'servicos',
    titulo: 'Serviços',
    pode: u => u.papel === 'tecnico',
    abrir: abrirServicos
  });

  App.registrar({
    id: 'eu',
    titulo: 'Eu',
    pode: () => true,
    abrir: abrirEu
  });

  return { abrirServicos, abrirEu };
})();
