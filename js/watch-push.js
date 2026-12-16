/* Optional Web Push bridge. Does not drive the local workout clock. */
(function(root){
  'use strict';
  function timerState(s,now,wall,undo,enabledTypes){
    if(!s)return {phase:'idle',due:null,key:'idle',name:'',paused:false};
    const p=s.phase,el=s.workout?.exercises?.[s.index],water=p==='rest'&&s.restPhase!=='between-sets'&&el?.restType==='water';
    const phase=water?'water':p;
    const type=['work','rest','warmup'].includes(p)?p:null;
    const start=type?s[type+'StartTime']:null,duration=type?Number(s[type+'Duration']):0,base=type?Number(s[type+'ElapsedBeforePause']||0):0;
    const paused=!!(undo||s._menuOpen||s._queueEditing||s._settingsPaused||(type&&s[type+'Paused']));
    const finished=type==='work'?s.timerFinished:type==='rest'?s.restFinished:s.warmupFinished;
    const timed=type&&duration>0&&Number.isFinite(start)&&start>0&&!paused&&!finished&&!(p==='rest'&&s.restBannerMode)&&!(p==='warmup'&&s.warmupMode==='free');
    const left=timed?duration*1000-base*1000-Math.max(0,now-start):0;
    const key=[Number(s.startTime)||0,s.index,s.currentSet,p,start,duration,base,paused,!!finished,enabledTypes[phase]!==false].join(':');
    return {phase:['idle','ready','work','rest','warmup','water','countdown','finish'].includes(phase)?phase:'idle',due:timed&&left>0&&enabledTypes[phase]!==false?Math.round(wall+left):null,key,name:String(el?.name||s.workout?.name||'').slice(0,100),paused};
  }
  if(typeof module==='object'&&module.exports){module.exports={timerState};return;}
  const $=id=>document.getElementById(id);
  const K='ft_watch_push_v1', R='ft_watch_push_revision';
  const fallback={url:'',token:'',enabled:false,types:{work:true,rest:true,warmup:true,water:true,finish:true}};
  let cfg;try{cfg={...fallback,...JSON.parse(localStorage.getItem(K)||'{}')};}catch{cfg={...fallback};}
  let revision=0;try{revision=Number(localStorage.getItem(R))||0;}catch{}
  let lastKey='',pending=null,busy=false,retry=null,epoch=0,latest=null,initialized=false,finishSent='';
  function write(){localStorage.setItem(K,JSON.stringify(cfg));}
  function nextRevision(){revision=Math.max(Date.now()*1000,revision+1);try{localStorage.setItem(R,String(revision));}catch{}return revision;}
  function endpoint(url){const u=new URL(url.trim());if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('Введите HTTPS-адрес сервера без пути.');return u.origin;}
  function status(msg){const e=$('ft-watch-status');if(e)e.textContent=msg;}
  async function api(path,body,config=cfg){
    const c=new AbortController(),timeout=setTimeout(()=>c.abort(),8000);
    try{const r=await fetch(endpoint(config.url)+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:c.signal});if(!r.ok)throw Error('Сервер: HTTP '+r.status);return await r.json();}finally{clearTimeout(timeout);}
  }
  function render(){
    if(!$('ft-watch-url'))return;
    if(!initialized){$('ft-watch-url').value=cfg.url;$('ft-watch-token').value=cfg.token;initialized=true;}
    $('ft-watch-url').disabled=cfg.enabled;$('ft-watch-token').disabled=cfg.enabled;
    for(const k of Object.keys(fallback.types))$('ft-watch-'+k).checked=cfg.types[k]!==false;
    $('ft-watch-connect').hidden=cfg.enabled;$('ft-watch-disable').hidden=!cfg.enabled;$('ft-watch-test').disabled=!cfg.enabled;
    status(cfg.enabled?'Push включён. Для проверки отправьте тест.':'Не подключено. Локальные таймеры работают независимо.');
  }
  function fromUI(){return {url:endpoint($('ft-watch-url').value),token:$('ft-watch-token').value.trim(),types:cfg.types,enabled:false};}
  function keyBytes(s){const a=atob(s.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(s.length/4)*4,'='));return Uint8Array.from(a,c=>c.charCodeAt(0));}
  async function connect(){
    const btn=$('ft-watch-connect');btn.disabled=true;
    try{
      const c=fromUI();if(c.token.length<40)throw Error('Введите ключ из установщика.');
      if(!('serviceWorker'in navigator)||!('PushManager'in root)||!('Notification'in root))throw Error('Web Push недоступен. На iPhone установите приложение на экран «Домой».');
      const permission=await Notification.requestPermission();
      if(permission!=='granted')throw Error('Разрешите уведомления в настройках iPhone.');
      const [k,s]=await Promise.all([api('key',undefined,c),api('status',undefined,c)]);
      revision=Math.max(revision,s.revision||0);const reg=await navigator.serviceWorker.getRegistration();
      if(!reg?.active)throw Error('Service Worker не готов. Обновите приложение и повторите.');
      const expected=keyBytes(k.publicKey);let sub=await reg.pushManager.getSubscription();
      if(sub){const existing=sub.options.applicationServerKey;if(!existing||!Uint8Array.from(new Uint8Array(existing)).every((v,i)=>v===expected[i])||existing.byteLength!==expected.length){await sub.unsubscribe();sub=null;}}
      if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:expected});
      await api('subscribe',sub.toJSON(),c);cfg={...c,enabled:true};write();epoch++;lastKey='';render();status('Подписка создана. Отправьте тестовое уведомление.');root.ftWatchSyncCurrent?.();
    }catch(e){status(e.message||'Ошибка подключения');}finally{btn.disabled=false;}
  }
  async function disable(){
    const btn=$('ft-watch-disable');btn.disabled=true;
    try{await api('unsubscribe',{});cfg.enabled=false;epoch++;pending=null;lastKey='';clearTimeout(retry);write();try{const reg=await navigator.serviceWorker.getRegistration();const sub=await reg?.pushManager.getSubscription();await sub?.unsubscribe();}catch{}render();}
    catch{status('Не удалось отключить на сервере. Повторите при наличии сети.');}finally{btn.disabled=false;}
  }
  async function testPush(){const btn=$('ft-watch-test');btn.disabled=true;try{await api('test',{});status('Тест запланирован через 8 секунд. Заблокируйте iPhone сейчас.');}catch(e){status(e.message);}finally{btn.disabled=!cfg.enabled;}}
  function changeType(k){cfg.types={...cfg.types,[k]:$('ft-watch-'+k).checked};try{write();}catch{}lastKey='';root.ftWatchSyncCurrent?.();}
  async function flush(){
    if(busy||!cfg.enabled||!pending)return;
    if(pending.due!==null&&pending.due<Date.now()-12000)pending={...pending,due:null,revision:nextRevision()};
    const item=pending,e=epoch;busy=true;
    try{const r=await api('state',item);if(e===epoch&&pending===item){if(r.revision>item.revision){revision=Math.max(revision,r.revision);pending={...item,revision:nextRevision()};}else{pending=null;status('Сервер подключён · состояние синхронизировано');}}}
    catch{if(e===epoch){status('Сервер недоступен · локальный таймер продолжает работу');clearTimeout(retry);retry=setTimeout(flush,4000);}}
    finally{busy=false;if(pending&&pending!==item)flush();}
  }
  function sync(s,now,undo=false){
    if(!cfg.enabled)return;
    const t=timerState(s,now,Date.now(),undo,cfg.types);latest=t;
    // A semantic key avoids a network request on every local timer tick.
    const semantic=t.key+'|'+t.phase;
    if(semantic===lastKey)return;
    lastKey=semantic;pending={...t,revision:nextRevision()};flush();
  }
  function finish(s){if(!cfg.enabled)return;sync(null,0);if(cfg.types.finish===false)return;const id=String(Number(s.startTime)||Date.now());if(finishSent===id)return;finishSent=id;api('finish',{id,name:s.workout?.name||''}).catch(()=>status('Не удалось отправить уведомление о завершении.'));}
  root.FTWatch={render,connect,disable,testPush,changeType,sync,finish};
  root.addEventListener('online',()=>{if(pending&&latest){if(pending.due&&pending.due<Date.now())pending={...latest,due:null,revision:nextRevision()};flush();}root.ftWatchSyncCurrent?.();});
})(typeof window==='undefined'?globalThis:window);
