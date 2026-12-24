const CACHE_VERSION = 'ft-v1.2.210';
const CACHE_PREFIX = 'fit-trainer-';
const CACHE_NAME = 'fit-trainer-' + CACHE_VERSION;
const RELEASE_HASHES = {
  "./index.html": "3a5e3daf253a3ec18cf04c9f03d351a24e60fbaa39434c7b3501388e033f79bb",
  "./css/app.css?v=1.2.210": "09a3c248c1cc443bcbbb099741b53f7b4901ef5be44bf2994b4354f0bc591ed4",
  "./js/core.js?v=1.2.210": "f27cd76dc582201443af9520e2ce139ae97debb5645b29217f97633aa322d333",
  "./js/analytics.js?v=1.2.210": "b40606781d5a7438b5193f713769ad8d69fe0f2efafdde6db67496aab4bfffae",
  "./js/run-journal.js?v=1.2.210": "01f3cf0325e8430a7b1b8b00ba0433568b9159217f585f4a2c7deb93c10a8032",
  "./js/history-store.js?v=1.2.210": "0b3036b6050d708563f496283b7a47b60a4bb988cf8a7657632f5ad4494eb9e4",
  "./js/formatters.js?v=1.2.210": "4c0478e25a4a09902e46a35474eb2b8a468118597bf12c7c46553ff40eef03ce",
  "./js/migration.js?v=1.2.210": "cf688a357b7e789f382c212a2151ac1f218c30344086f451ff9f6b16cc79240e",
  "./js/import.js?v=1.2.210": "12d9ab5ef3845d08f0ecde102c08970b3b6826a7315ade1122da80b630ffe641",
  "./js/watch-push.js?v=1.2.210": "8ca9c1f6f87786b17eef1705ab673eb264afe8958cef1416fb531a4e670808d9",
  "./js/energy-display.js?v=1.2.210": "b75c70b3718e7c3507b890a4df59e41d17e1dcad5e67ee4ac741d028be05cb2f",
  "./js/local-voice.js?v=1.2.210": "8bd0c307da42fd9c019512a48fee64b72fd85a8a73849f7006588630d27425cd",
  "./js/comparison.js?v=1.2.210": "ae728f6296b98ce0d7fe65c3d5ff6f20bf89ae892bf9c6f3017459be476384f2",
  "./js/app-platform.js?v=1.2.210": "c043883a23c81b64ae2d22382017b9ff160dcd734901cd8b4503383fba82b751",
  "./js/app-data.js?v=1.2.210": "60b73077aa7148b00ec2d8cc777d313ad303d967b2b8a4592b101ed5b955d862",
  "./js/app-activity.js?v=1.2.210": "115fd2f46439d9bfdcf5df5938a116518fb76733033eae893b7128330418cb89",
  "./js/app-session.js?v=1.2.210": "35b685085557e9599721ae01cc01a6e2f833f63404246a89e4bde76061bcf00b",
  "./js/app-reminders.js?v=1.2.210": "93e107b774e254349b5c21076d11d73d50c30d9e7912b7454f04039dbfed056c",
  "./js/app-appearance.js?v=1.2.210": "ceb4cdb9bd7f35386b64d0743f1a2522b60124c16155a333f2d8e805bbdf34ca",
  "./js/app-timers.js?v=1.2.210": "9f626213d1af68ac5b294d6634ea1dbf9e6399447561ce465fe546f23e07bf89",
  "./js/app-navigation.js?v=1.2.210": "4b00a07a851459c2347453f27b0b297da875dacf9eb5c3374548816e3891ca29",
  "./js/app-programs.js?v=1.2.210": "20ac91540b2cdc29970949f1dcbe5600abecdc8f8f3723d71b4bb215c5d89829",
  "./js/app-measurements.js?v=1.2.210": "af7613b1852f6ae920edc66036791b3d4a828c6705ca90e19dd3089ff1c8db1d",
  "./js/app-workouts.js?v=1.2.210": "42b6bad6b497ce8c92a04030ae5241d24502867567f5b0aebe314d149cf76c6a",
  "./js/app-run-ui.js?v=1.2.210": "729f0d19c5f946ed50c92dc9ce1b7ec3d67f44acab33ca31903e35611ec999b0",
  "./js/app-quick-start.js?v=1.2.210": "f8563960e2c5a22e3e0ac8b57ae29a5bee232e11cac2be40e9fbe4429e8f4faa",
  "./js/app-history.js?v=1.2.210": "714305eae13746447f2ed88e56223c373e6b1be1683422ddaff6aae26834693a",
  "./js/app-settings.js?v=1.2.210": "98f5bbf8b0dc161e41bfdfd1593137d768d0b52259ba70805846d2a16e02e598",
  "./js/app.js?v=1.2.210": "2af4422f663a6f6da4864186b598bc6075a1da98a550785bec4d68a45b9f6eba",
  "./js/ui-icons.js?v=1.2.210": "8d398b3b738e21bfa7614892f772488a4b4de0413d23b3e287c21e67eecb0934",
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

// A focused client receives the destination without being reloaded. A cold
// launch carries the same destination in the application URL.
self.addEventListener('notificationclick', (event) => {
  const notification=event.notification;
  notification.close();
  event.waitUntil((async()=>{
    const scope=self.registration.scope;
    const tag=String(notification.data?.tag||notification.tag||'').slice(0,200);
    const route=/^ft-(?:timer|periodic|over-end|over|work|rest|warmup|water|warning|next|pause|start|resume|finish|summary|pr|plan|digest|measure|streak|backup)-/.test(tag);
    const clickId=String(Date.now())+'-'+Math.random().toString(36).slice(2);
    const message={type:'FT_PUSH_OPEN',tag,clickId};
    const list=await clients.matchAll({type:'window',includeUncontrolled:true});
    for(const client of list){
      if(typeof client.focus!=='function'||typeof client.url!=='string'||!client.url.startsWith(scope))continue;
      try{
        const focused=await client.focus();
        if(route)(focused||client).postMessage(message);
        return;
      }catch(e){ /* Try another client or open a fresh one. */ }
    }
    if(clients.openWindow){
      if(!route)return clients.openWindow(scope);
      const url=new URL(scope);
      url.searchParams.set('ftpush',tag);url.searchParams.set('ftclick',clickId);
      return clients.openWindow(url.href);
    }
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
  if(event.data?.type==='FT_APP_VERSION')event.ports?.[0]?.postMessage({version:CACHE_VERSION.replace(/^ft-v/,'')});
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
    tag:String(payload.tag || 'ft-push').slice(0,100),
    data:{tag:String(payload.tag||'ft-push').slice(0,200)}
  }));
});
