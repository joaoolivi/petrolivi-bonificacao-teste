/* Service worker do app de teste: guarda as telas para abrir rápido e mostra os avisos.
   Não guarda nada do Supabase (dados e fotos vão sempre pela rede). */
const CACHE = 'bonif-v9';
const ARQUIVOS = ['./', './index.html', './app.js', './motor.js', './config.js', './demo-dados.js', './demo-extra.js', './vendor/zxing.min.js', './leitor-gescor.js',
  './manifest.webmanifest', './icone-192.png', './icone-512.png', './icone-512-mascara.png', './icone-180.png', './logo-petrolivi.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin) return;
  // rede primeiro; sem internet, usa a cópia
  e.respondWith(fetch(e.request).then(r => { const c = r.clone(); caches.open(CACHE).then(k => k.put(e.request, c)); return r; })
    .catch(() => caches.match(e.request)));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(l => (l[0] ? l[0].focus() : self.clients.openWindow('./index.html'))));
});
// Fase 2 (aviso com o app fechado): o Supabase manda um push e este trecho mostra.
self.addEventListener('push', e => {
  let d = {}; try { d = e.data.json(); } catch (x) { d = { titulo: 'Bonificação', corpo: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.titulo || 'Bonificação', { body: d.corpo || '', icon: 'icone-192.png' }));
});
