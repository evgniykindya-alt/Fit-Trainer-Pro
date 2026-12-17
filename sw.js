const CACHE_VERSION = 'ft-v1.2.187';
const CACHE_PREFIX = 'fit-trainer-';
const CACHE_NAME = 'fit-trainer-' + CACHE_VERSION;
const RELEASE_HASHES = {
  "./index.html": "572927417f94ca8b2d1a52fcd3a78de525238a6bc64b393f552799545b12df27",
  "./css/app.css?v=1.2.187": "cfa07c4bb2561296ef4cadb2912b0c98e797cbe6f3925cb17ce1a7529f891e1d",
  "./js/core.js?v=1.2.187": "ebd940d65d1d3d170767e650f4471449d881ba1d49a9d7113d64609e33086e8d",
  "./js/analytics.js?v=1.2.187": "408f703644f790ea5dbc011b67527a23f963e820ca87aac628cf5914c832a75f",
  "./js/run-journal.js?v=1.2.187": "375075e505aae4f7aca30c57279184c0404d223bd94bd6a7a0de094a722aeba8",
  "./js/history-store.js?v=1.2.187": "0b3036b6050d708563f496283b7a47b60a4bb988cf8a7657632f5ad4494eb9e4",
  "./js/formatters.js?v=1.2.187": "f3ced2256cc28258d208bebcb64cf4abce524619b03da0e432bb266c3c9a285a",
  "./js/migration.js?v=1.2.187": "17843748c16ddf6ff7b0484bb5226301d51a910d40ba67a78cc9a8e38655cb0b",
  "./js/import.js?v=1.2.187": "a82a2a07ca336e6c74cc277d166631b2be664df63c562ab9aaf7e22563320d15",
  "./js/watch-push.js?v=1.2.187": "e42b530a4973f3a6e3e17ec96213e4d89f89fc416af4ad917bd5ecf2f37120f2",
  "./js/energy-display.js?v=1.2.187": "102bc19657edfab2c9b290b1db2461708e2481baffb695a90a2b510188d7d159",
  "./js/local-voice.js?v=1.2.187": "7305a51a1f3446ba12f4dcb51d35e1505b011cb565a1623d7aac9205023a8085",
  "./js/comparison.js?v=1.2.187": "c9f153dffb55e988fa4d883be14b94066b8910a9f14dd8ddb91647b789534189",
  "./js/app-platform.js?v=1.2.187": "21bfdc7577b44ee07578fbd3d6c27004f569d79a2b640746228f13883748c127",
  "./js/app-data.js?v=1.2.187": "39c48f1779e21f8ceacfbe10e6d0a11066bcac75b8a5a448d36bea6268d73ef6",
  "./js/app-activity.js?v=1.2.187": "f0ec3a1ae2150313ebe452a5cb1926d2459c246d86f967dcbf8b27a8f351bd25",
  "./js/app-session.js?v=1.2.187": "285e9e82fc07d1f6e12c14c37e36aa3984a8c15fbc5ac17380210b99b095e977",
  "./js/app-reminders.js?v=1.2.187": "c25208d259c4498b43b54113821feb667851440d27203f36e84e359905290c55",
  "./js/app-appearance.js?v=1.2.187": "b90a58562b2ec4573d3d9330c331a376e7cc1b004640f822602750e9783d684d",
  "./js/app-timers.js?v=1.2.187": "8fa718145e113c734ed2663f02ca6d51531c7f7a3e47a2be27fa7505e2679337",
  "./js/app-navigation.js?v=1.2.187": "38b77687e3eef8a69a8a85490c4544e66f984e65bf07346452b078d90309b546",
  "./js/app-programs.js?v=1.2.187": "20ac91540b2cdc29970949f1dcbe5600abecdc8f8f3723d71b4bb215c5d89829",
  "./js/app-measurements.js?v=1.2.187": "af7613b1852f6ae920edc66036791b3d4a828c6705ca90e19dd3089ff1c8db1d",
  "./js/app-workouts.js?v=1.2.187": "2038e4a4760f7678c3e3c0c7cbee91e9dc533edd52b69aaab0371ead55e0e926",
  "./js/app-run-ui.js?v=1.2.187": "338ab515247e32dfebe1b5f475aef13cde8094869ab3411b107b1daf0a9639cf",
  "./js/app-quick-start.js?v=1.2.187": "536c08c80350cd28ec3f20fa81d53cdd0dc51809bbbc27319be50d035719e85f",
  "./js/app-history.js?v=1.2.187": "6b0e9efaec53d5ef8c17f88c3b32c702ef57b62d4cfad468725fe377e090f648",
  "./js/app-settings.js?v=1.2.187": "77a3aa816e75d39ec361db078d9adb2d0ee41e17fade6f1e272ace713255a125",
  "./js/app.js?v=1.2.187": "5aadbaaf3de9785baabd876dbf2931fe6e739daab6f776fb376b6fe553dcc9a2",
  "./js/ui-icons.js?v=1.2.187": "8d398b3b738e21bfa7614892f772488a4b4de0413d23b3e287c21e67eecb0934",
  "./voice/cis-v1/worker.js": "24c74d56a832ee79bc59724f6796c4054a71b4633da008d04bae44304e4543ab",
  "./voice/cis-v1/ort.min.js": "96bdb67b0bdc60a84488e74783ed14a2b1f841989710e0dfd9db9131ba1d4dff",
  "./voice/cis-v1/silero-lib.js": "84aee2ec2ae8886a1b6d90da3fcae8aff8b2be7c68848c0222005d4bdd6642ed",
  "./voice/cis-v1/assets.json": "228af410f7be2ecc5d917b0538fbe88581edaebd845afb8c94f23cd9d17660f7"
};
const PRECACHE_URLS = ['./manifest.json', './manifest.json?v=120', './icons/fit-icon-180-v120.png', './icons/fit-icon-192-v120.png', './icons/fit-icon-512-v120.png'];

async function installRelease() {
  const cache=await caches.open(CACHE_NAME);
  try {
    // Не активируем сборку, если Pages/CDN отдали файлы от другой версии.
    for(const [url,expected] of Object.entries(RELEASE_HASHES)){
      const response=await fetch(new Request(url,{cache:'reload'}));
      if(!response.ok)throw Error('Release unavailable: '+url);
      const bytes=await response.clone().arrayBuffer();
      const actual=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
      if(actual!==expected)throw Error('Release mismatch: '+url);
      if(url==='./index.html')await cache.put('./',response.clone());
      await cache.put(url,response);
    }
    await cache.addAll(PRECACHE_URLS.map(url=>new Request(url,{cache:'reload'})));
  } catch(error) {
    await caches.delete(CACHE_NAME);
    throw error;
  }
}
self.addEventListener('install', event => event.waitUntil(installRelease()));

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
        if ('focus' in client && typeof client.url==='string' && client.url.startsWith(self.registration.scope)) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow(self.registration.scope);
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
