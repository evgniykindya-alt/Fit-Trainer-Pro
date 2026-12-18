const CACHE_VERSION = 'ft-v1.2.191';
const CACHE_PREFIX = 'fit-trainer-';
const CACHE_NAME = 'fit-trainer-' + CACHE_VERSION;
const RELEASE_HASHES = {
  "./index.html": "1d37d8a0675c79b54b8d3ac7b71086025acac9453b33f55e45374635b1246c05",
  "./css/app.css?v=1.2.191": "eb7fef5118ac53cfa230884b2c05071c2952b94b54c053194bb58dd528a48c79",
  "./js/core.js?v=1.2.191": "12f6b7f71f859064845cc880de344c7adca90d53c1edc413ca595c4ab0e52640",
  "./js/analytics.js?v=1.2.191": "408f703644f790ea5dbc011b67527a23f963e820ca87aac628cf5914c832a75f",
  "./js/run-journal.js?v=1.2.191": "375075e505aae4f7aca30c57279184c0404d223bd94bd6a7a0de094a722aeba8",
  "./js/history-store.js?v=1.2.191": "0b3036b6050d708563f496283b7a47b60a4bb988cf8a7657632f5ad4494eb9e4",
  "./js/formatters.js?v=1.2.191": "f3ced2256cc28258d208bebcb64cf4abce524619b03da0e432bb266c3c9a285a",
  "./js/migration.js?v=1.2.191": "cf688a357b7e789f382c212a2151ac1f218c30344086f451ff9f6b16cc79240e",
  "./js/import.js?v=1.2.191": "f585192abfc96f60a104c063f7c64e37a9298080817cbd8be787ef4e87f01384",
  "./js/watch-push.js?v=1.2.191": "35eda254a85ada0209253e92cbe760786e7c9319664dcc2bcdfde88602d6831c",
  "./js/energy-display.js?v=1.2.191": "b75c70b3718e7c3507b890a4df59e41d17e1dcad5e67ee4ac741d028be05cb2f",
  "./js/local-voice.js?v=1.2.191": "2cd4481d586892a24d49aee756cdde56822df30cd74bdb5164a5d45d5e5ec64a",
  "./js/comparison.js?v=1.2.191": "c9f153dffb55e988fa4d883be14b94066b8910a9f14dd8ddb91647b789534189",
  "./js/app-platform.js?v=1.2.191": "21bfdc7577b44ee07578fbd3d6c27004f569d79a2b640746228f13883748c127",
  "./js/app-data.js?v=1.2.191": "c73b2c4d53b4bd5604bf3eb396e6b95ce8585ee74fad032236703893e8351e87",
  "./js/app-activity.js?v=1.2.191": "f0ec3a1ae2150313ebe452a5cb1926d2459c246d86f967dcbf8b27a8f351bd25",
  "./js/app-session.js?v=1.2.191": "c608adb67bb4a2838e5b022a0b6fed4bcc43d834bea4143e4eeae97db50b51f7",
  "./js/app-reminders.js?v=1.2.191": "c25208d259c4498b43b54113821feb667851440d27203f36e84e359905290c55",
  "./js/app-appearance.js?v=1.2.191": "a9d256a3c7c7d175ac0e85bb37598b5e4017872d457b4f27f57557eb031be726",
  "./js/app-timers.js?v=1.2.191": "69de50e4ab1e854b4e30904c4575eb9038d475b9e851d27b33f4826ee6ebafc5",
  "./js/app-navigation.js?v=1.2.191": "38b77687e3eef8a69a8a85490c4544e66f984e65bf07346452b078d90309b546",
  "./js/app-programs.js?v=1.2.191": "20ac91540b2cdc29970949f1dcbe5600abecdc8f8f3723d71b4bb215c5d89829",
  "./js/app-measurements.js?v=1.2.191": "af7613b1852f6ae920edc66036791b3d4a828c6705ca90e19dd3089ff1c8db1d",
  "./js/app-workouts.js?v=1.2.191": "7fe662208f41ce537d3940d5b70bcaf2f40e7c9c378bb8897b23b6542cbabe8a",
  "./js/app-run-ui.js?v=1.2.191": "38827206a4f682ae3576687d8facf613ef3e6b7c0b2eb72e3fc97578872448f7",
  "./js/app-quick-start.js?v=1.2.191": "0d7c51c009a696c4f9d1fa8413569344cc14dc9aca95e762b8cabc081ca34c8d",
  "./js/app-history.js?v=1.2.191": "233de868c99740be210f17442b2f44ac57e80a13d4746bc8eec3df3c486db77b",
  "./js/app-settings.js?v=1.2.191": "1cf295f2dd20c2c3a7d6d50b2e0a5ce6d40840b3d0ecb567daaabefa061a60cf",
  "./js/app.js?v=1.2.191": "9874734507ad107a9935ca1355df59f0800b1d8bef668a294f78850c0e149a04",
  "./js/ui-icons.js?v=1.2.191": "8d398b3b738e21bfa7614892f772488a4b4de0413d23b3e287c21e67eecb0934",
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
