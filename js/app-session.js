/* Fit Trainer Pro — Жизненный цикл тренировки, переходы и восстановление.
 * Classic script: declarations only. Shared state and startup remain in app.js.
 * Keep inline-handler compatibility until the next modularization stage. */

/* @ft-start b009 */
function isVoiceMode() { return getEffectiveSetting('soundMode') === 'voice'; }
function isBeepMode() { return getEffectiveSetting('soundMode') === 'beep'; }
function getAutoAdvanceDelay() { return isVoiceMode() ? 1500 : 900; }
function workoutUsesPersonalSettings(w) { return FTCore.personal(w, DB.settings); }
function getEffectiveSetting(key) { return FTCore.resolved(runState, DB.settings, key); }
function autoStartCurrent() { return FTCore.resolved(runState, DB.settings, 'autoStart'); }

/** Нормализация названия упражнения для сопоставления в истории/PR */
function weightUnitLabel() { return 'кг'; }
function isWeightRounded() {
    return !!(typeof DB !== 'undefined' && DB.settings && getEffectiveSetting('roundWeight'));
}
/** Квантование веса при сохранении: округление вкл → 0.1; выкл → 0.001 */
function quantizeWeight(kg) {
    let v = Number(kg);
    if (!isFinite(v) || v < 0) v = 0;
    v = Math.max(0, Math.min(9999, v));
    if (isWeightRounded()) {
        return Math.round(v * 10) / 10;
    }
    return Math.round(v * 1000) / 1000;
}
function formatWeightVal(kg) {
    let v = Number(kg);
    if (!isFinite(v) || v < 0) v = 0;
    // roundWeight: true — до 1 знака (72.2); false — всегда 3 знака (71.150)
    if (isWeightRounded()) {
        const n = Math.round(v * 10) / 10;
        return (Math.abs(n - Math.round(n)) < 1e-9 ? String(Math.round(n)) : n.toFixed(1)) + ' кг';
    }
    return (Math.round(v * 1000) / 1000).toFixed(3) + ' кг';
}
function weightInputStep() {
    return isWeightRounded() ? '0.1' : '0.001';
}
/** Шаг кнопок ± для веса в диалоге */
function weightAdjustStep() {
    return isWeightRounded() ? 0.5 : 0.001;
}
/** Достаёт массив из объекта с числовым/строковым ключом (после JSON ключи часто строки). */
function pickKeyedArray(obj, key) {
    if (!obj || typeof obj !== 'object') return null;
    if (obj[key] === 'skipped' || obj[String(key)] === 'skipped') return 'skipped';
    if (Array.isArray(obj[key])) return obj[key];
    if (Array.isArray(obj[String(key)])) return obj[String(key)];
    return null;
}
/**
 * Автоподстановка повторов строго по номеру подхода:
 * 1) тот же подход из прошлой тренировки
 * 2) иначе — предыдущий подход этой сессии
 * 3) иначе — любой ненулевой из истории
 * 4) иначе — целевое значение упражнения
 */
function getSuggestedReps(exerciseName, setIndex1Based, targetReps) {
    const idx = Math.max(0, (setIndex1Based || 1) - 1);
    const prev = getLastExerciseStats(exerciseName, runState?.workout?.exercises?.[runState.index]?.previousNames || [], runState?.workout?.exercises?.[runState.index]?.exerciseId, runState?.workout?.id);
    if (prev && Array.isArray(prev.sets) && idx < prev.sets.length) {
        const same = Number(prev.sets[idx]) || 0;
        if (same > 0) return same;
    }
    if (runState && runState.setResults && Array.isArray(runState.setResults[runState.index])) {
        const cur = runState.setResults[runState.index];
        if (cur.length > 0) {
            const lastCur = Number(cur[cur.length - 1]) || 0;
            if (lastCur > 0) return lastCur;
        }
    }
    if (prev && Array.isArray(prev.sets) && prev.sets.length) {
        for (let i = prev.sets.length - 1; i >= 0; i--) {
            const v = Number(prev.sets[i]) || 0;
            if (v > 0) return v;
        }
    }
    return Math.max(0, parseInt(targetReps, 10) || 0);
}
/** Автоподстановка веса строго по номеру подхода (та же логика, что у повторов). */
function getSuggestedWeight(exerciseName, setIndex1Based) {
    const idx = Math.max(0, (setIndex1Based || 1) - 1);
    // 1) Вес того же подхода в текущей сессии (уже вводили ранее в этом упражнении)
    if (runState && runState.setWeights && Array.isArray(runState.setWeights[runState.index])) {
        const cur = runState.setWeights[runState.index];
        if (idx < cur.length && Number(cur[idx]) > 0) return Number(cur[idx]);
        if (cur.length > 0) {
            const last = Number(cur[cur.length - 1]) || 0;
            if (last > 0) return last;
        }
    }
    const prev = getLastExerciseStats(exerciseName, runState?.workout?.exercises?.[runState.index]?.previousNames || [], runState?.workout?.exercises?.[runState.index]?.exerciseId, runState?.workout?.id);
    if (prev && Array.isArray(prev.weights) && idx < prev.weights.length) {
        const same = Number(prev.weights[idx]) || 0;
        if (same > 0) return same;
    }
    if (prev && Array.isArray(prev.weights) && prev.weights.length) {
        for (let i = prev.weights.length - 1; i >= 0; i--) {
            const v = Number(prev.weights[i]) || 0;
            if (v > 0) return v;
        }
    }
    if (prev && prev.maxWeight > 0) return prev.maxWeight;
    return 0;
}
function formatSetsLine(sets, weights) {
    const s = Array.isArray(sets) ? sets : [];
    const w = Array.isArray(weights) ? weights : [];
    if (!s.length && !w.length) return '';
    if (s.length && w.some(x => x > 0)) {
        return s.map((rep, i) => {
            const ww = w[i] || 0;
            return ww > 0 ? `${rep}×${formatWeightVal(ww)}` : String(rep);
        }).join(' · ');
    }
    if (s.length) return s.join(' · ');
    if (w.some(x => x > 0)) return w.filter(x => x > 0).map(formatWeightVal).join(' · ');
    return '';
}
/** Строка «прошлый раз» с подсветкой текущего подхода (1-based). */
function formatSetsLineForCurrent(sets, weights, currentSet1Based) {
    const s = Array.isArray(sets) ? sets : [];
    const w = Array.isArray(weights) ? weights : [];
    if (!s.length && !w.some(x => Number(x) > 0)) return '';
    const n = Math.max(s.length, w.length);
    const cur = Math.max(1, currentSet1Based || 1);
    const parts = [];
    for (let i = 0; i < n; i++) {
        const rep = s[i];
        const ww = Number(w[i]) || 0;
        let cell;
        if (rep != null && rep !== '' && ww > 0) cell = `${rep}×${formatWeightVal(ww)}`;
        else if (rep != null && rep !== '') cell = String(rep);
        else if (ww > 0) cell = formatWeightVal(ww);
        else cell = '—';
        const num = i + 1;
        if (num === cur) parts.push(`[${num}: ${cell}]`);
        else parts.push(`${num}: ${cell}`);
    }
    return parts.join('  ·  ');
}
/**
 * Последний результат упражнения из истории (по имени).
 * sets/weights — массивы по подходам: [подход1, подход2, …].
 */
function timedReps(el) { return !!(el && ['time','timer'].includes(el.type) && el.trackReps === true); }

function updateWorkLastPerfUI() {
    const box = document.getElementById('work-last-perf');
    const main = document.getElementById('work-last-perf-main');
    const meta = document.getElementById('work-last-perf-meta');
    if (!box || !main) return;
    if (!runState || runState.phase !== 'work') { box.style.display = 'none'; return; }
    const showLast = getEffectiveSetting('showLastExercise') !== false;
    if (!showLast) { box.style.display = 'none'; return; }
    const el = runState.workout && runState.workout.exercises[runState.index];
    if (!el || el.kind !== 'exercise') { box.style.display = 'none'; return; }
    if (!((el.type === 'sets') || (el.type === 'reps') || timedReps(el))) { box.style.display = 'none'; return; }
    const stats = getLastExerciseStats(el.name, el.previousNames || [], el.exerciseId, runState?.workout?.id);
    if (!stats) { box.style.display = 'none'; return; }
    const curSet = (el.type === 'sets') ? (runState.currentSet || 1) : 1;
    // Вес в «прошлый раз» только если сейчас включён учёт веса
    const showWeight = !!getEffectiveSetting('askWeight');
    let line = '';
    if (el.type === 'sets' && Array.isArray(stats.sets) && stats.sets.length) {
        const idx = Math.max(0, curSet - 1);
        const rep = stats.sets[idx];
        const ww = showWeight ? ((stats.weights && stats.weights[idx]) || 0) : 0;
        if (rep != null && Number(rep) > 0) {
            line = ww > 0
                ? `Подход ${curSet}: ${rep}×${formatWeightVal(ww)}`
                : `Подход ${curSet}: ${rep}`;
        } else if (ww > 0) {
            line = `Подход ${curSet}: ${formatWeightVal(ww)}`;
        }
    }
    if (!line) {
        // Упражнение на повторы (без подходов) или нет данных по этому подходу
        if (showWeight) {
            line = formatSetsLine(stats.sets, stats.weights);
        } else if (Array.isArray(stats.sets) && stats.sets.length) {
            // Только повторы, без веса
            const nums = stats.sets.map(x => Number(x) || 0).filter(x => x > 0);
            line = nums.length === 1 ? String(nums[0]) : nums.join(' · ');
        }
    }
    if (!line) { box.style.display = 'none'; return; }
    main.textContent = line;
    if (meta) {
        try {
            const d = (stats.date ? formatDate(stats.date) : '') + (stats.workoutName ? ' · ' + stats.workoutName : '');
            meta.textContent = d || '';
        } catch(e) { meta.textContent = ''; }
    }
    box.style.display = 'block';
}
/* @ft-end b009 */

/* @ft-start b011 */
function applyLargeRunControls() {
    try {
        const on = !!(runState && getEffectiveSetting('largeRunControls'));
        document.body.classList.toggle('large-run-controls', on);
    } catch(e) {}
}
/* @ft-end b011 */

/* @ft-start b034 */
async function offerResumeSavedSession() {
    // Startup work is asynchronous; do not interrupt a session already started by the user.
    if (runState || startWorkoutInProgress || pendingRunDiscard || hasOpenOverlay()) return;
    const saved = loadSavedRunState();
    if (!saved || !saved.workoutId || saved.phase === 'finish') { clearSavedRunState(); return; }
    if (!['ready','work','rest','countdown','warmup'].includes(saved.phase)) { clearSavedRunState(); return; }
    const workout = DB.workouts.find(w => w.id === saved.workoutId);
    const hasTemp = !!(saved.isTemp || saved.workoutSnapshot);
    if (!workout && !hasTemp) { clearSavedRunState(); return; }
    const resumeKey = 'resume-' + String(saved.startTime || saved.workoutId);
    const hist = notifRemember(getActiveNotifications());
    const entry = hist.find(h => h.key === resumeKey);
    if (entry) { entry.autoAt = Date.now(); notifSave(hist); }
    const name = saved.workoutName || (workout && workout.name) || (saved.workoutSnapshot && saved.workoutSnapshot.name) || 'Тренировка';
    const ageSec = saved.savedAt ? (Date.now() - saved.savedAt) / 1000 : 0;
    const age = saved.savedAt ? ` (${formatAge(ageSec)})` : '';
    const ok = await customConfirm(`Найдена незавершённая тренировка:\n«${name}»${age}\n\nПродолжить?`, {
        title: 'Продолжить тренировку?', okText: '▶ Продолжить', cancelText: 'Позже', danger: false
    });
    if (ok === true && !runState && !startWorkoutInProgress && !pendingRunDiscard) {
        const current = loadSavedRunState();
        if (current && current.workoutId === saved.workoutId && current.startTime === saved.startTime) restoreRunState(current);
    }
    // Закрытие, свайп и «Позже» не меняют сохранённую сессию.
    // Отмена доступна только через отдельное подтверждение в центре уведомлений.
    updateNotifGrabber();
}
function restoreRunState(saved) {
    if (pendingRunDiscard || isWorkoutActive() || runState?._finishSaving) return;
    if(typeof FTLocalVoice!=='undefined') FTLocalVoice.unlock();
    const source = saved.workoutSnapshot || DB.workouts.find(w => String(w.id) === String(saved.workoutId));
    let workout = source ? JSON.parse(JSON.stringify(source)) : null;
    if (!workout || !FTCore.workoutValid(workout) || !FTRunJournal.validSnapshot(saved, workout)) { showToast('⚠️ Не удалось восстановить тренировку: сохранённые данные некорректны', 6000); return; }
    stopTickInterval();
    if (runState?.countdownInterval) clearInterval(runState.countdownInterval);
    stopRestAlarm(); stopExerciseAlarm();
    let restoredPhase = saved.phase, restoredWarmupFinished = false, restoredWarmupPaused = false;
    if (saved.phase === 'warmup') {
        if (saved.warmupFinished) { restoredPhase = 'warmup'; restoredWarmupFinished = true; }
        else { restoredPhase = 'warmup'; restoredWarmupFinished = false; restoredWarmupPaused = true; }
    } else if (saved.phase === 'countdown') { restoredPhase = 'countdown'; }
    runState = {
        workout, index: saved.index || 0, phase: restoredPhase,
        currentSet: saved.currentSet || 1, restPhase: saved.restPhase || null,
        setResults: saved.setResults || {}, setGoalResults: saved.setGoalResults || {}, setWeights: saved.setWeights || {}, exerciseNotes: saved.exerciseNotes || {},
        workoutNoteDraft: saved.workoutNoteDraft || '',
        currentExerciseWorkTime: saved.currentExerciseWorkTime || 0,
        lastSetElapsed: saved.lastSetElapsed || 0,
        warmupFinished: restoredWarmupFinished, warmupBeepPlayed: !!saved.warmupBeepPlayed,
        warmupMode: saved.warmupMode || 'timer',
        warmupSeconds: saved.warmupSeconds || 0, warmupDuration: saved.warmupDuration || 0,
        warmupElapsedBeforePause: saved.warmupElapsedBeforePause || 0,
        warmupPaused: restoredWarmupPaused, warmupStartTime: null,
        countdownInterval: null, restOvertimeInterval: null, tickInterval: null,
        workPushAttempt: saved.workPushAttempt || null, restPushAttempt: saved.restPushAttempt || null, warmupPushAttempt: saved.warmupPushAttempt || null,
        workStartTime: null, workDuration: FTRunJournal.duration(saved.workDuration, FTCore.workDuration(workout.exercises[saved.index || 0])), workElapsedBeforePause: saved.workElapsedBeforePause || 0, workPaused: true,
        restStartTime: null, restElapsedBeforePause: saved.restElapsedBeforePause || 0, restPaused: true,
        restDuration: saved.restDuration || 0, restBeepPlayed: saved.restBeepPlayed ?? true,
        restFinished: !!saved.restFinished, restOvertime: 0,
        restBannerMode: !!saved.restBannerMode,
        timerFinished: !!saved.timerFinished,
        timerBeepPlayed: !!saved.timerBeepPlayed,
        startTime: new Date(saved.startTime || Date.now()),
        totalWorkTime: saved.totalWorkTime || 0,
        lastFinishedWorkElapsed: saved.lastFinishedWorkElapsed || 0,
        exerciseTimes: saved.exerciseTimes ? [...saved.exerciseTimes] : [],
        restLog: structuredRestLog(saved.restLog), restLogPartial: !!saved.restLogPartial || !Array.isArray(saved.restLog), restResetSeconds: 0,
        lastBeepTargetTime: undefined, setFinishing: false, countdownValue: saved.countdownValue ?? 3,
        progressionSeen: saved.progressionSeen || [], smartSeen: saved.smartSeen || [], smartRestOffer: saved.smartRestOffer || null, smartMeasured: saved.smartMeasured || {},
        resetCountdownPhase: saved.resetCountdownPhase || null, countdownRestored: saved.phase === 'countdown', countdownRemainingMs: FTRunJournal.duration(saved.countdownRemainingMs, (saved.countdownValue ?? 3)*1000),
        workoutNameAnnounced: true, _flowStarting: false,
        isMuted: saved.isMuted || false,
        isDeload: saved.isDeload || false,
        deloadPercent: saved.deloadPercent ?? 35,
        _removedExercises: saved.removedExercises || [],
        isTemp: !!(saved.isTemp || !DB.workouts.some(w => String(w.id) === String(saved.workoutId)))
    };
    if(typeof FTLocalVoice!=='undefined') FTLocalVoice.prepareRun();
    if (runState.countdownInterval) { try { clearInterval(runState.countdownInterval); } catch(e) {} runState.countdownInterval = null; }
    document.getElementById('run-title').innerText = workout.name;
    acquireWakeLock(); enableExitProtection();
    if (runState.index === workout.exercises.length) {
        runState.returnOrigin = saved.returnOrigin || captureRunOrigin();
        runReturnScreen = runState.returnOrigin.screen;
        showScreen('screen-run');
        showFinishScreen();
        return;
    }
    if (runState.phase === 'rest' && runState.restBannerMode) resumeTimer('rest');
    renderRun();
    if (runState.phase === 'rest' && !runState.restBannerMode) {
        const timerEl = document.getElementById('rest-timer');
        if (timerEl) { if (runState.restFinished) timerEl.innerText = formatTimeUpDisplay('rest'); else timerEl.innerText = formatTime(getRemainingTime('rest')); }
    } else if (runState.phase === 'work') {
        const timerEl = document.getElementById('work-timer');
        if (timerEl) timerEl.innerText = formatTime(runState.workDuration>0 ? getRemainingTime('work') : getCurrentElapsed('work'));
    } else if (runState.phase === 'warmup' && !runState.warmupFinished) {
        const timerEl = document.getElementById('warmup-timer');
        if (timerEl) { if (runState.warmupMode === 'free') timerEl.innerText = formatTime(getCurrentElapsed('warmup')); else timerEl.innerText = formatTime(getRemainingTime('warmup')); }
    }
    runState.returnOrigin = saved.returnOrigin || captureRunOrigin();
    runReturnScreen = runState.returnOrigin.screen;
    showScreen('screen-run');
    ensureTicker();
    showToast('▶ Тренировка на паузе. Нажмите «Продолжить»', 4000);
}
/* @ft-end b034 */

/* @ft-start b062 */
function structuredRestLog(value) {
    return Array.isArray(value) ? value.filter(e => e && Number.isSafeInteger(e.index) && e.index >= 0 && Number.isSafeInteger(e.set) && e.set >= 1 && ['rest','water'].includes(e.kind) && typeof e.name === 'string' && Number.isFinite(e.seconds) && e.seconds >= 0).map(e => ({...e})) : [];
}
// Rest records use original workout indices; between-set rests share the exercise index.
function restListRows(log, finish = false) {
    const entries = structuredRestLog(log).sort((a,b)=>a.index-b.index || a.set-b.set);
    let cursor = 0;
    function row(e) {
        const label = e.kind === 'water' ? 'Вода' : e.set > 1 ? 'Отдых · перед подходом ' + e.set : e.name==='Отдых между кругами'?'Отдых между кругами':e.name==='Отдых между упражнениями'?'Отдых между упражнениями':'Отдых';
        return `<div class="history-rest-line"><span><span class="result-stage-icon" aria-hidden="true">${e.kind === 'water' ? '💧' : '🌊'}</span> ${label}</span><span>${formatTime(e.seconds)}</span></div>`;
    }
    return {
        before(index) { let html=''; while(cursor<entries.length && entries[cursor].index<index) html+=row(entries[cursor++]); return html; },
        at(index,set) { let html=''; while(cursor<entries.length && entries[cursor].index===index && entries[cursor].set<=set) html+=row(entries[cursor++]); return html; },
        hasBetween(index) { return entries.slice(cursor).some(e=>e.index===index && e.set>1); }
    };
}
function resultExerciseRows(takeRest,index,number,name,timeStr,timeColor,sets,weights) {
    const values=Array.isArray(sets)?sets:[];
    const w=Array.isArray(weights)?weights:[];
    const split=takeRest.hasBetween(index);
    const meta=(label,value,color)=>`<div class="result-ex-meta" style="color:${color}">${label}: ${value}</div>`;
    let html=`<div class="finish-ex-row result-ex-row ${!split && values.length ? 'has-reps' : ''}"><div class="finish-ex-main"><span class="finish-ex-name"><span class="result-ex-number">${number}.</span><span>${escapeHtml(name || 'Упражнение')}</span></span><span class="finish-ex-time" style="color:${timeColor}">${timeStr}</span></div>`;
    if (!split) {
        if(values.length) html+=`<div class="result-ex-meta" style="color:var(--result-reps)"><span class="result-dumbbell" aria-hidden="true">💪</span> ${values.join(' / ')} повт.</div>`;
        if(w.some(v=>v>0)) html+=meta('Вес',w.map(v=>formatWeightVal(v||0)).join(' / '),'var(--warn)');
    }
    html+='</div>';
    if(split) {
        for(let i=0;i<values.length;i++) {
            html+=takeRest.at(index,i+1);
            html+=`<div class="result-set-row"><span><span class="result-dumbbell" aria-hidden="true">💪</span> Подход ${i+1}</span><span>${values[i]}${w[i]>0?' · '+formatWeightVal(w[i]):''}</span></div>`;
        }
    }
    return html+takeRest.at(index,Infinity);
}
function restSummary(log) {
    const entries = structuredRestLog(log).filter(e => e.kind === 'rest');
    const total = entries.reduce((sum,e)=>sum+e.seconds,0);
    return {total, count:entries.length, average:entries.length ? Math.round(total/entries.length) : 0};
}
function recordRestStage(session, now) {
    if (!session || !(session.phase === 'rest' || session.phase === 'countdown' && session.resetCountdownPhase === 'rest')) return;
    const el = session.workout.exercises[session.index];
    if (!el) return;
    const between = session.restPhase === 'between-sets';
    if (!between && el.kind !== 'rest') return;
    const set = between ? session.currentSet : 1;
    const kind = !between && el.restType === 'water' ? 'water' : 'rest';
    const log = session.restLog ||= [];
    if (log.some(e=>e.index===session.index && e.set===set)) return;
    log.push({index:session.index,set,kind,name:between ? (el.name || '') : el.circuit?.role==='round'?'Отдых между кругами':el.circuit?.role==='between'?'Отдых между упражнениями':'',seconds:Math.floor(FTRunJournal.elapsed(session,'rest',now))});
}
/* @ft-end b062 */

/* @ft-start b066 */
async function startWorkout(id, isDeload, origin = captureRunOrigin()) {
    if(typeof FTLocalVoice!=='undefined') FTLocalVoice.unlock();
    if (importStaging) { showToast("Дождитесь окончания импорта"); return; }
    if (startWorkoutInProgress || pendingRunDiscard) return;
    // Clear stuck finish / orphan state (same reliability as 1.2.1)
    if (typeof ensureNoStuckRunState === 'function') ensureNoStuckRunState();
    if (runState && runState.phase === 'finish') { if (runState._finishSaving) return; runState = null; }
    if (runState && runState.phase && !['ready','work','rest','countdown','warmup','finish'].includes(runState.phase)) {
        forceClearRunState();
    }
    if (runState && runState.phase !== 'finish' && runState.phase) {
        showToast('⚠️ Тренировка уже запущена');
        return;
    }
    if (runState) { runState = null; }
    startWorkoutInProgress = true;
    try {
        _restoreRunHeaderForNewWorkout();
        isDeload = (isDeload === true);

        const saved = loadSavedRunState();
        if (saved && saved.workoutId && saved.phase && saved.phase !== 'finish') {
            const sw = DB.workouts.find(x => x.id === saved.workoutId);
            const hasTemp = !!(saved.isTemp || saved.workoutSnapshot);
            if (['ready','work','rest','countdown','warmup'].includes(saved.phase) && (sw || hasTemp)) {
                const ageSec = saved.savedAt ? (Date.now() - saved.savedAt) / 1000 : 0;
                const age = saved.savedAt ? ` (${formatAge(ageSec)})` : '';
                const choice = await showStartNewConfirm(saved, age);
                if (choice === 'resume') {
                    const current = loadSavedRunState();
                    if (current && current.startTime === saved.startTime && current.workoutId === saved.workoutId) restoreRunState(current);
                    return;
                }
        if (choice === 'discard') { if (await confirmRunDiscardWindow(saved)) { clearSavedRunState(); disableExitProtection(); updateNotifGrabber(); renderHomeTodayBanner(); showToast('Тренировка отменена'); } return; }
                else if (choice === 'new') {
                    if (!await confirmRunDiscardWindow(saved)) return;
                    if (runState) { stopTickInterval(); stopRestAlarm(); stopExerciseAlarm(); releaseWakeLock(); runState = null; }
                    clearSavedRunState(); disableExitProtection();
                    showToast('▶ Новая тренировка');
                }
                else if (choice === 'cancel') { return; }
                else { return; }
            } else clearSavedRunState();
        }
        const w = DB.workouts.find(x => x.id === id);
        if (!w) { showToast('⚠️ Тренировка не найдена'); return; }
        try { await requestNotificationPermission(); } catch(e) {}
        // Resolve auto-start once at launch: global priority uses the app setting,
        // per-workout priority uses the saved workout value. Never mutate DB.workouts.
        let workoutForRun = JSON.parse(JSON.stringify(w));
        workoutForRun.autoStart = workoutUsesPersonalSettings(workoutForRun)
            ? (workoutForRun.autoStart !== undefined ? !!workoutForRun.autoStart : !!DB.settings.defaultAutoStart)
            : !!DB.settings.defaultAutoStart;
        let deloadPercent = isDeload ? 35 : 0;
        if (isDeload) {
            const ok = await customConfirm('🏷 Разгрузочный день.\n\nСнизить целевые показатели на 35%?\n\n(подходы и повторения будут уменьшены, тренировка не попадёт в рекорды)', { title: 'Разгрузка', okText: '✅ Снизить на 35%', cancelText: 'Тренироваться обычно', danger: false });
            if (ok) {
                workoutForRun.exercises = workoutForRun.exercises.map(el => {
                    if (el.kind !== 'exercise') return el;
                    const copy = Object.assign({}, el);
                    if (copy.type === 'reps') copy.targetReps = Math.max(1, Math.round((copy.targetReps || 10) * 0.65));
                    if (copy.type === 'sets') {
                        if (copy.setMode === 'reps') {copy.targetReps = Math.max(1, Math.round((copy.targetReps || 10) * 0.65));if(FTCore.hasSetGoals(el))copy.setTargets=FTCore.setGoals(el).map((n,i)=>FTCore.validRepGoal(el.deloadSetTargets?.[i])?el.deloadSetTargets[i]:Math.max(1,Math.round(n*.65)));}
                        if (copy.setMode === 'time') copy.setDuration = Math.max(5, Math.round((copy.setDuration || 45) * 0.65));
                    }
                    if (copy.type === 'timer') copy.timerDuration = Math.max(5, Math.round((copy.timerDuration || 60) * 0.65));
                    if (Number.isInteger(copy.deloadTargetReps) && copy.deloadTargetReps > 0) copy.targetReps = copy.deloadTargetReps;
                    return copy;
                });
            } else {
                deloadPercent = 0;
            }
        }
        runState = {
            workout: workoutForRun, index: 0, phase: 'ready',
            currentSet: 1, restPhase: null,
            setResults: {}, setGoalResults: {}, setWeights: {}, exerciseNotes: {}, workoutNoteDraft: '',
            currentExerciseWorkTime: 0, lastSetElapsed: 0,
            warmupFinished: false, warmupBeepPlayed: false, warmupMode: 'timer',
            warmupSeconds: 0, warmupDuration: 0, warmupElapsedBeforePause: 0,
            warmupStartTime: null, warmupPaused: false,
            countdownInterval: null, restOvertimeInterval: null, tickInterval: null,
            workStartTime: null, workElapsedBeforePause: 0, workPaused: false,
            restStartTime: null, restElapsedBeforePause: 0, restPaused: false,
            restDuration: 0, restBeepPlayed: false,
            restFinished: false, restOvertime: 0, restBannerMode: false,
            timerFinished: false,
            startTime: new Date(), totalWorkTime: 0, lastFinishedWorkElapsed: 0,
            exerciseTimes: [], restLog: [], restResetSeconds: 0, lastBeepTargetTime: undefined, setFinishing: false, countdownValue: 3,
            workoutNameAnnounced: false, _flowStarting: false, isMuted: false,
            timerBeepPlayed: false,
            isDeload: deloadPercent > 0,
            deloadPercent: deloadPercent,
            _removedExercises: []
        };
        document.getElementById('run-title').innerText = w.name + (deloadPercent > 0 ? ' 🏷' : '');
        runReturnScreen = origin.screen;
        runState.returnOrigin = origin;
        acquireWakeLock(); enableExitProtection();
        if(typeof FTLocalVoice!=='undefined') FTLocalVoice.prepareRun();
        renderRun(); showScreen('screen-run'); saveRunState();
        if (workoutForRun.exercises[0]?.circuit?autoStartCurrent():workoutForRun.autoStart) scheduleReadyFlow(400);
    } finally { startWorkoutInProgress = false; }
}

function _restoreRunHeaderForNewWorkout() {
    const runMenuBtn = document.querySelector('#screen-run .top-bar .back-btn[onclick="openRunMenu()"]');
    if (runMenuBtn) {
        runMenuBtn.style.display = '';
        runMenuBtn.style.visibility = '';
        runMenuBtn.style.pointerEvents = '';
    }
    const runTitle = document.getElementById('run-title');
    if (runTitle) {
        runTitle.style.flex = '1';
        runTitle.style.textAlign = 'center';
        runTitle.style.margin = '0';
        runTitle.style.padding = '0 4px';
    }
}

function showStartNewConfirm(saved, age) {
    return new Promise((resolve) => {
        const overlay = document.createElement('div');
        overlay.className = 'notif-side-overlay';
        overlay.innerHTML = `<div class="notif-side-sheet">
            <div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div>
            <h2 class="sheet-title">Продолжить тренировку?</h2>
            <div style="text-align:center; white-space:pre-line; padding: 4px 8px; line-height: 1.5; color: var(--text); flex: 1; overflow-y: auto;">Найдена незавершённая тренировка:\n«${escapeHtml(saved.workoutName)}»${escapeHtml(age)}\n\nПродолжить?</div>
            <button class="btn accent" id="sn-resume">▶ Продолжить</button>
            <button class="btn ghost" id="sn-new">Начать новую</button>
            <button class="btn danger" id="sn-cancel">✕ Отменить</button>
        </div>`;
        document.body.appendChild(overlay);
        let resolved = false;
        const finish = (val) => {
            if (resolved) return;
            resolved = true;
            const s = overlay.querySelector('.notif-side-sheet');
            if (s) s.style.transform = 'translateX(100%)';
            overlay.style.opacity = '0';
            setTimeout(() => { try { overlay.remove(); } catch(e) {} resolve(val); }, 200);
        };
        overlay.querySelector('#sn-resume').onclick = () => finish('resume');
        overlay.querySelector('#sn-new').onclick = () => finish('new');
        overlay.querySelector('#sn-cancel').onclick = () => finish('discard');
        overlay.addEventListener('click', (e) => { if (e.target === overlay) finish('cancel'); });
        setupSideSwipe(overlay.querySelector('.notif-side-sheet'), overlay, () => finish('cancel'));
    });
}
function scheduleReadyFlow(delay, fromAuto = true) {
    const session = runState, index = session?.index, element = session?.workout.exercises[index];
    setTimeout(() => {
        if (FTRunJournal.readyTargetMatches(runState, session, index, element)) beginCurrentElementFlow(fromAuto);
    }, delay);
}
function beginCurrentElementFlow(fromAuto = false) {
    if (!runState) return;
    if (runState.phase !== 'ready') return;
    if (runNavigationUndo?.session === runState) { runNavigationUndo.readyFlow = [0, fromAuto]; return; }
    if (runState._flowStarting) return;
    if (runState._queueEditing || runState._menuOpen) return;
    unlockAudio(); saveRunState();
    if(typeof FTLocalVoice!=='undefined') FTLocalVoice.prepareRun();
    if (!runState.workoutNameAnnounced) {

        const announceName = getEffectiveSetting('announceWorkoutName');
        const wName = FTCore.spokenName(runState.workout.name);
        if (announceName && wName && isVoiceMode() && (('speechSynthesis' in window)||typeof FTLocalVoice!=='undefined'&&FTLocalVoice.active()) && !runState.isMuted) {
            runState._flowStarting = true;
            const readyEl = document.getElementById('phase-ready');
            if (readyEl) { const btn = readyEl.querySelector('button.btn.accent'); if (btn) { btn.disabled = true; btn.innerText = '🔊 ...'; } }
            try {
                try{speechSynthesis.cancel();}catch(e){} if(typeof FTLocalVoice!=='undefined') FTLocalVoice.stop();
                let proceeded = false, watchdog;
                const session = runState, index = session.index, element = session.workout.exercises[index];
                const pending = {session,index,element,fromAuto,interrupt(){
                    if(proceeded)return;
                    proceeded=true;clearTimeout(watchdog);
                    session._flowStarting=false;
                    pending.interrupted=true;
                }};
                beginCurrentElementFlow.pendingTitle=pending;
                if(document.hidden){pending.interrupt();return;}
                const proceed = () => {
                    if (proceeded) return;
                    if(document.hidden){pending.interrupt();return;}
                    if(beginCurrentElementFlow.pendingTitle===pending)beginCurrentElementFlow.pendingTitle=null;
                    session.workoutNameAnnounced=true;
                    proceeded = true; clearTimeout(watchdog);
                    // Give the title a clear breath before the next stage announcement.
                    setTimeout(() => {
                        session._flowStarting = false;
                        if (!FTRunJournal.readyTargetMatches(runState, session, index, element)) return;
                        proceedWithElement(fromAuto);
                    }, 350);
                };
                const fallback=(done=proceed)=>{
                    try{const u=new SpeechSynthesisUtterance(wName);applyVoiceToUtterance(u);u.onend=u.onerror=done;speechSynthesis.speak(u);}catch(e){done();}
                };
                const local = typeof FTLocalVoice!=='undefined' && FTLocalVoice.active();
                watchdog = setTimeout(proceed, local ? 16000 : 8000);
                if(typeof FTLocalVoice!=='undefined' && FTLocalVoice.announce(wName,fallback,1,true,proceed))return;
                fallback();
                return;
            } catch(e) { runState._flowStarting = false; beginCurrentElementFlow.pendingTitle=null; }
        }
        runState.workoutNameAnnounced=true;
    }
    proceedWithElement(fromAuto);
}
async function proceedWithElement(fromAuto) {
    if (!runState || runState._menuOpen || runState._queueEditing) return;
    if (runState.phase !== 'ready') return;
    if (runNavigationUndo?.session === runState) { runNavigationUndo.readyFlow = [0, fromAuto]; return; }
    const el = runState.workout.exercises[runState.index];
    if (!el) { showFinishScreen(); return; }
    if (el.kind === 'warmup') {
        if (fromAuto && getEffectiveSetting('skipWarmup')) { runState.index++; runState.phase = 'ready'; if (runState.index >= runState.workout.exercises.length) { showFinishScreen(); return; } renderRun(); if (autoStartCurrent()) scheduleReadyFlow(300); return; }
        beginWarmupPhase(el);
    } else if (el.kind === 'rest') { beginRestPhase(el); }
    else {
        const session = runState, index = session.index;
        if (session._flowStarting) return;
        session.progressionSeen ||= [];
        const baseKey = el.exerciseId || String(index);
        const individual=Array.isArray(el.setTargets)&&el.type==='sets'&&el.setMode!=='time';
        const currentSet=session.currentSet || 1;
        const set=individual?currentSet:0;
        const key=set?baseKey+':set:'+set:baseKey;
        const stillReady=()=>FTRunJournal.readyTargetMatches(runState,session,index,el)&&(session.currentSet||1)===currentSet;
        // A shared target is offered once per exercise; individual targets are
        // offered only when the corresponding set is actually about to start.
        // Old snapshots used the bare exercise key after showing all offers.
        if ((individual||currentSet===1) && !session.progressionSeen.includes(baseKey) &&
            !session.progressionSeen.includes(key) && getEffectiveSetting('smartProgression') !== false) {
            const hint=progressionHint(el,session.workout.id,session.isDeload,set);
            if (hint) {
                session._flowStarting = true; saveRunState();
                try {
                    const answer=await askSetResult({defaultReps:hint.next,goalPrompt:{...hint,name:(el.name||'')+(set?' · Подход '+set:'')}});
                    if(!stillReady())return;
                    session.progressionSeen.push(key);
                    if(answer&&answer.reps>0)persistExerciseGoal(session,el,Math.min(999,answer.reps),true,set);
                    saveRunState();
                } finally {session._flowStarting=false;}
            } else session.progressionSeen.push(key);
        }
        if (!stillReady()) return;
        // A ready phase between sets is only used for the goal offer. Keep the
        // ordinary between-set start/speech/time accounting, not first-set flow.
        if (el.type==='sets'&&currentSet>1) { beginBetweenSets(true); return; }
        await smartBeforeExercise(session, el, index);
        if (!stillReady()) return;
        saveRunState(); if (getEffectiveSetting('countdown')) startCountdown(); else startExerciseNow();
    }
}
function beginWarmupPhase(warmupEl) {
    runState.phase = 'warmup';
    runState.warmupFinished = false;
    runState.warmupBeepPlayed = false;
    runState.warmupMode = warmupEl.mode === 'free' ? 'free' : 'timer';
    if (runState.warmupMode === 'free') { runState.warmupDuration = 0; startTimer('warmup', 0); }
    else { const dur = (typeof warmupEl.duration === 'number' && warmupEl.duration > 0) ? warmupEl.duration : 180; runState.warmupDuration = dur; startTimer('warmup', dur); }
    speakAtElementStart('Разминка');
    saveRunState(); renderRun();
}
function toggleWarmupPause() {
    if (!runState || runState.phase !== 'warmup') return;
    if (runState.warmupFinished) return;
    if (runState.warmupPaused) { unlockAudio(); resumeTimer('warmup'); announceResume(); }
    else { pauseTimer('warmup'); announcePause(); }
    saveRunState(); renderRun();
}
function onWarmupFinished() {
    if (!runState || runState.warmupFinished) return;
    runState.warmupFinished = true;
    if (typeof ftEnergySync === "function") ftEnergySync();
    const elapsed = getCurrentElapsed('warmup');
    const dur = runState.warmupDuration || elapsed;
    runState.warmupSeconds = (runState.warmupSeconds || 0) + Math.min(elapsed, dur);
    if (isVoiceMode()) { try { speechSynthesis.cancel(); if(typeof FTLocalVoice!=='undefined') FTLocalVoice.stop(); } catch(e) {} speakCritical('разминка завершена',true); }
    else playBeep(620, 0.2);
    if (navigator.vibrate && !(runState && runState.isMuted)) navigator.vibrate([200]);
    setRingProgress('ring-warmup', 1, 'danger');
    renderRun(); saveRunState();
}
function finishWarmupEarly() {
    if (!runState || runState.phase !== 'warmup') return;
    if (runState.warmupFinished) return;
    const elapsed = getCurrentElapsed('warmup');
    const dur = runState.warmupDuration || elapsed;
    runState.warmupSeconds = (runState.warmupSeconds || 0) + Math.min(elapsed, dur);
    stopTimer('warmup');
    runState.index++; runState.phase = 'ready';
    saveRunState();
    if (runState.index >= runState.workout.exercises.length) { showFinishScreen(); return; }
    renderRun();
    if (autoStartCurrent()) scheduleReadyFlow(getAutoAdvanceDelay());
}
async function skipWarmupElement() {
    if (!runState) return;
    const session = runState, index = runState.index;
    const el = runState.workout.exercises[index];
    if (!el || el.kind !== 'warmup') return;
    if (runState.phase === 'warmup' && !runState.warmupFinished) {
        const ok = await customConfirm('Пропустить разминку?', { title: 'Пропустить разминку', okText: '→ Пропустить', cancelText: 'Отмена', danger: true });
        if (!ok || runState !== session || runState.index !== index || runState.phase === 'finish') return;
    }
    beginRunNavigationUndo('Разминка пропущена');
    if (runState.phase === 'warmup') stopTimer('warmup');
    runState.warmupFinished = false;
    runState.index++; runState.phase = 'ready';
    saveRunState();
    if (runState.index >= runState.workout.exercises.length) { showFinishScreen(); return; }
    renderRun();
    if (autoStartCurrent()) scheduleReadyFlow(getAutoAdvanceDelay());
}
function confirmWarmupFinished() {
    if (!runState || runState.phase !== 'warmup') return;
    if (runState.warmupMode === 'free') { const elapsed = getCurrentElapsed('warmup'); runState.warmupSeconds = (runState.warmupSeconds || 0) + elapsed; }
    stopTimer('warmup');
    runState.warmupFinished = false;
    runState.index++; runState.phase = 'ready';
    saveRunState();
    if (runState.index >= runState.workout.exercises.length) { showFinishScreen(); return; }
    renderRun();
    if (autoStartCurrent()) scheduleReadyFlow(getAutoAdvanceDelay());
}
function resumeSavedCountdown() {
    if (!runState || !runState.countdownRestored) return;
    unlockAudio(); const left = FTRunJournal.countdownRemaining(runState, Date.now(), performance.now(), document.hidden || !!runState.countdownWasHidden) / 1000; runState.countdownRestored = false; startCountdown(left);
}
function startCountdown(remaining) {
    clearInterval(runState.countdownInterval);
    runState.countdownToken = (runState.countdownToken || 0) + 1;
    runState.phase = 'countdown';
    const total = remaining ?? (getEffectiveSetting('countdownDuration') || 3);
    runState.countdownRestored = false;
    runState.countdownRemainingMs = null;
    runState.countdownValue = Math.max(1, Math.ceil(total));
    if (total <= 0) { runState.countdownRemainingMs = 0; startExerciseNow(); return; }
    // Дедлайн по wall-clock — не плывёт из‑за setInterval / фона
    runState.countdownTotalMs = total * 1000;
    runState.countdownLastRemainingMs = runState.countdownTotalMs;
    runState.countdownLastWall = Date.now();
    runState.countdownLastMono = performance.now();
    runState.countdownWasHidden = document.hidden;
    runState.countdownEndsAt = runState.countdownLastWall + runState.countdownTotalMs;
    runState._countdownLastSpoken = Math.ceil(total);
    saveRunState(); renderRun();
    if (total > 0 && isVoiceMode() && !runState.isMuted) speakCritical(String(Math.ceil(total)));
    else if (!runState.isMuted && total > 0 && total <= 3) playBeep(600, 0.1);
    clearInterval(runState.countdownInterval);
    const session = runState, token = session.countdownToken;
    const tickCountdown = () => {
        if (runState !== session || session.phase !== 'countdown' || session.countdownToken !== token) {
            clearInterval(interval);
            if (session.countdownInterval === interval) session.countdownInterval = null;
            return;
        }
        if (runState._menuOpen || runState._queueEditing) return;
        const leftMs = FTRunJournal.countdownRemaining(runState, Date.now(), performance.now(), document.hidden || !!runState.countdownWasHidden);
        runState.countdownLastRemainingMs = leftMs;
        const left = Math.max(1, Math.ceil(leftMs / 1000));
        if (leftMs <= 0) {
            if (runNavigationUndo?.session === session) return;
            runState.countdownRemainingMs = 0;
            clearInterval(runState.countdownInterval);
            runState.countdownInterval = null;
            if (!isVoiceMode() && !runState.isMuted) playBeep(900, 0.3);
            if (FTRunJournal.countdownTokenMatches(session, token)) startExerciseNow();
            return;
        }
        if (left !== runState.countdownValue) {
            runState.countdownValue = left;
            if (runState._countdownLastSpoken !== left) {
                runState._countdownLastSpoken = left;
                if (isVoiceMode() && !runState.isMuted) speakCritical(String(left));
                else if (!runState.isMuted && left <= 3) playBeep(600, 0.1);
            }
            renderRun();
        }
    };
    const interval = setInterval(tickCountdown, 25);
    runState.countdownInterval = interval;
}

function speakTimerDuration(sec) {
    sec = Math.max(0, Math.floor(sec || 0));
    if (sec === 0) { speakCritical('ноль минут'); return; }
    if(sec<3600){speakCritical(formatSpokenElapsed(sec).replace(/^(прошла|прошло) /,'') ,false,{seconds:sec,plain:true});return;}
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    const s = sec % 60;
    const parts = [];
    if (h > 0) parts.push(h + ' ' + (h === 1 ? 'час' : (h < 5 ? 'часа' : 'часов')));
    if (m > 0) parts.push(m + ' ' + pluralMinutes(m));
    if (h === 0 && s > 0) parts.push(s + ' ' + (s === 1 ? 'секунда' : (s < 5 ? 'секунды' : 'секунд')));
    speakCritical(parts.join(' ') || 'ноль минут');
}
function startExerciseNow() {
    if (!runState || runState._menuOpen || runState._queueEditing || !["ready", "countdown"].includes(runState.phase)) return;
    const countdownPanel = document.getElementById('phase-countdown');
    if (countdownPanel) countdownPanel.style.display = 'none';
    if (runState.resetCountdownPhase) {
        const type = runState.resetCountdownPhase;
        delete runState.resetCountdownPhase;
        runState.phase = type;
        resumeTimer(type);
        saveRunState(); renderRun(); updateTimersUI();
        return;
    }
    runState.phase = 'work';
    try { FTWatch.start(runState); } catch(e) {}
    runState.workPaused = false;
    runState.currentExerciseWorkTime = 0;
    runState.timerBeepPlayed = false;
    runState.timerFinished = false;
    const el = runState.workout.exercises[runState.index];
    const n = el.circuit?.slot ?? getExerciseNumber(runState.workout.exercises, runState.index);
    const doNum = getEffectiveSetting('announceNumbers');
    const doName = getEffectiveSetting('announceExerciseName') !== false;
    const doGoal = getEffectiveSetting('announceExerciseGoal') !== false;
    let namePart = '';
    if (doNum && doName) namePart = n + '. ' + (el.name || 'Упражнение');
    else if (doNum) namePart = String(n);
    else if (doName) namePart = (el.name || 'Упражнение');
    if(!el.circuit&&el.type==='sets'&&el.setMode!=='time')namePart=doName?(el.name||'Упражнение'):'';
    const circle=el.circuit;
    if(doNum&&circle?.role==='work'&&circle.slot===1)namePart='Круг '+circle.round+' из '+circle.rounds+(namePart?', '+namePart:'');
    let goalPart = '';
    if (doGoal) {
        if (el.type === 'reps' || timedReps(el)) {
            const reps = el.targetReps || 10;
            goalPart = `Цель: ${reps} ${pluralReps(reps)}`;
        } else if (el.type === 'timer') {
            goalPart = '';
        } else if (el.type === 'sets') {
            const sets = el.setsCount || 3;
            if (el.setMode === 'time') {
                const dur = el.setDuration || 45;
                goalPart = `${sets} ${pluralApproaches(sets)} по ${dur} секунд`;
            } else {
                goalPart = FTCore.setGoalSpeech(el,1,doNum,doGoal,pluralReps);
            }
        }
    }
    if (!doGoal && el.type==='sets' && el.setMode!=='time') goalPart=FTCore.setGoalSpeech(el,1,doNum,false,pluralReps);
    if (el.type === 'timer') {
        const dur = el.timerDuration || 60;
        if (isVoiceMode() && !runState.isMuted) {
            const head = [namePart, goalPart].filter(Boolean).join(', ');
            if (head) speakAtElementStart(head);
            if (doGoal) speakTimerDuration(dur);
        }
        startTimer('work', dur);
    } else {
        const speech = FTCore.setStartSpeech(el,namePart,goalPart);
        if (speech) speakAtElementStart(speech);
        startTimer('work', FTCore.workDuration(runState.workout.exercises[runState.index]));
        if(typeof FTLocalVoice!=='undefined') FTLocalVoice.prepareBetweenSetRest?.();
    }
    saveRunState(); renderRun();
}
function beginRestPhase(restEl) {
    runState.phase = 'rest';
    runState.restFinished = false;
    runState.restBeepPlayed = false;
    runState.restPhase = 'normal'; runState.restResetSeconds = 0;
    if (restEl.duration === null || restEl.duration === 0) { runState.restBannerMode = true; startTimer('rest', 0); }
    else { runState.restBannerMode = false; startTimer('rest', restEl.duration); }
    const ta = document.getElementById('rest-note-textarea');
    const btn = document.getElementById('rest-note-toggle');
    if (ta) { ta.style.display = 'none'; ta.value = ''; }
    if (btn) btn.innerText = '📝\nЗаметка';
    const isWater = restEl.restType === 'water';
    const next = findNextElement(runState.workout.exercises, runState.index);
    const doRestName = getEffectiveSetting('announceRestName') !== false;
    const doNum = getEffectiveSetting('announceNumbers');
    const doExName = getEffectiveSetting('announceExerciseName') !== false;
    let speech = '';
    if (doRestName) speech = isWater ? 'Необходимо попить воды' : restEl.circuit?.role === 'round' ? 'Отдых между кругами' : restEl.circuit?.role === 'between' ? 'Отдых между упражнениями' : 'Отдых';
    if (next) {
        const nx = next.el;
        if (nx.kind === 'exercise') {
            const num = nx.circuit?.slot ?? getExerciseNumber(runState.workout.exercises, next.idx);
            let nextPart = '';
            if (doNum && doExName) nextPart = num + '. ' + (nx.name || '');
            else if (doNum) nextPart = String(num);
            else if (doExName) nextPart = (nx.name || '');
            if (nextPart) speech = speech ? (speech + '. Следующее ' + nextPart) : ('Следующее ' + nextPart);
        }
    }
    if (speech) speakAtElementStart(speech);
    saveRunState(); renderRun();
    if (runState.restBannerMode) saveRunState();
}
function toggleWorkPause() {
    if (runState.workPaused) { unlockAudio(); resumeTimer('work'); announceResume(); if (runState.timerFinished) { if (getEffectiveSetting('continuousBeep')) startExerciseAlarm(); else scheduleFinishedExercise(); } }
    else { pauseTimer('work'); announcePause(); stopExerciseAlarm(); }
    saveRunState(); renderRun();
}
/* @ft-end b066 */

/* @ft-start b067 */
async function finishExercise() {
    // A second tap must not open a second confirmation or save a second result.
    if (finishExerciseInProgress || !runState || runState.phase !== 'work') return;
    const finishSession=runState, finishIndex=runState.index, finishSet=runState.currentSet;
    const stillCurrent=()=>runState===finishSession && runState.phase==='work' && runState.index===finishIndex && runState.currentSet===finishSet;
    const el = runState.workout.exercises[runState.index];
    if (!el || el.kind !== 'exercise') return;
    finishExerciseInProgress = true;
    try {
        if (getEffectiveSetting('confirmFinish') === true && !runState.timerFinished) {
            const ok = await customConfirm('Завершить текущий подход?', {danger:false,okText:'Завершить'});
            if (!stillCurrent()) return;
            if (!ok) {
                if (runState.setFinishing && !runState.workPaused) { pauseTimer('work'); saveRunState(); renderRun(); }
                return;
            }
        }
        stopExerciseAlarm();
        const canAskReps = timedReps(el) || ((el.type === 'sets' && el.setMode === 'reps') || el.type === 'reps') && getEffectiveSetting('askReps');
        const canAskWeight = ((el.type === 'sets') || el.type === 'reps' || timedReps(el)) && getEffectiveSetting('askWeight');
        const needAsk = canAskReps || canAskWeight;
        let asked = null;
        const wasPausedBefore = runState.workPaused;
        if (needAsk) {
            if (!wasPausedBefore) pauseTimer('work');
            renderRun();
            const setNo = runState.currentSet || 1;
            let lastW = 0;
            if (canAskWeight && getEffectiveSetting('autoFillWeight')) {
                lastW = getSuggestedWeight(el.name, setNo) || 0;
            } else if (runState.setWeights && runState.setWeights[runState.index] && runState.setWeights[runState.index].length) {
                lastW = Number(runState.setWeights[runState.index][runState.setWeights[runState.index].length - 1]) || 0;
            }
            const goal=Array.isArray(el.setTargets)?FTCore.repGoal(el,setNo):el.targetReps||10;
            const plannedWeight=canAskWeight?FTCore.weightGoal(el,setNo):null;
            const separateWeight=el.type==='sets'&&el.setWeightTargets?.some(FTCore.validWeightGoal);

            let defaultRepsVal = el.targetReps ? goal : (Array.isArray(el.setTargets)?goal:0);
            if (canAskReps && getEffectiveSetting('autoFillReps')) {
                defaultRepsVal = getSuggestedReps(el.name, setNo, defaultRepsVal);
            }
            const previousStats = canAskReps ? getLastExerciseStats(el.name, el.previousNames || [], el.exerciseId, runState.workout.id) : null;
            const previousReps = previousStats?.sets?.[setNo - 1];
            asked = await askSetResult({
                targetReps: canAskReps ? goal : null,
                previousReps: Number.isFinite(previousReps) ? previousReps : null,
                compareReps: canAskReps&&ftComparisonEnabled('live')?FTComparison.livePrevious(ftComparisonRunRef(runState),{...el,comparisonMode:smartExerciseMode(el)},DB.history,setNo):null,
                askReps: canAskReps,
                askWeight: canAskWeight,
                defaultReps: defaultRepsVal,
                defaultWeight: plannedWeight ?? (lastW || 0), targetWeight:plannedWeight, allowWeightGoal:canAskWeight&&!runState.isTemp&&!runState.isDeload, weightGoalLabel:separateWeight?'Вес как цель подхода '+setNo:'Вес как общую цель', allowGoal: canAskReps && !runState.isTemp, goalLabel: Array.isArray(el.setTargets)&&el.type==='sets'?'Установить как цель подхода '+setNo:el.type==='sets'?'Установить как общую цель':null
            });
            if (!stillCurrent()) return;
            if (asked === null) {
                if (!wasPausedBefore && !runState.timerFinished && !runState.setFinishing) resumeTimer('work');
                saveRunState(); renderRun();
                return;
            }
        }
        if (!stillCurrent()) return;
        runState.smartMeasured ||= {};
        runState.smartMeasured[finishIndex] = runState.smartMeasured[finishIndex] !== false && !!(asked && canAskReps);
        if(asked?.weightAsGoal&&canAskWeight&&FTCore.validWeightGoal(asked.weight))persistExerciseWeightGoal(runState,el,asked.weight,el.type==='sets'&&el.setWeightTargets?.some(FTCore.validWeightGoal)?(runState.currentSet||1):0);
        if (asked?.asGoal && asked.reps > 0) persistExerciseGoal(runState, el, Math.min(999,asked.reps),false,Array.isArray(el.setTargets)&&el.type==='sets'?(runState.currentSet||1):0);
        const elapsed = getCurrentElapsed('work');
        stopTimer('work'); runState.workPaused = false;
        runState.timerFinished = false;
        runState.totalWorkTime += elapsed;
        runState.currentExerciseWorkTime = (runState.currentExerciseWorkTime || 0) + elapsed;
        runState.lastSetElapsed = elapsed;
        if (!runState.setWeights) runState.setWeights = {};
        if (el.type === 'sets') {
            if (!runState.setResults[runState.index]) runState.setResults[runState.index] = [];
            if (!runState.setWeights[runState.index]) runState.setWeights[runState.index] = [];
            let val = (asked && asked.reps != null) ? asked.reps : (el.setMode === 'time' ? Math.min(elapsed, el.setDuration || elapsed) : (Array.isArray(el.setTargets)?FTCore.repGoal(el,runState.currentSet):el.targetReps||0));
            runState.setResults[runState.index].push(val);
            if(el.setMode!=='time'){runState.setGoalResults ||= {};const goals=runState.setGoalResults[runState.index] ||= [];while(goals.length<runState.currentSet-1)goals.push(Math.max(1,Math.min(999,Math.round(Number(Array.isArray(el.setTargets)?FTCore.repGoal(el,goals.length+1):el.targetReps)||10))));goals[runState.currentSet-1]=Math.max(1,Math.min(999,Math.round(Number(Array.isArray(el.setTargets)?FTCore.repGoal(el,runState.currentSet):el.targetReps)||10)));}
            if (canAskWeight) runState.setWeights[runState.index].push(asked && asked.weight != null ? asked.weight : 0);
            const totalSets = el.setsCount || 3;
            const isLastSet = runState.currentSet >= totalSets;
            if (!isLastSet) {
                runState.currentSet++;
                // No artificial rest/alarm for consecutive sets in a circuit.
                if (el.circuit?.role === 'work' && el.restBetweenSets === 0) {
                    runState.smartRestOffer = null;
                    beginBetweenSets();
                    return;
                }
                runState.phase = 'rest'; runState.restPhase = 'between-sets';
                runState.restFinished = false; runState.restBeepPlayed = false; runState.restBannerMode = false;
                runState.restResetSeconds = 0;
                startTimer('rest', el.restBetweenSets ?? 60);
                runState.smartRestOffer = null;
                if (asked && canAskReps && !runState.isDeload && getEffectiveSetting('smartDecline') !== false && getEffectiveSetting('smartRest') !== false && !(runState.setWeights[runState.index]||[]).some(w=>Number(w)!==0)) {
                    const hint=smartSetDecline(smartAnalysisRows(el,runState.workout.id).filter(r=>!r.weights?.some(w=>w>0)),runState.currentSet-2,val);
                    if(hint) {
                        const key=String(el.exerciseId||runState.index)+':rest';
                        runState.smartSeen ||= [];
                        if(!runState.smartSeen.includes(key)){runState.smartSeen.push(key);runState.smartRestOffer={...hint,index:runState.index,set:runState.currentSet};}
                    }
                }
                saveRunState(); renderRun();
                const restSpeech=FTCore.betweenSetRestSpeech(runState.currentSet,getEffectiveSetting('announceRestName'),getEffectiveSetting('announceNumbers'));
                if(restSpeech)speakAtElementStart(restSpeech);
                return;
            }
            runState.exerciseTimes.push(runState.currentExerciseWorkTime);
            runState.lastFinishedWorkElapsed = runState.currentExerciseWorkTime;
            runState.currentExerciseWorkTime = 0; runState.currentSet = 1; runState.restPhase = null;
            advanceAfterExercise();
        } else if (el.type === 'reps' || timedReps(el)) {
            const val = (asked && asked.reps != null) ? asked.reps : (el.targetReps || 0);
            runState.setResults[runState.index] = [val];
            if (canAskWeight) runState.setWeights[runState.index] = [asked && asked.weight != null ? asked.weight : 0];
            runState.exerciseTimes.push(elapsed);
            runState.lastFinishedWorkElapsed = elapsed;
            runState.currentExerciseWorkTime = 0;
            advanceAfterExercise();
        } else {
            runState.exerciseTimes.push(elapsed);
            runState.lastFinishedWorkElapsed = elapsed;
            runState.currentExerciseWorkTime = 0;
            advanceAfterExercise();
        }
    } finally { finishExerciseInProgress = false; }
}
function advanceAfterExercise() {
    runState.index++; runState.phase = 'ready';
    runState.restFinished = false; runState.restOvertime = 0;
    runState.timerFinished = false;
    saveRunState();
    if (runState.index >= runState.workout.exercises.length) { showFinishScreen(); return; }
    renderRun();
    if (autoStartCurrent()) scheduleReadyFlow(getAutoAdvanceDelay());
}
// A short, session-scoped undo window for destructive run navigation.
function commitRunNavigation() {
    const pending = runNavigationUndo;
    if (!pending) return;
    runNavigationUndo = null;
    clearTimeout(pending.timeout);
    pending.toast?.remove();
    if (runState !== pending.session) return;
    if (pending.finish) { showFinishScreen(); return; }
    if (pending.readyFlow && runState.phase === 'ready') scheduleReadyFlow(...pending.readyFlow);
    if (runState.phase === 'ready' && pending.snapshot?.phase === 'rest') renderRun();
    if (runState.phase !== 'finish') {
        if (pending.holdWork && runState.phase === 'work') runState.workStartTime = nowMs();
        saveRunState(); ensureTicker(); updateTimersUI();
    }
}
function showRunUndoToast(label, onUndo) {
    document.getElementById('run-navigation-undo')?.remove();
    const toast = document.createElement('div');
    toast.id = 'run-navigation-undo'; toast.className = 'ft-toast';
    toast.setAttribute('role', 'status');
    const text = document.createElement('span'); text.textContent = label;
    const button = document.createElement('button'); button.type = 'button'; button.textContent = 'Отменить';
    button.addEventListener('click', event => { event.stopPropagation(); onUndo(); });
    toast.append(text, button); document.body.appendChild(toast);
    return toast;
}
function beginRunNavigationUndo(label) {
    commitRunNavigation();
    const session = runState;
    if (!session || session.phase === 'finish') return;
    saveRunState();
    const snapshot = {...session};
    for (const key of ['setResults','setGoalResults','setWeights','exerciseNotes','exerciseTimes','restLog','_removedExercises','progressionSeen','smartSeen','smartRestOffer','smartMeasured']) {
        if (session[key] !== undefined) snapshot[key] = JSON.parse(JSON.stringify(session[key]));
    }
    for (const type of ['work','rest','warmup']) {
        snapshot[`${type}ElapsedBeforePause`] = FTRunJournal.elapsed(session, type, nowMs());
        snapshot[`${type}WasRunning`] = Number.isFinite(session[`${type}StartTime`]) && session[`${type}StartTime`] > 0;
        snapshot[`${type}StartTime`] = null;
    }
    const countdown = session.phase === 'countdown' ? FTRunJournal.countdownRemaining(session, Date.now(), performance.now(), document.hidden || !!session.countdownWasHidden) : null;
    const pending = {session, snapshot, countdown, deadline: Date.now()+3000};
    runNavigationUndo = pending;
    pending.undo = () => {
        if (runNavigationUndo !== pending || runState !== session || Date.now() >= pending.deadline) { if (runNavigationUndo === pending) commitRunNavigation(); return; }
        runNavigationUndo = null; clearTimeout(pending.timeout); pending.toast?.remove();
        stopTickInterval(); clearInterval(session.countdownInterval); stopRestAlarm(); stopExerciseAlarm();
        try { speechSynthesis.cancel(); if(typeof FTLocalVoice!=='undefined') FTLocalVoice.stop(); } catch(e) {}
        runState = {...snapshot, tickInterval:null, countdownInterval:null, restOvertimeInterval:null, _flowStarting:false};
        for (const type of ['work','rest','warmup']) {
            if (snapshot.phase === type && snapshot[`${type}WasRunning`] && !snapshot[`${type}Paused`]) runState[`${type}StartTime`] = nowMs();
            delete runState[`${type}WasRunning`];
        }
        if (countdown !== null && !snapshot.countdownRestored) startCountdown(countdown/1000);
        else { saveRunState(); renderRun(); ensureTicker(); updateTimersUI(); }
        if (runState.phase === 'rest' && runState.restFinished) startRestAlarm();
        if (runState.phase === 'work' && runState.timerFinished) startExerciseAlarm();
        showToast('Действие отменено');
    };
    pending.toast = showRunUndoToast(label, pending.undo);
    pending.timeout = setTimeout(() => { if (runNavigationUndo === pending) commitRunNavigation(); }, 3000);
}
/* @ft-end b067 */

/* @ft-start b068 */
async function skipExercise() {
    if (skipExerciseInProgress) return;
    if (!runState) return;
    const el = runState.workout.exercises[runState.index];
    if (!el || el.kind !== 'exercise') return;
    const session = runState, index = runState.index;
    skipExerciseInProgress = true;
    try {
        const inWork = runState.phase === 'work' || runState.phase === 'countdown';
        const isMid = el.type === 'sets' && runState.currentSet > 1;
        const alwaysConfirm = getEffectiveSetting('confirmSkipExercise') === true;
        if (alwaysConfirm || inWork || isMid) {
            const ok = await customConfirm('Пропустить упражнение?\nОно не будет засчитано в статистике.', { title: 'Пропустить упражнение', okText: '→ Пропустить', cancelText: 'Отмена', danger: true });
            if (!ok || runState !== session || runState.index !== index || runState.phase === 'finish') return;
        }
        beginRunNavigationUndo('Упражнение пропущено');
        clearInterval(runState.countdownInterval); runState.countdownInterval = null;
        delete runState.resetCountdownPhase;
        stopTimer('work'); stopTimer('rest'); stopRestAlarm(); stopExerciseAlarm();
        runState.workPaused = false;
        runState.timerFinished = false;
        runState.setResults[runState.index] = 'skipped';
        if(runState.setGoalResults)delete runState.setGoalResults[runState.index];
        if (runState.setWeights) delete runState.setWeights[runState.index];
        runState.exerciseTimes.push(-1);
        runState.currentSet = 1; runState.restPhase = null;
        runState.restFinished = false; runState.restOvertime = 0; runState.restBannerMode = false;
        runState.currentExerciseWorkTime = 0; runState.lastSetElapsed = 0;
        runState.index++; runState.phase = 'ready';
        saveRunState();
        if (runState.index >= runState.workout.exercises.length) { showFinishScreen(); return; }
        renderRun();
        if (autoStartCurrent()) scheduleReadyFlow(getAutoAdvanceDelay());
    } finally { skipExerciseInProgress = false; }
}
function toggleRestPause() {
    if (!runState || runState.phase !== 'rest' || runState.restBannerMode) return;
    if (runState.restPaused) {
        unlockAudio(); resumeTimer('rest'); announceResume();
        if (runState.restFinished && getEffectiveSetting('continuousBeep')) startRestAlarm();
    } else { pauseTimer('rest'); stopRestAlarm(); announcePause(); }
    saveRunState(); renderRun();
}
function adjustRest(d) {
    const s = runState;
    if (!s || s.phase !== 'rest' || s.restBannerMode || !Number.isFinite(d) || d === 0) return;
    const elapsed = getCurrentElapsed('rest'), previousDuration = s.restDuration;
    const wasFinished = s.restFinished;
    if (wasFinished) {
        if (d < 0) return;
        let newDur = previousDuration + d;
        if (newDur <= elapsed) newDur = elapsed + d;
        s.restDuration = newDur; s.restFinished = false; s._restEndSpoken = false;
        s.restOvertime = 0; s.restBeepPlayed = false;
        stopRestAlarm();
    } else {
        s.restDuration = Math.max(0, previousDuration + d);
    }
    if (s.restDuration !== previousDuration || wasFinished) {
        // A changed deadline is a new push series, not a replay of an old notification.
        // Use the same persisted attempt field as timer start/reset.
        s.restPushAttempt = [Number(s.startTime)||0,s.index,s.currentSet,'rest',Date.now(),Math.random().toString(36).slice(2,9)].join(':');
        const remaining = Math.max(0, s.restDuration - elapsed);
        // Rearm only after leaving the warning zone; +/- inside it must not spam audio.
        if (d > 0 && remaining > getFinalWarnSeconds()) {
            if (s.restBeepPlayed) {
                try { if (typeof FTLocalVoice !== 'undefined') FTLocalVoice.stop(); if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel(); } catch(e) {}
            }
            s.restBeepPlayed = false;
        }
        // Changing the target is not elapsed time: do not emit a periodic tick for the jump.
        s.lastBeepTargetTime = remaining;
    }
    if (!s.restFinished && s.restDuration <= elapsed) onRestFinished();
    if (runState !== s) return;
    updateTimersUI(); renderRun(); saveRunState();
}
function skipRest() {
    if (!runState || runState.phase !== 'rest') return;
    beginRunNavigationUndo('Отдых / вода пропущены');
    recordRestStage(runState, nowMs());
    stopRestAlarm();
    if (runState.restPhase === 'between-sets') { stopTimer('rest'); saveRunState(); beginBetweenSets(); return; }
    stopTimer('rest');
    runState.index++; runState.phase = 'ready';
    runState.restPhase = null; runState.restFinished = false; runState.restOvertime = 0;
    saveRunState();
    if (runState.index >= runState.workout.exercises.length) { showFinishScreen(); return; }
    renderRun();
    if (autoStartCurrent()) scheduleReadyFlow(getAutoAdvanceDelay());
}
function beginBetweenSets() {
    const skipGoal=arguments[0]===true;
    if (!runState || runState._flowStarting) return;
    if (!skipGoal) {
        const session=runState, el=session.workout.exercises[session.index], set=session.currentSet||1;
        const baseKey=el?.exerciseId||String(session.index);
        const key=baseKey+':set:'+set;
        // Leave rest immediately so no stopped-rest timer, alarm or push can
        // continue while the goal dialog is open. The ready phase also makes
        // an interrupted dialog safe to restore before the set starts.
        if (set>1 && el?.type==='sets'&&el.setMode!=='time'&&Array.isArray(el.setTargets) &&
            getEffectiveSetting('smartProgression')!==false &&
            !(session.progressionSeen||[]).includes(baseKey) && !(session.progressionSeen||[]).includes(key) &&
            progressionHint(el,session.workout.id,session.isDeload,set)) {
            session.phase='ready';session.restPhase=null;session.restFinished=false;session.restOvertime=0;
            session.smartRestOffer=null;
            saveRunState();renderRun();
            return proceedWithElement(false);
        }
    }
    runState.phase = 'work'; runState.workPaused = false;
    runState.restPhase = null; runState.restFinished = false; runState.restOvertime = 0;
    const el=runState.workout.exercises[runState.index], doNum=getEffectiveSetting('announceNumbers');
    if(el?.type==='sets'&&el.setMode!=='time'){
        const speech=FTCore.setGoalSpeech(el,runState.currentSet,doNum,getEffectiveSetting('announceExerciseGoal')!==false,pluralReps);
        if(speech)speakAtElementStart(speech);
    }else if(doNum)speakAtElementStart(`Подход ${runState.currentSet}`);
    startTimer('work', FTCore.workDuration(runState.workout.exercises[runState.index]));
    if(typeof FTLocalVoice!=='undefined') FTLocalVoice.prepareBetweenSetRest?.();
    if (runNavigationUndo?.session === runState) { runNavigationUndo.holdWork = true; runState.workStartTime = null; document.getElementById('work-timer').innerText = formatTime(runState.workDuration || 0); }
    saveRunState(); renderRun();
}
function confirmRestFinished() {
    if (!runState || runState.phase !== 'rest') return;
    recordRestStage(runState, nowMs());
    stopRestAlarm(); stopTimer('rest');
    if (runState.restPhase === 'between-sets') { saveRunState(); beginBetweenSets(); return; }
    runState.index++; runState.phase = 'ready';
    runState.restPhase = null; runState.restFinished = false; runState.restOvertime = 0;
    saveRunState();
    if (runState.index >= runState.workout.exercises.length) { showFinishScreen(); return; }
    renderRun();
    if (autoStartCurrent()) scheduleReadyFlow(getAutoAdvanceDelay());
}
function confirmBanner() { confirmRestFinished(); }
function onRestFinished() {
    if (!runState || runState.phase !== 'rest' || runState.restFinished) return;
    runState.restFinished = true;
    if (typeof ftEnergySync === "function") ftEnergySync();
    if (getEffectiveSetting('continuousBeep')) {
        runState.restFinished = true; runState.restOvertime = 0;
        stopExerciseAlarm();
        startRestAlarm(); updateTimersUI();
        setRingProgress('ring-rest', 1, 'danger');
        renderRun();
        saveRunState();
    } else {
        playEndBeep();
        if (isVoiceMode()) { try { speechSynthesis.cancel(); if(typeof FTLocalVoice!=='undefined') FTLocalVoice.stop(); } catch(e) {} speakCritical('отдых закончен',true,null,{terminal:true}); }
        if (navigator.vibrate && !(runState && runState.isMuted)) navigator.vibrate([200, 100, 200]);
        confirmRestFinished();
    }
}
function toggleRestNote() {
    const ta = document.getElementById('rest-note-textarea');
    const btn = document.getElementById('rest-note-toggle');
    if (!ta || !btn) return;
    const prevIdx = runState.restPhase === 'between-sets' ? runState.index : findPrevExerciseIndex(runState.workout.exercises, runState.index);
    if (prevIdx < 0) { showToast('Нет предыдущего упражнения'); return; }
    if (ta.style.display === 'none' || ta.style.display === '') {
        ta.style.display = 'block';
        document.getElementById('rest-note-block').style.display = 'block';
        ta.value = runState.exerciseNotes[prevIdx] || '';
        ta.focus();
        btn.innerText = '✓\nСохранить'; btn.setAttribute('aria-label', 'Сохранить заметку');
    } else {
        ta.style.display = 'none';
        document.getElementById('rest-note-block').style.display = 'none';
        runState.exerciseNotes[prevIdx] = ta.value;
        saveRunState();
        btn.innerText = '📝\nЗаметка'; btn.setAttribute('aria-label', 'Редактировать заметку');
        showToast('📝 Заметка сохранена');
    }
}
function restoreReadyNavigation() {
    if (runNavigationUndo?.session === runState) { runNavigationUndo.undo(); return; }
    if (runState?.phase === 'ready' && (runState.currentSet||1)>1) { showToast('Время отмены истекло'); return; }
    if (runState?.workout?.exercises?.[runState.index-1]?.kind === 'rest') { showToast('Время отмены истекло'); return; }
    undoLastElement();
}
function undoLastElement() {
    if (!runState || !['ready','rest'].includes(runState.phase)) return;
    if (runState.restPhase !== 'between-sets' && findPrevExerciseIndex(runState.workout.exercises, runState.index) < 0) { showToast('Нечего отменять'); return; }
    beginRunNavigationUndo('Возврат назад');
    stopRestAlarm(); stopExerciseAlarm();
    if (runState.restPhase === 'between-sets') {
        runState.restLog = structuredRestLog(runState.restLog).filter(e=>e.index !== runState.index || e.set < runState.currentSet);
        runState.restResetSeconds = 0;
        stopTimer('rest');
        const el = runState.workout.exercises[runState.index];
        if (!el) return;
        if (runState.setResults[runState.index] && runState.setResults[runState.index].length > 0) runState.setResults[runState.index].pop();
        if (runState.setWeights && runState.setWeights[runState.index] && runState.setWeights[runState.index].length > 0) runState.setWeights[runState.index].pop();
        if(runState.setGoalResults?.[runState.index])runState.setGoalResults[runState.index].pop();
        runState.currentSet = Math.max(1, runState.currentSet - 1);
        runState.totalWorkTime = Math.max(0, runState.totalWorkTime - (runState.lastSetElapsed || 0));
        runState.currentExerciseWorkTime = Math.max(0, (runState.currentExerciseWorkTime || 0) - (runState.lastSetElapsed || 0));
        runState.lastSetElapsed = 0;
        runState.phase = 'work'; runState.workPaused = false;
        runState.restPhase = null; runState.restFinished = false; runState.restOvertime = 0;
        startTimer('work', FTCore.workDuration(runState.workout.exercises[runState.index]));
        if (runNavigationUndo?.session === runState) { runNavigationUndo.holdWork = true; runState.workStartTime = null; document.getElementById('work-timer').innerText = formatTime(runState.workDuration || 0); }
        if(isVoiceMode()&&el.type==='sets'&&el.setMode!=='time'){const speech=FTCore.setGoalSpeech(el,runState.currentSet,getEffectiveSetting('announceNumbers'),getEffectiveSetting('announceExerciseGoal')!==false,pluralReps);if(speech)speakAtElementStart(speech);}else if (isVoiceMode() && getEffectiveSetting('announceNumbers')) speakAtElementStart(`Подход ${runState.currentSet}`);
        saveRunState(); renderRun();
        return;
    }
    const prev = findPrevExerciseIndex(runState.workout.exercises, runState.index);
    if (prev < 0) { showToast('Нечего отменять'); return; }
    runState.restLog = structuredRestLog(runState.restLog).filter(e=>e.index < prev);
    runState.restResetSeconds = 0;
    stopTimer('rest');
    const elapsed = Math.max(0, Number(runState.exerciseTimes.at(-1)) || 0);
    runState.totalWorkTime = Math.max(0, runState.totalWorkTime - elapsed);
    if (runState.exerciseTimes.length > 0) runState.exerciseTimes.pop();
    runState.lastFinishedWorkElapsed = Math.max(0, Number(runState.exerciseTimes.at(-1)) || 0);
    runState.setResults[prev] = [];
    if(runState.setGoalResults)runState.setGoalResults[prev]=[];
    if (runState.setWeights) runState.setWeights[prev] = [];
    runState.currentExerciseWorkTime = 0; runState.lastSetElapsed = 0;
    runState.index = prev; runState.currentSet = 1;
    runState.restFinished = false; runState.restOvertime = 0; runState.restPhase = null;
    runState.timerFinished = false;
    runState.phase = 'ready';
    if(typeof FTLocalVoice!=='undefined') FTLocalVoice.prepareRun();
    saveRunState(); renderRun();
    scheduleReadyFlow(100, false);
}
/* @ft-end b068 */

/* @ft-start b071 */
async function confirmExit() {
    if (!runState || runState.phase === 'finish') { goAfterRunEnd(); return true; }
    const exitingSession = runState;
    // Pause timers while confirmation dialog is open (same behaviour as run menu / three-dots)
    let pausedWork = false, pausedRest = false, pausedWarmup = false, pausedCountdown = false;
    if (runState.phase === 'work' && !runState.workPaused) { pauseTimer('work'); pausedWork = true; if (runState.timerFinished) stopExerciseAlarm(); }
    if (runState.phase === 'rest' && !runState.restPaused) { pauseTimer('rest'); pausedRest = true; if (runState.restFinished) stopRestAlarm(); }
    if (runState.phase === 'warmup' && !runState.warmupPaused && !runState.warmupFinished) { pauseTimer('warmup'); pausedWarmup = true; }
    if (runState.phase === 'countdown' && !runState.countdownRestored) {
        runState.countdownRemainingMs = FTRunJournal.countdownRemaining(runState, Date.now(), performance.now(), document.hidden || !!runState.countdownWasHidden);
        runState.countdownValue = Math.max(1, Math.ceil(runState.countdownRemainingMs/1000));
        try { clearInterval(runState.countdownInterval); } catch(e) {}
        runState.countdownInterval = null;
        pausedCountdown = true;
    }
    if (pausedWork || pausedRest || pausedWarmup || pausedCountdown) {
        runState._exitConfirmPaused = { pausedWork, pausedRest, pausedWarmup, pausedCountdown };
        runState._menuOpen = true; // визуально «на паузе»
        renderRun();
    }
    saveRunState();
    const ok = await customConfirm('Выйти из тренировки?\n\nПрогресс сохранится.', { title: 'Выйти из тренировки?', okText: '← Выйти', cancelText: 'Остаться', danger: true });
    if (runState !== exitingSession) return false;
    // Resume if user chose to stay
    if (!ok) {
        if (runState && runState._exitConfirmPaused) {
            const p = runState._exitConfirmPaused;
            runState._exitConfirmPaused = null;
            runState._menuOpen = false;
            if (p.pausedWork && runState.phase === 'work') {
                resumeTimer('work');
                if (runState.timerFinished) { if (getEffectiveSetting('continuousBeep')) startExerciseAlarm(); else scheduleFinishedExercise(); }
            }
            if (p.pausedRest && runState.phase === 'rest') {
                resumeTimer('rest');
                if (runState.restFinished && getEffectiveSetting('continuousBeep')) startRestAlarm();
            }
            if (p.pausedWarmup && runState.phase === 'warmup') resumeTimer('warmup');
            if (p.pausedCountdown && runState.phase === 'countdown') {
                startCountdown(FTRunJournal.countdownRemaining(runState, Date.now(), performance.now(), document.hidden || !!runState.countdownWasHidden) / 1000);
            }
            saveRunState();
            renderRun();
        }
        return false;
    }
    // User confirmed exit
    if (runState) { runState._exitConfirmPaused = null; runState._menuOpen = false; }
    stopTickInterval();
    if (runState && runState.countdownInterval) clearInterval(runState.countdownInterval);
    stopRestAlarm(); stopExerciseAlarm(); releaseWakeLock();
    saveRunState(); disableExitProtection();
    const origin = runState?.returnOrigin;
    runState = null;
    goAfterRunEnd(origin);
    return true;
}
function fireConfetti() {
    try {
        const colors = ['#a78bfa', '#34d399', '#fbbf24', '#f87171', '#60a5fa'];
        for (let i = 0; i < 24; i++) {
            const p = document.createElement('div');
            p.className = 'confetti-piece';
            p.style.left = (10 + Math.random() * 80) + 'vw';
            p.style.top = '-20px';
            p.style.background = colors[Math.floor(Math.random() * colors.length)];
            p.style.animationDelay = (Math.random() * 0.4) + 's';
            p.style.animationDuration = (1.6 + Math.random() * 0.8) + 's';
            document.body.appendChild(p);
            setTimeout(() => { try { p.remove(); } catch(e) {} }, 3000);
        }
    } catch(e) {}
}

// === Quick Start Presets (v1.3) ===
function isWorkoutActive() {
    // Active only if runState exists AND phase is a real running phase
    if (!runState || !runState.phase) return false;
    return ['ready','work','rest','countdown','warmup'].includes(runState.phase);
}
function forceClearRunState(preserve = false) {
    if(typeof FTLocalVoice!=='undefined') FTLocalVoice.stop();
    if (runNavigationUndo) { clearTimeout(runNavigationUndo.timeout); runNavigationUndo.toast?.remove(); runNavigationUndo = null; }
    if (runState?._finishSaving) return;
    if (preserve && isWorkoutActive()) saveRunState();
    if (runState?.countdownInterval) clearInterval(runState.countdownInterval);
    try {
        stopTickInterval();
        stopRestAlarm();
        stopExerciseAlarm();
        releaseWakeLock();
        disableExitProtection();
    } catch(e) {}
    // Сброс флагов, которые могут «залипнуть» после свайпа диалога повторов/веса
    try { finishExerciseInProgress = false; } catch(e) {}
    try { skipExerciseInProgress = false; } catch(e) {}
    try {
        askRepsBusy = false;
        while (askRepsQueue.length) {
            const q = askRepsQueue.shift();
            try { if (q && typeof q.resolve === 'function') q.resolve(null); } catch(err) {}
        }
        document.querySelectorAll('.notif-side-overlay[data-ft-ask-dialog="1"]').forEach(ov => {
            try { if (typeof ov._ftOnDismiss === 'function') ov._ftOnDismiss(); else ov.remove(); } catch(err) {}
        });
    } catch(e) {}
    runState = null;
    if(typeof ftEnergySync === 'function') ftEnergySync();
    if (!preserve) clearSavedRunState();
}
function ensureNoStuckRunState() {
    // 1) If phase is finish and we are not on run screen — clear
    if (runState && runState.phase === 'finish') {
        const onRun = document.getElementById('screen-run') && document.getElementById('screen-run').classList.contains('active');
        if (!onRun) forceClearRunState(true);
        return;
    }
    // 2) If runState claims to be active but user is on home/workouts and there is no open run UI — clear
    if (runState && isWorkoutActive()) {
        if (liveEditor || runState._settingsPaused) return;
        const onRun = document.getElementById('screen-run') && document.getElementById('screen-run').classList.contains('active');
        if (!onRun) {
            // Stale in-memory state (common after incomplete quick-start / navigation)
            forceClearRunState(true);
        }
    }
}
/* @ft-end b071 */

/* @ft-start b084 */
function openFinishedWorkoutMenu() {
    if (!runState || runState.phase !== 'finish' || hasOpenOverlay()) return;
    const workoutId = runState.workout && runState.workout.id;
    const record = DB.history.find(r => r.id === runState.finishRecordId) ||
        [...DB.history].reverse().find(r => r.workoutId === workoutId);
    const recordId = record ? record.id : null;
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay action-menu-overlay';
    ov.innerHTML = `<div class="notif-side-sheet">
        <div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div>
        <h2 class="sheet-title">Действия с тренировкой</h2>
        ${recordId ? `<button class="btn accent" onclick="closeTopSheet(); shareResult(${recordId});">📤 Поделиться результатом</button>` : ''}
        <button class="btn ghost" onclick="closeTopSheet(); saveCurrentRunAsTemplate();">💾 Сохранить как шаблон</button>
        <button class="btn ghost" onclick="closeTopSheet(); repeatLastWorkout(${Number(workoutId) || 0});">🔁 Повторить тренировку</button>
        <button class="btn ghost" onclick="closeTopSheet(); goAfterRunEnd();">← Назад</button>
        <button class="btn ghost" onclick="closeTopSheet(); showScreen('screen-home');">🏠 На главную</button>
        <button class="btn sheet-btn-cancel" onclick="closeTopSheet()">Закрыть</button>
    </div>`;
    decorateActionMenu(ov, 'Итоги тренировки');
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) closeTopSheet(); });
}

function openRunMenu() {
    if (!runState) return;
    if (hasOpenOverlay()) return;
    if (runState.phase === 'finish') { openFinishedWorkoutMenu(); return; }
    if (finishExerciseInProgress || runState.setFinishing) return;

    pauseRunForSettings();
    function resumeTimersFromMenu() { resumeRunAfterSettings(); if (autoStartCurrent()) scheduleReadyFlow(0); }

    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay action-menu-overlay';
    ov.innerHTML = `<div class="notif-side-sheet">
        <div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div>
        <h2 class="sheet-title">Управление тренировкой</h2>
        <button class="btn ghost" onclick="closeTopSheet(); openLiveEditor();">✏️ Редактировать тренировку</button>
        <button class="btn ghost" onclick="closeTopSheet(); openRunQueueEditor();">Изменить порядок</button>
        <button class="btn ghost" onclick="closeTopSheet(); pauseRunForSettings(); openGlobalSettingsFrom('screen-run');">⚙️ Общие настройки</button>
        <button class="btn accent" onclick="closeTopSheet(); finishWorkoutEarly();">Завершить сейчас</button>
        <button class="btn danger" onclick="closeTopSheet(); cancelWorkout();">✕ Отменить тренировку</button>
        <button class="btn sheet-btn-cancel" onclick="closeTopSheet()">Закрыть</button>
    </div>`;
    decorateActionMenu(ov, 'Тренировка');
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov, () => { resumeTimersFromMenu(); });
    ov.addEventListener('click', (e) => { if (e.target === ov) { resumeTimersFromMenu(); ov.remove(); } });
    const origClose = window.closeTopSheet;
    window.closeTopSheet = function() {
        if (ov && document.body.contains(ov)) {
            resumeTimersFromMenu();
            ov.remove();
            window.closeTopSheet = origClose;
            updateNotifGrabber();
            return;
        }
        origClose();
    };
}

function openRunQueueEditor() {
    if (!runState || runState.phase === 'finish') return;
    if (hasOpenOverlay()) return;
    if(runState.workout.exercises.some(e=>FTCore.circuitMeta(e))){showToast('Порядок кругов меняется до старта. Пропуск и отмена доступны на экране тренировки.');return;}

    const tempExercises = [];
    runState.workout.exercises.forEach((el, i) => {
        const copy = JSON.parse(JSON.stringify(el));
        copy._origIndex = i;
        copy._removed = false;
        tempExercises.push(copy);
    });
    (runState._removedExercises || []).forEach((el, i) => {
        const copy = JSON.parse(JSON.stringify(el));
        copy._origIndex = -1;
        copy._removed = true;
        tempExercises.push(copy);
    });

    let exCounter = 0;
    tempExercises.forEach((el, i) => {
        if (el.kind === 'exercise' && !el._removed) {
            const t = runState.exerciseTimes[exCounter];
            if (t !== undefined && t !== null) {
                el._done = (t >= 0);
                el._skipped = (t === -1);
            }
            exCounter++;
        }
    });
    tempExercises.forEach((el, i) => {
        if (el.kind === 'rest' && !el._removed && el._origIndex >= 0 && el._origIndex < runState.index) {
            el._done = true;
        }
    });

    let currentIdx = runState.index;

    pauseRunForSettings();
    runState._queueEditing = true;
    function resumeAfterClose() {
        if (!runState) return;
        runState._queueEditing = false;
        resumeRunAfterSettings();
        if (runState.phase === 'ready' && autoStartCurrent()) beginCurrentElementFlow(true);
    }

    function renderList() {
        return tempExercises.map((el, i) => {
            if (!el) return '';
            let icon = '🏋️', name = el.name || 'Упражнение', sub = '';
            const isCurrent = (i === currentIdx);
            const isDone = !!el._done;
            const isSkipped = !!el._skipped;
            const isRemoved = !!el._removed;
            let isPastWarmup = false;
            if (el.kind === 'warmup' && el._origIndex >= 0 && el._origIndex < runState.index) {
                isPastWarmup = true;
            }
            const isPast = (el._origIndex >= 0 && el._origIndex < runState.index) || isDone || isSkipped || isPastWarmup;

            if (el.kind === 'exercise') {
                if (el.type === 'sets') sub = `${Array.isArray(el.setTargets)&&el.setMode!=='time'?FTCore.setGoals(el).join('/')+'п':(el.setsCount||3)+'×'+(el.setMode==='time'?(el.setDuration||45)+'с':(el.targetReps||10)+'п')}`;
                else if (el.type === 'reps') sub = `${el.targetReps || 10} повт.`;
                else if (el.type === 'timer') sub = formatTime(el.timerDuration || 60);
                else sub = 'секундомер';
            } else if (el.kind === 'warmup') {
                icon = '🔥'; name = 'Разминка'; sub = el.mode === 'free' ? 'свободно' : formatTime(el.duration || 180);
            } else if (el.kind === 'rest') {
                const isW = el.restType === 'water';
                icon = isW ? '💧' : '🌊';
                name = isW ? 'Вода' : 'Отдых';
                sub = el.duration === null ? 'без таймера' : formatTime(el.duration || 60);
            }

            let statusBadge = '';
            if (isCurrent) statusBadge = `<span class="run-queue-status-badge" style="display:inline-block; white-space:nowrap; vertical-align:middle; font-size:0.68rem; background:var(--accent); color:#0a0a10; padding:2px 6px; border-radius:6px; font-weight:700; margin:2px 0 0 6px;">СЕЙЧАС</span>`;
            else if (isDone || (isPastWarmup && !isCurrent)) statusBadge = `<span style="font-size:0.68rem; background:var(--card-3); color:var(--muted); padding:2px 6px; border-radius:6px; font-weight:700; margin-left:6px;">✓</span>`;
            else if (isSkipped) statusBadge = `<span style="font-size:0.68rem; background:var(--card-3); color:var(--muted); padding:2px 6px; border-radius:6px; font-weight:700; margin-left:6px;">⏭</span>`;

            let strike = '';
            if (isDone || isSkipped || isPastWarmup) strike = 'text-decoration: line-through; color: var(--muted); opacity: 0.7;';
            if (isRemoved) strike = 'color: var(--muted); opacity: 0.6; background: var(--card-3);';

            const canDrag = !isPast && !isRemoved && !isCurrent;
            let actionBtn = '';
            if (isRemoved) {
                actionBtn = `<button class="btn small ghost" style="padding:6px 8px; min-height:0; margin:0; font-size:0.85rem; color:var(--accent); border-color:var(--accent); background:var(--accent-soft);" onclick="event.stopPropagation(); runQueueRestore(${i})" aria-label="Восстановить">✅</button>`;
            } else if (isPast) {
                actionBtn = `<button class="btn small ghost" style="padding:6px 8px; min-height:0; margin:0; font-size:0.85rem; opacity:0.3; pointer-events:none;" aria-label="Заблокировано">✕</button>`;
            } else {
                actionBtn = `
                    <button class="btn small ghost" style="padding:6px 8px; min-height:0; margin:0; font-size:0.85rem;" onclick="event.stopPropagation(); runQueueMove(${i},-1)" ${i === 0 ? 'disabled' : ''} aria-label="Вверх">↑</button>
                    <button class="btn small ghost" style="padding:6px 8px; min-height:0; margin:0; font-size:0.85rem;" onclick="event.stopPropagation(); runQueueMove(${i},1)" ${i === tempExercises.length - 1 ? 'disabled' : ''} aria-label="Вниз">↓</button>
                    <button class="btn small ghost" style="padding:6px 8px; min-height:0; margin:0; font-size:0.85rem; color:var(--danger);" onclick="event.stopPropagation(); runQueueDelete(${i})" aria-label="Удалить">✕</button>
                `;
            }

            return `<div class="run-queue-item${canDrag ? ' run-queue-item-draggable' : ''}" data-queue-index="${i}" style="display:flex; align-items:center; gap:8px; padding:8px 10px; background:var(--card-2); border-radius:10px; border:1px solid ${isCurrent ? 'var(--accent)' : 'var(--border-soft)'}; ${strike}">
                <div style="font-size:1.2rem; flex-shrink:0; opacity:${(isPast || isRemoved) && !isCurrent ? 0.5 : 1};">${icon}</div>
                <div style="flex:1; min-width:0;">
                    <div style="font-weight:600; font-size:0.9rem; word-break:break-word;">${escapeHtml(name)}${statusBadge}</div>
                    <div style="font-size:0.72rem; color:var(--muted); margin-top:2px;">${sub}</div>
                </div>
                <div style="display:flex; gap:4px; flex-shrink:0;">
                    ${actionBtn}
                </div>
            </div>`;
        }).join('');
    }

    function bindRunQueueDrag() {
        const list = document.getElementById('run-queue-list');
        if (!list) return;
        list.querySelectorAll('.run-queue-item-draggable').forEach(el => {
            initDragAndDrop(el, {
                containerSelector: '#run-queue-list',
                itemSelector: '.run-queue-item',
                dbKey: 'runQueueOrder'
            });
        });
    }

    function refresh() {
        const el = document.getElementById('run-queue-list');
        if (el) el.innerHTML = renderList();
        bindRunQueueDrag();
    }

    window._runQueueOnReorder = function() {
        const list = document.getElementById('run-queue-list');
        if (!list) return;
        const els = Array.from(list.querySelectorAll('.run-queue-item'));
        const newIdxs = els.map(el => parseInt(el.dataset.queueIndex, 10)).filter(n => !isNaN(n));
        if (newIdxs.length !== tempExercises.length) { refresh(); return; }
        // Выполненные и текущий блок нельзя менять местами
        for (let k = 0; k <= currentIdx && k < newIdxs.length; k++) {
            if (newIdxs[k] !== k) {
                showToast('Выполненные и текущий блок нельзя перемещать');
                refresh();
                return;
            }
        }
        const reordered = newIdxs.map(i => tempExercises[i]).filter(Boolean);
        if (reordered.length !== tempExercises.length) { refresh(); return; }
        tempExercises.splice(0, tempExercises.length, ...reordered);
        refresh();
    };

    window.runQueueMove = function(i, d) {
        const j = i + d;
        if (j < 0 || j >= tempExercises.length) return;
        if (i <= currentIdx || tempExercises[i]._done || tempExercises[i]._skipped || tempExercises[i]._removed) return;
        if (j <= currentIdx) return;
        [tempExercises[i], tempExercises[j]] = [tempExercises[j], tempExercises[i]];
        refresh();
    };
    window.runQueueDelete = function(i) {
        if (i < 0 || i >= tempExercises.length) return;
        if (i <= currentIdx || tempExercises[i]._done || tempExercises[i]._skipped) {
            showToast('Нельзя удалить выполненное или текущее');
            return;
        }
        tempExercises[i]._removed = true;
        refresh();
    };
    window.runQueueRestore = function(i) {
        if (i < 0 || i >= tempExercises.length) return;
        if (tempExercises[i]._removed) {
            tempExercises[i]._removed = false;
            refresh();
        }
    };
    window.applyRunQueue = function() {
        try { window._runQueueOnReorder = null; } catch(e) {}
        const active = [];
        const removed = [];
        tempExercises.forEach(el => {
            if (el._removed) removed.push(el);
            else active.push(el);
        });
        const cleanActive = active.map(el => {
            const c = Object.assign({}, el);
            delete c._origIndex; delete c._done; delete c._skipped; delete c._removed;
            return c;
        });
        const cleanRemoved = removed.map(el => {
            const c = Object.assign({}, el);
            delete c._origIndex; delete c._done; delete c._skipped; delete c._removed;
            return c;
        });
        if (cleanActive.length === 0) { showToast('Нельзя оставить пустую тренировку'); return; }
        runState.workout.exercises = cleanActive;
        runState._removedExercises = cleanRemoved;
        let newIdx = 0;
        let count = 0;
        for (let k = 0; k < tempExercises.length; k++) {
            if (k === currentIdx) { newIdx = count; break; }
            if (!tempExercises[k]._removed) count++;
        }
        runState.index = Math.max(0, Math.min(newIdx, cleanActive.length - 1));
        saveRunState();
        resumeAfterClose();
        closeTopSheet();
        showToast('✅ Порядок обновлён');
    };
    window.closeRunQueue = function() {
        try { window._runQueueOnReorder = null; } catch(e) {}
        resumeAfterClose();
        closeTopSheet();
    };

    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay';
    ov.innerHTML = `<div class="notif-side-sheet" style="max-height: 88vh;">
        <div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div>
        <h2 class="sheet-title">Порядок тренировки</h2>
        <div style="color:var(--muted); font-size:0.8rem; text-align:center;">Отменённые упражнения можно вернуть (галочка). Выполненные заблокированы.</div>
        <div id="run-queue-list" class="sheet-scroll-area" style="flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:6px;">${renderList()}</div>
        <div class="sheet-fixed-bottom" style="display:flex; flex-direction:column; gap:8px;">
            <button class="btn accent" onclick="applyRunQueue()">Применить</button>
            <button class="btn sheet-btn-cancel" onclick="closeRunQueue()">Отмена</button>
        </div>
    </div>`;
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov, () => {
        try { window._runQueueOnReorder = null; } catch(e) {}
        resumeAfterClose();
    });
    ov.addEventListener('click', (e) => {
        if (e.target === ov) {
            try { window._runQueueOnReorder = null; } catch(e2) {}
            resumeAfterClose();
            ov.remove();
        }
    });
    bindRunQueueDrag();
}

async function finishWorkoutEarly() {
    if (!runState || runState.phase === 'finish') return;
    const session = runState;
    pauseRunForSettings();
    const ok = await customConfirm('Завершить тренировку сейчас?\n\nДанные сохранятся в историю.', { title: 'Завершить тренировку', okText: 'Завершить', cancelText: 'Продолжить', danger: false });
    if (runState !== session || session.phase === 'finish') return;
    if (!ok) { resumeRunAfterSettings(); if (autoStartCurrent()) scheduleReadyFlow(0); return; }
    // Finalize the paused state, not the time spent in the confirmation dialog.
    session._settingsPaused = null; session._menuOpen = false;
    showFinishScreen();
}


function getRunReturnScreen() {
    if (runReturnScreen) return runReturnScreen;
    if (runState && runState.isTemp) return 'screen-home';
    return 'screen-workouts';
}
function captureRunOrigin() {
    const screen = document.querySelector('.screen.active')?.id;
    if (screen === 'screen-run') return runState?.returnOrigin || {screen:runReturnScreen};
    return {screen: screen || 'screen-home'};
}
function goAfterRunEnd(origin = runState?.returnOrigin) {
    const target = origin?.screen || getRunReturnScreen();
    runReturnScreen = 'screen-home';
    showScreen(document.getElementById(target) ? target : 'screen-home');
    if (origin?.calendar && target === 'screen-programs') {
        programsCalendarMonth = new Date(origin.calendar[0], origin.calendar[1], 1);
        renderProgramsCalendar();
        showCalendarDay(...origin.calendar);
    }
}

async function cancelWorkout() {
    if (!runState || runState.phase === 'finish') return;
    const session = runState;
    pauseRunForSettings();
    const ok = await customConfirm('Отменить тренировку?\n\nДанные НЕ сохранятся в историю.', { title: 'Отменить тренировку', okText: '✕ Отменить', cancelText: 'Продолжить', danger: true });
    if (runState !== session || session.phase === 'finish') return;
    if (!ok) { resumeRunAfterSettings(); if (autoStartCurrent()) scheduleReadyFlow(0); return; }
    const origin = session.returnOrigin;
    saveRunState();
    forceClearRunState(true);
    goAfterRunEnd(origin);
    const saved = loadSavedRunState();
    if (await confirmRunDiscardWindow(saved)) {
        clearSavedRunState(); updateNotifGrabber(); renderHomeTodayBanner();
        showToast('Тренировка отменена');
    } else if (saved && !runState && loadSavedRunState()?.startTime === saved.startTime) {
        restoreRunState(loadSavedRunState());
    }
}
/* @ft-end b084 */

/* @ft-start b090 */
async function smartBeforeExercise(session,el,index) {
    if(session.isDeload || session._flowStarting || getEffectiveSetting('askWeight') || (!timedReps(el)&&!getEffectiveSetting('askReps'))) return;
    const rows=smartAnalysisRows(el,session.workout.id).filter(r=>!r.weights?.some(w=>w>0));
    const enabled=h=>h&&getEffectiveSetting(h.kind==='decline'?'smartDecline':'smartPlateau')!==false;
    let hint=smartTrend(rows),set=0;
    if(!enabled(hint)&&Array.isArray(el.setTargets)){for(let i=1;i<=(el.setsCount||3);i++){const h=smartTrend(rows,'sum',i);if(enabled(h)){hint=h;set=i;break;}}}
    if(!enabled(hint))return;
    const key=String(el.exerciseId||index)+':'+hint.kind+(set?':set'+set:'');
    session.smartSeen ||= [];
    if(session.smartSeen.includes(key)) return;
    const snoozeKey=JSON.stringify([String(session.workout.id),key]);
    const snoozes=DB.settings.smartNoticeSnooze;
    const since=snoozes && typeof snoozes==='object' && Number(snoozes[snoozeKey]);
    if(Number.isFinite(since)&&since>0){
        const completed=new Set((DB.history||[]).filter(r=>String(r.workoutId)===String(session.workout.id)&&!r.isDeload&&r.endTime&&Date.parse(r.startTime)>since&&Number.isFinite(Date.parse(r.endTime))).map(r=>Date.parse(r.startTime)));
        if(completed.size<3)return;
    }
    session.smartSeen.push(key); session._flowStarting=true; saveRunState();
    try {
        const canExtend=hint.kind==='decline' && el.type==='sets' && getEffectiveSetting('smartRest')!==false;
        const description=hint.kind==='decline'?(canExtend?'Увеличить отдых между подходами на 30 секунд только сегодня?':'Сравните условия последних тренировок.'):'При необходимости измените нагрузку или отдых.';
        const name=(el.name||'Упражнение')+(set?' · Подход '+set:'');
        const answer=await customConfirm(`${name}\nПоследние результаты: ${hint.values.join(' / ')} повт.\n${description}`,{title:hint.kind==='decline'?'Снижение результата':'Застой прогресса',danger:false,okText:canExtend?'Увеличить на 30 сек':'Продолжить',cancelText:canExtend?'Оставить как есть':'Скрыть на 3 тренировки',cancelValue:canExtend?false:'snooze',snoozeText:canExtend?'Скрыть на 3 тренировки':null,smartNotice:{name,values:hint.values,kind:hint.kind,percent:hint.percent,description,metric:el.type==='sets'&&!set?'Сумма повторений за тренировку':'Повторения'}});
        if(!FTRunJournal.readyTargetMatches(runState,session,index,el)) return;
        if(answer===true&&canExtend) el.restBetweenSets=(el.restBetweenSets??60)+30;
        if(answer==='snooze'){
            const previous=DB.settings.smartNoticeSnooze;
            const stamp=Number(new Date(session.startTime||Date.now()));
            const next=Object.fromEntries(Object.entries(previous&&typeof previous==='object'&&!Array.isArray(previous)?previous:{}).filter(([k,v])=>k!==snoozeKey&&Number.isFinite(v)&&v>0).sort((a,b)=>a[1]-b[1]).slice(-199));
            next[snoozeKey]=Number.isFinite(stamp)?stamp:Date.now();
            DB.settings.smartNoticeSnooze=next;
            if(await saveDB('settings')===false)DB.settings.smartNoticeSnooze=previous;
        }
        saveRunState();
    } finally { session._flowStarting=false; }
}
function renderSmartRest() {
    const box=document.getElementById('smart-rest-offer'); if(!box) return;
    const s=runState,h=s?.smartRestOffer;
    const visible=h&&s.phase==='rest'&&s.restPhase==='between-sets'&&!s.restFinished&&!s.restBannerMode&&h.index===s.index&&h.set===s.currentSet&&getEffectiveSetting('smartRest')!==false&&getEffectiveSetting('smartDecline')!==false;
    box.hidden=!visible; if(!visible){box.innerHTML='';return;}
    box.innerHTML=`<strong>Увеличить отдых?</strong><small>Прошлый раз: ${h.previous} · Сегодня: ${h.actual} (−${h.percent}%)</small><div class="smart-analysis-grid"><button class="btn ghost small" onclick="answerSmartRest(true)">+30 сек</button><button class="btn ghost small" onclick="answerSmartRest(false)">Оставить</button></div>`;
}
function answerSmartRest(accept) {
    const s=runState,h=s?.smartRestOffer;
    if(getEffectiveSetting('smartRest')===false||getEffectiveSetting('smartDecline')===false||!h||s.phase!=='rest'||s.restPhase!=='between-sets'||s.restFinished||h.index!==s.index||h.set!==s.currentSet) return;
    s.smartRestOffer=null;
    if(accept) adjustRest(30); else {saveRunState();renderSmartRest();}
}
/* @ft-end b090 */
