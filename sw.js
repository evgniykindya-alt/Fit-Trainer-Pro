const CACHE_VERSION = 'ft-v1.2.218';
const CACHE_PREFIX = 'fit-trainer-';
const CACHE_NAME = 'fit-trainer-' + CACHE_VERSION;
const RELEASE_HASHES = {
  "./fonts/timers/OFL-barlowcondensed.txt": "186d750eb496a4c17a76385f82be6aea2ac1cf2de074a811d63786cf374ea73f",
  "./fonts/timers/OFL-dmmono.txt": "2bada5ea45c3c63b7f1ea1f88ce9672c9e4f0c42b2c3b7378949084fe55a3066",
  "./fonts/timers/OFL-nunito.txt": "580df76c95a1ec5ab878ceb25bb3d85c6a076804e9c970c8c6972aea775fdf65",
  "./fonts/timers/mono.woff?v=1.2.218": "061e37244d58b51a2a598d6144ac7832682e6802f1b79bea1c26bd32d969862b",
  "./fonts/timers/rounded.woff?v=1.2.218": "a971df43514458b489368d896811589945f359c006452e581f25bceab52b7dae",
  "./fonts/timers/sport.woff?v=1.2.218": "3c65b0ac89863af6218f9162b71da210b7bf04c9ccbd07bd69cb180d74e8dce6",
  "./index.html": "10893bd0e6cefa2785fdc6a5646d7dbb50b0d8cd11fc3d8c705774f700080b03",
  "./css/app.css?v=1.2.218": "85234b5ee78c531b6a14f7c604c0d639711d69e423dac5255bf2f593c80fab53",
  "./js/core.js?v=1.2.218": "91bc7c1779329076193f22f3de4f41486764901b27e86c2c2cf79eea99d914cd",
  "./js/analytics.js?v=1.2.218": "b40606781d5a7438b5193f713769ad8d69fe0f2efafdde6db67496aab4bfffae",
  "./js/run-journal.js?v=1.2.218": "01f3cf0325e8430a7b1b8b00ba0433568b9159217f585f4a2c7deb93c10a8032",
  "./js/history-store.js?v=1.2.218": "0b3036b6050d708563f496283b7a47b60a4bb988cf8a7657632f5ad4494eb9e4",
  "./js/formatters.js?v=1.2.218": "4c0478e25a4a09902e46a35474eb2b8a468118597bf12c7c46553ff40eef03ce",
  "./js/migration.js?v=1.2.218": "0bb53d8d15bfe65b45e9ace6e421029a9ac5484c52dd7339cae7c7a46215dabf",
  "./js/import.js?v=1.2.218": "1ad841a32dc5f4dfc62ca47978197df4084219188efd243bdf0ef3c39a31955b",
  "./js/watch-push.js?v=1.2.218": "8ca9c1f6f87786b17eef1705ab673eb264afe8958cef1416fb531a4e670808d9",
  "./js/energy-display.js?v=1.2.218": "b75c70b3718e7c3507b890a4df59e41d17e1dcad5e67ee4ac741d028be05cb2f",
  "./js/local-voice.js?v=1.2.218": "8bd0c307da42fd9c019512a48fee64b72fd85a8a73849f7006588630d27425cd",
  "./js/comparison.js?v=1.2.218": "ae728f6296b98ce0d7fe65c3d5ff6f20bf89ae892bf9c6f3017459be476384f2",
  "./js/app-platform.js?v=1.2.218": "375615a87a22a00a2578cf28613257438ef934061d65b45c5ed96e27058458bf",
  "./js/app-data.js?v=1.2.218": "60b73077aa7148b00ec2d8cc777d313ad303d967b2b8a4592b101ed5b955d862",
  "./js/app-activity.js?v=1.2.218": "2bf98ddbefc9d153154e754b0d1aa4f4198fca5bfc4b90d743afcd384bcc1ee7",
  "./js/app-session.js?v=1.2.218": "abb33ca26e184dd21c5a3817c4bd33cee45cfca5b2a541101a450934541b5934",
  "./js/app-reminders.js?v=1.2.218": "ed0ecc10be4b1b4ce89136a67798ac09a72835d88a51f1764d99ab019be94012",
  "./js/app-appearance.js?v=1.2.218": "c7e71841d8c805eb889c70cfe3d426b60e4f4eada9f431d5a35a6b8d9fc77265",
  "./js/app-timers.js?v=1.2.218": "9f626213d1af68ac5b294d6634ea1dbf9e6399447561ce465fe546f23e07bf89",
  "./js/app-navigation.js?v=1.2.218": "ee8f3b84b7c838898b008a5f2de0f8a5927db40acb814be47dd51c2fc0306675",
  "./js/app-programs.js?v=1.2.218": "95b49141c784f07d289eb59261aeac7b8561de10ba36531d753707ffefcbc825",
  "./js/app-measurements.js?v=1.2.218": "af7613b1852f6ae920edc66036791b3d4a828c6705ca90e19dd3089ff1c8db1d",
  "./js/app-workouts.js?v=1.2.218": "89fb8f41f6309f029c105877bb4faf2f069797926d14ea366f76f1706632d01b",
  "./js/app-run-ui.js?v=1.2.218": "0d02ffd4aa65fc07ee03a4a36d6c6305785590428065a83e1f34dc5414563aff",
  "./js/app-quick-start.js?v=1.2.218": "f8563960e2c5a22e3e0ac8b57ae29a5bee232e11cac2be40e9fbe4429e8f4faa",
  "./js/app-history.js?v=1.2.218": "cae278afa3a651b4f957c88b0e698d42e2fd0671fd93f153478075337c59e60b",
  "./js/app-settings.js?v=1.2.218": "af17273dc2976c8c9b64c2bf2bc5493e1e8820b71b0ba81f237798ee0ac01483",
  "./js/app.js?v=1.2.218": "19f9e5acb4a9140ae8b6dcaad4fab90af81cb9b579c62d810ba72d461802665e",
  "./js/ui-icons.js?v=1.2.218": "08187ea477439a86045ee18cd3dd00de5fbc10b64d3ffd24b56ea5e4936968c3",
  "./voice/cis-v1/worker.js": "24c74d56a832ee79bc59724f6796c4054a71b4633da008d04bae44304e4543ab",
  "./voice/cis-v1/ort.min.js": "96bdb67b0bdc60a84488e74783ed14a2b1f841989710e0dfd9db9131ba1d4dff",
  "./voice/cis-v1/silero-lib.js": "84aee2ec2ae8886a1b6d90da3fcae8aff8b2be7c68848c0222005d4bdd6642ed",
  "./voice/cis-v1/assets.json": "228af410f7be2ecc5d917b0538fbe88581edaebd845afb8c94f23cd9d17660f7",
  "./fonts/app/dmmono.ttf?v=1.2.218": "55b4c98f123daebb3ed27947ba47b2af00554fc6284d639a540bcef5e6258ad2",
  "./fonts/app/OFL-ibmplexmono.txt": "d741e57d5f865e294df801f96b7b5161a88b211df65887e4358d271c9fc5fb4f",
  "./fonts/app/barlow-bold.ttf?v=1.2.218": "e476562ec9c1e16cf16475895b511f08c804f438cc9a9f80a44ea50a0eeb5b65",
  "./fonts/app/roboto.ttf?v=1.2.218": "dace262afcee68a5276f200d8026c57221735c0118ab5fda8c2c0d3dc409a8d0",
  "./fonts/app/OFL-robotocondensed.txt": "0b3098464626138c0e2b29b95239e9f27ffbe322c6256305852018d8a9587ede",
  "./fonts/app/barlow-regular.ttf?v=1.2.218": "583cec5da3b84bc4dc7c9c72e2a565c94d34e431518b19d7e250b7830ad5f996",
  "./fonts/app/nunito.ttf?v=1.2.218": "bb55a5ca5c2042335b3991af27c4d0705d0ef41cac6164ac737fd8f2a1e85207",
  "./fonts/app/plex.ttf?v=1.2.218": "6a3412f058c7d8dfd9170c41e85ade48e5156ecb89356110ca57a0a27734af46"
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
