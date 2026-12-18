const CACHE_VERSION = 'ft-v1.2.195';
const CACHE_PREFIX = 'fit-trainer-';
const CACHE_NAME = 'fit-trainer-' + CACHE_VERSION;
const RELEASE_HASHES = {
  "./index.html": "c0abb40cf9ca719b3ee1e84345101efa7a600ac5cacac7792411276185a04d55",
  "./css/app.css?v=1.2.195": "329b09a64b2cd123fff226e84ff26db4f7c52407a950f189c29eec926d11adc4",
  "./js/core.js?v=1.2.195": "550a15b60af38a82dfcee1292ad82c78fddeec8b49f5dabb6879f4b9cbc57bce",
  "./js/analytics.js?v=1.2.195": "b40606781d5a7438b5193f713769ad8d69fe0f2efafdde6db67496aab4bfffae",
  "./js/run-journal.js?v=1.2.195": "01f3cf0325e8430a7b1b8b00ba0433568b9159217f585f4a2c7deb93c10a8032",
  "./js/history-store.js?v=1.2.195": "0b3036b6050d708563f496283b7a47b60a4bb988cf8a7657632f5ad4494eb9e4",
  "./js/formatters.js?v=1.2.195": "4c0478e25a4a09902e46a35474eb2b8a468118597bf12c7c46553ff40eef03ce",
  "./js/migration.js?v=1.2.195": "cf688a357b7e789f382c212a2151ac1f218c30344086f451ff9f6b16cc79240e",
  "./js/import.js?v=1.2.195": "12d9ab5ef3845d08f0ecde102c08970b3b6826a7315ade1122da80b630ffe641",
  "./js/watch-push.js?v=1.2.195": "a198524c514d1d273f67997dd97c0dec7da8c05c8bd883a5fa8c42a24a453ecd",
  "./js/energy-display.js?v=1.2.195": "b75c70b3718e7c3507b890a4df59e41d17e1dcad5e67ee4ac741d028be05cb2f",
  "./js/local-voice.js?v=1.2.195": "6f9a47d335e393d32d0aa38acebf0cea9476811f7e0542a90d14114010f00451",
  "./js/comparison.js?v=1.2.195": "ae728f6296b98ce0d7fe65c3d5ff6f20bf89ae892bf9c6f3017459be476384f2",
  "./js/app-platform.js?v=1.2.195": "bc0da4efe29ad969cd14ca578409dff5af70e03d56e3497ff804f0d79329e89a",
  "./js/app-data.js?v=1.2.195": "7a4bec0b065cce6e8a54bcab963eb92b84c73f0d77e20f7cd78a358587afe3a4",
  "./js/app-activity.js?v=1.2.195": "115fd2f46439d9bfdcf5df5938a116518fb76733033eae893b7128330418cb89",
  "./js/app-session.js?v=1.2.195": "27d0eb04330eeff3bf15ac7b423bdd677e75e2cb4b3ab9c41c3570a17b3526eb",
  "./js/app-reminders.js?v=1.2.195": "c25208d259c4498b43b54113821feb667851440d27203f36e84e359905290c55",
  "./js/app-appearance.js?v=1.2.195": "9dddcaefc29c0cfb73dfcf77e553b0cd8fe34221b2c97acd25322684354ef6c7",
  "./js/app-timers.js?v=1.2.195": "69de50e4ab1e854b4e30904c4575eb9038d475b9e851d27b33f4826ee6ebafc5",
  "./js/app-navigation.js?v=1.2.195": "4b00a07a851459c2347453f27b0b297da875dacf9eb5c3374548816e3891ca29",
  "./js/app-programs.js?v=1.2.195": "20ac91540b2cdc29970949f1dcbe5600abecdc8f8f3723d71b4bb215c5d89829",
  "./js/app-measurements.js?v=1.2.195": "af7613b1852f6ae920edc66036791b3d4a828c6705ca90e19dd3089ff1c8db1d",
  "./js/app-workouts.js?v=1.2.195": "454a44891d2ce78fa233fc25b5d33f698c10c342863b352f15acdc8f4bf39b57",
  "./js/app-run-ui.js?v=1.2.195": "4d147402494cbc9ed2b2788c7e4f61adfd08ae5d7cb6cad0aa3cd9a348c702d9",
  "./js/app-quick-start.js?v=1.2.195": "f8563960e2c5a22e3e0ac8b57ae29a5bee232e11cac2be40e9fbe4429e8f4faa",
  "./js/app-history.js?v=1.2.195": "f4357a13ce7cd99bc66f50ec2521489349dc9671e3e8ecdb208481dacfdfed12",
  "./js/app-settings.js?v=1.2.195": "98f5bbf8b0dc161e41bfdfd1593137d768d0b52259ba70805846d2a16e02e598",
  "./js/app.js?v=1.2.195": "0b2debceb5fb83d7184552c6ea8cac3295e575a083ec497461a7cc61894678a6",
  "./js/ui-icons.js?v=1.2.195": "8d398b3b738e21bfa7614892f772488a4b4de0413d23b3e287c21e67eecb0934",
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
