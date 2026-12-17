const CACHE_VERSION = 'ft-v1.2.183';
const CACHE_PREFIX = 'fit-trainer-';
const CACHE_NAME = 'fit-trainer-' + CACHE_VERSION;
const RELEASE_HASHES = {
  "./index.html": "7695b4c581a83efaed78425dc084f6c4d66b42de242b08cf55a49f03d323cbf6",
  "./css/app.css?v=1.2.183": "b682cf85dd8ad5d682a3072a99c2e2f5ac7b054347e7f099ec6b6c5175035c9b",
  "./js/core.js?v=1.2.183": "ebd940d65d1d3d170767e650f4471449d881ba1d49a9d7113d64609e33086e8d",
  "./js/analytics.js?v=1.2.183": "408f703644f790ea5dbc011b67527a23f963e820ca87aac628cf5914c832a75f",
  "./js/run-journal.js?v=1.2.183": "56d514d764e86719cd51791ea604802fe6967392ab6900fc833803b581b68108",
  "./js/history-store.js?v=1.2.183": "0b3036b6050d708563f496283b7a47b60a4bb988cf8a7657632f5ad4494eb9e4",
  "./js/formatters.js?v=1.2.183": "f3ced2256cc28258d208bebcb64cf4abce524619b03da0e432bb266c3c9a285a",
  "./js/migration.js?v=1.2.183": "17843748c16ddf6ff7b0484bb5226301d51a910d40ba67a78cc9a8e38655cb0b",
  "./js/import.js?v=1.2.183": "a82a2a07ca336e6c74cc277d166631b2be664df63c562ab9aaf7e22563320d15",
  "./js/watch-push.js?v=1.2.183": "288c912e582e196715b7cac34b807f99e8dd6541cebf3115f42708a3dc5fa2c6",
  "./js/energy-display.js?v=1.2.183": "102bc19657edfab2c9b290b1db2461708e2481baffb695a90a2b510188d7d159",
  "./js/local-voice.js?v=1.2.183": "2463443499bea4ae28a4597107a277a94cb2a5082366e6eafae40e049746c6d6",
  "./js/comparison.js?v=1.2.183": "c9f153dffb55e988fa4d883be14b94066b8910a9f14dd8ddb91647b789534189",
  "./js/app-platform.js?v=1.2.183": "21bfdc7577b44ee07578fbd3d6c27004f569d79a2b640746228f13883748c127",
  "./js/app-data.js?v=1.2.183": "4cd3daecda02960c19b35ec8bced41ac45b9b6e0418a58c71d55774bb8111a00",
  "./js/app-activity.js?v=1.2.183": "f0ec3a1ae2150313ebe452a5cb1926d2459c246d86f967dcbf8b27a8f351bd25",
  "./js/app-session.js?v=1.2.183": "4515109de0ecf896f7f0a5641c2b1e898a2c317e007d7e749d333f29f5d40af5",
  "./js/app-reminders.js?v=1.2.183": "c25208d259c4498b43b54113821feb667851440d27203f36e84e359905290c55",
  "./js/app-appearance.js?v=1.2.183": "b90a58562b2ec4573d3d9330c331a376e7cc1b004640f822602750e9783d684d",
  "./js/app-timers.js?v=1.2.183": "7db0a81781b5a212f44eb2a41cfab5e71e846d9f2d8724320e8cbf9e40f228c5",
  "./js/app-navigation.js?v=1.2.183": "eb57a5971c47ac31110ae156e99c23a701b9d0a28cbf2b308584d2307500e82c",
  "./js/app-programs.js?v=1.2.183": "20ac91540b2cdc29970949f1dcbe5600abecdc8f8f3723d71b4bb215c5d89829",
  "./js/app-measurements.js?v=1.2.183": "af7613b1852f6ae920edc66036791b3d4a828c6705ca90e19dd3089ff1c8db1d",
  "./js/app-workouts.js?v=1.2.183": "2038e4a4760f7678c3e3c0c7cbee91e9dc533edd52b69aaab0371ead55e0e926",
  "./js/app-run-ui.js?v=1.2.183": "338ab515247e32dfebe1b5f475aef13cde8094869ab3411b107b1daf0a9639cf",
  "./js/app-quick-start.js?v=1.2.183": "858b170a23bcd8ffbdc3befbdc87d42e0b2926cef5ecc9afc61616eb29f1f205",
  "./js/app-history.js?v=1.2.183": "2f63a6b3e45f1dd713fcb71f9e5f8a1ce3d4325e67c32ac7a6888dd2628eaf91",
  "./js/app-settings.js?v=1.2.183": "77a3aa816e75d39ec361db078d9adb2d0ee41e17fade6f1e272ace713255a125",
  "./js/app.js?v=1.2.183": "7df8ebdcd646cef890fd6ac6f312cc6b1721ef7712c8c1bc2c825d94867a3266",
  "./js/ui-icons.js?v=1.2.183": "8d398b3b738e21bfa7614892f772488a4b4de0413d23b3e287c21e67eecb0934"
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
