/* =====================================================================================
   sw.js — o service worker que deixa o app ser instalado no celular.
   Ele NÃO guarda cópia das telas nem dos dados: o banco precisa estar sempre atualizado.
   Sem cache, cada abertura busca a versão nova no GitHub Pages.
   ===================================================================================== */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', evento => evento.waitUntil(self.clients.claim()));
// A página principal sempre é conferida no servidor (cache: 'no-cache'), para o app instalado
// não ficar preso numa versão antiga. O resto vai pela rede normal; os arquivos levam ?v=versão.
self.addEventListener('fetch', evento => {
  const req = evento.request;
  if (req.mode !== 'navigate') return;
  evento.respondWith(fetch(req, { cache: 'no-cache' }).catch(() => fetch(req)));
});
