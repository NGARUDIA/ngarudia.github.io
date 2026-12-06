/* =====================================================================================
   sw.js — o service worker que deixa o app ser instalado no celular.
   Ele NÃO guarda cópia das telas nem dos dados: o banco precisa estar sempre atualizado.
   Sem cache, cada abertura busca a versão nova no GitHub Pages.
   ===================================================================================== */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', evento => evento.waitUntil(self.clients.claim()));
self.addEventListener('fetch', () => { /* deixa o navegador buscar na rede, como sempre */ });
