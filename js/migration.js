/* Conservative history identity migration: never guess ambiguous matches. */
const FTMigration = (() => {
 const norm = s => String(s || '').trim().replace(/\s+/g,' ').toLowerCase();
 function linkHistory(history, workouts) {
  let changed = false;
  for (const r of history) {
   if (!Array.isArray(r.exerciseNames)) continue;
   const w = workouts.find(w => String(w.id) === String(r.workoutId));
   if (!w) continue;
   const ids = r.exerciseNames.map((name,i) => {
    if (r.exerciseIds?.[i]) return r.exerciseIds[i];
    if (!norm(name)) return null;
    const matches = w.exercises.filter(e => e.kind === 'exercise' && e.exerciseId && [e.name,...(Array.isArray(e.previousNames)?e.previousNames:[])].some(n=>norm(n)===norm(name)));
    return matches.length === 1 ? matches[0].exerciseId : null;
   });
   if (ids.some(Boolean) && JSON.stringify(ids)!==JSON.stringify(r.exerciseIds)) { r.exerciseIds=ids; changed=true; }
  }
  return changed;
 }
 return {linkHistory};
})();
if(typeof module !== 'undefined') module.exports=FTMigration;
function validateAndMigrateDB() {
    if (!Array.isArray(DB.workouts)) DB.workouts = [];
    if (!Array.isArray(DB.templates)) DB.templates = [];
    if (!Array.isArray(DB.programs)) DB.programs = [];
    if (!Array.isArray(DB.history)) DB.history = [];
    if (!Array.isArray(DB.measurements)) DB.measurements = [];
    if (!DB.settings || typeof DB.settings !== 'object' || Array.isArray(DB.settings)) DB.settings = {};
    DB.settings.timerFont = normalizeTimerFont(DB.settings.timerFont);
    DB.settings.appFontEnabled = DB.settings.appFontEnabled === true;

    DB.workouts = DB.workouts.filter(w => w && typeof w === 'object' && w.id && Array.isArray(w.exercises));
    DB.templates = DB.templates.filter(t => t && typeof t === 'object' && t.id && Array.isArray(t.exercises));
    DB.programs = DB.programs.filter(p => p && typeof p === 'object' && p.id);
    DB.history = DB.history.filter(h => h && typeof h === 'object' && h.id && h.startTime);
    DB.measurements = DB.measurements.filter(m => m && typeof m === 'object' && m.id && m.date);

    if (!DB.settings.dismissedUntil || typeof DB.settings.dismissedUntil !== 'object' || Array.isArray(DB.settings.dismissedUntil)) DB.settings.dismissedUntil = {};
    if (typeof DB.settings.lastNotifAutoShow !== 'string') DB.settings.lastNotifAutoShow = '';
    if (![1,2,3,4,24].includes(DB.settings.snoozeDuration)) DB.settings.snoozeDuration = 2;

    let migrated = false;
    const migrateExercisesList = (list) => {
        const hasKind = list.some(e => e && (e.kind === 'exercise' || e.kind === 'rest' || e.kind === 'warmup'));
        if (hasKind) {
            return list.map(e => {
                if (!e || typeof e !== 'object') return null;
                if (e.kind === 'rest') return { ...e, kind: 'rest', restType: e.restType === 'water' ? 'water' : 'rest', duration: (typeof e.duration === 'number') ? e.duration : (e.duration === null ? null : 60), notes: e.notes || '' };
                if (e.kind === 'warmup') {
                    const mode = e.mode === 'free' ? 'free' : 'timer';
                    if (mode === 'free') return { ...e, kind: 'warmup', name: e.name || 'Разминка', duration: null, mode: 'free' };
                    let dur = (typeof e.duration === 'number') ? e.duration : 180;
                    if (dur < 5) dur = 5;
                    return { ...e, kind: 'warmup', name: e.name || 'Разминка', duration: dur, mode: 'timer' };
                }
                const ex = { ...e, kind: 'exercise', name: e.name || '', type: e.type === 'reps' || e.type === 'sets' || e.type === 'timer' ? e.type : 'time', notes: e.notes || '' };
                if (ex.type === 'timer') ex.timerDuration = (typeof e.timerDuration === 'number' && e.timerDuration >= 5) ? e.timerDuration : 60;
                if (ex.type === 'reps') ex.targetReps = e.targetReps || 10;
                if (['time','timer'].includes(ex.type) && e.trackReps === true) { ex.trackReps = true; ex.targetReps = Math.max(1, Math.min(999, parseInt(e.targetReps) || 10)); }
                if (ex.type === 'sets') {
                    ex.setsCount = e.setsCount || 3;
                    ex.setMode = e.setMode === 'time' ? 'time' : 'reps';
                    if (ex.setMode === 'reps') ex.targetReps = e.targetReps || 10;
                    else ex.setDuration = e.setDuration || 45;
                    ex.restBetweenSets = e.restBetweenSets ?? 60;
                }
                return ex;
            }).filter(Boolean);
        }
        const result = [];
        list.forEach((ex, i) => {
            if (!ex || typeof ex !== 'object') return;
            const next = list[i + 1];
            const isLast = i === list.length - 1;
            if (ex.waterBreak) { result.push({ kind: 'rest', restType: 'water', duration: isLast ? null : (ex.restSeconds || 60), notes: ex.notes || '' }); return; }
            const newEx = { ...ex, kind: 'exercise', name: ex.name || '', type: ex.type === 'reps' || ex.type === 'sets' || ex.type === 'timer' ? ex.type : 'time', notes: ex.notes || '' };
            if (newEx.type === 'timer') newEx.timerDuration = (typeof ex.timerDuration === 'number' && ex.timerDuration >= 5) ? ex.timerDuration : 60;
            if (newEx.type === 'reps') newEx.targetReps = ex.targetReps || 10;
            if (['time','timer'].includes(newEx.type) && ex.trackReps === true) { newEx.trackReps = true; newEx.targetReps = Math.max(1, Math.min(999, parseInt(ex.targetReps) || 10)); }
            if (newEx.type === 'sets') {
                newEx.setsCount = ex.setsCount || 3;
                newEx.setMode = ex.setMode === 'time' ? 'time' : 'reps';
                if (newEx.setMode === 'reps') newEx.targetReps = ex.targetReps || 10;
                else newEx.setDuration = ex.setDuration || 45;
                newEx.restBetweenSets = ex.restBetweenSets ?? 60;
            }
            result.push(newEx);
            const nextIsWater = next && next.waterBreak;
            if (!isLast && ex.restSeconds > 0 && !nextIsWater) result.push({ kind: 'rest', restType: 'rest', duration: ex.restSeconds, notes: '' });
        });
        return result;
    };

    [...DB.workouts, ...DB.templates].forEach(w => {
        const before = JSON.stringify(w.exercises);
        w.exercises = FTCore.ensureExerciseIds(migrateExercisesList(w.exercises), newExerciseId);
        if (before !== JSON.stringify(w.exercises)) migrated = true;
    });

    // Materialize the old effective defaults without overwriting existing explicit choices.
    // Called after storage hydration and also after import.
    if(typeof ftScopeGlobals==='function'){
        const globals=ftScopeGlobals();
        for(const w of [...DB.workouts,...DB.templates]){
            if(!FTCore.personal(w,DB.settings))continue;
            const next={...(w.settings||{}),...FTCore.scopeSnapshot(globals,w.settings),autoStart:w.autoStart??!!DB.settings.defaultAutoStart};
            if(JSON.stringify(w.settings)!==JSON.stringify(next)){w.settings=next;migrated=true;}
            if(w.autoStart===undefined){w.autoStart=next.autoStart;migrated=true;}
        }
        if(DB.settings.quickStartPrefs){
            const q=FTCore.quickPrefs(DB.settings.quickStartPrefs);
            DB.settings.quickStartPrefs={...FTCore.scopeSnapshot(globals,q),profile:q.profile};
        }
    }

    DB.programs.forEach(p => {
        if (!p.weeks || !Array.isArray(p.weeks) || p.weeks.length === 0) {
            const oldDays = p.days || {};
            const newDays = {};
            DAY_KEYS.forEach(k => { newDays[k] = Array.isArray(oldDays[k]) ? oldDays[k] : (oldDays[k] ? [oldDays[k]] : []); });
            const monday = startOfWeekMonday(new Date());
            p.weeks = [{ startDate: formatDateKey(monday), days: newDays }];
            delete p.days;
            migrated = true;
        } else {
            p.weeks.forEach(w => {
                if (!w || typeof w !== 'object') { migrated = true; return; }
                if (!w.startDate || typeof w.startDate !== 'string' || !w.startDate.match(/^\d{4}-\d{2}-\d{2}$/)) { w.startDate = formatDateKey(startOfWeekMonday(new Date())); migrated = true; }
                if (!w.days || typeof w.days !== 'object') { w.days = { mon:[], tue:[], wed:[], thu:[], fri:[], sat:[], sun:[] }; migrated = true; }
                else { DAY_KEYS.forEach(k => { if (!Array.isArray(w.days[k])) { w.days[k] = w.days[k] ? [w.days[k]] : []; migrated = true; } }); }
                if (!w.deloadDays || typeof w.deloadDays !== 'object') { w.deloadDays = {}; migrated = true; }
                DAY_KEYS.forEach(k => { if (typeof w.deloadDays[k] !== 'boolean') { w.deloadDays[k] = false; migrated = true; } });
            });
        }
    });

    if (migrated) { saveDB('workouts'); saveDB('templates'); saveDB('programs'); }

    if (!DB.settings.accordions || typeof DB.settings.accordions !== 'object') DB.settings.accordions = {};
    if (!Array.isArray(DB.settings.accordions.activityOrder)) DB.settings.accordions.activityOrder = [...ACTIVITY_CARDS_DEFAULT];
    if (!DB.settings.accordions.activityCollapsed || typeof DB.settings.accordions.activityCollapsed !== 'object') DB.settings.accordions.activityCollapsed = {};
    ensureActivityOrderSanity();

    try {
        {
            let fixed = 0, skipped = 0;
            (DB.history || []).forEach(r => {
                if (Array.isArray(r.exerciseNames) && r.exerciseNames.length > 0) return;
                const w = r.workoutId ? DB.workouts.find(x => x.id === r.workoutId) : null;
                if (!w || !Array.isArray(w.exercises)) { skipped++; return; }
                const exerciseEls = w.exercises.filter(e => e && e.kind === 'exercise');
                if (exerciseEls.length === 0) { skipped++; return; }
                let names = [];
                if (Array.isArray(r.exerciseOriginalIndices) && r.exerciseOriginalIndices.length) {
                    r.exerciseOriginalIndices.forEach(i => {
                        const el = w.exercises[i];
                        names.push(el && el.kind === 'exercise' ? (el.name || '') : '');
                    });
                    if (names.filter(Boolean).length === 0) names = exerciseEls.map(e => e.name || '');
                } else {
                    names = exerciseEls.map(e => e.name || '');
                }
                if (Array.isArray(r.exerciseTimes) && r.exerciseTimes.length > 0) {
                    if (names.length > r.exerciseTimes.length) names = names.slice(0, r.exerciseTimes.length);
                    while (names.length < r.exerciseTimes.length) names.push('');
                }
                r.exerciseNames = names;
                fixed++;
            });
            if (FTMigration.linkHistory(DB.history, DB.workouts) || fixed > 0) saveDB('history');

        }
    } catch(e) { console.warn('[backfill exerciseNames]', e); }
}

