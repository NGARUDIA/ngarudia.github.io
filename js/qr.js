/* =====================================================================================
   qr.js — a página que abre quando alguém aponta a câmera para a etiqueta do aparelho.
   Endereço: #a/NG-0042. Funciona SEM login:
     • mostra o resumo (tipo, local, situação, última e próxima);
     • "Abrir chamado" grava o pedido pelo banco (abrir_chamado_qr) já com o aparelho certo;
     • "Entrar" leva ao login e volta para a ficha completa do aparelho.
   Nada de dado de cliente aqui além do que a função pública do banco devolve.
   ===================================================================================== */
const Qr = (() => {
  const $ = id => document.getElementById(id);
  let codigo = '';   // código da etiqueta que está aberta
  let ultimo = null; // último resumo recebido (para voltar sem buscar de novo)

  function conteudo(html) { $('qrConteudo').innerHTML = html; }

  function cardErro(msg) {
    return '<div class="card">' +
      '<div class="msg err" role="alert">' + App.esc(msg) + '</div>' +
      '<p class="dica centro">Fale com o escritório da NG.</p></div>';
  }

  function naoEncontrado() {
    return '<div class="card centro"><h2>Etiqueta não encontrada</h2>' +
      '<p class="dica">Confira se o código está certo (' + App.esc(codigo) + '). ' +
      'Se a etiqueta estiver danificada, fale com o escritório.</p></div>';
  }

  // Etiqueta da cartela que ainda não foi ligada a um aparelho: nenhum dado aparece.
  function aindaNaoAtivada() {
    return '<div class="card centro"><h2>Etiqueta ainda não ativada</h2>' +
      '<p class="dica">Esta etiqueta ainda não foi ligada a um aparelho. ' +
      'O técnico ativa no serviço. Qualquer dúvida, fale com o escritório da NG.</p></div>';
  }

  // A tela 1 do protótipo: anel com os dias, selo, última e próxima.
  function resumo(r) {
    const dias = App.diasAte(r.proxima);
    const ctx = App.ctx();
    const logado = !!ctx;
    conteudo(
      '<div class="card centro">' +
        '<span class="selo info qrCod">' + App.esc(codigo) + '</span>' +
        '<h2 class="qrTipo">' + App.esc(r.tipo) + '</h2>' +
        // Sem login, a página não mostra nada do cliente (nem o primeiro nome).
        '<div class="qrSub">' + App.esc(r.local || '') + '</div>' +
        App.anel(dias, r.situacao) +
        '<div>' + App.selo(r.situacao) + '</div>' +
        '<div class="qrDatas">' +
          '<div><span>Última manutenção</span><b>' + (r.ultima ? App.dataBR(r.ultima) : '—') + '</b></div>' +
          '<div style="text-align:right"><span>Próxima</span><b>' + (r.proxima ? App.dataBR(r.proxima) : '—') + '</b></div>' +
        '</div>' +
      '</div>' +
      // Quem já está logado não abre chamado por esta página: volta para a área dele.
      (logado ? '' : '<button type="button" class="bt pri" id="bChamado">' + Icone.svg('chamados') + ' Abrir chamado para este aparelho</button>') +
      '<button type="button" class="bt ' + (logado ? 'pri' : 'sec2') + '" id="bEntrar">' +
        Icone.svg(logado ? 'setaEsq' : 'entrar') + ' ' + (logado ? 'Voltar para a minha área' : 'Entrar') + '</button>' +
      '<p class="qrNota">' + (logado
        ? 'Este aparelho não está na sua conta. Este é o resumo público da etiqueta.'
        : 'Página aberta pelo QR da etiqueta. Sem login, mostra só este resumo.') + '</p>'
    );
    if (!logado) $('bChamado').addEventListener('click', formChamado);
    $('bEntrar').addEventListener('click', () => {
      if (logado) { fechar(); Login.abrir(ctx); }
      else { fechar(); Login.mostrarLogin(); }
    });
  }

  function formChamado() {
    conteudo(
      '<div class="card">' +
        '<h2>Conta o que está acontecendo</h2>' +
        '<p class="dica">O aparelho já vai identificado no chamado: ' + App.esc(codigo) + '.</p>' +
        '<form id="fChamado" novalidate>' +
          '<div id="mChamado" class="msg hide" role="alert"></div>' +
          '<label for="cNome">Seu nome</label>' +
          '<input id="cNome" name="nome" autocomplete="name">' +
          '<label for="cTel">Telefone (WhatsApp)</label>' +
          '<input id="cTel" name="telefone" type="tel" inputmode="tel" autocomplete="tel">' +
          '<label for="cDesc">O que está acontecendo</label>' +
          '<textarea id="cDesc" name="descricao" rows="3" maxlength="500" placeholder="Ex.: não está gelando, está pingando água…"></textarea>' +
          '<button type="submit" class="cheio" id="cEnviar">Enviar chamado</button>' +
          '<button type="button" class="bt sec2" id="cVoltar">Voltar</button>' +
        '</form>' +
      '</div>'
    );
    $('fChamado').addEventListener('submit', enviar);
    $('cVoltar').addEventListener('click', () => { if (ultimo) resumo(ultimo); });
    $('cNome').focus();
  }

  function mostraMsg(txt, tipo) {
    const m = $('mChamado');
    m.textContent = txt || '';
    m.className = 'msg ' + (tipo || 'err') + (txt ? '' : ' hide');
  }

  async function enviar(ev) {
    ev.preventDefault();
    const nome = $('cNome').value.trim();
    const tel = $('cTel').value.trim();
    const desc = $('cDesc').value.trim();

    if (nome.length < 2) return mostraMsg('Informe seu nome.');
    if (tel.replace(/\D/g, '').length < 8) return mostraMsg('Informe um telefone com DDD.');
    if (desc.length < 3) return mostraMsg('Conte o que está acontecendo.');

    mostraMsg('');
    const b = $('cEnviar');
    b.disabled = true;
    b.textContent = 'Enviando…';
    try {
      await BD.qrChamado(codigo, nome, tel, desc);
      recebido(nome);
    } catch (e) {
      mostraMsg(e.message || 'Não deu para enviar. Confira a internet e tente de novo.');
      b.disabled = false;
      b.textContent = 'Enviar chamado';
    }
  }

  function recebido(nome) {
    conteudo(
      '<div class="card centro">' +
        '<div class="qrCheck" aria-hidden="true">' + Icone.svg('ok') + '</div>' +
        '<h2>Recebemos' + (nome ? ', ' + App.esc(nome.split(/\s+/)[0]) : '') + '!</h2>' +
        '<p class="dica">Vamos te chamar no WhatsApp. O aparelho ' + App.esc(codigo) + ' já está no chamado.</p>' +
        '<button type="button" class="bt sec2" id="bVoltar">Voltar</button>' +
      '</div>'
    );
    $('bVoltar').addEventListener('click', () => { if (ultimo) resumo(ultimo); });
  }

  // Abre a página do QR. Se o resumo já foi buscado, reaproveita (botão Voltar).
  async function abrir(cod, jaTem) {
    codigo = String(cod || '').toUpperCase();
    $('telaSite').classList.add('hide');
    $('telaLogin').classList.add('hide');
    $('telaApp').classList.add('hide');
    const ac = $('telaAcomp'); if (ac) ac.classList.add('hide');
    if (typeof Acomp !== 'undefined') Acomp.fechar();
    $('telaQr').classList.remove('hide');
    $('versaoQr').textContent = 'versão ' + CFG.VERSAO;
    Tema.pinta();

    if (jaTem && ultimo) {
      if (ultimo.livre) { conteudo(aindaNaoAtivada()); return; }
      resumo(ultimo);
      return;
    }

    conteudo('<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('aparelhos') + '</div><p>Buscando o aparelho…</p></div>');

    if (!BD.configurado) {
      return conteudo(cardErro('Falta configurar o js/config.js (endereço e chave pública do Supabase).'));
    }
    if (!BD.temLib) {
      return conteudo(cardErro('Não deu para carregar a ligação com o banco. Confira a internet e recarregue a página.'));
    }

    try {
      const r = await BD.qrResumo(codigo);
      ultimo = r;
      if (!r) return conteudo(naoEncontrado());
      if (r.livre) return conteudo(aindaNaoAtivada());
      resumo(r);
    } catch (e) {
      conteudo(cardErro(e.message || 'Não deu para abrir a etiqueta.'));
    }
  }

  function fechar() { $('telaQr').classList.add('hide'); }

  return { abrir, fechar };
})();
