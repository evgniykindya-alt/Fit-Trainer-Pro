/* Pure domain helpers; also usable by Node tests. */
const FTCore = (() => {
  const object = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const workDuration = e => e?.type === 'timer' ? (e.timerDuration || 60) : e?.type === 'sets' && e.setMode === 'time' ? (e.setDuration || 45) : 0;
  const personal = (w,s) => !!w && (typeof w.usePersonalSettings === 'boolean' ? w.usePersonalSettings : !!w.settings && s.workoutSettingsPriority === 'workout');
  const effective = (w,s,k,temp=false) => (temp || personal(w,s)) && (w?.settings?.[k] != null || ((k==='voiceURI'||k.endsWith('_voiceURI')) && Object.hasOwn(w?.settings||{},k))) ? w.settings[k] : s[k];
  const quickDefaults = {progressMode:'inherit',profile:'standard',autoStart:true,countdown:false,resetCountdown:false,countdownDuration:3,soundMode:'beep',voiceRate:1,voiceURI:null,alarmSound:'alarm',announceNumbers:true,announceWorkoutName:true,announceExerciseName:true,announceExerciseGoal:true,announceRestName:true,announceButtons:false,askReps:true,askWeight:false,continuousBeep:false,overtimeStopwatch:false,finalWarnSeconds:5,minuteBeep:false,minuteBeepInterval:60,showStartTime:false,wakeLock:false,smartProgression:true,autoFillReps:true,autoFillWeight:true,showLastExercise:true,trackPRs:true,showVolumeStats:true,largeRunControls:false,confirmSkipExercise:false,skipWarmup:false,roundWeight:false};
  const quickEnums = {progressMode:['inherit','sets','exercises'],profile:['standard','automatic','custom'],countdownDuration:[3,5,10,15,20],soundMode:['beep','voice','off'],voiceRate:[0.8,1,1.3],alarmSound:['classic','alarm','soft','siren'],finalWarnSeconds:[0,5,10,15,20,30],minuteBeepInterval:[15,30,60,120,300,600]};
  // Scope catalog: common training behavior, independent from app appearance/storage.
  const flags={confirmFinish:false,smartPlateau:true,smartDecline:true,smartRest:true};
  const energyDefaults={enabled:false,brightness:30,delay:15,black:true,motionOff:true,wakeTouch:true,wakeEnd:true,work:true,rest:true,warmup:true,water:true};
  const pushTypes={work:true,rest:true,warmup:true,water:true,warning:true,next:true,start:false,pause:true,finish:true,summary:true,pr:true};
  const pushSeconds={work:0,rest:0,warmup:0,water:0,warning:10,next:0,start:5,pause:5,finish:5,summary:12,pr:19};
  const phases=['work','rest','warmup','water'];
  const pushDefaults={push_enabled:true,...Object.fromEntries(Object.entries(pushTypes).map(([k,v])=>['push_'+k,v])),...Object.fromEntries(Object.entries(pushSeconds).map(([k,v])=>['push_seconds_'+k,v])),
    push_periodic_enabled:false,push_periodic_mode:'fixed',push_periodic_interval:60,push_periodic_display:'both',
    push_overtime_enabled:false,push_overtime_interval:60,
    ...Object.fromEntries(phases.map(k=>['push_periodic_phase_'+k,k==='work'])),
    ...Object.fromEntries(phases.map(k=>['push_periodic_interval_'+k,0])),
    ...Object.fromEntries(phases.filter(k=>k!=='warmup').map(k=>['push_overtime_phase_'+k,true]))};
  const extraDefaults={...flags,...Object.fromEntries(Object.entries(energyDefaults).map(([k,v])=>['energy_'+k,v])),...pushDefaults};
  const scopeDefaults={...quickDefaults,...extraDefaults}; delete scopeDefaults.profile;
  const phaseKeys=['autoStart','soundMode','voiceURI','voiceRate','alarmSound','announceButtons','announceExerciseName','announceExerciseGoal','announceRestName','announceNumbers','countdown','countdownDuration','resetCountdown','minuteBeep','minuteBeepInterval','finalWarnSeconds','continuousBeep','overtimeStopwatch','wakeLock','largeRunControls','showStartTime','energy_enabled','energy_brightness','energy_delay','energy_black','energy_motionOff','energy_wakeTouch','energy_wakeEnd'];
  const phaseKey=k=>/^phase_(work|rest|warmup|water)_(.+)$/.exec(k);
  const scopeValueValid=(k,v)=>{
    const phase=phaseKey(k);if(phase)return phaseKeys.includes(phase[2])&&scopeValueValid(phase[2],v);
    if(!Object.hasOwn(scopeDefaults,k))return false;
    if(k==='voiceURI')return v===null||typeof v==='string';
    if(Object.hasOwn(quickEnums,k))return quickEnums[k].includes(v);
    if(k==='energy_brightness')return Number.isInteger(v)&&v>=10&&v<=100&&v%5===0;
    if(k==='energy_delay')return [5,10,15,30,60,120].includes(v);
    if(k.startsWith('push_seconds_'))return Number.isInteger(v)&&v>=(['push_seconds_warning','push_seconds_pause'].includes(k)?1:0)&&v<=60;
    if(k==='push_periodic_mode')return ['fixed','sound'].includes(v);
    if(k==='push_periodic_display')return ['elapsed','remaining','both'].includes(v);
    if(k==='push_periodic_interval'||k.startsWith('push_periodic_interval_'))return Number.isInteger(v)&&((k!=='push_periodic_interval'&&v===0)||(v>=15&&v<=3600));
    if(k==='push_overtime_interval')return Number.isInteger(v)&&v>=30&&v<=600;
    return typeof scopeDefaults[k]==='boolean'&&typeof v==='boolean';
  };
  const quickValueValid=(k,v)=>k==='profile'?quickEnums.profile.includes(v):scopeValueValid(k,v);
  const scopeValues=p=>Object.fromEntries(Object.entries(object(p)?p:{}).filter(([k,v])=>scopeValueValid(k,v)));
  const quickPrefs=p=>({...quickDefaults,...Object.fromEntries(Object.entries(object(p)?p:{}).filter(([k,v])=>quickValueValid(k,v)))});
  const validElementSetting=(k,v)=>!phaseKey(k)&&!['progressMode','announceWorkoutName','trackPRs','showVolumeStats','skipWarmup','energy_work','energy_rest','energy_warmup','energy_water','push_finish','push_summary','push_pr','push_seconds_finish','push_seconds_summary','push_seconds_pr'].includes(k)&&scopeValueValid(k,v);
  const elementSetting=(el,k,fallback)=>validElementSetting(k,el?.individualSettings?.[k])?el.individualSettings[k]:fallback;
  function resolved(s,globals,k,stage=true){
    const w=s?.workout,el=w?.exercises?.[s.index];let base=k==='autoStart'&&w?!!w.autoStart:effective(w,globals,k,!!s?.isTemp);
    if(!stage)return base;
    let phase=s?.phase;
    if(phase==='ready'||phase==='countdown')phase=el?.kind==='warmup'?'warmup':el?.kind==='rest'?(el.restType==='water'?'water':'rest'):'work';
    if(phase==='rest'&&s.restPhase!=='between-sets'&&el?.restType==='water')phase='water';
    const pk='phase_'+phase+'_'+k,pv=effective(w,globals,pk,!!s?.isTemp);
    if(scopeValueValid(pk,pv))base=pv;
    base=elementSetting(el,k,base);
    return s?.phase==='rest'&&s.restPhase==='between-sets'?elementSetting({individualSettings:el?.restIndividualSettings},k,base):base;
  }
  function flatPush(cfg={}){
    const p={...pushDefaults};
    for(const k of Object.keys(pushTypes)){if(typeof cfg.types?.[k]==='boolean')p['push_'+k]=cfg.types[k];if(scopeValueValid('push_seconds_'+k,cfg.seconds?.[k]))p['push_seconds_'+k]=cfg.seconds[k];}
    for(const k of ['enabled','mode','interval','display'])if(scopeValueValid('push_periodic_'+k,cfg.periodic?.[k]))p['push_periodic_'+k]=cfg.periodic[k];
    for(const k of ['enabled','interval'])if(scopeValueValid('push_overtime_'+k,cfg.overtime?.[k]))p['push_overtime_'+k]=cfg.overtime[k];
    for(const k of phases){if(typeof cfg.periodic?.phases?.[k]==='boolean')p['push_periodic_phase_'+k]=cfg.periodic.phases[k];if(scopeValueValid('push_periodic_interval_'+k,cfg.periodic?.intervals?.[k]))p['push_periodic_interval_'+k]=cfg.periodic.intervals[k];if(k!=='warmup'&&typeof cfg.overtime?.phases?.[k]==='boolean')p['push_overtime_phase_'+k]=cfg.overtime.phases[k];}
    return p;
  }
  function pushPolicy(s,cfg,globals={}){
    const flat={...globals,...flatPush(cfg)},get=k=>resolved(s,flat,k);
    const types={...cfg.types},seconds={...cfg.seconds},master=get('push_enabled'),workoutMaster=resolved(s,flat,'push_enabled',false);
    for(const k of Object.keys(pushTypes)){types[k]=get('push_'+k)&&(['finish','summary','pr'].includes(k)?workoutMaster:master);seconds[k]=get('push_seconds_'+k);}
    const periodic={...Object.fromEntries(['enabled','mode','interval','display'].map(k=>[k,get('push_periodic_'+k)])),phases:Object.fromEntries(phases.map(k=>[k,get('push_periodic_phase_'+k)])),intervals:Object.fromEntries(phases.map(k=>[k,get('push_periodic_interval_'+k)]))};
    const overtime={enabled:get('push_overtime_enabled'),interval:get('push_overtime_interval'),phases:Object.fromEntries(phases.filter(k=>k!=='warmup').map(k=>[k,get('push_overtime_phase_'+k)]))};
    if(!master){periodic.enabled=false;overtime.enabled=false;}
    return {types,seconds,periodic,overtime};
  }
  function flatEnergy(cfg={}){return Object.fromEntries(Object.entries(energyDefaults).map(([k,v])=>['energy_'+k,scopeValueValid('energy_'+k,cfg?.[k])?cfg[k]:v]));}
  function energyPolicy(s,globals){
    const flat={...globals,...flatEnergy(globals.energyDisplay)},result=Object.fromEntries(Object.keys(energyDefaults).map(k=>[k,resolved(s,flat,'energy_'+k)]));
    const el=s?.workout?.exercises?.[s.index];const phase=s?.phase==='rest'&&s.restPhase!=='between-sets'&&el?.restType==='water'?'water':s?.phase;const own=(s?.phase==='rest'&&s.restPhase==='between-sets'?el?.restIndividualSettings?.energy_enabled:undefined)??el?.individualSettings?.energy_enabled??effective(s?.workout,globals,'phase_'+phase+'_energy_enabled',!!s?.isTemp);
    if(typeof own==='boolean'){const p=s.phase==='rest'&&s.restPhase!=='between-sets'&&el?.restType==='water'?'water':s.phase;if(phases.includes(p))result[p]=own;}
    return result;
  }
  function scopeSnapshot(globals,prefs={}){const base={...scopeDefaults,...scopeValues(globals),...scopeValues(prefs)};if(base.progressMode==='inherit')base.progressMode=globals.progressMode==='exercises'?'exercises':'sets';return base;}
  const spokenName = name => String(name ?? '').replace(/[0-9#*]\uFE0F?\u20E3/gu,' ').replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200D\uFE0E\uFE0F]/gu,' ').replace(/[^\p{L}\p{N}\p{M}\s/+:.,%−-]/gu,' ').replace(/\s+/g,' ').trim();
  function validateSettings(s) {
    if (!object(s)) throw Error('Некорректные настройки');
    for (const [k,v] of Object.entries(s)) {
      if ((Object.hasOwn(scopeDefaults,k)||phaseKey(k)) && k !== 'profile' && k !== 'autoStart' && v != null && !quickValueValid(k,v)) throw Error('Некорректная настройка: '+k);
    }
    if (s.quickStartPrefs != null && (!object(s.quickStartPrefs) || Object.entries(s.quickStartPrefs).some(([k,v])=>(Object.hasOwn(scopeDefaults,k)||phaseKey(k)||k==='profile')&&!quickValueValid(k,v)))) throw Error('Некорректные настройки быстрого старта');
  }
  const validRepGoal = n => Number.isInteger(n) && n>=1 && n<=999;
  const hasSetGoals = e => e?.type==='sets' && e.setMode!=='time' && Array.isArray(e.setTargets);
  const repGoal = (e,set=1) => hasSetGoals(e)&&validRepGoal(e.setTargets[Math.max(0,set-1)])?e.setTargets[Math.max(0,set-1)]:(e?.targetReps||10);
  // Set numbers give repetition goals context even when exercise numbering is off.
  function setGoalSpeech(e,set,announceNumbers,announceGoal,pluralReps){
    if(e?.type!=='sets'||e.setMode==='time')return '';
    const parts=[];
    if(announceNumbers||announceGoal)parts.push(set===1?'Первый подход':'Подход '+set);
    if(announceGoal){const n=repGoal(e,set);parts.push('Цель: '+n+' '+pluralReps(n));}
    return parts.join(', ');
  }
  function setStartSpeech(e,name,goal){
    if(e?.type!=='sets'||e.setMode==='time')return [name,goal].filter(Boolean).join(', ');
    // The set label is already part of the goal; do not speak it twice for a named set.
    if(goal&&/^(?:первый подход|подход 1)(?:,|$)/iu.test(goal)){
      name=String(name||'').replace(/(?:^|[, ]+)(?:первый подход|подход 1)[.!]?$/iu,'').trim();
    }
    return [name,goal].filter(Boolean).join(', ');
  }
  function betweenSetRestSpeech(set,announceRestName,announceNumbers){
    const rest=announceRestName!==false;
    return [rest?'Отдых':'',rest||announceNumbers?'Следующий подход '+set:''].filter(Boolean).join('. ');
  }
  const setGoals = e => Array.from({length:Math.max(1,Math.min(999,Number(e?.setsCount)||3))},(_,i)=>Math.max(1,Math.min(999,Math.round(Number(repGoal(e,i+1))||10))));
  const validGoalArray = x => Array.isArray(x)&&x.length<=999&&x.every(validRepGoal);
  const validWeightGoal = n => typeof n==='number'&&Number.isFinite(n)&&n>0&&n<=9999;
  const supportsWeightGoal = e => e?.kind==='exercise'&&(e.type==='sets'||e.type==='reps'||(['timer','time'].includes(e.type)&&e.trackReps));
  const weightGoal = (e,set=1) => !supportsWeightGoal(e)?null:(e.type==='sets'&&validWeightGoal(e.setWeightTargets?.[set-1]))?e.setWeightTargets[set-1]:validWeightGoal(e.targetWeight)?e.targetWeight:null;
  const validWeightGoalArray = x => Array.isArray(x)&&x.length<=999&&x.every(n=>n==null||validWeightGoal(n));
  const weightGoalText = n => validWeightGoal(n)?n.toLocaleString('ru-RU',{useGrouping:false,maximumFractionDigits:3})+' кг':'';

  // Circuits are saved as ordinary exercise/rest stages. The flat queue is the
  // single source of truth for the timer, journal, undo and individual goals.
  const circuitInt=(v,min,max,d)=>Number.isInteger(Number(v))&&v!==null&&v!==''?Math.max(min,Math.min(max,Number(v))):d;
  const circuitConfig=c=>({rounds:circuitInt(c?.rounds,1,20,3),between:circuitInt(c?.between,0,3600,0),after:circuitInt(c?.after,0,3600,120),auto:typeof c?.auto==='boolean'?c.auto:true});
  function circuitMeta(e){
    const c=e?.circuit;
    if(!object(c)||typeof c.id!=='string'||!c.id||c.id.length>120||typeof c.slotId!=='string'||!c.slotId||c.slotId.length>120)return null;
    if(!Number.isInteger(c.round)||!Number.isInteger(c.rounds)||c.round<1||c.round>c.rounds||c.rounds>20||!Number.isInteger(c.slot)||!Number.isInteger(c.slots)||c.slot<1||c.slot>c.slots||c.slots<2||c.slots>12)return null;
    if(!Number.isInteger(c.between)||c.between<0||c.between>3600||!Number.isInteger(c.after)||c.after<0||c.after>3600||typeof c.auto!=='boolean')return null;
    if(e.kind==='exercise'&&c.role==='work'||e.kind==='rest'&&(c.role==='between'||c.role==='round'))return c;
    return null;
  }
  function circuitGroupAt(list,index){
    const first=circuitMeta(list[index]);
    if(!first||first.role!=='work'||first.round!==1||first.slot!==1)return null;
    const cfg=circuitConfig(first),slots=[],stages=[];
    let pos=index;
    for(let round=1;round<=cfg.rounds;round++)for(let slot=1;slot<=first.slots;slot++){
      const e=list[pos],m=circuitMeta(e);
      if(!m||m.id!==first.id||m.round!==round||m.slot!==slot||m.slots!==first.slots||m.rounds!==cfg.rounds||m.between!==cfg.between||m.after!==cfg.after||m.auto!==cfg.auto||m.role!=='work')return null;
      if(round===1){if(slots.some(x=>x.circuit.slotId===m.slotId))return null;slots.push(e);}
      else if(slots[slot-1].circuit.slotId!==m.slotId)return null;
      stages.push(e);pos++;
      const role=slot<first.slots?'between':round<cfg.rounds?'round':null,seconds=role==='between'?cfg.between:role==='round'?cfg.after:0;
      if(seconds>0){
        const rest=list[pos],r=circuitMeta(rest);
        if(!r||r.id!==first.id||r.round!==round||r.slot!==slot||r.slotId!==m.slotId||r.role!==role||r.slots!==first.slots||r.rounds!==cfg.rounds||r.between!==cfg.between||r.after!==cfg.after||r.auto!==cfg.auto||rest.duration!==seconds)return null;
        stages.push(rest);pos++;
      }
    }
    return {id:first.id,start:index,end:pos,config:cfg,slots,stages};
  }
  function circuitGroupsValid(list){
    const ids=new Set();
    for(let i=0;i<list.length;){
      if(list[i]?.circuit==null){i++;continue;}
      const g=circuitGroupAt(list,i);if(!g||ids.has(g.id))return false;
      ids.add(g.id);i=g.end;
    }
    return true;
  }
  function buildCircuit(id,slots,config,previous=[],makeId){
    if(typeof id!=='string'||!id||id.length>120||!Array.isArray(slots)||slots.length<2||slots.length>12||typeof makeId!=='function')throw Error('Некорректный круговой блок');
    const cfg=circuitConfig(config),copy=x=>JSON.parse(JSON.stringify(x));
    const old=new Map(previous.map(e=>{const c=circuitMeta(e);return [c?[c.slotId,c.round,c.role].join('|'):'',e];}));
    const slotIds=slots.map(e=>e.circuit?.slotId||makeId());
    if(new Set(slotIds).size!==slotIds.length)throw Error('Повторяющийся этап');
    const out=[];
    const meta=(round,slot,role)=>({id,round,slot,slots:slots.length,slotId:slotIds[slot-1],role,...cfg});
    const applyAuto=(e,prior)=>{
      if(!prior||prior.circuit?.auto!==cfg.auto)e.individualSettings={...(e.individualSettings||{}),autoStart:cfg.auto};
      return e;
    };
    for(let round=1;round<=cfg.rounds;round++)for(let slot=1;slot<=slots.length;slot++){
      const src=slots[slot-1],prior=old.get([slotIds[slot-1],round,'work'].join('|'));
      const stage=copy(prior||src);
      stage.kind='exercise';stage.circuit=meta(round,slot,'work');
      stage.exerciseId=prior?.exerciseId||(round===1&&src.exerciseId?src.exerciseId:makeId());
      out.push(applyAuto(stage,prior));
      const role=slot<slots.length?'between':round<cfg.rounds?'round':null,seconds=role==='between'?cfg.between:role==='round'?cfg.after:0;
      if(seconds>0){
        const oldRest=old.get([slotIds[slot-1],round,role].join('|'));
        const rest=oldRest?copy(oldRest):{kind:'rest',restType:'rest',name:'Отдых',notes:''};
        rest.duration=seconds;rest.circuit=meta(round,slot,role);out.push(applyAuto(rest,oldRest));
      }
    }
    return out;
  }
  function circuitExerciseName(name,c){
    if(!circuitLabel(c))return String(name||'Упражнение');
    return String(name||'Упражнение')+(Number.isInteger(c.block)&&c.block>1?' · Блок '+c.block:'')+' · Круг '+c.round;
  }
  function circuitWorkoutName(e,list){
    if(!e?.circuit)return String(e?.name||'Упражнение');
    const ids=[...new Set(list.filter(x=>x.circuit).map(x=>x.circuit.id))];
    return circuitExerciseName(e.name,{...e.circuit,block:ids.indexOf(e.circuit.id)+1});
  }
  function circuitLabel(c){return c&&Number.isInteger(c.round)&&Number.isInteger(c.rounds)&&c.round>=1&&c.round<=c.rounds&&c.rounds<=20?'Круг '+c.round+' из '+c.rounds:'';}
  const workoutValid = w => object(w) && typeof w.name === 'string' && Array.isArray(w.exercises) && w.exercises.every(e => object(e) && (!e.kind || ['exercise','rest','warmup'].includes(e.kind)) && (!e.type || ['time','timer','reps','sets'].includes(e.type)) && (e.name == null || typeof e.name === 'string') && ['setTargets','deloadSetTargets'].every(k=>e[k]==null||validGoalArray(e[k])) && (e.targetWeight==null||validWeightGoal(e.targetWeight)) && (e.setWeightTargets==null||validWeightGoalArray(e.setWeightTargets)) && ['targetReps','setsCount','timerDuration','setDuration','restBetweenSets','duration'].every(k => e[k] == null || (typeof e[k] === 'number' && Number.isFinite(e[k]) && e[k]>=0))) && (w.settings == null || object(w.settings)) && circuitGroupsValid(w.exercises);
  function validateBackup(d) {
    const safe = (root) => { const stack = [root], seen = new WeakSet(); while (stack.length) { const x = stack.pop(); if (!x || typeof x !== 'object') continue; if (seen.has(x)) continue; seen.add(x); for (const k of Object.keys(x)) { if (['__proto__','constructor','prototype'].includes(k)) throw Error('Недопустимый ключ резервной копии'); if (x[k] && typeof x[k] === 'object') stack.push(x[k]); } } };
    safe(d);
    if (!object(d) || !['workouts','templates','programs','history','measurements'].some(k=>Array.isArray(d[k]))) throw Error('Неверный формат резервной копии');
    for (const k of ['workouts','templates','programs','history','measurements']) if (k in d && (!Array.isArray(d[k]) || !d[k].every(x=>object(x) && (typeof x.id==='number' && Number.isFinite(x.id) || typeof x.id==='string' && !!x.id.trim()) && !!x.id))) throw Error('Некорректный раздел: '+k);
    for (const k of ['workouts','templates']) if (d[k] && !d[k].every(workoutValid)) throw Error('Некорректные упражнения: '+k);
    if (d.history && !d.history.every(r=>Number.isFinite(new Date(r.startTime).getTime()) && r.startTime && ['exerciseNames','exerciseTimes','exerciseTypes','exerciseOriginalIndices'].every(k=>r[k]==null || Array.isArray(r[k])) && ['setResults','setWeights'].every(k=>r[k]==null || object(r[k]) || Array.isArray(r[k])) && Object.values(r.setResults||{}).every(v=>v==='skipped'||(typeof v==='number'&&Number.isFinite(v)&&v>=0)||Array.isArray(v)&&v.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0)) && Object.values(r.setWeights||{}).every(v=>Array.isArray(v)&&v.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0)))) throw Error('Некорректная история');
    if (d.history && !d.history.every(r => (r.exerciseNames || []).every(n => typeof n === 'string') && (r.exerciseTimes || []).every(n => n === null || typeof n === 'number' && Number.isFinite(n)) && (r.exerciseOriginalIndices || []).every(n => Number.isInteger(n) && n >= 0))) throw Error('Некорректные данные упражнений в истории');
    if (d.history && !d.history.every(r => ['exerciseIds','exerciseTargets'].every(k => r[k] == null || Array.isArray(r[k]) && (!r.exerciseNames || r[k].length === r.exerciseNames.length) && r[k].every(v => v === null || (k === 'exerciseIds' ? typeof v === 'string' && !!v : Number.isInteger(v) && v > 0))))) throw Error('Некорректные цели или идентификаторы истории');
    if(d.history&&!d.history.every(r=>r.exerciseCircuits==null||Array.isArray(r.exerciseCircuits)&&Array.isArray(r.exerciseNames)&&r.exerciseCircuits.length===r.exerciseNames.length&&r.exerciseCircuits.every(c=>c===null||object(c)&&Number.isInteger(c.round)&&Number.isInteger(c.rounds)&&c.round>=1&&c.round<=c.rounds&&c.rounds<=20&&Number.isInteger(c.slot)&&Number.isInteger(c.slots)&&c.slot>=1&&c.slot<=c.slots&&c.slots<=12&&Number.isInteger(c.block)&&c.block>=1)))throw Error('Некорректные данные кругов');
    if (d.history && !d.history.every(r=>r.exerciseSetTargets==null||(Array.isArray(r.exerciseSetTargets)&&(!r.exerciseNames||r.exerciseSetTargets.length===r.exerciseNames.length)&&r.exerciseSetTargets.every(a=>a===null||validGoalArray(a))))) throw Error('Некорректные цели подходов');
    if (d.history && !d.history.every(r=>r.restLog == null || ((v)=>Array.isArray(v) && v.every(e=>e && Number.isSafeInteger(e.index) && e.index>=0 && Number.isSafeInteger(e.set) && e.set>=1 && ['rest','water'].includes(e.kind) && typeof e.name==='string' && Number.isFinite(e.seconds) && e.seconds>=0))(r.restLog))) throw Error('Некорректная история отдыха');
    if (d.type != null && d.type !== 'fit-trainer-backup') throw Error('Неверный тип резервной копии');
    if (d.history && !d.history.every(r => ['totalDuration','workTime','warmupSeconds','totalVolume'].every(k => r[k] == null || typeof r[k] === 'number' && Number.isFinite(r[k]) && r[k] >= 0))) throw Error('Некорректные итоги тренировки');
    if (d.settings != null) validateSettings(d.settings);
    for (const k of ['workouts','templates']) for (const w of d[k] || []) if (w.settings != null) validateSettings(w.settings);
    if (d.measurements && !d.measurements.every(m=>m.date)) throw Error('Некорректные замеры');
    for (const k of ['workouts','templates','programs','history','measurements']) {
      if (d[k] && new Set(d[k].map(x=>String(x.id))).size !== d[k].length) throw Error('Повторяющиеся ID: '+k);
    }
    if (d.programs && !d.programs.every(p=>p.weeks == null || Array.isArray(p.weeks) && p.weeks.every(w=>object(w) && (w.days == null || object(w.days))))) throw Error('Некорректные недели программы');
    return d;
  }
  const nextReps = (target,sets) => Array.isArray(sets)&&sets.length&&sets.every(n=>Number.isFinite(n)&&n>=target)&&target<999 ? Math.min(999,target+Math.max(1,Math.floor(target*.05))) : null;
  function exerciseMetric(metric,type,sets,weights,seconds) {
    if (sets === 'skipped' || seconds < 0) return null;
    if (metric === 'duration') return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
    if (type === 'time') return null;
    const reps = Array.isArray(sets) ? sets : typeof sets === 'number' ? [sets] : [];
    if (!reps.length || !reps.every(n=>Number.isFinite(n)&&n>=0)) return null;
    if (metric === 'pace') return Number.isFinite(seconds)&&seconds>0 ? Math.round(reps.reduce((a,b)=>a+b,0)*600/seconds)/10 : null;
    if (metric === 'volume' && Array.isArray(weights) && weights.some(w=>w>0)) return Math.round(reps.reduce((a,b,i)=>a+b*(Number(weights[i])||0),0)*10)/10;
    return null;
  }
  function ensureExerciseIds(list, makeId) {
    const seen = new Set();
    for (const e of list) {
      if (!e || e.kind !== "exercise") continue;
      if (typeof e.exerciseId !== "string" || !e.exerciseId || seen.has(e.exerciseId)) e.exerciseId = makeId();
      seen.add(e.exerciseId);
    }
    return list;
  }
  return {circuitConfig,circuitMeta,circuitGroupAt,circuitGroupsValid,buildCircuit,circuitLabel,circuitExerciseName,circuitWorkoutName,validRepGoal,validWeightGoal,supportsWeightGoal,weightGoal,weightGoalText,hasSetGoals,repGoal,setGoalSpeech,setStartSpeech,betweenSetRestSpeech,setGoals,scopeDefaults,phaseKeys,extraDefaults,scopeValues,scopeValueValid,scopeSnapshot,resolved,flatEnergy,energyPolicy,flatPush,pushPolicy,elementSetting,validElementSetting,quickDefaults,quickPrefs,spokenName,ensureExerciseIds,exerciseMetric,workDuration,personal,effective,workoutValid,validateBackup,nextReps};
})();
if(typeof module !== 'undefined') module.exports=FTCore;
