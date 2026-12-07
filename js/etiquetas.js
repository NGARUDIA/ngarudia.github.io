/* =====================================================================================
   etiquetas.js — as etiquetas de QR em duas partes:
     1) IMPRESSÃO: a folha A4 (3 × 4) das etiquetas dos aparelhos (a de sempre) e da
        cartela em branco, com o texto "Aponte a câmera" no lugar do tipo/local.
     2) LIGAÇÃO: ler um QR livre e escolher a qual aparelho ele pertence, com a opção
        de cadastrar um aparelho novo ali mesmo.
   Quem pode o quê continua no banco (11-etiquetas.sql): a tela só chama as funções.
   ===================================================================================== */
const Etiquetas = (() => {
  const esc = App.esc;
  const TEXTO_LIVRE = 'Aponte a câmera';

  // ---------- QR no próprio navegador (qrcode-generator, MIT). Nada sai para a internet. ----------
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

  async function dadosEmpresa() {
    try { return await BD.empresa(); } catch (e) { return null; }
  }

  function etiquetaHTML(item, base, empresa) {
    const url = base + '#a/' + encodeURIComponent(item.codigo);
    const qr = qrImagem(url, 8);
    const tel = empresa && (empresa.whatsapp || empresa.telefone);
    const info = item.livre
      ? '<div class="etqInfo"><b>' + esc(TEXTO_LIVRE) + '</b><span>e ligue ao aparelho</span></div>'
      : '<div class="etqInfo"><b>' + esc(item.tipo || '') + '</b>' +
        (item.local ? '<span>' + esc(item.local) + '</span>' : '') + '</div>';
    return '<div class="etq">' +
      '<div class="etqTopo"><span class="ng-logo etqLogo" data-marca></span>' +
      '<span class="etqCod">' + esc(item.codigo) + '</span></div>' +
      (qr ? '<img class="etqQr" alt="QR da etiqueta ' + esc(item.codigo) + '" src="' + qr + '">'
          : '<div class="etqSemQr">QR indisponível</div>') +
      info +
      '<div class="etqPe">' + esc((empresa && empresa.nome) || 'NG Ar Condicionado') +
      (tel ? ' · ' + esc(tel) : '') + '</div>' +
    '</div>';
  }

  // Monta e abre a prévia de impressão. "itens" = [{codigo, tipo, local}] ou [{codigo, livre:true}].
  async function imprimir(itens, titulo) {
    const lista = itens || [];
    if (!lista.length) throw new Error('Nenhuma etiqueta para imprimir.');
    const empresa = await dadosEmpresa();
    // O QR aponta para o endereço onde a tela está aberta (GitHub Pages). Imprima pelo site publicado.
    const base = String(location.href).split('#')[0];
    const velho = document.getElementById('etiquetas');
    if (velho) velho.remove();

    const sec = document.createElement('section');
    sec.id = 'etiquetas';
    sec.innerHTML =
      '<div class="etqBarra">' +
        '<b>' + esc(titulo || (lista.length + ' etiqueta(s)')) + '</b>' +
        '<span><button type="button" class="bt pri" id="etqImprimir">Imprimir</button>' +
        '<button type="button" class="bt sec2" id="etqFechar">Fechar</button></span>' +
      '</div>' +
      '<div class="etqFolha">' + lista.map(i => etiquetaHTML(i, base, empresa)).join('') + '</div>';

    document.body.appendChild(sec);
    Marca.desenhar(sec);
    sec.querySelector('#etqImprimir').addEventListener('click', () => window.print());
    sec.querySelector('#etqFechar').addEventListener('click', () => sec.remove());
    setTimeout(() => { try { window.print(); } catch (e) { /* navegador bloqueou: usa o botão */ } }, 200);
  }

  // Etiqueta de cada aparelho (a de sempre, continua existindo para quem quiser).
  function imprimirAparelhos(lista, titulo) {
    return imprimir((lista || []).map(a => ({ codigo: a.codigo, tipo: a.tipo, local: a.local })), titulo);
  }

  // Cartela em branco.
  function imprimirLivres(lista, titulo) {
    return imprimir((lista || []).map(e => ({ codigo: e.codigo, livre: true })), titulo);
  }

  // =====================================================================================
  // LIGAR A ETIQUETA (janela)
  // =====================================================================================
  function mensagem(j, txt, tipo) {
    const m = j.el.querySelector('#eMsg');
    if (!m) return;
    m.textContent = txt || '';
    m.className = 'msg ' + (tipo || 'err') + (txt ? '' : ' hide');
  }

  function titulo(codigo) {
    return '<h2>Ligar a etiqueta ' + esc(codigo) + '</h2>';
  }

  function listaAparelhosHTML(aps) {
    if (!aps || !aps.length) {
      return '<div class="card"><p class="dica">Este cliente ainda não tem aparelho. Cadastre um agora.</p></div>';
    }
    return '<div class="card lista">' + aps.map(a =>
      '<button type="button" class="listaBt" data-ap="' + esc(a.id) + '">' +
        '<span class="cresce"><b>' + esc(a.codigo) + ' · ' + esc(a.tipo) + '</b>' +
        '<span>' + esc(a.local || 'sem local') + '</span></span>' +
        '<span class="seta" aria-hidden="true">' + Icone.svg('seta') + '</span>' +
      '</button>').join('') + '</div>';
  }

  // codigo é o da etiqueta livre. opcoes = { clienteId?, aparelhos?, aoFim? }
  async function ligar(codigo, opcoes) {
    const o = opcoes || {};
    const j = App.janela(titulo(codigo) +
      '<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('etiqueta') + '</div><p>Buscando os aparelhos…</p></div>');

    if (o.clienteId) {
      let aps = o.aparelhos;
      if (!aps) {
        try { aps = await BD.aparelhosDoCliente(o.clienteId); }
        catch (e) { j.el.innerHTML = titulo(codigo) + '<div class="msg err" role="alert">' +
          esc(e.message || 'Não deu para buscar os aparelhos.') + '</div>'; return; }
      }
      escolherAparelho(j, codigo, o.clienteId, aps, o);
      return;
    }

    // Sem cliente definido (Ler QR solto): primeiro escolhe o cliente.
    await escolherCliente(j, codigo, o);
  }

  function escolherAparelho(j, codigo, clienteId, aps, o) {
    const voltar = () => escolherAparelho(j, codigo, clienteId, aps, o);
    j.el.innerHTML = titulo(codigo) +
      '<p class="dica">Escolha o aparelho que vai receber esta etiqueta.</p>' +
      '<div id="eMsg" class="msg hide" role="alert"></div>' +
      listaAparelhosHTML(aps) +
      '<button type="button" class="bt sec2" id="eNovo">+ Cadastrar aparelho novo</button>';
    j.el.querySelectorAll('[data-ap]').forEach(b => b.addEventListener('click', () => {
      const ap = (aps || []).find(a => String(a.id) === b.dataset.ap);
      if (ap) vincular(j, codigo, ap, o);
    }));
    j.el.querySelector('#eNovo').addEventListener('click', () =>
      formNovo(j, codigo, clienteId, o, voltar));
  }

  async function escolherCliente(j, codigo, o) {
    j.el.innerHTML = titulo(codigo) +
      '<p class="dica">De qual cliente é o aparelho?</p>' +
      '<div id="eMsg" class="msg hide" role="alert"></div>' +
      '<div class="busca"><input id="eBusca" type="search" placeholder="Buscar cliente pelo nome" aria-label="Buscar cliente"></div>' +
      '<div id="eLista"><p class="dica">Buscando os clientes…</p></div>';

    let lista;
    try { lista = await BD.clientes(); }
    catch (e) {
      const caixa = j.el.querySelector('#eLista');
      if (caixa) caixa.innerHTML = '<p class="dica">Não deu para buscar os clientes.</p>';
      mensagem(j, e.message || 'Não deu para buscar os clientes.');
      return;
    }

    const campo = j.el.querySelector('#eBusca');
    const caixa = j.el.querySelector('#eLista');

    function pinta() {
      const alvo = App.normaliza(campo.value);
      const itens = lista.filter(c => !alvo || App.normaliza(c.nome).indexOf(alvo) >= 0);
      caixa.innerHTML = itens.length
        ? '<div class="card lista">' + itens.map(c =>
            '<button type="button" class="listaBt" data-cli="' + esc(c.id) + '">' +
              '<span class="cresce"><b>' + esc(c.nome) + '</b>' +
              '<span>' + esc(c.telefone || '') + '</span></span>' +
              '<span class="seta" aria-hidden="true">' + Icone.svg('seta') + '</span>' +
            '</button>').join('') + '</div>'
        : '<p class="dica">Nenhum cliente com esse nome.</p>';
      caixa.querySelectorAll('[data-cli]').forEach(b => b.addEventListener('click', async () => {
        const id = b.dataset.cli;
        caixa.innerHTML = '<p class="dica">Buscando os aparelhos…</p>';
        let aps;
        try { aps = await BD.aparelhosDoCliente(id); }
        catch (e) { mensagem(j, e.message || 'Não deu para buscar os aparelhos.'); return; }
        escolherAparelho(j, codigo, id, aps, o);
      }));
    }

    campo.addEventListener('input', pinta);
    pinta();
    try { campo.focus(); } catch (e) { /* teclado opcional */ }
  }

  function formNovo(j, codigo, clienteId, o, voltar) {
    const tipos = (typeof Clientes !== 'undefined' && Clientes.TIPOS)
      ? Clientes.TIPOS
      : ['Split hi-wall (de parede)', 'Outro'];
    j.el.innerHTML = titulo(codigo) +
      '<p class="dica">Aparelho novo deste cliente. Só o essencial; o resto pode depois.</p>' +
      '<label for="eTipo">Tipo</label><select id="eTipo">' +
        tipos.map(t => '<option value="' + esc(t) + '">' + esc(t) + '</option>').join('') +
      '</select>' +
      '<label for="eLocal">Onde fica (local)</label><input id="eLocal" placeholder="Sala, recepção, quarto…">' +
      '<div class="grid2">' +
        '<div><label for="eMarca">Marca</label><input id="eMarca" placeholder="LG, Samsung…"></div>' +
        '<div><label for="eModelo">Modelo</label><input id="eModelo"></div>' +
      '</div>' +
      '<label for="eBtus">BTUs</label><input id="eBtus" inputmode="numeric" placeholder="12000">' +
      '<div id="eMsg" class="msg hide" role="alert"></div>' +
      '<button type="button" class="bt pri" id="eSalvar">Salvar e ligar a etiqueta</button>' +
      '<button type="button" class="bt sec2" id="eVoltar">Voltar</button>';

    j.el.querySelector('#eVoltar').addEventListener('click', voltar);

    j.el.querySelector('#eSalvar').addEventListener('click', async () => {
      const btusTxt = j.el.querySelector('#eBtus').value.trim();
      const btus = App.numero(btusTxt);
      if (btusTxt && (!isFinite(btus) || btus <= 0)) {
        mensagem(j, 'Confira os BTUs.');
        return;
      }
      const tipo = j.el.querySelector('#eTipo').value;
      const local = j.el.querySelector('#eLocal').value;
      const b = j.el.querySelector('#eSalvar');
      b.disabled = true;
      try {
        const novo = await BD.aparelhoCriar({
          cliente_id: clienteId,
          tipo: tipo,
          marca: j.el.querySelector('#eMarca').value,
          modelo: j.el.querySelector('#eModelo').value,
          btus: btusTxt ? btus : null,
          local: local,
          intervalo_meses: 6
        });
        vincular(j, codigo, { id: novo.id, codigo: novo.codigo, tipo: tipo, local: local }, o,
          false, 'O aparelho ' + novo.codigo + ' foi cadastrado. Peça ao escritório para incluí-lo no serviço, se precisar.');
      } catch (e) {
        b.disabled = false;
        mensagem(j, e.message || 'Não deu para cadastrar o aparelho.');
      }
    });
  }

  async function vincular(j, codigo, ap, o, trocar, nota) {
    const botoes = j.el.querySelectorAll('button');
    botoes.forEach(b => { b.disabled = true; });
    try {
      const r = await BD.etiquetaVincular(codigo, ap.id, !!trocar);
      sucesso(j, r, o, nota);
    } catch (e) {
      botoes.forEach(b => { b.disabled = false; });
      const antiga = /já tem a etiqueta\s+(NG-\d+)/i.exec(String(e.message || ''));
      if (antiga) { confirmarTroca(j, codigo, ap, o, antiga[1], nota); return; }
      mensagem(j, e.message || 'Não deu para ligar a etiqueta.');
    }
  }

  function confirmarTroca(j, codigo, ap, o, antiga, nota) {
    j.el.innerHTML = titulo(codigo) +
      '<p class="dica">O aparelho <b>' + esc(ap.codigo) + '</b> já tem a etiqueta <b>' + esc(antiga) + '</b>.</p>' +
      '<p class="dica">Se trocar, a etiqueta ' + esc(antiga) + ' fica inativa.</p>' +
      '<div id="eMsg" class="msg hide" role="alert"></div>' +
      '<button type="button" class="bt pri" id="eTrocar">Trocar pela etiqueta ' + esc(codigo) + '</button>' +
      '<button type="button" class="bt sec2" id="eCancelar">Cancelar</button>';
    j.el.querySelector('#eTrocar').addEventListener('click', () =>
      vincular(j, codigo, ap, o, true, nota));
    j.el.querySelector('#eCancelar').addEventListener('click', j.fechar);
  }

  function sucesso(j, r, o, nota) {
    j.el.innerHTML =
      '<div class="card centro">' +
        '<div class="qrCheck" aria-hidden="true">' + Icone.svg('ok') + '</div>' +
        '<h2>Etiqueta ligada</h2>' +
        '<p class="dica">A etiqueta <b>' + esc(r.codigo) + '</b> agora abre o aparelho <b>' +
          esc(r.aparelho) + '</b>.</p>' +
        (r.trocada ? '<p class="dica">A etiqueta ' + esc(r.trocada) + ' ficou inativa.</p>' : '') +
        (nota ? '<p class="dica">' + esc(nota) + '</p>' : '') +
      '</div>' +
      '<button type="button" class="bt pri" id="eAbrir">Abrir a ficha do aparelho</button>' +
      '<button type="button" class="bt sec2" id="eFecharOk">Fechar</button>';
    j.el.querySelector('#eAbrir').addEventListener('click', () => {
      j.fechar();
      App.ir('aparelho', { codigo: r.aparelho });
    });
    j.el.querySelector('#eFecharOk').addEventListener('click', j.fechar);
    if (o.aoFim) { try { o.aoFim(r); } catch (e) { /* a tela decide o que fazer */ } }
  }

  return {
    imprimir, imprimirAparelhos, imprimirLivres,
    ligar, qrImagem
  };
})();
