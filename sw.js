const CACHE_VERSION = 'ft-v1.2.172';
const CACHE_PREFIX = 'fit-trainer-';
const CACHE_NAME = 'fit-trainer-' + CACHE_VERSION;
const PRECACHE_URLS = ['./', './index.html', './css/app.css', './js/app.js', './js/watch-push.js', './js/ui-icons.js', './js/import.js', './js/migration.js', './js/core.js', './js/analytics.js', './js/formatters.js', './js/history-store.js', './js/run-journal.js', './sw.js', './manifest.json', './manifest.json?v=120', './icons/fit-icon-180-v120.png', './icons/fit-icon-192-v120.png', './icons/fit-icon-512-v120.png'];
const NAV_TIMEOUT_MS = 1500;

self.addEventListener('install', (event) => {
  // Новый worker остаётся waiting до явного безопасного обновления из приложения.
  event.waitUntil(
    caches.open(CACHE_NAME).then(cache => cache.addAll(PRECACHE_URLS.map(url => new Request(url, {cache:'reload'}))))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX) && k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

function isNav(req) {
  if (req.mode === 'navigate') return true;
  const accept = req.headers.get('accept') || '';
  return accept.includes('text/html');
}

function putCache(req, res) {
  if (!res || !res.ok) return;
  const len = res.headers.get('content-length');
  if (len !== null && Number(len) < 500) return;
  const copy = res.clone();
  caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
}

async function matchShell(req) {
  // Не читаем кэш других приложений, размещённых на том же origin.
  const cache = await caches.open(CACHE_NAME);
  return (
    (await cache.match(req)) ||
    (await cache.match('./index.html')) ||
    (await cache.match('./')) ||
    (await cache.match('/index.html')) ||
    null
  );
}

function fetchTimeout(req, ms) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  return fetch(req, { signal: ctrl.signal })
    .then((res) => { clearTimeout(t); return res; })
    .catch((err) => { clearTimeout(t); throw err; });
}

async function isGoodHtml(res) {
  if (!res || !res.ok) return false;
  try {
    const text = await res.clone().text();
    if (!text || text.length < 800) return false;
    if (!/<html/i.test(text)) return false;
    if (/<title>\s*404/i.test(text)) return false;
    return true;
  } catch (e) {
    return false;
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  if (url.origin !== self.location.origin) return;

  event.respondWith((async()=>{
    const cache=await caches.open(CACHE_NAME);
    const cached=await cache.match(req);
    if(cached)return cached;
    if(isNav(req)){const shell=await matchShell(req);if(shell)return shell;}
    return fetch(req).catch(()=>new Response('Offline',{status:504}));
  })());
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow('./');
    })
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data && event.data.type === 'CLEAR_CACHES') {
    event.waitUntil(
      caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith(CACHE_PREFIX)).map((k) => caches.delete(k))))
    );
  }
});

self.addEventListener('push', event => {
  let payload = {};
  try { payload = event.data?.json() || {}; } catch(e) {}
  // iOS already supplies the web app name as the sender. Keep the title about the event.
  const incomingTitle = String(payload.title || '').trim();
  const isTest = payload.tag === 'ft-test';
  const genericTitle = !incomingTitle || /^fit\s*trainer(?:\s*pro)?$/i.test(incomingTitle);
  let title = (isTest ? 'Проверка подключения' : genericTitle ? 'Уведомление' : incomingTitle).slice(0,100);
  let body = isTest ? 'Уведомления работают.' : String(payload.body || '');
  const group = String(payload.tag||'').startsWith('ft-plan-plan-group-') && body.match(/^(\d+) (тренировка|тренировки|тренировок):\n/);
  if(group){title='По программе: '+group[1]+' '+group[2];body=body.slice(group[0].length);}
  else if(String(payload.tag||'').startsWith('ft-plan-'))title='Тренировка по программе';
  else if(String(payload.tag||'').startsWith('ft-streak-'))title='Сохраните серию тренировок';
  event.waitUntil(self.registration.showNotification(title, {
    body:body.slice(0,200),
    icon:'./icons/fit-icon-192-v120.png',
    tag:String(payload.tag || 'ft-push').slice(0,100)
  }));
});
