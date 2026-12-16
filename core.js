/* Pure domain helpers; also usable by Node tests. */
const FTCore = (() => {
  const object = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const workDuration = e => e?.type === 'timer' ? (e.timerDuration || 60) : e?.type === 'sets' && e.setMode === 'time' ? (e.setDuration || 45) : 0;
  const personal = (w,s) => !!w && (typeof w.usePersonalSettings === 'boolean' ? w.usePersonalSettings : !!w.settings && s.workoutSettingsPriority === 'workout');
  const effective = (w,s,k,temp=false) => (temp || personal(w,s)) && (w?.settings?.[k] != null || (w?.quickStart && Object.prototype.hasOwnProperty.call(w.settings || {},k))) ? w.settings[k] : s[k];
  const quickDefaults = {progressMode:'inherit',profile:'standard',autoStart:true,countdown:false,resetCountdown:false,countdownDuration:3,soundMode:'beep',voiceRate:1,voiceURI:null,alarmSound:'alarm',announceNumbers:true,announceWorkoutName:true,announceExerciseName:true,announceExerciseGoal:true,announceRestName:true,announceButtons:false,askReps:true,askWeight:false,continuousBeep:false,overtimeStopwatch:false,finalWarnSeconds:5,minuteBeep:false,minuteBeepInterval:60,showStartTime:false,wakeLock:false,smartProgression:true,autoFillReps:true,autoFillWeight:true,showLastExercise:true,trackPRs:true,showVolumeStats:true,largeRunControls:false,confirmSkipExercise:false,skipWarmup:false,roundWeight:false};
  const quickEnums = {progressMode:['inherit','sets','exercises'],profile:['standard','automatic','custom'],countdownDuration:[3,5,10,15,20],soundMode:['beep','voice'],voiceRate:[0.8,1,1.3],alarmSound:['classic','alarm','soft','siren'],finalWarnSeconds:[0,5,10,15,20,30],minuteBeepInterval:[30,60,120,300,600]};
  const quickValueValid = (k,v) => k === 'voiceURI' ? v === null || typeof v === 'string' : Object.hasOwn(quickEnums,k) ? quickEnums[k].includes(v) : typeof quickDefaults[k] === 'boolean' && typeof v === 'boolean';
  const quickPrefs = p => ({...quickDefaults,...Object.fromEntries(Object.entries(object(p)?p:{}).filter(([k,v])=>Object.hasOwn(quickDefaults,k) && quickValueValid(k,v)))});
  const elementEnums={soundMode:['voice','beep','off'],countdownDuration:[3,5,10,15,20],minuteBeepInterval:[15,30,60,120,300,600],finalWarnSeconds:[0,5,10,15,20,30]};
  const elementBools=['countdown','resetCountdown','autoStart','minuteBeep','continuousBeep','announceExerciseName','announceExerciseGoal','announceNumbers','confirmSkipExercise','confirmFinish','smartProgression'];
  const validElementSetting=(k,v)=>Object.hasOwn(elementEnums,k)?elementEnums[k].includes(v):elementBools.includes(k)&&typeof v==='boolean';
  const elementSetting=(el,k,fallback)=>validElementSetting(k,el?.individualSettings?.[k])?el.individualSettings[k]:fallback;
  const spokenName = name => String(name ?? '').replace(/[0-9#*]\uFE0F?\u20E3/gu,' ').replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200D\uFE0E\uFE0F]/gu,' ').replace(/[^\p{L}\p{N}\p{M}\s/+:.,%−-]/gu,' ').replace(/\s+/g,' ').trim();
  function validateSettings(s) {
    if (!object(s)) throw Error('Некорректные настройки');
    for (const [k,v] of Object.entries(s)) {
      if (Object.hasOwn(quickDefaults,k) && k !== 'profile' && k !== 'autoStart' && v != null && !quickValueValid(k,v)) throw Error('Некорректная настройка: '+k);
    }
    if (s.quickStartPrefs != null && (!object(s.quickStartPrefs) || Object.entries(s.quickStartPrefs).some(([k,v])=>Object.hasOwn(quickDefaults,k)&&!quickValueValid(k,v)))) throw Error('Некорректные настройки быстрого старта');
  }
  const workoutValid = w => object(w) && typeof w.name === 'string' && Array.isArray(w.exercises) && w.exercises.every(e => object(e) && (!e.kind || ['exercise','rest','warmup'].includes(e.kind)) && (!e.type || ['time','timer','reps','sets'].includes(e.type)) && (e.name == null || typeof e.name === 'string') && ['targetReps','setsCount','timerDuration','setDuration','restBetweenSets','duration'].every(k => e[k] == null || (typeof e[k] === 'number' && Number.isFinite(e[k]) && e[k]>=0))) && (w.settings == null || object(w.settings));
  function validateBackup(d) {
    const safe = (root) => { const stack = [root], seen = new WeakSet(); while (stack.length) { const x = stack.pop(); if (!x || typeof x !== 'object') continue; if (seen.has(x)) continue; seen.add(x); for (const k of Object.keys(x)) { if (['__proto__','constructor','prototype'].includes(k)) throw Error('Недопустимый ключ резервной копии'); if (x[k] && typeof x[k] === 'object') stack.push(x[k]); } } };
    safe(d);
    if (!object(d) || !['workouts','templates','programs','history','measurements'].some(k=>Array.isArray(d[k]))) throw Error('Неверный формат резервной копии');
    for (const k of ['workouts','templates','programs','history','measurements']) if (k in d && (!Array.isArray(d[k]) || !d[k].every(x=>object(x) && (typeof x.id==='number' && Number.isFinite(x.id) || typeof x.id==='string' && !!x.id.trim()) && !!x.id))) throw Error('Некорректный раздел: '+k);
    for (const k of ['workouts','templates']) if (d[k] && !d[k].every(workoutValid)) throw Error('Некорректные упражнения: '+k);
    if (d.history && !d.history.every(r=>Number.isFinite(new Date(r.startTime).getTime()) && r.startTime && ['exerciseNames','exerciseTimes','exerciseTypes','exerciseOriginalIndices'].every(k=>r[k]==null || Array.isArray(r[k])) && ['setResults','setWeights'].every(k=>r[k]==null || object(r[k]) || Array.isArray(r[k])) && Object.values(r.setResults||{}).every(v=>v==='skipped'||(typeof v==='number'&&Number.isFinite(v)&&v>=0)||Array.isArray(v)&&v.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0)) && Object.values(r.setWeights||{}).every(v=>Array.isArray(v)&&v.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0)))) throw Error('Некорректная история');
    if (d.history && !d.history.every(r => (r.exerciseNames || []).every(n => typeof n === 'string') && (r.exerciseTimes || []).every(n => n === null || typeof n === 'number' && Number.isFinite(n)) && (r.exerciseOriginalIndices || []).every(n => Number.isInteger(n) && n >= 0))) throw Error('Некорректные данные упражнений в истории');
    if (d.history && !d.history.every(r => ['exerciseIds','exerciseTargets'].every(k => r[k] == null || Array.isArray(r[k]) && (!r.exerciseNames || r[k].length === r.exerciseNames.length) && r[k].every(v => v === null || (k === 'exerciseIds' ? typeof v === 'string' && !!v : Number.isInteger(v) && v > 0))))) throw Error('Некорректные цели или идентификаторы истории');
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
  return {elementSetting,validElementSetting,quickDefaults,quickPrefs,spokenName,ensureExerciseIds,exerciseMetric,workDuration,personal,effective,workoutValid,validateBackup,nextReps};
})();
if(typeof module !== 'undefined') module.exports=FTCore;
