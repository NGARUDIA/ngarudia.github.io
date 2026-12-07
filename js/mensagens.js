/* =====================================================================================
   mensagens.js — os textos de WhatsApp da NG, num lugar só (modelo da Thais, do sistema antigo).
   Toda mensagem segue o mesmo jeito:
       "Sr. Aldo, bom dia!"            ← tratamento + saudação pelo horário
       (o texto da mensagem)
       "Quaisquer dúvidas, estou à disposição.
        Atenciosamente,
        NG Ar Condicionado"            ← assinatura
   • Tratamento: "Sr." (masculino) ou "Sra." (feminino), vindo do cadastro do cliente.
     Empresa (pessoa jurídica) nunca leva "Sr."/"Sra." e é saudada pelo CONTATO NO LOCAL.
     Sem o dado, a mensagem sai só com "Bom dia!" — nunca erra o tratamento de ninguém.
   • Quem usa: orçamento, cobrança no PIX, relatório, agendamento, recibo e o relatório do contador.
   O cliente que entra aqui é qualquer objeto com { nome, genero, pessoa, contato_local }.
   ===================================================================================== */
const Mensagens = (() => {
  const esc = s => App.esc(s);

  // ---------- peças ----------
  function ehEmpresa(c) {
    return !!c && String(c.pessoa || '').toLowerCase().indexOf('jur') === 0;
  }

  // "Sr. " / "Sra. " (e as formas "Prezado"/"Prezada" dos documentos).
  // Empresa não leva tratamento; sem gênero, fica neutro.
  function tratamento(c) {
    const g = ehEmpresa(c) ? '' : App.normaliza((c && (c.genero || c.tratamento)) || '');
    if (/feminino|sra|senhora/.test(g)) return { pre: 'Sra. ', prezado: 'Prezada', de: 'da' };
    if (/masculino|senhor|^sr$/.test(g)) return { pre: 'Sr. ', prezado: 'Prezado', de: 'do' };
    return { pre: '', prezado: 'Prezado(a)', de: 'de' };
  }

  function primeiroNome(nome) {
    const p = String(nome || '').trim().split(/\s+/)[0] || '';
    return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : '';
  }

  // Como chamar o cliente: "Sr. Aldo". Empresa: o primeiro nome do contato no local (sem Sr./Sra.).
  // Vazio quando não há de quem falar (a mensagem então só cumprimenta).
  function chamar(c) {
    if (!c) return '';
    if (ehEmpresa(c)) return primeiroNome(c.contato_local);
    const nome = primeiroNome(c.nome);
    return nome ? tratamento(c).pre + nome : '';
  }

  // "bom dia" / "boa tarde" / "boa noite", pelo relógio de quem está mandando.
  function periodo(d) {
    const h = (d || new Date()).getHours();
    return h < 12 ? 'bom dia' : h < 18 ? 'boa tarde' : 'boa noite';
  }

  function ola(c, d) {
    const p = periodo(d);
    const quem = chamar(c);
    return quem ? quem + ', ' + p + '!' : p.charAt(0).toUpperCase() + p.slice(1) + '!';
  }

  function nomeEmpresa(e) { return (e && e.nome) || 'NG Ar Condicionado'; }

  function assinatura(e) {
    return '\n\nQuaisquer dúvidas, estou à disposição.\nAtenciosamente,\n' + nomeEmpresa(e);
  }

  function dataBR(iso) { return App.dataBR(iso) || ''; }

  // ---------- os textos ----------
  // dados: { cliente, empresa, ... } — o resto muda de mensagem para mensagem.
  const MODELOS = {
    orcamento: d => ola(d.cliente) + '\nSegue o orçamento da ' + nomeEmpresa(d.empresa) +
      (d.valor > 0 ? ', no valor de ' + App.dinheiro(d.valor) : '') + '.' +
      (d.validade ? '\nEle vale até ' + dataBR(d.validade) + '.' : '') +
      '\n\nO PDF segue em anexo.' + assinatura(d.empresa),

    cobranca: d => ola(d.cliente) + '\nSegue o PIX da ' + nomeEmpresa(d.empresa) + ' referente a ' +
      String(d.descricao || 'o serviço').trim() + ', no valor de ' + App.dinheiro(d.valor) + '.' +
      (d.payload ? '\n\nPIX copia e cola:\n' + d.payload : '') + assinatura(d.empresa),

    relatorio: d => ola(d.cliente) + '\nSegue o relatório do serviço' +
      (d.descricao ? ' (' + String(d.descricao).trim() + ')' : '') + ' feito pela ' + nomeEmpresa(d.empresa) +
      '.\n\nO PDF segue em anexo.' + assinatura(d.empresa),

    agendamento: d => ola(d.cliente) + '\nSeu atendimento da ' + nomeEmpresa(d.empresa) + ' está agendado' +
      (d.data ? ' para ' + dataBR(d.data) : '') + (d.tecnico ? ', com o técnico ' + d.tecnico : '') + '.' +
      (d.descricao ? '\nServiço: ' + String(d.descricao).trim() + '.' : '') +
      '\n\nSe precisar mudar o dia, é só avisar.' + assinatura(d.empresa),

    recibo: d => ola(d.cliente) + '\nObrigado! Segue o recibo' +
      (d.valor > 0 ? ' de ' + App.dinheiro(d.valor) : '') + (d.forma ? ' (' + d.forma + ')' : '') +
      ' da ' + nomeEmpresa(d.empresa) + '.\n\nO PDF segue em anexo.' + assinatura(d.empresa),

    contador: d => ola(null) + '\nSegue o relatório financeiro da ' + nomeEmpresa(d.empresa) + ' de ' + d.titulo + '.\n' +
      'Entradas: ' + App.dinheiro(d.entradas) + '\n' +
      'Saídas: ' + App.dinheiro(d.saidas) + '\n' +
      'Resultado: ' + App.dinheiro(d.resultado) + '\n' +
      'O PDF e a planilha vão em anexo.' + assinatura(d.empresa)
  };

  function texto(tipo, dados) {
    const m = MODELOS[tipo];
    if (!m) throw new Error('Mensagem desconhecida.');
    return m(dados || {});
  }

  // ---------- o link do WhatsApp ----------
  // "55" + DDD + número, como o wa.me pede. Vazio quando não há telefone.
  function numero(tel) {
    let d = String(tel || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.length <= 11) d = '55' + d;
    return d;
  }

  function link(tel, txt) {
    return 'https://wa.me/' + numero(tel) + '?text=' + encodeURIComponent(txt);
  }

  // Abre o WhatsApp. Devolve false quando o navegador bloqueou a janela.
  function abrir(tel, txt) {
    return !!window.open(link(tel, txt), '_blank');
  }

  // ---------- janela "Mandar no WhatsApp" do serviço ----------
  // opcoes: { cliente, empresa, servico: { descricao, data, valor, validade, tecnico, forma }, tipo }
  // A pessoa escolhe a mensagem, pode editar o texto e abre o WhatsApp na conversa do cliente.
  function janela(opcoes) {
    const o = opcoes || {};
    const c = o.cliente || {};
    const s = o.servico || {};
    const base = { cliente: c, empresa: o.empresa, descricao: s.descricao, data: s.data, valor: s.valor,
      validade: s.validade, tecnico: s.tecnico, forma: s.forma };
    const LISTA = [
      ['orcamento', 'Orçamento'], ['agendamento', 'Agendamento'], ['relatorio', 'Relatório'], ['recibo', 'Recibo']
    ];
    const j = App.janela(
      '<h2>Mandar no WhatsApp</h2>' +
      '<p class="dica" style="margin-top:0">Para ' + esc(c.nome || 'o cliente') +
        (c.telefone ? ' · ' + esc(c.telefone) : '') + '</p>' +
      '<label for="wTipo">Mensagem</label><select id="wTipo">' +
        LISTA.map(x => '<option value="' + x[0] + '"' + (x[0] === o.tipo ? ' selected' : '') + '>' + x[1] + '</option>').join('') +
      '</select>' +
      '<label for="wTexto">Texto (pode mudar antes de enviar)</label>' +
      '<textarea id="wTexto" rows="9"></textarea>' +
      '<div class="msg hide" id="wMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="wAbrir">' + Icone.svg('whatsapp') + ' Abrir no WhatsApp</button>' +
      '<button type="button" class="bt sec2" id="wFechar">Fechar</button>' +
      '<p class="dica">' + (numero(c.telefone)
        ? 'O WhatsApp abre na conversa do cliente. Os documentos em PDF você anexa na conversa.'
        : 'Este cliente está sem telefone: o WhatsApp abre para você escolher o contato.') + '</p>'
    );
    const sel = j.el.querySelector('#wTipo');
    const area = j.el.querySelector('#wTexto');
    const msg = j.el.querySelector('#wMsg');
    const pinta = () => { area.value = texto(sel.value, base); };
    sel.addEventListener('change', pinta);
    pinta();
    j.el.querySelector('#wFechar').addEventListener('click', j.fechar);
    j.el.querySelector('#wAbrir').addEventListener('click', () => {
      if (!abrir(c.telefone, area.value)) {
        msg.textContent = 'O navegador bloqueou a janela do WhatsApp. Libere os pop-ups e tente de novo.';
        msg.className = 'msg err';
      }
    });
  }

  return { tratamento, chamar, ola, periodo, assinatura, texto, numero, link, abrir, janela, ehEmpresa };
})();
