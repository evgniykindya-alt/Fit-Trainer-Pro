/* Pure domain helpers; also usable by Node tests. */
const FTCore = (() => {
  const object = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const workDuration = e => e?.type === 'timer' ? (e.timerDuration || 60) : e?.type === 'sets' && e.setMode === 'time' ? (e.setDuration || 45) : 0;
  const personal = (w,s) => !!w && (typeof w.usePersonalSettings === 'boolean' ? w.usePersonalSettings : !!w.settings && s.workoutSettingsPriority === 'workout');
  const effective = (w,s,k,temp=false) => (temp || personal(w,s)) && w?.settings?.[k] != null ? w.settings[k] : s[k];
  const workoutValid = w => object(w) && typeof w.name === 'string' && Array.isArray(w.exercises) && w.exercises.every(e => object(e) && (!e.kind || ['exercise','rest','warmup'].includes(e.kind)) && (!e.type || ['time','timer','reps','sets'].includes(e.type)) && (e.name == null || typeof e.name === 'string') && ['targetReps','setsCount','timerDuration','setDuration','restBetweenSets','duration'].every(k => e[k] == null || (typeof e[k] === 'number' && Number.isFinite(e[k]) && e[k]>=0))) && (w.settings == null || object(w.settings));
  function validateBackup(d) {
    const safe = (x) => { if (!x || typeof x !== 'object') return; for (const k of Object.keys(x)) { if (['__proto__','constructor','prototype'].includes(k)) throw Error('Недопустимый ключ резервной копии'); safe(x[k]); } };
    safe(d);
    if (!object(d) || !['workouts','templates','programs','history','measurements'].some(k=>Array.isArray(d[k]))) throw Error('Неверный формат резервной копии');
    for (const k of ['workouts','templates','programs','history','measurements']) if (k in d && (!Array.isArray(d[k]) || !d[k].every(x=>object(x) && (typeof x.id==='number' || typeof x.id==='string') && !!x.id))) throw Error('Некорректный раздел: '+k);
    for (const k of ['workouts','templates']) if (d[k] && !d[k].every(workoutValid)) throw Error('Некорректные упражнения: '+k);
    if (d.history && !d.history.every(r=>Number.isFinite(new Date(r.startTime).getTime()) && r.startTime && ['exerciseNames','exerciseTimes','exerciseTypes','exerciseOriginalIndices'].every(k=>r[k]==null || Array.isArray(r[k])) && ['setResults','setWeights'].every(k=>r[k]==null || object(r[k]) || Array.isArray(r[k])) && Object.values(r.setResults||{}).every(v=>v==='skipped'||(typeof v==='number'&&Number.isFinite(v)&&v>=0)||Array.isArray(v)&&v.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0)) && Object.values(r.setWeights||{}).every(v=>Array.isArray(v)&&v.every(n=>typeof n==='number'&&Number.isFinite(n)&&n>=0)))) throw Error('Некорректная история');
    if (d.history && !d.history.every(r => (r.exerciseNames || []).every(n => typeof n === 'string') && (r.exerciseTimes || []).every(n => n === null || typeof n === 'number' && Number.isFinite(n)) && (r.exerciseOriginalIndices || []).every(n => Number.isInteger(n) && n >= 0))) throw Error('Некорректные данные упражнений в истории');
    if (d.history && !d.history.every(r => ['exerciseIds','exerciseTargets'].every(k => r[k] == null || Array.isArray(r[k]) && (!r.exerciseNames || r[k].length === r.exerciseNames.length) && r[k].every(v => v === null || (k === 'exerciseIds' ? typeof v === 'string' && !!v : Number.isInteger(v) && v > 0))))) throw Error('Некорректные цели или идентификаторы истории');
    if (d.type != null && d.type !== 'fit-trainer-backup') throw Error('Неверный тип резервной копии');
    if (d.history && !d.history.every(r => ['totalDuration','workTime','warmupSeconds','totalVolume'].every(k => r[k] == null || typeof r[k] === 'number' && Number.isFinite(r[k]) && r[k] >= 0))) throw Error('Некорректные итоги тренировки');
    if (d.settings != null && !object(d.settings)) throw Error('Некорректные настройки');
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
  return {ensureExerciseIds,exerciseMetric,workDuration,personal,effective,workoutValid,validateBackup,nextReps};
})();
if(typeof module !== 'undefined') module.exports=FTCore;
