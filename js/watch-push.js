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
    const key=[Number(s.startTime)||0,s.index,s.currentSet,p,start,duration,base,paused,!!finished,enabledTypes[phase]!==false,type?s[type+'PushAttempt']||'':''].join(':');
    return {phase:['idle','ready','work','rest','warmup','water','countdown','finish'].includes(phase)?phase:'idle',due:timed&&left>0&&enabledTypes[phase]!==false?Math.round(wall+left):null,key,name:String(el?.name||s.workout?.name||'').slice(0,100),paused};
  }
  const bound=(v,min,max,d)=>Number.isInteger(Number(v))&&v!==null&&v!==''?Math.max(min,Math.min(max,Number(v))):d;
  const defaultSeconds={work:0,rest:0,warmup:0,water:0,warning:10,next:0,start:5,pause:5,finish:5,summary:12,pr:19};
  const labels={overtime:'время сверх таймера',periodic:'интервал таймера',work:'упражнение',rest:'отдых',warmup:'разминка',water:'вода',warning:'предупреждение',next:'следующий подход',pause:'пауза',start:'начало упражнения',finish:'завершение тренировки',summary:'итоги тренировки',pr:'рекорд',plan:'тренировки по программе',digest:'итоги недели',measure:'замеры',streak:'сохранение серии тренировок',resume:'незавершённая тренировка',backup:'бэкап',test:'тест'};
  const defaultTimes={plan:'18:00',measure:'12:00',digest:'20:00',streak:'18:00',resume:'18:00',backup:'18:00'};
  const clockValue=(s,d)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(s||'')?s:d;
  function startId(s){return [Number(s.startTime)||0,s.index,s.currentSet||1].join(':');}
  function leadState(t,wall,seconds){
    if(t.due===null)return t;
    const lead=bound(seconds[t.phase],0,60,0);
    return {...t,lead:Math.min(lead,Math.max(0,Math.ceil((t.due-wall)/1000))),due:Math.max(wall,t.due-lead*1000)};
  }
  function timerExtras(s,t,wall,types,pause,seconds=defaultSeconds,advanced=false){
    if(!s)return [];
    const items=[],add=(type,id,due,body)=>items.push({type,id,due,body});
    if(t.phase==='rest'&&t.due){
      const id=t.key, el=s.workout?.exercises?.[s.index];
      const warning=bound(seconds.warning,1,60,10);
      if(types.warning!==false&&t.due-wall>warning*1000)add('warning',id,t.due-warning*1000,'Осталось '+warning+' сек.');
      const between=s.restPhase==='between-sets';
      const next=between?el:s.workout?.exercises?.slice(s.index+1).find(x=>x.kind==='exercise');
      if(next&&types.next!==false){
        let body=String(next.name||'Упражнение');
        if(between||next.type==='sets')body+=' · подход '+(between?s.currentSet:1);
        const goal=next.type==='sets'&&Array.isArray(next.setTargets)?(next.setTargets[(between?s.currentSet:1)-1]||next.targetReps):next.targetReps;
        if(goal>0&&next.setMode!=='time')body+=' · цель '+goal+' повт.';
        const lead=bound(seconds.next,0,60,0);
        add('next',id,Math.max(wall,t.due-lead*1000),body);
      }
    }
    if(advanced&&types.start!==false&&s.phase==='countdown'&&!t.paused&&!s.countdownRestored&&!s.resetCountdownPhase&&Number.isFinite(s.countdownEndsAt)&&s.countdownEndsAt>wall){
      const secondsLeft=Math.ceil((s.countdownEndsAt-wall)/1000),lead=bound(seconds.start,0,60,5);
      if(lead>0)add('start',startId(s),Math.max(wall,s.countdownEndsAt-lead*1000),(t.name||'Упражнение')+' · скоро начнётся');
    }
    if(types.pause!==false&&pause&&pause.due>wall-15000)add('pause',pause.id,pause.due,t.name||'Продолжите, когда будете готовы');
    return items;
  }
  // Server receives one recurring schedule, aligned to active (not wall-clock) elapsed time.
  function periodicState(s,t,now,wall,config,soundInterval){
    if(!config?.enabled||!s||t.paused||!config.phases?.[t.phase])return null;
    const p=s.phase;
    if(!['work','rest','warmup'].includes(p)||s[p+'Paused']||(p==='work'?s.timerFinished:p==='rest'?s.restFinished:s.warmupFinished)||s.restBannerMode&&p==='rest')return null;
    const start=s[p+'StartTime'],base=Number(s[p+'ElapsedBeforePause']||0),duration=Number(s[p+'Duration']||0);
    if(!Number.isFinite(start)||start<=0||!Number.isFinite(base))return null;
    const interval=bound(Number(config.intervals?.[t.phase])>0?config.intervals[t.phase]:config.mode==='sound'?soundInterval:config.interval,15,3600,60);
    const elapsed=Math.max(0,base+(now-start)/1000);
    const nextElapsed=(Math.floor(elapsed/interval)+1)*interval;
    const timed=duration>0&&!(p==='warmup'&&s.warmupMode==='free');
    if(timed&&nextElapsed>=duration)return null;
    const expiry=Math.round(Math.min(wall+7200000,timed?wall+(duration-elapsed)*1000:Infinity));
    const nextDue=Math.round(wall+(nextElapsed-elapsed)*1000);
    if(nextDue>=expiry)return null;
    return {key:[s.startTime instanceof Date?+s.startTime:s.startTime,s.index,s.currentSet,p,start,base,interval].join(':'),nextDue,nextElapsed,interval,expiry,duration:timed?duration:0,display:config.display==='remaining'?'remaining':config.display==='both'?'both':'elapsed'};
  }
  // Schedule the true deadline independently of the early warning and ordinary interval.
  // Overtime is armed before expiry so the VPS can continue while iOS suspends the page.
  function overtimeState(s,t,now,wall,config,hold){
    if(!config?.enabled||!s||t.paused||!config.phases?.[t.phase]||!['work','rest','water'].includes(t.phase))return null;
    const p=s.phase,start=s[p+'StartTime'],duration=Number(s[p+'Duration']),base=Number(s[p+'ElapsedBeforePause']||0);
    if(!Number.isFinite(start)||start<=0||!Number.isFinite(base)||base<0||!Number.isFinite(duration)||duration<=0||duration>86400||s.restBannerMode&&p==='rest')return null;
    const due=Math.round(wall+(duration-base-Math.max(0,now-start)/1000)*1000);
    const interval=bound(config.interval,30,600,60);
    const repeat=!!hold,expiry=due+(repeat?7200000:15000);
    if(expiry<=wall)return null;
    const attempt=s[p+'PushAttempt']||[Number(s.startTime)||0,s.index,s.currentSet,p,start].join(':');
    return {key:[attempt,t.phase,duration].join(':'),due,interval,repeat,expiry};
  }
  if(typeof module==='object'&&module.exports){module.exports={timerState,timerExtras,leadState,startId,bound,periodicState,overtimeState};return;}
  const $=id=>document.getElementById(id);
  const K='ft_watch_push_v1', R='ft_watch_push_revision', Q='ft_watch_outbox_v3';
  const extraKeys=['warning','next','pause','pr','summary','plan','digest','measure','streak','resume','backup'];
  const fallback={url:'',token:'',enabled:false,extended:false,serverVersion:0,planTime:'18:00',seconds:defaultSeconds,times:null,digestDay:0,types:{start:false,work:true,rest:true,warmup:true,water:true,finish:true,...Object.fromEntries(extraKeys.map(k=>[k,true]))}};
  const overtimeDefaults={enabled:false,interval:60,phases:{rest:true,work:true,water:true}};
  const periodicDefaults={enabled:false,mode:'fixed',interval:60,display:'both',phases:{work:true,rest:false,warmup:false,water:false},intervals:{work:0,rest:0,warmup:0,water:0}};
  let cfg;try{cfg={...fallback,...JSON.parse(localStorage.getItem(K)||'{}')};}catch{cfg={...fallback};}cfg.types={...fallback.types,...cfg.types};
  cfg.seconds=Object.fromEntries(Object.entries(defaultSeconds).map(([k,v])=>[k,bound(cfg.seconds?.[k],k==='pause'||k==='warning'?1:0,k==='pause'?60:60,v)]));
  cfg.times=Object.fromEntries(Object.entries(defaultTimes).map(([k,v])=>[k,clockValue(cfg.times?.[k]||(k==='plan'?cfg.planTime:null),v)]));
  cfg.digestDay=bound(cfg.digestDay,0,6,0);
  cfg.periodic={...periodicDefaults,...cfg.periodic,phases:{...periodicDefaults.phases,...cfg.periodic?.phases},intervals:{...periodicDefaults.intervals,...cfg.periodic?.intervals}};
  cfg.overtime={...overtimeDefaults,...cfg.overtime,phases:{...overtimeDefaults.phases,...cfg.overtime?.phases}};
  let outbox=[];try{const q=JSON.parse(localStorage.getItem(Q)||'[]');if(Array.isArray(q))outbox=q.filter(x=>x?.created>Date.now()-300000).slice(-32);}catch{}
  let eventBusy=false,eventRetry=null;
  let revision=0;try{revision=Number(localStorage.getItem(R))||0;}catch{}
  let lastKey='',pending=null,busy=false,retry=null,epoch=0,latest=null,initialized=false,finishSent='',pause=null,capAt=0,capBusy=false,capVerified=false,scheduleKey='',schedulePending=null,scheduleBusy=false,scheduleRetry=null;
  let stateFlight=null,lastStateAckAt=0,lastStateRevision=0;
  function write(){localStorage.setItem(K,JSON.stringify(cfg));}
  function nextRevision(){revision=Math.max(Date.now()*1000,revision+1);try{localStorage.setItem(R,String(revision));}catch{}return revision;}
  function endpoint(url){const u=new URL(url.trim());if(u.protocol!=='https:'||u.username||u.password||u.search||u.hash||u.pathname!=='/')throw Error('Введите HTTPS-адрес сервера без пути.');return u.origin;}
  function status(msg){const e=$('ft-watch-status');if(e)e.textContent=msg;}
  async function api(path,body,config=cfg,controller=null){
    const c=controller||new AbortController(),timeout=setTimeout(()=>c.abort(),8000);
    try{const r=await fetch(endpoint(config.url)+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{Authorization:'Bearer '+config.token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),cache:'no-store',signal:c.signal});if(!r.ok)throw Error('Сервер: HTTP '+r.status);return await r.json();}finally{clearTimeout(timeout);}
  }
  function render(){
    if(!$('ft-watch-url'))return;
    if(!initialized){$('ft-watch-url').value=cfg.url;$('ft-watch-token').value=cfg.token;initialized=true;}
    $('ft-watch-url').disabled=cfg.enabled;$('ft-watch-token').disabled=cfg.enabled;
    for(const k of Object.keys(fallback.types)){const e=$('ft-watch-'+k);if(e)e.checked=cfg.types[k]!==false;}
    for(const k of Object.keys(defaultSeconds)){const el=$('ft-watch-seconds-'+k);if(el){el.value=String(cfg.seconds[k]);el.disabled=cfg.types[k]===false;}}
    const shared=root.ftReminderPreferences?.();
    const master=shared?.masters||{};
    for(const k of Object.keys(defaultTimes)){const c=$('ft-watch-'+k);if(c){c.disabled=master[k]===false; c.title=c.disabled?'Включите напоминание в разделе «Напоминания в приложении»':'';
      const label=c.parentElement?.querySelector('label');if(label){let note=label.querySelector('.ft-shared-off-note');if(!note){note=document.createElement('span');note.className='hint ft-shared-off-note';note.textContent='Выключено в напоминаниях приложения';label.appendChild(note);}note.hidden=!c.disabled;}
    }}
    const note=$('ft-watch-shared-status');if(note)note.textContent=Object.keys(master).filter(k=>master[k]===false).length?'Выключены в напоминаниях приложения: '+Object.keys(master).filter(k=>master[k]===false).map(k=>labels[k]).join(', ')+'.':'Общее время совпадает с напоминаниями приложения.';
    if($('ft-watch-periodic')){$('ft-watch-periodic').checked=!!cfg.periodic.enabled;$('ft-watch-periodic-mode').value=cfg.periodic.mode;$('ft-watch-periodic-interval').value=cfg.periodic.interval;$('ft-watch-periodic-display').value=cfg.periodic.display;for(const k of Object.keys(cfg.periodic.phases)){$('ft-watch-periodic-'+k).checked=!!cfg.periodic.phases[k];$('ft-watch-periodic-interval-'+k).value=cfg.periodic.intervals[k];$('ft-watch-periodic-interval-'+k).disabled=!cfg.periodic.phases[k];}$('ft-watch-periodic-interval').disabled=cfg.periodic.mode==='sound';}
    for(const k of Object.keys(defaultTimes)){const el=$('ft-watch-time-'+k);if(el){el.value=shared?.times?.[k]||cfg.times[k];el.disabled=cfg.types[k]===false||master[k]===false;}}
    if($('ft-watch-digest-day')){$('ft-watch-digest-day').value=String(shared?.digestDay??cfg.digestDay);$('ft-watch-digest-day').disabled=cfg.types.digest===false||master.digest===false;}
    if($('ft-watch-overtime')){$('ft-watch-overtime').checked=!!cfg.overtime.enabled;$('ft-watch-overtime-interval').value=String(cfg.overtime.interval);for(const k of Object.keys(overtimeDefaults.phases))$('ft-watch-overtime-'+k).checked=!!cfg.overtime.phases[k];}
    drainEvents();
    capabilityHint();refreshCapability();
    $('ft-watch-connect').hidden=cfg.enabled;$('ft-watch-disable').hidden=!cfg.enabled;const force=$('ft-watch-force-disable');if(force)force.hidden=!cfg.enabled;$('ft-watch-test').disabled=!cfg.enabled;
    status(cfg.enabled?'Push включён. Для проверки отправьте тест.':'Не подключено. Локальные таймеры работают независимо.');
    root.ftRefreshSettingsVisibility?.();
  }
  function capabilityHint(){
    const e=$('ft-watch-extra-status'), client=$('ft-watch-client-status');
    if(client)client.textContent='Модуль push: 1.2.210';
    if(!e)return;
    const sv=cfg.serverVersion;
    if(!cfg.enabled){e.textContent='Для push сверх таймера нужен сервер 1.5.';return;}
    const name=sv>0?'1.'+(sv):'не определена';
    const note=sv>=5?'все настройки доступны':sv>=4?'для push сверх таймера обновите до 1.5':sv>=3?'для периодических push обновите до 1.4':'для всех настроек нужен сервер 1.5';
    e.textContent=capVerified?'Сервер '+name+' · '+note:sv?'Последний известный сервер '+name+' · проверка соединения необходима':'Версия сервера ещё не проверена';
  }
  function showDelivery(r){
    const e=$('ft-watch-delivery');if(!e)return;
    const last=r.delivery?.at(-1);e.textContent=!r.subscribed?'На сервере нет подписки. Переподключите уведомления.':last?('Последняя отправка: '+new Date(last.at).toLocaleTimeString()+' · '+(last.ok?'принято push-сервисом':'ошибка '+last.code)+' · '+(labels[last.type]||last.type)+(r.queued?' · в очереди: '+r.queued:'')):'Подписка на сервере есть. Событий пока нет.';
  }
  async function refreshCapability(force=false){
    if(!cfg.enabled||capBusy||(!force&&Date.now()-capAt<30000))return;
    const e=epoch;capAt=Date.now();capBusy=true;
    try{const r=await api('status');if(e!==epoch)return;revision=Math.max(revision,r.revision||0);const v=r.extendedPush===true,sv=Number(r.version)||0;capVerified=true;
      if(cfg.extended!==v||cfg.serverVersion!==sv){cfg.extended=v;cfg.serverVersion=sv;write();lastKey='';scheduleKey='';root.ftWatchSyncCurrent?.();root.ftSyncPushReminders?.();}
      // Server revision/phase may differ after another restored page or a lost request.
      // Reconcile only the authoritative current page via its guarded callback.
      else if(latest&&!pending&&(r.phase&&r.phase!==latest.phase||Number(r.revision)>lastStateRevision&&lastStateRevision>0)){lastKey='';root.ftWatchSyncCurrent?.();}
      capabilityHint();showDelivery(r);
    }catch(err){if(e!==epoch)return;capVerified=false;capabilityHint();const d=$('ft-watch-delivery');if(d)d.textContent='Не удалось проверить сервер: '+err.message;}finally{capBusy=false;}
  }
  function fromUI(){return {...cfg,url:endpoint($('ft-watch-url').value),token:$('ft-watch-token').value.trim(),types:cfg.types,enabled:false};}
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
      await api('subscribe',sub.toJSON(),c);cfg={...c,enabled:true,extended:s.extendedPush===true,serverVersion:Number(s.version)||0};capVerified=true;write();epoch++;lastKey='';render();status('Подписка создана. Отправьте тестовое уведомление.');root.ftWatchSyncCurrent?.();root.ftSyncPushReminders?.();
    }catch(e){status(e.message||'Ошибка подключения');}finally{btn.disabled=false;}
  }
  let disconnecting=false;
  async function disconnectLocal(clearCredentials=false){
    // Persist first, so a failed write cannot leave the UI claiming disconnection.
    const next={...cfg,enabled:false,extended:false,serverVersion:0,...(clearCredentials?{url:'',token:''}:{})};
    localStorage.setItem(K,JSON.stringify(next));cfg=next;capVerified=false;capAt=0;epoch++;
    pending=null;schedulePending=null;latest=null;lastKey='';scheduleKey='';pause=null;finishSent='';outbox=[];lastStateAckAt=0;lastStateRevision=0;invalidateStateFlight();
    saveOutbox();clearTimeout(eventRetry);clearTimeout(retry);clearTimeout(scheduleRetry);
    initialized=false;
    let unsubscribed=true;
    try{const reg=await navigator.serviceWorker.getRegistration();const sub=await reg?.pushManager.getSubscription();if(sub)unsubscribed=await sub.unsubscribe();}catch{unsubscribed=false;}
    render();return unsubscribed;
  }
  async function disable(){
    if(disconnecting)return;disconnecting=true;
    const btn=$('ft-watch-disable');btn.disabled=true;
    try{await api('unsubscribe',{});const ok=await disconnectLocal();if(!ok)status('Сервер отключён. Локальную подписку не удалось удалить; при новом подключении она будет проверена.');}
    catch{status('Не удалось отключить на сервере. Повторите при наличии сети или выберите смену сервера.');}finally{disconnecting=false;btn.disabled=false;}
  }
  async function forceDisable(){
    if(disconnecting||!cfg.enabled)return;
    const approved=await root.customConfirm?.('Отключить старый сервер только на этом устройстве? Если старый VPS ещё работает, его очередь может продолжить отправку. Остановите его отдельно. История тренировок останется.',{title:'Смена сервера',danger:true,okText:'Отключить локально'});
    if(!approved||disconnecting||!cfg.enabled)return;
    disconnecting=true;const btn=$('ft-watch-force-disable');if(btn)btn.disabled=true;$('ft-watch-disable').disabled=true;
    try{const ok=await disconnectLocal(true);status(ok?'Старый сервер отключён локально. Введите новый адрес и ключ.':'Адрес разблокирован. Не удалось удалить локальную подписку; проверьте её при новом подключении.');}
    catch{status('Не удалось сохранить изменение. Проверьте локальное хранилище.');}
    finally{disconnecting=false;if(btn)btn.disabled=false;$('ft-watch-disable').disabled=false;}
  }
  async function diagnostics(){
    if(!cfg.enabled)return {enabled:false};
    try{const r=await api('status');return {enabled:true,version:Number(r.version)||null,subscribed:!!r.subscribed};}
    catch{return {enabled:true,error:true};}
  }
  async function testPush(){const btn=$('ft-watch-test');btn.disabled=true;try{await api('test',{});status('Тест запланирован через 8 секунд. Заблокируйте iPhone сейчас.');}catch(e){status(e.message);}finally{btn.disabled=!cfg.enabled;}}
  function changeType(k){cfg.types={...cfg.types,[k]:$('ft-watch-'+k).checked};try{write();}catch{}if(cfg.types[k]===false){outbox=outbox.filter(x=>x.scoped||x.type!==k);saveOutbox();}lastKey='';render();root.ftWatchSyncCurrent?.();root.ftSyncPushReminders?.();}
  // Server 1.5 truncates some keys in notification tags. Keep a bounded
  // local index of the exact emitted tag/prefix to its original session.
  function rememberPushRoutes(item){
    const session=String(item.key||'').match(/^(\d{13}):/)?.[1];
    if(!session)return;
    try{
      const k='ft_push_route_index_v1', old=JSON.parse(localStorage.getItem(k)||'{}');
      const map=old&&typeof old==='object'&&!Array.isArray(old)?old:{};
      const put=tag=>{const previous=map[tag];delete map[tag];map[tag]=previous!==undefined&&previous!==session?'':session;};
      if(item.due!=null)put('ft-timer-'+item.revision);
      for(const j of item.extras||[])put('ft-'+j.type+'-'+String(j.id).slice(-70));
      if(item.periodic)put('ft-periodic-'+item.periodic.key.slice(-55)+'-');
      if(item.overtime){put('ft-over-end-'+item.overtime.key.slice(-65));put('ft-over-'+item.overtime.key.slice(-60)+'-');}
      localStorage.setItem(k,JSON.stringify(Object.fromEntries(Object.entries(map).slice(-250))));
    }catch(e){}
  }
  // Every phase update replaces the complete timer state on server 1.5.
  // Don't queue a cancellation behind a fetch that iOS suspended. Abort its
  // request and use a newer revision; a delayed older POST cannot win.
  function invalidateStateFlight(){
    const old=stateFlight;stateFlight=null;busy=false;
    if(old)try{old.controller.abort();}catch(e){}
  }
  function supersededTimer(old,next){
    if(!old)return false;
    return old.phase!==next.phase||
      (old.overtime&&old.overtime.key!==next.overtime?.key)||
      (old.periodic&&old.periodic.key!==next.periodic?.key)||
      (old.due!=null&&next.due==null&&old.key!==next.key);
  }
  function retiredTags(old,next){
    const tags=[];
    if(old?.overtime&&old.overtime.key!==next.overtime?.key){
      tags.push({prefix:'ft-over-'+old.overtime.key.slice(-60)+'-'},{tag:'ft-over-end-'+old.overtime.key.slice(-65)});
    }
    if(old?.periodic&&old.periodic.key!==next.periodic?.key)tags.push({prefix:'ft-periodic-'+old.periodic.key.slice(-55)+'-'});
    if(old?.due!=null&&old.key!==next.key&&old.revision)tags.push({tag:'ft-timer-'+old.revision});
    return tags;
  }
  async function closeRetiredNotifications(old,next){
    const tags=retiredTags(old,next);
    if(!tags.length)return;
    try{
      const reg=await navigator.serviceWorker?.getRegistration();
      if(!reg?.getNotifications)return;
      // Only retire notification tags from this exact timer attempt, not
      // summaries, records, reminders or the newly started exercise.
      for(const n of await reg.getNotifications()){
        const tag=String(n.data?.tag||n.tag||'');
        const active=latest||{};
        const kept=[];
        if(active.overtime){kept.push({prefix:'ft-over-'+active.overtime.key.slice(-60)+'-'},{tag:'ft-over-end-'+active.overtime.key.slice(-65)});}
        if(active.periodic)kept.push({prefix:'ft-periodic-'+active.periodic.key.slice(-55)+'-'});
        const matches=t=>t.tag===tag||t.prefix&&tag.startsWith(t.prefix);
        if(tags.some(matches)&&!kept.some(matches))n.close();
      }
    }catch(e){}
  }
  async function flush(){
    if(!cfg.enabled||!pending)return;
    if(stateFlight&&Date.now()-stateFlight.started<10000)return;
    if(stateFlight)invalidateStateFlight(); // watchdog for a suspended fetch
    if(pending.due!=null&&pending.due<Date.now()-12000)pending={...pending,due:null,revision:nextRevision()};
    if(pending.extras?.some(j=>j.due<Date.now()-12000))pending={...pending,extras:pending.extras.filter(j=>j.due>=Date.now()-12000),revision:nextRevision()};
    if(pending.periodic?.expiry<=Date.now())pending={...pending,periodic:null,revision:nextRevision()};
    if(pending.overtime?.expiry<=Date.now())pending={...pending,overtime:null,revision:nextRevision()};
    const item=pending,e=epoch,flight={controller:new AbortController(),started:Date.now()};
    stateFlight=flight;busy=true;rememberPushRoutes(item);
    try{
      const r=await api('state',item,cfg,flight.controller);
      if(e!==epoch||stateFlight!==flight)return;
      if(pending===item){
        if(!Number.isSafeInteger(r.revision)||r.revision<item.revision)throw Error('Состояние не подтверждено сервером');
        if(r.revision>item.revision){revision=Math.max(revision,r.revision);pending={...item,revision:nextRevision()};}
        else {pending=null;lastStateAckAt=Date.now();lastStateRevision=r.revision;status('Сервер подключён · состояние синхронизировано');}
      }
    }catch(err){
      if(e===epoch&&stateFlight===flight){status('Сервер недоступен · локальный таймер продолжает работу');clearTimeout(retry);retry=setTimeout(flush,4000);}
    }finally{
      if(stateFlight===flight){stateFlight=null;busy=false;if(pending&&pending!==item)flush();}
    }
  }
  function sync(s,now,undo=false,soundInterval=60,hold=false,force=false){
    if(!cfg.enabled)return;
    refreshCapability();
    const policy=typeof FTCore!=='undefined'?FTCore.pushPolicy(s,cfg,typeof DB!=='undefined'?DB.settings:{}):cfg;
    const wall=Date.now(),base=timerState(s,now,wall,undo,policy.types),raw=timerState(s,now,wall,undo,{}),advanced=cfg.serverVersion>=3,t=advanced?leadState(base,wall,policy.seconds):base;
    const p=s&&['work','rest','warmup'].includes(s.phase)&&s[s.phase+'Paused']&&!s._menuOpen&&!s._queueEditing&&!s._settingsPaused&&!undo;
    if(p){const id=[Number(s.startTime),s.index,s.currentSet,s.phase].join(':');if(!pause||pause.key!==id)pause={key:id,id:id+':'+wall,at:wall};pause.due=pause.at+(advanced?policy.seconds.pause:5)*60000;}else pause=null;
    if(cfg.serverVersion>=4){t.periodic=periodicState(s,raw,now,wall,policy.periodic,soundInterval);t.disabledEvents=[]; /* Scoped lifecycle events are authorized at enqueue time. */}
    if(cfg.serverVersion>=5){
      t.overtime=overtimeState(s,raw,now,wall,policy.overtime,hold);
      // The exact end from overtime replaces the ordinary zero-offset alert.
      // An independently configured early warning remains available.
      if(t.overtime&&(!t.lead||t.due===t.overtime.due))t.due=null;
    }
    const periodicKey=t.periodic?.key||'';
    const semantic=(t.overtime?JSON.stringify([t.overtime.key,t.overtime.interval,t.overtime.repeat]):'')+'|'+JSON.stringify(policy.overtime)+'|'+periodicKey+'|'+JSON.stringify(policy.periodic)+'|'+(t.periodic?Math.floor(wall/1800000):'')+'|'+t.key+'|'+t.phase+'|'+JSON.stringify(policy.types)+'|'+(pause?.id||'')+'|'+cfg.extended+'|'+JSON.stringify(policy.seconds)+'|'+cfg.serverVersion+(s?.phase==='countdown'?'|'+s.countdownToken+'|'+s.countdownEndsAt:'');
    if(cfg.extended)t.extras=timerExtras(s,raw,wall,policy.types,pause,advanced?policy.seconds:defaultSeconds,advanced);
    const previous=latest,changed=semantic!==lastKey;
    // Keep only the newest complete snapshot. A retry or a foreground heartbeat
    // must not replay old rest state after a transition.
    if(!changed&&!force){
      if(pending)flush();
      return;
    }
    if(!changed&&force){
      if(pending){flush();return;}
      // Normal wake/heartbeat resends only when a previous ack is no longer fresh.
      if(lastStateAckAt&&wall-lastStateAckAt<25000)return;
    }
    const urgent=supersededTimer(previous,t);
    lastKey=semantic;pending={...t,revision:nextRevision()};latest=pending;
    if(urgent){invalidateStateFlight();clearTimeout(retry);void closeRetiredNotifications(previous,t);}
    flush();
  }
  function saveOutbox(){try{localStorage.setItem(Q,JSON.stringify(outbox));}catch{}}
  function event(type,id,body,session=null){
    const policy=session&&typeof FTCore!=='undefined'?FTCore.pushPolicy(session,cfg,typeof DB!=='undefined'?DB.settings:{}):cfg;
    if(!cfg.enabled||policy.types[type]===false)return;
    const key=String(id);if(outbox.some(x=>x.type===type&&x.id===key))return;
    const created=Date.now(),delay=['finish','pr','summary'].includes(type)?policy.seconds[type]:0;
    outbox.push({type,id:key,body:String(body).slice(0,200),created,due:created+delay*1000,scoped:!!session});
    outbox=outbox.slice(-32);saveOutbox();queueMicrotask(drainEvents);
  }
  async function drainEvents(){
    if(eventBusy||!cfg.enabled||!outbox.length)return;
    if((busy||pending)&&outbox.some(x=>x.scoped)&&cfg.serverVersion>=4){clearTimeout(eventRetry);eventRetry=setTimeout(drainEvents,300);return;}
    eventBusy=true;const e=epoch;
    try{
      if(!cfg.serverVersion&&!cfg.extended)await refreshCapability();
      while(outbox.length&&cfg.enabled&&e===epoch){
        const item=outbox[0];
        if(Date.now()-item.created>(item.type==='start'?15000:300000)||(!item.scoped&&cfg.types[item.type]===false)){outbox.shift();saveOutbox();continue;}
        if(cfg.serverVersion>=3){
          outbox=outbox.filter(x=>Date.now()-x.created<=(x.type==='start'?15000:300000)&&(x.scoped||cfg.types[x.type]!==false));const batch=outbox.slice(0,8);
          if(!batch.length){outbox=[];saveOutbox();break;}
          await api('events',{items:batch.map(x=>({...x,delay:Math.max(0,Math.min(60,Math.ceil((x.due-Date.now())/1000)))}))});
          if(e!==epoch)break;
          outbox=outbox.filter(x=>!batch.includes(x));saveOutbox();
          const d=$('ft-watch-delivery');if(d)d.textContent='Сервер принял: '+batch.map(x=>labels[x.type]).join(', ');
          continue;
        }
        else if(item.type==='finish')await api('finish',{id:item.id,name:item.body});
        else if(cfg.extended&&['summary','pr'].includes(item.type))await api('event',item);
        else throw Error('Для этой категории нужен сервер 1.3');
        if(e!==epoch)break;
        outbox=outbox.filter(x=>x!==item);saveOutbox();
        const d=$('ft-watch-delivery');if(d)d.textContent='Событие принято сервером: '+(labels[item.type]||item.type)+' · ожидает отправки';
      }
    }catch(err){if(e===epoch){const d=$('ft-watch-delivery');if(d)d.textContent='Событие в очереди · '+err.message;clearTimeout(eventRetry);eventRetry=setTimeout(drainEvents,4000);}}
    finally{eventBusy=false;if(e!==epoch&&outbox.length)drainEvents();}
  }
  function finish(s){if(!cfg.enabled||!s)return;const id=String(Number(s.startTime)||Date.now());sync(null,0);if(finishSent===id)return;finishSent=id;event('finish',id,s.workout?.name||'Fit Trainer Pro',s);}
  function start(s){if(cfg.serverVersion>=3&&s)event('start',startId(s),s.workout?.exercises?.[s.index]?.name||'Упражнение',s);}
  function changeTiming(k,kind){
    const el=$(kind==='seconds'?'ft-watch-seconds-'+k:'ft-watch-time-'+k);
    if(kind==='seconds')cfg.seconds[k]=bound(el.value,k==='pause'||k==='warning'?1:0,60,defaultSeconds[k]);
    else {cfg.times[k]=clockValue(el.value,defaultTimes[k]);root.ftSetReminderPreference?.(k,cfg.times[k]);}
    el.value=kind==='seconds'?String(cfg.seconds[k]):cfg.times[k];write();root.ftRefreshSettingsVisibility?.();lastKey='';scheduleKey='';root.ftWatchSyncCurrent?.();root.ftSyncPushReminders?.();
  }
  function changeDigestDay(){cfg.digestDay=bound($('ft-watch-digest-day').value,0,6,0);write();root.ftSetReminderPreference?.('digestDay',cfg.digestDay);root.ftSyncPushReminders?.();}
  function changePeriodic(){cfg.periodic={enabled:$('ft-watch-periodic').checked,mode:$('ft-watch-periodic-mode').value,interval:bound($('ft-watch-periodic-interval').value,15,3600,60),display:$('ft-watch-periodic-display').value,phases:Object.fromEntries(Object.keys(periodicDefaults.phases).map(k=>[k,$('ft-watch-periodic-'+k).checked])),intervals:Object.fromEntries(Object.keys(periodicDefaults.phases).map(k=>[k,Number($('ft-watch-periodic-interval-'+k).value)>0?bound($('ft-watch-periodic-interval-'+k).value,15,3600,60):0]))};write();lastKey='';render();root.ftWatchSyncCurrent?.();}
  function changeOvertime(){cfg.overtime={enabled:$('ft-watch-overtime').checked,interval:bound($('ft-watch-overtime-interval').value,30,600,60),phases:Object.fromEntries(Object.keys(overtimeDefaults.phases).map(k=>[k,$('ft-watch-overtime-'+k).checked]))};write();lastKey='';render();root.ftWatchSyncCurrent?.();}
  function preferences(){refreshCapability();drainEvents();return cfg.enabled&&cfg.extended?{types:{...cfg.types},times:{...cfg.times},digestDay:cfg.digestDay,planTime:cfg.times.plan}:null;}
  function reminders(items){
    refreshCapability();
    if(!cfg.enabled||!cfg.extended)return;
    const list=items.filter(j=>cfg.types[j.type]!==false&&j.due>Date.now()-10000).map(j=>({...j,body:String(j.body).slice(0,j.type==='plan'?200:120)}));
    const key=JSON.stringify(list);if(key===scheduleKey)return;
    scheduleKey=key;schedulePending={revision:nextRevision(),jobs:list};flushSchedule();
  }
  async function flushSchedule(){
    if(scheduleBusy||!schedulePending||!cfg.enabled||!cfg.extended)return;
    const item=schedulePending,e=epoch;scheduleBusy=true;
    item.jobs=item.jobs.filter(j=>j.due>Date.now()-10000);
    try{const r=await api('schedule',item);if(e===epoch&&schedulePending===item){if(r.revision>item.revision){revision=Math.max(revision,r.revision);schedulePending={...item,revision:nextRevision()};}else schedulePending=null;}}
    catch{if(e===epoch){clearTimeout(scheduleRetry);scheduleRetry=setTimeout(flushSchedule,5000);}}
    finally{scheduleBusy=false;if(schedulePending&&schedulePending!==item)flushSchedule();}
  }
  root.FTWatch={sessionSettings:()=>typeof FTCore!=='undefined'?FTCore.flatPush(cfg):{},render,connect,disable,forceDisable,diagnostics,testPush,changeType,changeTiming,changeDigestDay,changePeriodic,changeOvertime,refreshStatus:()=>refreshCapability(true),preferences,event,reminders,sync,finish,start};
  function recoverStateSync(){
    if(document.hidden)return;
    drainEvents();refreshCapability(true);
    // Let the app's primary-tab handler reclaim the lock first.
    setTimeout(()=>root.ftWatchSyncCurrent?.(true),100);
  }
  document.addEventListener('visibilitychange',recoverStateSync);
  root.addEventListener('focus',recoverStateSync);
  root.addEventListener('pageshow',recoverStateSync);
  setTimeout(drainEvents,1500);
  root.addEventListener('online',()=>{root.ftWatchSyncCurrent?.(true);flush();root.ftSyncPushReminders?.();flushSchedule();drainEvents();});
})(typeof window==='undefined'?globalThis:window);
