/* =====================================================================================
   site.js — o site da NG que aparece na frente (tarefa 11).
   • Os textos de contato vêm da tabela empresa pela função pública site_dados() do banco.
     Sem banco (ou sem dado), ficam os textos que já estão no index.html.
   • O formulário "Pedir orçamento" grava um Pedido no quadro pela função pedido_site().
   • Caminho dos botões: #entrar (equipe) e #cliente (cliente) abrem o login de sempre.
   Nada de dado de cliente aqui: só o que a função pública devolve.
   ===================================================================================== */
const Site = (() => {
  const $ = id => document.getElementById(id);

  // Textos do site antigo. Servem de reserva quando o banco ainda não tem o dado.
  const PADRAO = {
    nome: 'NG Ar Condicionado LTDA',
    cnpj: '57.334.048/0001-53',
    telefone: '(34) 99777-7533',
    whatsapp: '5534997777533',
    email: 'ngarcondicionado25@gmail.com',
    endereco: 'Rua do Conde, 866, Pacaembu, Uberlândia/MG',
    instagram: ''
  };

  let dados = Object.assign({}, PADRAO);
  let carregou = false;      // já tentou buscar no banco
  let buscando = false;

  function visivel() {
    const el = $('telaSite');
    return !!el && !el.classList.contains('hide');
  }

  function soDigitos(t) { return String(t || '').replace(/\D/g, ''); }

  // "(34) 99777-7533" a partir dos dígitos; sem DDD reconhecido, devolve como veio.
  function foneBonito(t) {
    const d = soDigitos(t);
    if (d.length === 11) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 7) + '-' + d.slice(7);
    if (d.length === 10) return '(' + d.slice(0, 2) + ') ' + d.slice(2, 6) + '-' + d.slice(6);
    return String(t || '');
  }

  // Número do WhatsApp no formato do link wa.me (DDI 55 + DDD + número).
  function numeroZap() {
    let d = soDigitos(dados.whatsapp);
    if (d.length <= 11) d = '55' + d;
    return d;
  }

  function instaUsuario() {
    return String(dados.instagram || '')
      .trim()
      .replace(/^https?:\/\/(www\.)?instagram\.com\//i, '')
      .replace(/[/?#].*$/, '')
      .replace(/^@/, '');
  }

  // Troca cada <span data-ico="nome"> pelo desenho de linha do Icone (sem cor própria).
  function pintarIcones() {
    document.querySelectorAll('#telaSite [data-ico]').forEach(el => {
      el.innerHTML = Icone.svg(el.dataset.ico);
    });
  }

  // Escreve os dados na tela e monta os links (WhatsApp, telefone, e-mail, mapa, Instagram).
  function aplicar() {
    const fone = dados.telefone || foneBonito(dados.whatsapp);

    document.querySelectorAll('#telaSite [data-fone]').forEach(e => { e.textContent = fone; });
    document.querySelectorAll('#telaSite [data-site="nome"]').forEach(e => { e.textContent = dados.nome || PADRAO.nome; });
    document.querySelectorAll('#telaSite [data-cnpj]').forEach(e => { e.textContent = dados.cnpj || ''; });
    document.querySelectorAll('#telaSite [data-end]').forEach(e => { e.textContent = dados.endereco || ''; });
    document.querySelectorAll('#telaSite [data-email-txt]').forEach(e => { e.textContent = dados.email || ''; });

    const zap = 'https://wa.me/' + numeroZap() + '?text=';
    document.querySelectorAll('#telaSite [data-zap]').forEach(a => {
      a.href = zap + encodeURIComponent(a.dataset.zap || 'Olá!');
      a.target = '_blank';
      a.rel = 'noopener';
    });
    document.querySelectorAll('#telaSite [data-tel]').forEach(a => { a.href = 'tel:+' + numeroZap(); });
    document.querySelectorAll('#telaSite [data-email]').forEach(a => { a.href = 'mailto:' + (dados.email || ''); });
    document.querySelectorAll('#telaSite [data-mapa]').forEach(a => {
      a.href = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(dados.endereco || '');
    });

    const insta = instaUsuario();
    document.querySelectorAll('#telaSite [data-insta]').forEach(a => {
      if (!insta) { a.style.display = 'none'; return; }
      a.style.display = '';
      a.href = 'https://instagram.com/' + insta;
      const b = a.querySelector('b');
      if (b) b.textContent = '@' + insta;
    });
  }

  // Busca os dados uma vez; sem banco, os textos do index.html continuam valendo.
  async function carregar() {
    if (buscando || carregou) return;
    if (typeof BD === 'undefined' || !BD.configurado || !BD.temLib) { carregou = true; return; }
    buscando = true;
    try {
      const d = await BD.siteDados();
      if (d) {
        Object.keys(PADRAO).forEach(k => {
          if (d[k] !== null && d[k] !== undefined && String(d[k]).trim() !== '') dados[k] = String(d[k]).trim();
        });
        carregou = true;
        aplicar();
      }
    } catch (e) {
      /* sem internet ou banco fora: o site fica com os textos que já tem */
    } finally {
      buscando = false;
    }
  }

  function abrir() {
    const jaEstava = visivel();
    ['telaLogin', 'telaQr', 'telaApp'].forEach(id => {
      const el = $(id);
      if (el) el.classList.add('hide');
    });
    $('telaSite').classList.remove('hide');
    pintarIcones();
    aplicar();
    try { Tema.pinta(); } catch (e) { }
    if (!jaEstava) window.scrollTo(0, 0);
    carregar();
  }

  // ---------- formulário do site: vira um Pedido no quadro ----------
  function mensagem(txt, tipo) {
    const m = $('mSite');
    if (!m) return;
    m.textContent = txt || '';
    m.className = 'msg siteMsg ' + (tipo || 'err') + (txt ? '' : ' hide');
  }

  async function enviar(ev) {
    ev.preventDefault();
    const f = ev.target;
    const fd = new FormData(f);

    // Campo escondido: se o robô preencheu, finge que deu certo e não grava.
    if (String(fd.get('empresa') || '').trim() !== '') return mensagem('Recebemos seu pedido. A NG vai te chamar.', 'ok');

    const nome = String(fd.get('nome') || '').trim();
    const tel = String(fd.get('tel') || '').trim();
    const tipo = String(fd.get('tipo') || '').trim();
    const serv = String(fd.get('serv') || '').trim();
    const msg = String(fd.get('msg') || '').trim();

    if (nome.length < 2) return mensagem('Informe seu nome.');
    if (soDigitos(tel).length < 8) return mensagem('Informe um telefone com DDD.');
    if (!BD.configurado || !BD.temLib) return mensagem('O site não conseguiu falar com a NG agora. Chame no WhatsApp.', 'err');

    // O pedido guarda tudo na descrição: serviço, tipo de cliente e o recado da pessoa.
    const descricao = 'Serviço: ' + (serv || 'Não informado') + ' (' + (tipo || 'não informado') + ')' +
      (msg ? '\n\n' + msg : '');

    mensagem('');
    const b = $('siteEnviar');
    const texto = b.textContent;
    b.disabled = true;
    b.textContent = 'Enviando…';
    try {
      await BD.pedidoSite(nome, tel, descricao);
      f.reset();
      mensagem('Recebemos seu pedido! A NG vai te chamar no WhatsApp.', 'ok');
    } catch (e) {
      mensagem(e.message || 'Não deu para enviar agora. Tente de novo ou chame no WhatsApp.');
    } finally {
      b.disabled = false;
      b.textContent = texto;
    }
  }

  // ---------- enfeites do site ----------
  function ligarEnfeites() {
    const topo = $('siteTopo');
    if (topo) addEventListener('scroll', () => topo.classList.toggle('rolou', scrollY > 10), { passive: true });

    const menuBt = $('siteMenuBt');
    const nav = $('siteNav');
    if (menuBt && nav) {
      menuBt.addEventListener('click', () => {
        const aberto = nav.classList.toggle('aberto');
        menuBt.setAttribute('aria-expanded', aberto ? 'true' : 'false');
        menuBt.setAttribute('aria-label', aberto ? 'Fechar menu' : 'Abrir menu');
      });
      nav.querySelectorAll('a').forEach(a => a.addEventListener('click', () => {
        nav.classList.remove('aberto');
        menuBt.setAttribute('aria-expanded', 'false');
      }));
    }

    const form = $('siteOrc');
    if (form) form.addEventListener('submit', enviar);

    // Os blocos aparecem ao rolar (sem biblioteca).
    if ('IntersectionObserver' in window) {
      const obs = new IntersectionObserver(lista => lista.forEach(x => {
        if (x.isIntersecting) { x.target.classList.add('visto'); obs.unobserve(x.target); }
      }), { threshold: .12 });
      document.querySelectorAll('#telaSite .siteRevelar').forEach(el => obs.observe(el));
    } else {
      document.querySelectorAll('#telaSite .siteRevelar').forEach(el => el.classList.add('visto'));
    }

    pintarIcones();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligarEnfeites);
  else ligarEnfeites();

  return { abrir, visivel, pintarIcones };
})();
