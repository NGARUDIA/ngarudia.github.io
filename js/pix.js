/* =====================================================================================
   pix.js — o PIX "copia e cola" (BR Code) e o QR Code, no próprio navegador.
   Usado no orçamento, no recibo e no botão "Cobrar no PIX" do lançamento a receber.
   A lógica do BR Code é a mesma do sistema antigo (gas/Documentos.gs e DocumentosFase4.gs):
     • CRC16-CCITT (polinômio 0x1021, começa em 0xFFFF);
     • campos EMV: 00 versão, 26 conta PIX, 52, 53 moeda, 54 valor, 58 país,
       59 nome do recebedor, 60 cidade e 62/05 identificador;
     • o QR é desenhado pela biblioteca qrcode.js (qrcode-generator, MIT).
   Nada sai para a internet: o código é montado aqui e o QR é uma imagem local.
   ===================================================================================== */
const Pix = (() => {
  const esc = App.esc;
  let empresaCache = null;

  // ---------- BR Code (PIX) ----------
  function crc16(s) {
    let crc = 0xFFFF;
    for (let i = 0; i < s.length; i++) {
      crc ^= s.charCodeAt(i) << 8;
      for (let j = 0; j < 8; j++) {
        crc = (crc & 0x8000) ? ((crc << 1) ^ 0x1021) & 0xFFFF : (crc << 1) & 0xFFFF;
      }
    }
    return ('000' + crc.toString(16).toUpperCase()).slice(-4);
  }

  function campo(id, valor) {
    const v = String(valor == null ? '' : valor);
    return id + ('0' + v.length).slice(-2) + v;
  }

  // CPF/CNPJ/telefone digitados com ponto, traço e barra viram só números (o banco exige).
  // E-mail e chave aleatória ficam como estão. O "+" do telefone internacional é mantido.
  function chaveLimpa(c) {
    const t = String(c || '').trim();
    if (/^[\d.\-/()\s+]+$/.test(t)) return (t.charAt(0) === '+' ? '+' : '') + t.replace(/\D/g, '');
    return t;
  }

  function semAcento(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }

  // O BR Code só aceita letras/números no nome (até 25) e letras/espaço na cidade (até 15).
  function nomeRecebedor(nome) {
    return semAcento(nome).toUpperCase().replace(/[^A-Z0-9 ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 25) ||
      'NG AR CONDICIONADO';
  }

  function cidadeRecebedor(cidade) {
    return semAcento(cidade).toUpperCase().replace(/[^A-Z ]/g, '').replace(/\s+/g, ' ').trim().slice(0, 15) ||
      'UBERLANDIA';
  }

  // Monta o "copia e cola". opcoes: { valor, chave, nome, cidade, txid }
  function payload(opcoes) {
    const o = opcoes || {};
    const chave = chaveLimpa(o.chave);
    if (!chave) throw new Error('Cadastre a chave PIX em Configurações > Empresa.');
    const valor = Number(o.valor);
    const tx = String(o.txid || '***').replace(/[^A-Za-z0-9]/g, '').slice(0, 25) || '***';
    const p =
      campo('00', '01') +
      campo('26', campo('00', 'br.gov.bcb.pix') + campo('01', chave)) +
      campo('52', '0000') +
      campo('53', '986') +
      (valor > 0 ? campo('54', valor.toFixed(2)) : '') +
      campo('58', 'BR') +
      campo('59', nomeRecebedor(o.nome)) +
      campo('60', cidadeRecebedor(o.cidade)) +
      campo('62', campo('05', tx)) +
      '6304';
    return p + crc16(p);
  }

  // QR Code como imagem (data URL). Sem a biblioteca, devolve ''.
  function qrImagem(texto, tamanho) {
    try {
      if (typeof qrcode !== 'function') return '';
      const q = qrcode(0, 'M');
      q.addData(String(texto));
      q.make();
      return q.createDataURL(tamanho || 6, 2);
    } catch (e) {
      return '';
    }
  }

  // ---------- dados da empresa ----------
  async function empresa() {
    if (empresaCache) return empresaCache;
    try {
      empresaCache = await BD.empresa();
    } catch (e) {
      throw new Error('Não deu para ler os dados da empresa. Confira se o sql/14-financeiro.sql já rodou. (' +
        (e.message || e) + ')');
    }
    if (!empresaCache) empresaCache = { nome: 'NG Ar Condicionado' };
    return empresaCache;
  }

  function limparCache() { empresaCache = null; }

  // Bloco do PIX que entra no orçamento e no recibo (HTML do documento A4).
  // Devolve '' quando a empresa ainda não tem chave PIX, para o documento sair sem o bloco.
  function blocoHTML(valor, e, opcoes) {
    const emp = e || {};
    if (!emp.pix) return '';
    let pl = '';
    try {
      pl = payload({
        valor: valor,
        chave: emp.pix,
        nome: emp.nome,
        cidade: emp.pix_cidade,
        txid: (opcoes && opcoes.txid) || '***'
      });
    } catch (x) {
      return '';
    }
    const qr = qrImagem(pl, 5);
    return '<div class="pixBloco">' +
      (qr ? '<img src="' + qr + '" alt="QR Code PIX">' : '') +
      '<div><b>Pague com PIX</b> · ' + esc(emp.nome || 'NG Ar Condicionado') +
        '<br>Chave: ' + esc(emp.pix) + ' · Valor: ' + esc(App.dinheiro(valor)) + '</div>' +
      '<div class="pixCopiaTxt">PIX copia e cola: ' + esc(pl) + '</div>' +
    '</div>';
  }

  // ---------- janela "Cobrar no PIX" ----------
  function primeiroNome(nome) {
    return String(nome || '').trim().split(/\s+/)[0] || '';
  }

  // "55" + DDD + número, como o link do wa.me pede. Vazio quando não há telefone.
  function zapNumero(tel) {
    let d = String(tel || '').replace(/\D/g, '');
    if (!d) return '';
    if (d.length <= 11) d = '55' + d;
    return d;
  }

  function mensagem(dados) {
    const nome = primeiroNome(dados && dados.contato && dados.contato.nome);
    const empresaNome = (dados && dados.empresa) || 'NG Ar Condicionado';
    const descricao = String((dados && dados.descricao) || 'o serviço').trim();
    const valor = App.dinheiro(dados && dados.valor);
    // Sem o sexo no cadastro, "Sr(a)." não erra o tratamento de ninguém.
    const ola = nome ? 'Olá, Sr(a). ' + nome + '!' : 'Olá!';
    return ola + ' Segue o PIX da ' + empresaNome + ' referente a ' + descricao +
      ', no valor de ' + valor + '.\n\n' +
      'PIX copia e cola:\n' + dados.payload + '\n\n' +
      'Qualquer dúvida, é só chamar.';
  }

  async function copiar(texto) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(texto);
        return true;
      }
    } catch (e) { /* navegador antigo ou sem permissão: tenta o jeito de baixo */ }
    try {
      const t = document.createElement('textarea');
      t.value = texto;
      t.setAttribute('readonly', 'readonly');
      t.style.cssText = 'position:fixed;left:-9999px;top:0;';
      document.body.appendChild(t);
      t.select();
      const ok = document.execCommand('copy');
      t.remove();
      return ok;
    } catch (e) {
      return false;
    }
  }

  async function cobrar(opcoes) {
    const o = opcoes || {};
    const valor = Number(o.valor);
    if (!(valor > 0)) throw new Error('O lançamento precisa ter um valor para cobrar no PIX.');
    const emp = await empresa();

    if (!emp.pix) {
      const j = App.janela(
        '<h2>PIX ainda não configurado</h2>' +
        '<p>Para gerar o QR Code, cadastre a chave PIX em <b>Configurações &gt; Empresa</b>.</p>' +
        '<button type="button" class="bt pri" id="pixOk">Entendi</button>'
      );
      j.el.querySelector('#pixOk').addEventListener('click', j.fechar);
      return;
    }

    const pl = payload({
      valor: valor,
      chave: emp.pix,
      nome: emp.nome,
      cidade: emp.pix_cidade,
      txid: o.txid || '***'
    });
    const qr = qrImagem(pl, 7);
    const contato = o.contato || null;
    const texto = mensagem({
      contato: contato,
      empresa: emp.nome,
      descricao: o.descricao,
      valor: valor,
      payload: pl
    });
    const num = zapNumero(contato && contato.telefone);
    const zap = 'https://wa.me/' + (num || '') + '?text=' + encodeURIComponent(texto);

    const j = App.janela(
      '<h2>Cobrar no PIX</h2>' +
      '<div class="pixCaixa">' +
        (qr ? '<img src="' + qr + '" alt="QR Code PIX">' : '<p class="msg err">O QR Code não pôde ser desenhado neste navegador.</p>') +
        '<div class="pixValor">' + esc(App.dinheiro(valor)) + '</div>' +
        '<p class="dica">' + esc(emp.nome || 'NG Ar Condicionado') + ' · chave ' + esc(emp.pix) +
          (contato && contato.nome ? ' · ' + esc(contato.nome) : '') + '</p>' +
      '</div>' +
      '<label for="pixCod">PIX copia e cola</label>' +
      '<textarea id="pixCod" class="pixCod" readonly>' + esc(pl) + '</textarea>' +
      '<div class="msg hide" id="pixMsg" role="alert"></div>' +
      '<button type="button" class="bt pri" id="pixCopiar">Copiar código</button>' +
      '<button type="button" class="bt sec2" id="pixZap">' + Icone.svg('whatsapp') + ' Mandar no WhatsApp</button>' +
      '<button type="button" class="bt sec2" id="pixFechar">Fechar</button>' +
      '<p class="dica">' + (num
        ? 'O WhatsApp abre na conversa de ' + esc(contato.nome || 'o cliente') + ' com a mensagem pronta.'
        : 'Sem o telefone do cliente, o WhatsApp abre para você escolher o contato.') + '</p>'
    );
    const msg = j.el.querySelector('#pixMsg');
    j.el.querySelector('#pixFechar').addEventListener('click', j.fechar);
    j.el.querySelector('#pixCopiar').addEventListener('click', async () => {
      const ok = await copiar(pl);
      msg.textContent = ok ? 'Código copiado. É só colar no app do banco.' : 'Não deu para copiar sozinho. Selecione o código acima e copie.';
      msg.className = 'msg ' + (ok ? 'ok' : 'err');
    });
    j.el.querySelector('#pixZap').addEventListener('click', () => {
      const w = window.open(zap, '_blank');
      if (!w) {
        msg.textContent = 'O navegador bloqueou a janela do WhatsApp. Libere os pop-ups e tente de novo.';
        msg.className = 'msg err';
      }
    });
  }

  return { crc16, payload, qrImagem, blocoHTML, cobrar, empresa, limparCache };
})();
