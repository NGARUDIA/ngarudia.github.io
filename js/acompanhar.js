/* =====================================================================================
   acompanhar.js — a página pública do andamento do serviço (tarefa 21).
   Endereço: #s/<código>. Funciona SEM login: o banco devolve só o necessário, com o
   nome coberto e sem endereço. Nada de valor, telefone do cliente ou checklist.
   Atualiza sozinha a cada 30 s e quando a pessoa volta para a aba.
   O mesmo arquivo tem o "Compartilhar andamento" usado pelo escritório e pelo cliente.
   ===================================================================================== */
const Acomp = (() => {
  const $ = id => document.getElementById(id);
  const esc = App.esc;

  const ETAPA = {
    pedido: 'Pedido', orcamento: 'Orçamento', agendado: 'Agendado',
    em_campo: 'Em campo', concluido: 'Concluído', pago: 'Pago', cancelado: 'Cancelado'
  };
  const COR = {
    pedido: 'ruim', orcamento: 'atencao', agendado: 'info',
    em_campo: 'atencao', concluido: 'ok', pago: 'ok', cancelado: 'cinza'
  };

  let codigo = '';
  let dado = null;
  let aberto = false;
  let timerAtualizar = null;
  let atualizando = false;

  function conteudo(html) {
    const box = $('acompConteudo');
    if (box) box.innerHTML = html;
  }

  // O endereço completo que vai para o cliente (funciona em qualquer página publicada).
  function linkDe(cod) {
    return location.origin + location.pathname + '#s/' + encodeURIComponent(String(cod || '').trim().toLowerCase());
  }

  function dataHora(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || ''));
    return m ? m[3] + '/' + m[2] + '/' + m[1] : '';
  }

  function cardErro(msg, comSite) {
    return '<div class="card">' +
      '<div class="msg err" role="alert">' + esc(msg) + '</div>' +
      (comSite
        ? '<p class="dica centro">Confira o link que você recebeu ou fale com o escritório da NG.</p>' +
          '<button type="button" class="bt sec2" id="aSite">Ver o site da NG</button>'
        : '<p class="dica centro">Confira a internet e tente de novo.</p>') +
    '</div>';
  }

  function seloEtapa(etapa) {
    return '<span class="selo ' + (COR[etapa] || 'info') + '">' + esc(ETAPA[etapa] || etapa) + '</span>';
  }

  function whatsappHTML(e) {
    const zap = String((e && (e.whatsapp || e.telefone)) || '').replace(/\D/g, '');
    if (!zap) return '';
    const numero = zap.length <= 11 ? '55' + zap : zap;
    const texto = 'Olá! Estou acompanhando o meu serviço pelo link da NG.';
    return '<a class="bt pri" style="display:flex;align-items:center;justify-content:center;gap:8px;text-decoration:none" ' +
      'target="_blank" rel="noopener" href="https://wa.me/' + esc(numero) + '?text=' + encodeURIComponent(texto) + '">' +
      Icone.svg('whatsapp') + ' Falar com a NG no WhatsApp</a>';
  }

  function aparelhosHTML(lista) {
    const aps = Array.isArray(lista) ? lista : [];
    if (!aps.length) return '';
    return '<div class="card">' +
      '<div class="rot" style="margin-top:0">Aparelho' + (aps.length > 1 ? 's' : '') + '</div>' +
      aps.map(a => '<div class="linha">' +
        '<div class="cresce"><b>' + esc(a.tipo || 'Aparelho') + '</b>' +
          '<span>' + esc(a.local || 'Sem local informado') + '</span></div></div>').join('') +
    '</div>';
  }

  function desenhar(r) {
    const cancelado = r.etapa === 'cancelado';
    const cli = r.empresa || {};
    conteudo(
      '<div class="card centro">' +
        '<span class="selo ' + (COR[r.etapa] || 'info') + ' qrCod">' + esc(ETAPA[r.etapa] || r.etapa) + '</span>' +
        '<h2 class="qrTipo">Acompanhe o seu serviço</h2>' +
        // Endereço saiu de vez (pedido do Irving): o link pode ser repassado e não deve dizer onde é.
        '<div class="qrSub">' + esc(r.cliente || 'Cliente') + '</div>' +
        '<p class="recado">' + esc(r.descricao || 'Serviço da NG Ar Condicionado') + '</p>' +
        '<div class="qrDatas">' +
          '<div><span>Data</span><b>' + (r.data ? dataHora(r.data) : 'a marcar') + '</b></div>' +
          '<div style="text-align:right"><span>Técnico</span><b>' + esc(r.tecnico || '—') + '</b></div>' +
        '</div>' +
      '</div>' +
      (cancelado
        ? '<div class="card">' +
            '<div class="linha"><div class="cresce"><b>Serviço cancelado</b>' +
              '<span>' + esc(r.cancelado_motivo || 'Fale com a NG para saber mais.') + '</span></div>' +
              seloEtapa('cancelado') + '</div>' +
          '</div>'
        : '<div class="card">' + Inicio.timeline(r.etapa) + '</div>') +
      aparelhosHTML(r.aparelhos) +
      whatsappHTML(cli) +
      '<p class="qrNota">Esta página mostra só o andamento. O nome aparece coberto e o endereço não aparece. ' +
        'Atualiza sozinha de tempos em tempos.</p>' +
      (cli.nome ? '<p class="qrNota">' + esc(cli.nome) + '</p>' : '')
    );
  }

  // ---------- atualização sozinha ----------
  async function atualizarSilencioso() {
    if (!aberto || !codigo) return;
    if (document.hidden || atualizando) return;
    atualizando = true;
    try {
      const r = await BD.acompanhar(codigo);
      if (!aberto) return;
      // Código trocado no meio do caminho: mostra o aviso em vez de sumir com a tela.
      if (!r) { conteudo(linkInvalido()); ligarBotaoSite(); return; }
      dado = r;
      desenhar(r);
    } catch (e) {
      // Sem sinal: continua mostrando o último andamento; a próxima volta tenta de novo.
    } finally {
      atualizando = false;
    }
  }

  function aoVoltarParaAba() {
    if (document.visibilityState === 'visible') atualizarSilencioso();
  }

  function ligarAtualizacao() {
    desligarAtualizacao();
    timerAtualizar = setInterval(atualizarSilencioso, 30000);
    document.addEventListener('visibilitychange', aoVoltarParaAba);
  }

  function desligarAtualizacao() {
    if (timerAtualizar) { clearInterval(timerAtualizar); timerAtualizar = null; }
    document.removeEventListener('visibilitychange', aoVoltarParaAba);
  }

  function linkInvalido() {
    return '<div class="card">' +
      '<div class="msg err" role="alert">Link inválido ou trocado. Fale com a NG.</div>' +
      '<p class="dica centro">Se o escritório gerou um link novo, use o link mais recente que você recebeu.</p>' +
      '<button type="button" class="bt sec2" id="aSite">Ver o site da NG</button>' +
    '</div>';
  }

  function ligarBotaoSite() {
    const b = $('acompConteudo') && $('acompConteudo').querySelector('#aSite');
    if (b) b.addEventListener('click', () => { location.hash = ''; location.reload(); });
  }

  async function abrir(cod) {
    codigo = String(cod || '').trim().toLowerCase();
    dado = null;
    aberto = true;

    $('telaSite').classList.add('hide');
    $('telaLogin').classList.add('hide');
    $('telaApp').classList.add('hide');
    $('telaQr').classList.add('hide');
    $('telaAcomp').classList.remove('hide');
    const v = $('versaoAcomp');
    if (v) v.textContent = 'versão ' + CFG.VERSAO;
    Tema.pinta();

    const bTema = $('acompTema');
    if (bTema && !bTema.dataset.pronto) {
      bTema.textContent = 'Tema ' + (Tema.atual() === 'escuro' ? 'claro' : 'escuro');
      bTema.addEventListener('click', () => {
        Tema.alterna();
        bTema.textContent = 'Tema ' + (Tema.atual() === 'escuro' ? 'claro' : 'escuro');
      });
      bTema.dataset.pronto = '1';
    }

    desligarAtualizacao();
    conteudo('<div class="card vazio"><div class="vazioIco" aria-hidden="true">' + Icone.svg('servicos') + '</div>' +
      '<p>Buscando o andamento do serviço…</p></div>');

    if (!BD.configurado) {
      conteudo(cardErro('Falta configurar o js/config.js (endereço e chave pública do Supabase).', false));
      return;
    }
    if (!BD.temLib) {
      conteudo(cardErro('Não deu para carregar a ligação com o banco. Confira a internet e recarregue a página.', false));
      return;
    }

    try {
      const r = await BD.acompanhar(codigo);
      if (!aberto) return;
      if (!r) { conteudo(linkInvalido()); ligarBotaoSite(); return; }
      dado = r;
      desenhar(r);
      ligarAtualizacao();
    } catch (e) {
      if (!aberto) return;
      conteudo(cardErro(e.message || 'Não deu para abrir o andamento do serviço.', false));
    }
  }

  function fechar() {
    aberto = false;
    codigo = '';
    dado = null;
    desligarAtualizacao();
    const t = $('telaAcomp');
    if (t) t.classList.add('hide');
  }

  // ---------- Compartilhar andamento (escritório e cliente) ----------
  async function copiar(txt) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(txt);
        return true;
      }
    } catch (e) { /* navegador sem permissão: tenta o jeito antigo */ }
    try {
      const a = document.createElement('textarea');
      a.value = txt;
      a.setAttribute('readonly', '');
      a.style.position = 'fixed';
      a.style.top = '-1000px';
      a.style.opacity = '0';
      document.body.appendChild(a);
      a.select();
      const ok = document.execCommand('copy');
      a.remove();
      return ok;
    } catch (e) {
      return false;
    }
  }

  // Devolve 'compartilhou', 'copiado' ou 'cancelou'.
  async function compartilhar(cod) {
    const c = String(cod || '').trim().toLowerCase();
    if (!c) throw new Error('Este serviço ainda não tem link de acompanhamento. Feche e abra o serviço de novo.');
    const url = linkDe(c);
    const titulo = 'Acompanhamento do serviço · NG Ar Condicionado';
    if (navigator.share) {
      try {
        await navigator.share({ title: titulo, text: 'Acompanhe o andamento do seu serviço:', url: url });
        return 'compartilhou';
      } catch (e) {
        if (e && e.name === 'AbortError') return 'cancelou';
        // O navegador recusou o compartilhamento (ex.: computador): cai para a cópia.
      }
    }
    if (await copiar(url)) return 'copiado';
    throw new Error('Não deu para copiar o link. Copie do endereço do navegador: ' + url);
  }

  return { abrir, fechar, compartilhar, linkDe };
})();
