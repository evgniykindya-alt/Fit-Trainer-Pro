/* Exercise analytics controller; uses existing history helpers at call time. */
function getExerciseProgressData(exName, periodDays, metric, workoutFilter) {
    const now = Date.now();
    const cutoff = periodDays ? now - periodDays * 24 * 60 * 60 * 1000 : 0;
    const result = [];
    const targetNorm = normalizeExerciseName(exName);
    const targetWorkout = workoutFilter && workoutFilter !== 'all' ? String(workoutFilter) : null;
    const idsByWorkout = new Map();
    for (const r of DB.history || []) {
        const key = String(r.workoutId);
        const ids = idsByWorkout.get(key) || new Set();
        (r.exerciseNames || []).forEach((n,i) => { if (normalizeExerciseName(r.exerciseCircuits?.[i]?FTCore.circuitExerciseName(n,r.exerciseCircuits[i]):n) === targetNorm && r.exerciseIds?.[i]) ids.add(r.exerciseIds[i]); });
        idsByWorkout.set(key, ids);
    }
    (DB.history || []).forEach(r => {
        if (targetWorkout && String(r.workoutId) !== targetWorkout && r.workoutName !== targetWorkout) return;
        let ts;
        try { ts = new Date(r.startTime).getTime(); } catch(e) { return; }
        if (!ts || isNaN(ts)) return;
        if (cutoff && ts < cutoff) return;
        const names = ensureExerciseNamesForRecord(r);
        if (!names || names.length === 0) return;
        const origIdxs = getExerciseOriginalIndices(r);
        const times = r.exerciseTimes || [];
        const sr = r.setResults || {};
        const types = ensureExerciseTypesForRecord(r);
        let exIdx = -1;
        for (let i = 0; i < names.length; i++) {
            const ids = idsByWorkout.get(String(r.workoutId));
            const id = r.exerciseIds?.[i];
            if (normalizeExerciseName(r.exerciseCircuits?.[i]?FTCore.circuitExerciseName(names[i],r.exerciseCircuits[i]):names[i]) === targetNorm || (id && ids?.size === 1 && ids.has(id))) { exIdx = i; break; }
        }
        if (exIdx === -1) return;
        const origIdx = origIdxs[exIdx] !== undefined ? origIdxs[exIdx] : exIdx;
        const sets = sr[origIdx];
        const weights = ((r.setWeights || {})[origIdx]) || null;
        const timeVal = times[exIdx];
        const knownType = types ? types[exIdx] : null;
        if (sets === "skipped" || (typeof timeVal === "number" && timeVal < 0)) return;
        let type = 'reps';
        let value = 0;
        let setsArr = null;
        let weightsArr = null;
        if (Array.isArray(weights)) weightsArr = weights.map(x => parseFloat(x) || 0);
        const isWeightMetric = metric && String(metric).startsWith('weight');
        if(metric==='rest'){
            const rest=(Array.isArray(r.restLog)?r.restLog:[]).filter(x=>x&&x.index===origIdx&&x.set>1&&x.kind==='rest'&&Number.isFinite(x.seconds)).map(x=>x.seconds);
            if(!rest.length)return;
            type='time';value=Math.round(rest.reduce((a,b)=>a+b,0)/rest.length);
        } else if (["pace", "volume", "duration"].includes(metric)) {
            const calculated = FTCore.exerciseMetric(metric, knownType, sets, weightsArr, timeVal);
            if (calculated === null) return;
            type = metric === "duration" ? "time" : metric; value = calculated;
        } else if (isWeightMetric) {
            type = 'weight';
            if (!weightsArr || !weightsArr.length || !weightsArr.some(w => w > 0)) return;
            if (metric === 'weight-sum') value = weightsArr.reduce((a, b) => a + b, 0);
            else if (metric === 'weight-first') value = weightsArr[0] || 0;
            else value = Math.max(...weightsArr);
        } else if (knownType === 'time') {
            if(/^set-\d+$/.test(metric))return;
            type = 'time';
            const t = (typeof timeVal === 'number' && timeVal > 0) ? timeVal : 0;
            value = t;
        } else if (Array.isArray(sets)) {
            type = 'reps';
            setsArr = sets.map(x => parseInt(x, 10) || 0);
            if (metric === 'sum'||metric==='sets') value = setsArr.reduce((a, b) => a + b, 0);
            else if (metric === 'first') value = setsArr[0] || 0;
            else if(/^set-\d+$/.test(metric)){const i=Number(metric.slice(4))-1;if(i<0||i>=setsArr.length)return;value=setsArr[i];}
            else value = setsArr.length ? Math.max(...setsArr) : 0;
        } else if (sets === 'skipped' || sets === undefined || sets === null) {
            type = 'time';
            const t = (typeof timeVal === 'number' && timeVal > 0) ? timeVal : 0;
            value = t;
        } else {
            if(/^set-\d+$/.test(metric)&&metric!=='set-1')return;
            type = 'reps';
            const n = parseInt(sets, 10) || 0;
            setsArr = [n];
            value = n;
        }
        if ((type === 'time' || type === 'weight') && value <= 0) return;
        const d = new Date(ts);
        result.push({
            date: d,
            dateKey: formatDateKey(d),
            time: formatClock(d),
            value,
            type,
            sets: setsArr,
            weights: weightsArr,
            timeVal: timeVal
        });
    });
    result.sort((a, b) => a.date - b.date);
    const latestType = result[result.length - 1]?.type;
    return result.filter(r => r.type === latestType);
}


function getLastExerciseStats(exerciseName, aliases = [], exerciseId = null, workoutId = null) {
    const key = normalizeExerciseName(exerciseName);
    const keys = new Set([key, ...aliases.map(normalizeExerciseName)]);
    if (!key || !Array.isArray(DB.history) || !DB.history.length) return null;
    const current=(typeof runState!=='undefined'&&runState?.workout&&String(runState.workout.id)===String(workoutId)?runState.workout:null)||DB.workouts?.find(w=>String(w.id)===String(workoutId));
    const circle=!!current?.exercises?.find(e=>e.exerciseId===exerciseId&&e.circuit);
    const comparisonKey=circle&&typeof runState!=='undefined'&&runState?.isTemp&&typeof ftComparisonRunRef==='function'?ftComparisonRunRef(runState).comparisonKey:null;
    let best = null, bestTime = -Infinity;
    for (const r of DB.history) {
        const time = new Date(r.startTime).getTime();
        if (!Number.isFinite(time) || time <= bestTime) continue;
        const names = r.exerciseNames || [];
        const origIdxs = (typeof getExerciseOriginalIndices === 'function') ? getExerciseOriginalIndices(r) : names.map((_, i) => i);
        for (let i = 0; i < names.length; i++) {
            const sameWorkout = workoutId != null && String(r.workoutId) === String(workoutId);
            const recordedId = r.exerciseIds?.[i];
            if(circle){if(!(sameWorkout||comparisonKey&&comparisonKey===r.comparisonKey)||recordedId!==exerciseId)continue;}
            else if (sameWorkout && exerciseId && recordedId ? recordedId !== exerciseId : !keys.has(normalizeExerciseName(names[i]))) continue;
            if (ensureExerciseTypesForRecord(r)?.[i] === 'time') continue;
            const orig = origIdxs[i] !== undefined ? origIdxs[i] : i;
            const sets = pickKeyedArray(r.setResults, orig);
            if (sets === 'skipped') continue;
            const weights = pickKeyedArray(r.setWeights, orig) || [];
            const arrSets = Array.isArray(sets) ? sets.map(x => Number(x) || 0) : Number.isFinite(sets) ? [sets] : [];
            const arrW = Array.isArray(weights) ? weights.map(x => Number(x) || 0) : [];
            if (!arrSets.length && !arrW.some(x => x > 0)) continue;
            let maxWeight = 0, volume = 0;
            for (let k = 0; k < Math.max(arrSets.length, arrW.length); k++) {
                const rep = arrSets[k] || 0;
                const ww = arrW[k] || 0;
                if (ww > maxWeight) maxWeight = ww;
                volume += rep * ww;
            }
            best = {
                sets: arrSets,
                weights: arrW,
                date: new Date(r.startTime),
                workoutName: r.workoutName || '',
                maxWeight,
                volume,
                recordId: r.id
            };
            bestTime = time;
            break;
        }
    }
    return best;
}
/** Лучшие показатели упражнения за всю историю */


function getExercisePR(exerciseName, history = DB.history, identity = null) {
    const key = normalizeExerciseName(exerciseName);
    if (!key || !Array.isArray(history)) {
        return { maxWeight: 0, maxRepsAtMaxWeight: 0, maxVolume: 0, maxSetVolume: 0, maxReps: 0, maxTotalReps: 0 };
    }
    let maxWeight = 0, maxRepsAtMaxWeight = 0, maxVolume = 0, maxSetVolume = 0;
    let maxReps = 0, maxTotalReps = 0;
    for (const r of history) {
        const names = r.exerciseNames || [];
        const origIdxs = (typeof getExerciseOriginalIndices === 'function') ? getExerciseOriginalIndices(r) : names.map((_, i) => i);
        for (let i = 0; i < names.length; i++) {
            if (!matchesHistoryExercise(r, i, exerciseName, identity)) continue;
            if (ensureExerciseTypesForRecord(r)?.[i] === 'time') continue;
            const orig = origIdxs[i] !== undefined ? origIdxs[i] : i;
            const sets = (r.setResults && r.setResults[orig]);
            if (!Array.isArray(sets) && !Number.isFinite(sets)) continue;
            const weights = (r.setWeights && r.setWeights[orig]) || [];
            let vol = 0;
            let totalReps = 0;
            (Array.isArray(sets) ? sets : [sets]).forEach((rep, k) => {
                const ww = Number(weights[k]) || 0;
                const rr = Number(rep) || 0;
                totalReps += rr;
                if (rr > maxReps) maxReps = rr;
                vol += rr * ww;
                if (ww > maxWeight) { maxWeight = ww; maxRepsAtMaxWeight = rr; }
                else if (ww === maxWeight && rr > maxRepsAtMaxWeight) maxRepsAtMaxWeight = rr;
                const sv = rr * ww;
                if (sv > maxSetVolume) maxSetVolume = sv;
            });
            if (vol > maxVolume) maxVolume = vol;
            if (totalReps > maxTotalReps) maxTotalReps = totalReps;
        }
    }
    return { maxWeight, maxRepsAtMaxWeight, maxVolume, maxSetVolume, maxReps, maxTotalReps };
}
/** Сравнить текущие подходы с PR; вернуть список новых рекордов */


function detectNewPRs(exerciseName, sets, weights, history = DB.history, retrospective = false, identity = null) {
    if (!retrospective && !getEffectiveSetting('trackPRs')) return [];
    const pr = getExercisePR(exerciseName, history, identity);
    const arrSets = Array.isArray(sets) ? sets.map(x => Number(x) || 0) : Number.isFinite(sets) ? [sets] : [];
    const arrW = Array.isArray(weights) ? weights.map(x => Number(x) || 0) : [];
    let maxWeight = 0, maxRepsAtMax = 0, volume = 0, maxSetVolume = 0;
    let maxReps = 0, totalReps = 0;
    arrSets.forEach((rep, i) => {
        const ww = arrW[i] || 0;
        const rr = Number(rep) || 0;
        totalReps += rr;
        if (rr > maxReps) maxReps = rr;
        volume += rr * ww;
        const sv = rr * ww;
        if (sv > maxSetVolume) maxSetVolume = sv;
        if (ww > maxWeight) { maxWeight = ww; maxRepsAtMax = rr; }
        else if (ww === maxWeight && rr > maxRepsAtMax) maxRepsAtMax = rr;
    });
    const out = [];
    // Рекорд по повторам в одном подходе (турник, отжимания и т.п.)
    if (maxReps > 0 && maxReps > (pr.maxReps || 0)) {
        out.push({ type: 'max_reps', label: 'Рекорд повторов за подход', value: maxReps + ' повт.', detail: (pr.maxReps > 0 ? ('было ' + pr.maxReps) : 'первый результат') });
    }
    // Рекорд суммы повторов за упражнение в тренировке
    if (totalReps > 0 && arrSets.length > 1 && totalReps > (pr.maxTotalReps || 0)) {
        out.push({ type: 'total_reps', label: 'Рекорд суммы повторов', value: totalReps + ' повт.', detail: arrSets.length + ' подход(а/ов)' + (pr.maxTotalReps > 0 ? (', было ' + pr.maxTotalReps) : '') });
    }
    // Вес
    if (maxWeight > 0 && maxWeight > (pr.maxWeight || 0) + 1e-6) {
        out.push({ type: 'weight', label: 'Новый макс. вес', value: formatWeightVal(maxWeight), detail: maxRepsAtMax ? (maxRepsAtMax + ' повт.') : '' });
    } else if (maxWeight > 0 && Math.abs(maxWeight - (pr.maxWeight || 0)) < 1e-6 && maxRepsAtMax > (pr.maxRepsAtMaxWeight || 0)) {
        out.push({ type: 'reps_at_weight', label: 'Больше повторов на макс. весе', value: maxRepsAtMax + ' × ' + formatWeightVal(maxWeight), detail: '' });
    }
    if (volume > 0 && volume > (pr.maxVolume || 0) + 1e-6) {
        out.push({ type: 'volume', label: 'Рекорд объёма', value: formatWeightVal(volume), detail: 'сумма подходов' });
    }
    if (maxSetVolume > 0 && maxSetVolume > (pr.maxSetVolume || 0) + 1e-6) {
        out.push({ type: 'set', label: 'Лучший подход (повт. × вес)', value: formatWeightVal(maxSetVolume), detail: '' });
    }
    return out;
}

function matchesHistoryExercise(record, i, name, identity) {
    const id = record.exerciseIds?.[i];
    if (identity?.exerciseId && id && String(record.workoutId) === String(identity.workoutId)) return id === identity.exerciseId;
    return [name, ...(identity?.aliases || [])].some(n => normalizeExerciseName(n) === normalizeExerciseName(record.exerciseNames?.[i]));
}

function getExerciseTimeTotals(records) {
    const totals = new Map();
    for (const r of records) (r.exerciseNames || []).forEach((name,i) => {
        const seconds = r.exerciseTimes?.[i];
        if (!Number.isFinite(seconds) || seconds <= 0) return;
        const id = r.exerciseIds?.[i];
        const key = id ? JSON.stringify([r.workoutId,id]) : 'legacy:' + normalizeExerciseName(name);
        const previous = totals.get(key);
        const ts = new Date(r.startTime).getTime();
        totals.set(key,{name: !previous || ts >= previous.ts ? name : previous.name, ts: Math.max(ts,previous?.ts || 0), seconds:seconds+(previous?.seconds || 0)});
    });
    return [...totals.values()].sort((a,b)=>b.seconds-a.seconds).map(x=>[x.name || 'Упражнение',x.seconds]);
}

// Compare identical exercise mode, set count and load; a goal change does not change measured performance.
function smartAnalysisRows(el, workoutId) {
    if (!el || !(el.type === 'reps' || timedReps(el) || (el.type === 'sets' && el.setMode !== 'time'))) return [];
    const count = el.type === 'sets' ? (el.setsCount || 3) : 1;
    const rows = [], seen = new Set(); let baselineWeights=null;
    const records = (DB.history || []).filter(r => String(r.workoutId) === String(workoutId) && !r.isDeload).sort((a,b)=>new Date(b.startTime)-new Date(a.startTime));
    for (const r of records) {
        if (!r.startTime || !r.endTime || !Number.isFinite(Date.parse(r.startTime)) || seen.has(r.startTime)) continue;
        seen.add(r.startTime);
        const names = Array.isArray(r.exerciseNames)?r.exerciseNames:[], indices = getExerciseOriginalIndices(r);
        const matches = names.map((n,i)=>i).filter(i=>el.exerciseId && r.exerciseIds?.[i] ? el.exerciseId===r.exerciseIds[i] : normalizeExerciseName(names[i])===normalizeExerciseName(el.name));
        if (matches.length !== 1) break;
        const i=matches[0], idx=indices[i]??i, reps=r.setResults?.[idx], weights=r.setWeights?.[idx] || [];
        if (!Array.isArray(r.exerciseTimes) || r.exerciseTimes.length !== names.length || r.exerciseTimes.some(t=>!Number.isFinite(t)||t<0) || Object.values(r.setResults||{}).includes('skipped') || ensureExerciseTypesForRecord(r)?.[i]!=='reps' || !Array.isArray(weights) || !Array.isArray(reps) || reps.length!==count || reps.some(n=>!Number.isFinite(n)||n<0) || weights.some(w=>!Number.isFinite(w)||w<0)) break;
        if (r.exerciseModes?.[i] ? r.exerciseModes[i] !== smartExerciseMode(el) : timedReps(el)) break;
        if (r.exerciseMeasured?.[i] === false) break;
        const load=Array.from({length:count},(_,j)=>weights[j]||0);
        if(baselineWeights&&load.some((w,j)=>w!==baselineWeights[j]))break;
        baselineWeights=load;
        const rests=(Array.isArray(r.restLog)?r.restLog:[]).filter(x=>x&&x.index===idx && x.set>1 && x.kind==='rest' && Number.isFinite(x.seconds));
        rows.push({reps, weights:load, total:reps.reduce((a,b)=>a+b,0), rest:rests.map(x=>x.seconds), duration:r.exerciseTimes[i], targets:r.exerciseSetTargets?.[i]||Array.from({length:count},()=>r.exerciseTargets?.[i]??null), date:r.startTime});
        if(rows.length>=10) break;
    }
    return rows;
}
function smartExerciseMode(el) { return [el.type,el.type==='sets'?el.setMode:'',el.type==='timer'?el.timerDuration:el.type==='sets'&&el.setMode==='time'?el.setDuration:''].join(':'); }
function smartTrend(rows,metric='sum',set=0) {
    const values=rows.map(r=>set?r.reps[set-1]:metric==='max'?Math.max(...r.reps):metric==='first'?r.reps[0]:r.total);
    if(values.length>=3 && values[2]>0 && values[1]<=values[2]*.85 && values[0]<=values[2]*.85) return {kind:'decline',values:values.slice(0,3).reverse(),percent:Math.round((1-values[0]/values[2])*100)};
    if(values.length>=5 && values[4]>0 && values.slice(0,4).every(v=>v<=values[4] && v>=values[4]*.85)) return {kind:'plateau',values:values.slice(0,5).reverse()};
    return null;
}
function smartSetDecline(rows, setIndex, actual) {
    const previous=rows[0]?.reps[setIndex];
    return Number.isFinite(actual)&&previous>0&&actual<=previous*.85 ? {previous,actual,percent:Math.round((1-actual/previous)*100)} : null;
}
