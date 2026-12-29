/* Fit Trainer Pro — Интерфейс активной тренировки и прогресс.
 * Classic script: declarations only. Shared state and startup remain in app.js.
 * Keep inline-handler compatibility until the next modularization stage. */

/* @ft-start b064 */
function runProgressInfo(session, mode = 'sets') {
    const exercises = session.workout.exercises;
    const work = exercises.filter(e => e?.kind === 'exercise');
    const completed = Math.min(work.length, session.exerciseTimes?.length || 0);
    const el = exercises[session.index];
    const count = e => e?.type === 'sets' ? Math.max(1, Math.floor(Number(e.setsCount) || 3)) : 1;
    const partial = el?.kind === 'exercise' && el.type === 'sets' ? Math.max(0, Math.min(count(el), (session.currentSet || 1) - 1)) : 0;
    const fractions = work.flatMap((e,i) => {
        const n = count(e), done = i < completed ? n : i === completed && e === el ? partial : 0;
        return mode === 'exercises' ? [done/n] : Array.from({length:n}, (_,j)=>j<done?1:0);
    });
    const total = fractions.length, progress = fractions.reduce((a,b)=>a+b,0);
    return {total, done:Math.floor(progress), fractions, percent:total ? (mode === 'exercises' ? Math.floor(progress/total*100) : Math.round(progress/total*100)) : 0};
}
function previousRunRecord(session, history) {
    const start = +new Date(session.startTime);
    let best = null, latest = -Infinity;
    for (const r of history || []) {
        if (String(r.workoutId) !== String(session.workout.id) || !!r.isDeload !== !!session.isDeload) continue;
        const t = +new Date(r.startTime), duration = Number(r.totalDuration);
        if (!Number.isFinite(t) || t >= start || t <= latest || !Number.isFinite(duration) || duration <= 0) continue;
        if (r.exerciseTimes?.some(v => Number(v) < 0) || (Array.isArray(r.exerciseNames) && Array.isArray(r.exerciseTimes) && r.exerciseTimes.length < r.exerciseNames.length)) continue;
        latest = t; best = r;
    }
    return best;
}
// Use actual exercise times from the last session; distribute its remaining
// recorded duration over rest/warmup stages, since old history has no stage log.
function forecastRunRemaining(session, previous, elapsedStage = 0) {
    const elements = session.workout.exercises;
    const stages = [];
    let ordinal = 0;
    for (let i = 0; i < elements.length; i++) {
        const el = elements[i];
        if (!el) continue;
        if (el.kind === 'exercise') {
            const n = el.type === 'sets' ? (el.setsCount || 3) : 1;
            const same = previous.exerciseNames?.[ordinal] === (el.name || '');
            const actual = same ? Number(previous.exerciseTimes?.[ordinal]) : NaN;
            const planned = el.type === 'timer' ? (el.timerDuration || 60) : el.type === 'sets' && el.setMode === 'time' ? (el.setDuration || 45) : el.type === 'time' ? (el.estimatedDuration || 60) : (el.targetReps || 10) * 3;
            const work = Number.isFinite(actual) && actual > 0 ? actual / n : planned;
            for (let set = 1; set <= n; set++) {
                stages.push({i, set, type:'work', weight:work});
                if (set < n) stages.push({i, set:set+1, type:'rest', weight:Math.max(0, el.restBetweenSets ?? 60)});
            }
            ordinal++;
        } else if (el.kind === 'rest' || el.kind === 'warmup') {
            stages.push({i, set:1, type:el.kind, weight:Math.max(0, Number(el.duration) || (el.kind === 'warmup' ? 60 : 15))});
        }
    }
    const workTotal = stages.reduce((n,x)=>n+(x.type==='work'?x.weight:0),0);
    const otherTotal = stages.reduce((n,x)=>n+(x.type!=='work'?x.weight:0),0);
    const duration = Number(previous.totalDuration);
    // If the program has changed substantially, scale the full estimate instead.
    const measured = Array.isArray(previous.restLog);
    const workScale = measured ? 1 : workTotal > duration || !otherTotal ? duration / Math.max(1,workTotal) : 1;
    const otherScale = measured ? 1 : otherTotal ? Math.max(0,duration-workTotal*workScale)/otherTotal : 0;
    const set = session.currentSet || 1;
    const currentType = session.resetCountdownPhase || (session.phase === 'rest' ? 'rest' : session.phase === 'warmup' ? 'warmup' : elements[session.index]?.kind === 'exercise' ? 'work' : elements[session.index]?.kind);
    const active = ['work','rest','warmup'].includes(session.phase);
    let remaining = 0;
    for (const stage of stages) {
        if (stage.i < session.index) continue;
        if (stage.i === session.index) {
            if (stage.set < set && elements[stage.i]?.kind === 'exercise') continue;
            if (stage.set === set && stage.type === 'rest' && currentType === 'work') continue;
        }
        let seconds = stage.weight * (stage.type === 'work' ? workScale : otherScale);
        if (measured && stage.type === 'rest') {
            const el = elements[stage.i];
            const kind = el.restType === 'water' ? 'water' : 'rest';
            const name = el.kind === 'exercise' ? (el.name || '') : '';
            const actual = previous.restLog.find(e=>e && e.index===stage.i && e.set===stage.set && e.kind===kind && e.name===name);
            if (actual && Number.isFinite(actual.seconds) && actual.seconds >= 0) seconds = actual.seconds;
        }
        if (measured && stage.type === 'warmup' && Number.isFinite(previous.warmupSeconds) && stages.filter(x=>x.type==='warmup').length===1) seconds = previous.warmupSeconds;
        if (active && stage.i === session.index && stage.type === currentType && (elements[stage.i]?.kind !== 'exercise' || stage.set === set)) {
            if (stage.type === 'rest' && !session.restBannerMode) seconds = Number(session.restDuration) || 0;
            if (stage.type === 'warmup' && session.warmupMode !== 'free') seconds = Number(session.warmupDuration) || 0;
            seconds = Math.max(0,seconds-elapsedStage);
        }
        remaining += seconds;
    }
    return Math.max(0, Math.ceil(remaining));
}
function runProgressTime(session, previous, now = Date.now(), elapsedStage = 0) {
    const elapsed = Math.max(0, Math.floor((now - +new Date(session.startTime)) / 1000)) || 0;
    if (previous == null) return 'Прошло: ' + formatTime(elapsed);
    const remaining = forecastRunRemaining(session, previous, elapsedStage);
    return remaining > 0 ? 'Осталось ≈ ' + formatTime(remaining) : 'Оценка времени исчерпана';
}
/* @ft-end b064 */

/* @ft-start b065 */
function renderRunProgress() {
    const selected = FTCore.effective(runState.workout, DB.settings, 'progressMode', !!runState.isTemp);
    const mode = selected === 'inherit' ? DB.settings.progressMode : selected;
    const info = runProgressInfo(runState, mode === 'exercises' ? 'exercises' : 'sets');
    const wrap = document.getElementById('run-progress');
    wrap.hidden = false;
    document.getElementById('run-progress-count').textContent = `Пройдено ${info.done} из ${info.total}`;
    document.getElementById('run-progress-percent').textContent = info.percent + '%';
    const track = document.getElementById('progress-fill');
    track.innerHTML = info.fractions.map(f => `<span class="run-progress-segment"><i style="width:${f*100}%"></i></span>`).join('');
}
function visibleWeightGoal(el,setNo=1){
    if(!runState||!FTCore.supportsWeightGoal(el))return null;
    const index=runState.workout.exercises.indexOf(el);
    if(index<0||!FTCore.resolved({...runState,index,phase:'work'},DB.settings,'askWeight'))return null;
    return FTCore.weightGoal(el,setNo);
}
function restNextDetails(el, setNo = 1) {
    if (el?.kind !== 'exercise') return [];
    const details = [];
    if (el.type === 'sets') details.push(`Подход ${setNo} из ${el.setsCount || 3}`);
    if (el.type === 'reps' || (el.type === 'sets' && el.setMode === 'reps') || timedReps(el)) details.push(`Цель: ${Array.isArray(el.setTargets)?FTCore.repGoal(el,setNo):el.targetReps||10}`);
    const weight=visibleWeightGoal(el,setNo);
    if(weight!=null){const index=details.findIndex(t=>t.startsWith('Цель:'));if(index>=0)details[index]+=' повт. · '+FTCore.weightGoalText(weight);else details.push('Цель: '+FTCore.weightGoalText(weight));}
    return details;
}
/* @ft-end b065 */

/* @ft-start b069 */
function _updateWorkTimerRing(el, t) {
    const elapsed = getCurrentElapsed('work');
    const dur = el.timerDuration || 60;
    const remaining = Math.max(0, dur - elapsed);
    if (runState.timerFinished) {
        if (t) t.innerText = formatTimeUpDisplay('work');
    } else {
        if (t) t.innerText = formatTime(remaining);
    }
    if (!runState.timerFinished && (runState._menuOpen || runState.workPaused)) {
        if (t) t.style.color = 'var(--warn)';
        const pct = dur > 0 ? remaining / dur : 0;
        setRingProgress('ring-work', pct, 'paused');
    } else if (runState.timerFinished) {
        setRingProgress('ring-work', 1, 'danger');
        if (t) t.style.color = 'var(--danger)';
    } else {
        const pct = dur > 0 ? remaining / dur : 0;
        const warnAt = getFinalWarnSeconds();
        const isDanger = warnAt > 0 && remaining > 0 && remaining <= warnAt;
        if (t) t.style.color = isDanger ? 'var(--danger)' : '';
        setRingProgress('ring-work', pct, isDanger ? 'danger' : 'work');
    }
    const warnAtWork = getFinalWarnSeconds();
    if (warnAtWork > 0 && remaining > 0 && remaining <= warnAtWork && !runState.timerBeepPlayed && !runState.workPaused && !runState._menuOpen && !(document.hidden)) {
        runState.timerBeepPlayed = true;
        announceFinalCount(Math.ceil(remaining));
    }
    if (remaining <= 0 && !runState.timerFinished && !runState.workPaused && !runState._menuOpen && !finishExerciseInProgress) {
        onExerciseTimerFinished();
    }
}
function _updateSetTimeRing(el, t) {
    const elapsed = getCurrentElapsed('work');
    const dur = el.setDuration || 45;
    const remaining = Math.max(0, dur - elapsed);
    if (t) t.innerText = formatTime(remaining);
    const pct = dur > 0 ? remaining / dur : 0;
    if (runState._menuOpen || runState.workPaused) {
        if (t) t.style.color = 'var(--warn)';
        setRingProgress('ring-work', pct, 'paused');
    } else {
        const warnAt = getFinalWarnSeconds();
        const isDanger = warnAt > 0 && remaining > 0 && remaining <= warnAt;
        if (t) t.style.color = isDanger ? 'var(--danger)' : '';
        setRingProgress('ring-work', pct, isDanger ? 'danger' : 'work');
    }
    const warnAtSet=getFinalWarnSeconds();
    if(warnAtSet>0&&remaining>0&&remaining<=warnAtSet&&!runState.workBeepPlayed&&!runState.workPaused&&!runState._menuOpen&&!(document.hidden)){
        runState.workBeepPlayed=true;announceFinalCount(Math.ceil(remaining));
    }
    if (remaining <= 0 && !runState.setFinishing && !runState.workPaused && !runState._menuOpen && !finishExerciseInProgress) {
        runState.setFinishing = true;
        if (isVoiceMode()&&!runState._workEndSpoken){runState._workEndSpoken=true;speakCritical('время вышло',true,null,{terminal:true});}
        if (typeof ftEnergySync === "function") ftEnergySync();
        const session = runState;
        Promise.resolve(finishExercise()).finally(() => { if (runState === session) session.setFinishing = false; });
    }
}
function _updateRestRing() {
    const rem = getRemainingTime('rest');
    const el = document.getElementById('rest-timer');
    if (el) { if (runState.restFinished) el.innerText = formatTimeUpDisplay('rest'); else el.innerText = formatTime(rem); }
    if (!runState.restFinished && (runState._menuOpen || runState.restPaused)) {
        if (el) el.style.color = 'var(--warn)';
        const dur = runState.restDuration || 1;
        setRingProgress('ring-rest', rem / dur, 'paused');
    } else if (runState.restFinished) {
        setRingProgress('ring-rest', 1, 'danger');
        if (el) el.style.color = 'var(--danger)';
    } else {
        const dur = runState.restDuration || 1;
        const warnAt = getFinalWarnSeconds();
        const isDanger = warnAt > 0 && rem > 0 && rem <= warnAt;
        if (el) el.style.color = isDanger ? 'var(--danger)' : '';
        setRingProgress('ring-rest', rem / dur, isDanger ? 'danger' : 'rest');
    }
    const warnAtRest = getFinalWarnSeconds();
    if (warnAtRest > 0 && rem > 0 && rem <= warnAtRest && !runState.restBeepPlayed && !runState.restPaused && !runState.restFinished && !runState._menuOpen && !(document.hidden)) {
        runState.restBeepPlayed = true;
        announceFinalCount(Math.ceil(rem));
    }
    if (rem === 0 && !runState.restFinished && !runState.restPaused && !runState._menuOpen) onRestFinished();
}

function syncStageArt() {
    if (!runState) return;
    const phase = runState.phase;
    const screen = document.getElementById('screen-run');
    if (!screen) return;
    const expired = (phase === 'work' && !!runState.timerFinished) || (phase === 'rest' && !!runState.restFinished && !runState.restBannerMode);
    screen.classList.toggle('stage-undo-hold', phase === 'work' && !expired && runNavigationUndo?.session === runState && !!runNavigationUndo?.holdWork);
    screen.classList.toggle('stage-expired', expired);
    screen.classList.toggle('expired-still', !!(runState[phase + 'Paused'] || runState._menuOpen || document.hidden));
    screen.classList.toggle('stage-paused', !!(runState[phase + 'Paused'] || runState._menuOpen || runState[phase + 'Finished'] || (phase === 'countdown' && runState.countdownRestored) || (phase === 'work' && runState.timerFinished) || document.hidden));
}
function updateTimersUI() {
    if (runNavigationUndo?.session === runState) return;
    document.getElementById('screen-run')?.classList.remove('stage-undo-hold');
    syncStageArt();
    syncTimerResetButton();
    if (!runState) return;
    const session = runState;
    const { phase } = session;
    const workEl = runState.workout.exercises[runState.index];
    const isWorkTimer = phase === 'work' && FTCore.workDuration(workEl)>0;
    if (getEffectiveSetting('minuteBeep') && (phase === 'work' || (phase === 'rest' && !runState.restBannerMode) || phase === 'warmup')) {
        const paused = runState[`${phase}Paused`];
        if (!paused && !runState._menuOpen && !(phase === 'warmup' && runState.warmupFinished) && !(phase === 'work' && runState.timerFinished) && !(phase === 'rest' && runState.restFinished)) {
            const interval = getEffectiveSetting('minuteBeepInterval') || 60;
            const isCountdown = (phase === 'rest' && runState.restDuration>0) || (phase === 'warmup' && runState.warmupMode === 'timer') || isWorkTimer;
            const tt = (phase === 'rest') ? (runState.restDuration>0?getRemainingTime('rest'):getCurrentElapsed('rest')) : (phase === 'warmup' ? (runState.warmupMode === 'timer' ? getRemainingTime('warmup') : getCurrentElapsed('warmup')) : (isWorkTimer ? getRemainingTime('work') : getCurrentElapsed('work')));
            if (runState.lastBeepTargetTime === undefined) runState.lastBeepTargetTime = tt;
            let trigger = false;
            if (isCountdown) { const prevBucket = Math.ceil(runState.lastBeepTargetTime / interval); const currBucket = Math.ceil(tt / interval); if (currBucket < prevBucket && tt > 0) trigger = true; }
            else { const prevBucket = Math.floor(runState.lastBeepTargetTime / interval); const currBucket = Math.floor(tt / interval); if (currBucket > prevBucket && tt > 0) trigger = true; }
            const localHidden=document.hidden && (isVoiceMode()||typeof isBeepMode==='function'&&isBeepMode());
            // Keep the last spoken bucket while hidden so only the latest time is announced on return.
            const finalWarning=isCountdown && getFinalWarnSeconds()>0 && tt<=getFinalWarnSeconds();
            if (trigger && !localHidden && !finalWarning) {
                if (isVoiceMode() && !runState.isMuted) {
                    const seconds = Math.max(0, Math.round(tt));
                    speakCritical(formatSpokenElapsed(seconds, isCountdown),true,{seconds,countdown:isCountdown},{periodic:true,previous:runState.lastBeepTargetTime});
                } else if (!runState.isMuted) playBeep(1000, 0.15);
            }
            if(!localHidden)runState.lastBeepTargetTime = tt;
        }
    }
    if (phase === 'work') {
        const el = runState.workout.exercises[runState.index];
        if (!el) return;
        const t = document.getElementById('work-timer');
        if (el.type === 'timer') {
            _updateWorkTimerRing(el, t);
            hideRingDot('dot-work', 'ring-work');
        } else if (el.type === 'sets' && el.setMode === 'time') {
            _updateSetTimeRing(el, t);
            hideRingDot('dot-work', 'ring-work');
        } else {
            const elapsed = getCurrentElapsed('work');
            if (t) t.innerText = formatTime(elapsed);
            const paused = runState.workPaused || runState._menuOpen;
            const dotCls = paused ? 'paused' : 'work';
            setRingDot('dot-work', 'ring-work', elapsed, dotCls);
            if (t) t.style.color = paused ? 'var(--warn)' : '';
        }
    } else if (phase === 'warmup' && !runState.warmupFinished) {
        const el = document.getElementById('warmup-timer');
        if (runState.warmupMode === 'free') {
            const elapsed = getCurrentElapsed('warmup');
            if (el) el.innerText = formatTime(elapsed);
            const paused = runState.warmupPaused || runState._menuOpen;
            const dotCls = paused ? 'paused' : 'warmup';
            setRingDot('dot-warmup', 'ring-warmup', elapsed, dotCls);
            if (el) el.style.color = paused ? 'var(--warn)' : '';
        } else {
            const rem = getRemainingTime('warmup');
            if (el) el.innerText = formatTime(rem);
            const dur = runState.warmupDuration || 1;
            if (runState._menuOpen) { if (el) el.style.color = 'var(--warn)'; setRingProgress('ring-warmup', rem/dur, 'paused'); }
            else { if (el) el.style.color = ''; const modernWarning = ['glass','native','fitness'].includes(DB.settings.appearanceStyle) && getFinalWarnSeconds() > 0 && rem > 0 && rem <= getFinalWarnSeconds(); setRingProgress('ring-warmup', rem / dur, runState.warmupPaused ? 'paused' : modernWarning ? 'danger' : 'warmup'); }
            const warnAtWarm = getFinalWarnSeconds();
            if (warnAtWarm > 0 && rem > 0 && rem <= warnAtWarm && !runState.warmupBeepPlayed && !runState.warmupPaused && !runState._menuOpen && !(document.hidden)) { runState.warmupBeepPlayed = true; announceFinalCount(Math.ceil(rem)); }
            if (rem === 0 && !runState.warmupFinished && !runState.warmupPaused && !runState._menuOpen) onWarmupFinished();
            hideRingDot('dot-warmup', 'ring-warmup');
        }
    } else if (phase === 'rest' && !runState.restBannerMode) {
        _updateRestRing();
    }
    if (runState !== session || runState.phase !== phase) return;
    if (nowMs() - lastRunCheckpoint >= 2000) {
        const phaseKey = phase === 'warmup' ? 'warmupPaused' : phase === 'work' ? 'workPaused' : phase === 'rest' ? 'restPaused' : null;
        const isPaused = phaseKey ? !!runState[phaseKey] : false;
        if (!isPaused) saveRunState();
    }
}

function scheduleFinishedExercise() {
    const session = runState;
    const index = session.index, set = session.currentSet, start = session.workStartTime;
    setTimeout(() => {
        if (!FTRunJournal.finishedTargetMatches(runState, session, index, set, start) || finishExerciseInProgress) return;
        Promise.resolve(finishExercise()).catch(() => showToast('⚠️ Не удалось завершить упражнение. Повторите вручную.'));
    }, 1200);
}
function onExerciseTimerFinished() {
    if (!runState || runState.phase !== 'work' || runState.timerFinished) return;
    if (getEffectiveSetting('continuousBeep')) {
        runState.timerFinished = true;
        if (typeof ftEnergySync === "function") ftEnergySync();
        stopRestAlarm();
        startExerciseAlarm();
        updateTimersUI();
        setRingProgress('ring-work', 1, 'danger');
        renderRun();
        saveRunState();
    } else {
        runState.timerFinished = true;
        if (typeof ftEnergySync === "function") ftEnergySync();
        playEndBeep();
        if (isVoiceMode()) { try { if ('speechSynthesis' in window) speechSynthesis.cancel(); if(typeof FTLocalVoice!=='undefined') FTLocalVoice.stop(); } catch(e) {} speakCritical('упражнение сделано',true,null,{terminal:true}); }
        if (navigator.vibrate && !runState.isMuted) navigator.vibrate([200, 100, 200]);
        saveRunState();
        scheduleFinishedExercise();
    }
}
function elapsedMinutesText(n) { if (n === 1) return 'минута'; return n + ' ' + pluralMinutes(n); }
function remainingMinutesText(n) { if (n === 1) return 'одна минута'; return n + ' ' + pluralMinutes(n); }

function formatRunStartWithElapsed(start, now = Date.now()) {
    const date = new Date(start);
    const minutes = Math.max(0, Math.floor((now - date.getTime()) / 60000));
    const elapsed = minutes < 60 ? `${minutes} мин` : `${Math.floor(minutes / 60)} ч ${String(minutes % 60).padStart(2, '0')} мин`;
    return `${formatClock(date)} (${elapsed})`;
}
function refreshRunStartElapsed() {
    const display = document.getElementById('start-time-display');
    const value = document.getElementById('start-time-value');
    if (!runState?.startTime || runState.phase === 'finish' || !display || !value || display.style.display === 'none' || !document.getElementById('screen-run')?.classList.contains('active')) return;
    const next = formatRunStartWithElapsed(runState.startTime);
    if (value.innerText !== next) value.innerText = next;
}
/* @ft-end b069 */

/* @ft-start b070 */
function renderRun() {
    if (typeof ftEnergySync === "function") ftEnergySync();
    if (typeof ftWatchSyncCurrent === "function") ftWatchSyncCurrent();
    syncStageArt();
    syncTimerResetButton();
    if (!runState) return;
    if(runState.phase!=='finish' && getEffectiveSetting('wakeLock')) acquireWakeLock();
    else if(wakeLockSentinel||wakeLockPending) releaseWakeLock();
    try { applyLargeRunControls(); } catch(e) {}
    const { workout, index, phase } = runState;
    const elements = workout.exercises;
    if (index >= elements.length) { showFinishScreen(); return; }
    const el = elements[index];
    const circleBadge=document.getElementById('ft-run-circuit');
    if(circleBadge){
        const m=FTCore.circuitMeta(el);
        circleBadge.hidden=!m;
        circleBadge.textContent=m?FTCore.circuitLabel(m):'';
    }
    const phaseLabel = document.getElementById('phase-label');
    const phaseHeaderEl = document.getElementById('phase-header-el');
    const currentExEl = document.getElementById('current-exercise');
    const startDisplay = document.getElementById('start-time-display');
    const startValue = document.getElementById('start-time-value');
    const setBadge = document.getElementById('set-badge');
    syncTimerMuteButton();
    const muteBtn = document.getElementById('timer-mute-btn');
    if (muteBtn) muteBtn.style.display = '';
    if (phaseHeaderEl) phaseHeaderEl.style.display = 'flex';
    if (currentExEl) currentExEl.style.display = 'flex';
    renderRunProgress();
    hideAllPhases();
    setBadge.style.display = 'none';
    currentExEl.style.color = '';
    currentExEl.classList.remove('long', 'very-long');
    phaseLabel.className = 'phase-label';
    if (getEffectiveSetting('showStartTime') && runState.startTime) { startDisplay.style.display = 'block'; startValue.innerText = formatRunStartWithElapsed(runState.startTime); }
    else startDisplay.style.display = 'none';
    phaseLabel.style.display = 'block';
    const nameLen = (el.kind === 'exercise' ? (el.name || '').length : 0);
    if (nameLen > 22) currentExEl.classList.add('very-long');
    else if (nameLen > 14) currentExEl.classList.add('long');
    if (el.kind === 'exercise' && el.type === 'sets' && (phase === 'work' || phase === 'countdown' || phase === 'ready')) {
        setBadge.style.display = 'block';
        setBadge.innerHTML = `Подход <span class="set-num">${runState.currentSet}</span> из ${el.setsCount || 3}`;
    }
    if (phase === 'ready') {
        if (el.kind === 'warmup') {
            currentExEl.innerText = 'Разминка';
            phaseLabel.innerText = 'РАЗМИНКА';
            const mode = el.mode === 'free' ? 'free' : 'timer';
            const infoText = mode === 'timer' ? `⏱ ${formatTime(el.duration || 180)}` : `🕐 Свободно`;
            document.getElementById('phase-ready').innerHTML = `<p style="text-align:center; color:var(--warn); font-size:1.15rem; font-weight:700; margin-bottom:10px;">${infoText}</p><p style="text-align:center; color:var(--muted);">Готов?</p><button class="btn accent" onclick="beginCurrentElementFlow()">▶ Начать</button><button class="btn ghost" onclick="skipWarmupElement()" style="color:var(--muted); margin-top:8px;">→ Пропустить разминку</button>`;
            document.getElementById('phase-ready').style.display = 'block';
        } else if (el.kind === 'rest') {
            const prevIdx = findPrevExerciseIndex(elements, index);
            const prevEx = prevIdx >= 0 ? elements[prevIdx] : null;
            currentExEl.innerText = prevEx ? (prevEx.name || 'Упражнение') : 'Отдых';
            const isWater = el.restType === 'water';
            phaseLabel.innerText = isWater ? 'НЕОБХОДИМО ПОПИТЬ ВОДЫ' : el.circuit?.role === 'round' ? 'ОТДЫХ МЕЖДУ КРУГАМИ' : el.circuit?.role === 'between' ? 'ОТДЫХ МЕЖДУ УПРАЖНЕНИЯМИ' : 'ОТДЫХ';
            let info = el.duration === null || el.duration === 0 ? `<p style="text-align:center; color:var(--accent); font-size:1.15rem; font-weight:700; margin-bottom:10px;">Без таймера</p>` : `<p style="text-align:center; color:var(--accent); font-size:1.15rem; font-weight:700; margin-bottom:10px;">${formatTime(el.duration)}</p>`;
            if (timedReps(el)) info += `<p style="text-align:center;color:var(--blue)">Цель: ${el.targetReps || 10} повт.</p>`;
            const canUndo = runNavigationUndo?.session === runState || (elements[index-1]?.kind !== 'rest' && runState.exerciseTimes.length > 0);
            const undoBtn = canUndo ? `<button class="btn blue" data-restore-navigation onclick="restoreReadyNavigation()" style="margin-top:8px;">↩ Восстановить</button>` : '';
            document.getElementById('phase-ready').innerHTML = `${info}<p style="text-align:center; color:var(--muted);">Готов? Нажми чтобы начать.</p><button class="btn accent" onclick="beginCurrentElementFlow()">▶ Начать</button>${undoBtn}`;
            document.getElementById('phase-ready').style.display = 'block';
        } else {
            currentExEl.innerText = el.name || 'Упражнение';
            const exNum = el.circuit?.slot ?? getExerciseNumber(elements, index);
            const totalEx = el.circuit?.slots ?? getTotalExerciseCount(elements);
            phaseLabel.innerText = `УПРАЖНЕНИЕ ${exNum} / ${totalEx}`;
            let info = '';
            if (el.type === 'reps') info = `<p style="text-align:center; color:var(--accent); font-size:1.15rem; font-weight:700; margin-bottom:10px;">🔢 ${el.targetReps || 10} ${pluralReps(el.targetReps || 10)}</p>`;
            else if (el.type === 'timer') info = `<p style="text-align:center; color:var(--accent); font-size:1.15rem; font-weight:700; margin-bottom:10px;">⏳ ${formatTime(el.timerDuration || 60)}</p>`;
            else if (el.type === 'sets') info = `<p style="text-align:center; color:var(--accent); font-size:1.15rem; font-weight:700; margin-bottom:10px;">🔁  ${FTCore.hasSetGoals(el)?'Цели:':(el.setsCount||3)+'×'} ${el.setMode === 'reps' ? (FTCore.hasSetGoals(el)?FTCore.setGoals(el).join(' / '):el.targetReps||10) + ' повт.' : (el.setDuration || 45) + ' сек'}</p>`;
            if (timedReps(el)) info += `<p style="text-align:center;color:var(--blue)">Цель: ${el.targetReps || 10} повт.</p>`;
            const planned=visibleWeightGoal(el,runState.currentSet||1);
            if(planned!=null)info+=`<p class="ft-run-weight-goal">Цель веса: ${FTCore.weightGoalText(planned)}</p>`;
            const canUndo = runNavigationUndo?.session === runState || ((runState.currentSet||1)===1 && elements[index-1]?.kind !== 'rest' && runState.exerciseTimes.length > 0);
            const undoBtn = canUndo ? `<button class="btn blue" data-restore-navigation onclick="restoreReadyNavigation()" style="margin-top:8px;">↩ Восстановить</button>` : '';
            document.getElementById('phase-ready').innerHTML = `${el.notes ? `<p style="text-align:center; color:var(--muted); font-size:0.9rem; margin-bottom:10px;">📝 ${escapeHtml(el.notes)}</p>` : ''}${info}<p style="text-align:center; color:var(--muted);">Готов? Нажми чтобы начать.</p><button class="btn accent" onclick="beginCurrentElementFlow()">▶ Начать</button><button class="btn ghost" onclick="skipExercise()" style="color:var(--muted); margin-top:8px;">→ Пропустить</button>${undoBtn}`;
            document.getElementById('phase-ready').style.display = 'block';
        }
    } else if (phase === 'countdown') {
        currentExEl.innerText = el.name || 'Упражнение';
        const exNum = el.circuit?.slot ?? getExerciseNumber(elements, index);
        const totalEx = el.circuit?.slots ?? getTotalExerciseCount(elements);
        phaseLabel.innerText = runState.resetCountdownPhase ? 'ПОВТОРНЫЙ СТАРТ' : `УПРАЖНЕНИЕ ${exNum} / ${totalEx}`;
        document.getElementById('countdown-timer').innerText = Math.max(1, runState.countdownValue || 0);
        const countRing = document.querySelector('#phase-countdown .stage-count-ring');
        if (countRing) { const total = Math.max(1, (runState.countdownTotalMs || 0) / 1000, runState.countdownValue || 0); countRing.style.strokeDasharray = `${339.29 * Math.max(0, Math.min(1, runState.countdownValue / total))} 339.29`; }
        document.getElementById('phase-countdown').style.display = 'block';
        document.getElementById('resume-countdown-btn').style.display = runState.countdownRestored ? 'block' : 'none';
    } else if (phase === 'warmup') {
        currentExEl.innerText = 'Разминка';
        const timer = document.getElementById('warmup-timer');
        const pauseBtn = document.getElementById('warmup-pause-btn');
        const finishEarlyBtn = document.getElementById('warmup-finish-early-btn');
        const skipBtn = document.getElementById('warmup-skip-btn');
        const confirmBtn = document.getElementById('warmup-confirm-btn');
        if (runState.warmupMode === 'free') {
            phaseLabel.innerText = runState.warmupPaused ? '⏸ ПАУЗА' : 'РАЗМИНКА (СВОБОДНО)';
            currentExEl.style.color = '';
            if (timer) { timer.classList.remove('done', 'overtime'); timer.classList.toggle('paused', !!runState.warmupPaused); }
            pauseBtn.style.display = 'block'; pauseBtn.innerText = runState.warmupPaused ? '▶ Продолжить' : '❚❚ Пауза';
            finishEarlyBtn.style.display = 'none'; skipBtn.style.display = 'none';
            confirmBtn.style.display = 'block'; confirmBtn.innerText = '✓ Завершить разминку';
        } else if (runState.warmupFinished) {
            phaseLabel.innerText = '✅ Разминка завершена';
            currentExEl.style.color = 'var(--accent)';
            if (timer) { timer.classList.remove('overtime', 'paused'); timer.classList.add('done'); timer.innerText = formatTime(0); }
            pauseBtn.style.display = 'none'; finishEarlyBtn.style.display = 'none'; skipBtn.style.display = 'none';
            confirmBtn.style.display = 'block'; confirmBtn.innerText = '▶ К упражнению';
            setRingProgress('ring-warmup', 1, 'danger');
            hideRingDot('dot-warmup', 'ring-warmup');
        } else {
            phaseLabel.innerText = runState.warmupPaused ? '⏸ ПАУЗА' : 'РАЗМИНКА';
            currentExEl.style.color = '';
            if (timer) { timer.classList.remove('overtime', 'done'); timer.classList.toggle('paused', !!runState.warmupPaused); }
            pauseBtn.style.display = 'block'; pauseBtn.innerText = runState.warmupPaused ? '▶ Продолжить' : '❚❚ Пауза';
            finishEarlyBtn.style.display = 'block'; skipBtn.style.display = 'block'; confirmBtn.style.display = 'none';
            if (runState.warmupPaused) setRingProgress('ring-warmup', 1, 'paused');
            hideRingDot('dot-warmup', 'ring-warmup');
        }
        document.getElementById('phase-warmup').style.display = 'block';
    } else if (phase === 'work') {
        currentExEl.innerText = el.name || 'Упражнение';
        const exNum = el.circuit?.slot ?? getExerciseNumber(elements, index);
        const totalEx = el.circuit?.slots ?? getTotalExerciseCount(elements);
        phaseLabel.innerText = `УПРАЖНЕНИЕ ${exNum} / ${totalEx}`;
        const workTimer = document.getElementById('work-timer');
        const pauseBtn = document.getElementById('work-pause-btn');
        const finishBtn = document.getElementById('work-finish-btn');
        const skipBtn = document.getElementById('work-skip-btn');
        const repsInfo = document.getElementById('work-reps-info');
        const repsTarget = document.getElementById('work-reps-target');
        const timelineEl = document.getElementById('work-set-timeline');
        let showReps = false, targetText = '', finishText = '✓ Завершить упражнение';
        if (el.type === 'reps') { showReps = true; targetText = el.targetReps || 10; }
        else if (el.type === 'sets') {
            if (el.setMode === 'reps') { showReps = true; targetText = Array.isArray(el.setTargets)?FTCore.repGoal(el,runState.currentSet):el.targetReps||10; }
            if (el.setMode === 'time') finishText = '✓ Завершить подход';
            else finishText = `✓ Подход ${runState.currentSet} сделан`;
            if (runState.currentSet === (el.setsCount || 3) && el.setMode === 'reps') finishText = '✓ Последний подход';
        } else if (el.type === 'timer') {
            finishText = '✓ Завершить упражнение';
            if (runState.timerFinished) { phaseLabel.innerText = expiredPhaseLabel(); phaseLabel.className = 'phase-label finished'; }
        }
        // **Убираем кнопку паузы, если тип таймер и время вышло**
        if (el.type === 'timer' && runState.timerFinished) {
            pauseBtn.style.display = 'none';
        } else {
            pauseBtn.style.display = 'block';
        }
        if (skipBtn) skipBtn.style.display = 'block';
        repsInfo.style.display = showReps ? 'block' : 'none';
        if (timedReps(el)) { showReps = true; targetText = el.targetReps || 10; repsInfo.style.display = 'block'; }
        if (showReps) { const nReps = parseInt(targetText, 10) || 0; repsTarget.innerText = targetText + ' ' + pluralReps(nReps); }
        const plannedWeight=visibleWeightGoal(el,runState.currentSet||1);
        if(plannedWeight!=null){
            repsInfo.style.display='block';
            repsTarget.innerText=(showReps?repsTarget.innerText+' · ':'')+FTCore.weightGoalText(plannedWeight);
        }

        finishBtn.innerText = finishText;
        if (timelineEl) {
            if (el.type === 'sets' && (el.setsCount || 1) > 1) {
                const total = el.setsCount || 3;
                let dots = '';
                for (let s = 1; s <= total; s++) { const cls = s === runState.currentSet ? 'active' : (s < runState.currentSet ? 'done' : ''); dots += `<div class="set-dot ${cls}"></div>`; }
                timelineEl.innerHTML = dots; timelineEl.style.display = 'flex';
            } else { timelineEl.style.display = 'none'; }
        }
        workTimer.classList.add('work-active');
        workTimer.classList.toggle('paused', !!runState.workPaused || !!runState._menuOpen);
        workTimer.classList.toggle('overtime', !!(el.type === 'timer' && runState.timerFinished));
        if (runState._menuOpen && !runState.timerFinished) {
            workTimer.style.color = 'var(--warn)';
        } else if (el.type === 'timer' && runState.timerFinished) {
            workTimer.style.color = 'var(--danger)';
            currentExEl.style.color = 'var(--danger)';
        } else {
            workTimer.style.color = '';
            currentExEl.style.color = '';
        }
        if (runState.workPaused) { pauseBtn.innerText = '▶ Продолжить'; if (!(el.type === 'timer' && runState.timerFinished)) phaseLabel.innerText = '⏸ ПАУЗА'; }
        else { pauseBtn.innerText = '❚❚ Пауза'; }
        document.getElementById('phase-work').style.display = 'block';
        try { updateWorkLastPerfUI(); } catch(e) {}
    } else if (phase === 'rest') { renderRestElement(el); }
    else {
        const lp = document.getElementById('work-last-perf');
        if (lp) lp.style.display = 'none';
    }
}

function expiredPhaseLabel(hasTimerArtwork = true) {
    return hasTimerArtwork && normalizeAppearanceStyle(DB.settings.appearanceStyle) !== 'original'
        ? 'ВРЕМЯ ВЫШЛО' : '⏰ ВРЕМЯ ВЫШЛО';
}

function renderRestElement(el) {
    const phaseLabel = document.getElementById('phase-label');
    const isBetween = runState.restPhase === 'between-sets';
    const isWater = el.restType === 'water';
    const isBanner = runState.restBannerMode;
    const currentExerciseEl = document.getElementById('current-exercise');
    currentExerciseEl.style.display = 'none';
    currentExerciseEl.innerText = '';
    if (runState.restFinished) { phaseLabel.innerText = expiredPhaseLabel(!isBanner); phaseLabel.className = 'phase-label finished'; }
    else if (isBetween) { phaseLabel.innerText = 'ОТДЫХ МЕЖДУ ПОДХОДАМИ'; phaseLabel.className = 'phase-label'; }
    else if (isWater) { phaseLabel.innerText = 'НЕОБХОДИМО ПОПИТЬ ВОДЫ'; phaseLabel.className = 'phase-label'; }
    else { phaseLabel.innerText = el.circuit?.role === 'round' ? 'ОТДЫХ МЕЖДУ КРУГАМИ' : el.circuit?.role === 'between' ? 'ОТДЫХ МЕЖДУ УПРАЖНЕНИЯМИ' : 'ОТДЫХ'; phaseLabel.className = 'phase-label'; }
    const middleIcon = document.getElementById('rest-middle-icon');
    const ringWrap = document.getElementById('rest-ring-wrap');
    const restPhase = document.getElementById('phase-rest');
    restPhase.classList.toggle('free-water', isBanner && isWater);
    restPhase.classList.toggle('free-rest', isBanner && !isWater);
    if (ringWrap) ringWrap.classList.toggle('water-integrated', isWater && !isBetween && !isBanner);
    const modernBanner = isBanner && normalizeAppearanceStyle(DB.settings.appearanceStyle) !== 'original';
    const freeArt = restPhase.querySelector('.free-rest-art');
    if (freeArt) freeArt.style.display = modernBanner ? 'block' : 'none';
    if (modernBanner) {
        if (ringWrap) ringWrap.style.display = 'none';
        middleIcon.style.display = 'none';
    } else if (isBanner && isWater) {
        if (ringWrap) ringWrap.style.display = 'none';
        middleIcon.style.display = 'flex';
        middleIcon.style.fontSize = '8rem'; middleIcon.style.height = 'auto'; middleIcon.style.margin = '20px 0 30px';
    } else {
        if (ringWrap) ringWrap.style.display = '';
        middleIcon.style.fontSize = ''; middleIcon.style.height = ''; middleIcon.style.margin = '10px 0 20px';
        if (isWater && !runState.restFinished) middleIcon.style.display = 'flex';
        else middleIcon.style.display = 'none';
    }
    if (!isBanner) {
        if (runState._menuOpen && !runState.restFinished) setRingProgress('ring-rest', 1, 'paused');
        else if (runState.restFinished) setRingProgress('ring-rest', 1, 'danger');
        else { const rem = getRemainingTime('rest'); const dur = runState.restDuration || 1; setRingProgress('ring-rest', rem / dur, runState.restPaused ? 'paused' : 'rest'); }
    }
    const timerEl = document.getElementById('rest-timer');
    if (isBanner) timerEl.style.display = 'none';
    else {
        timerEl.style.display = 'flex';
        if (runState._menuOpen && !runState.restFinished) { timerEl.className = 'big-timer paused'; timerEl.style.color = 'var(--warn)'; }
        else { timerEl.style.color = ''; if (runState.restFinished) { timerEl.className = 'big-timer overtime'; } else { timerEl.className = 'big-timer rest-active' + (runState.restPaused ? ' paused' : ''); } }
    }
    const nextBlock = document.getElementById('next-exercise-block');
    if (runState.restFinished) nextBlock.style.display = 'none';
    else {
        nextBlock.style.display = 'block';
        nextBlock.classList.remove('water');
        const nameEl = document.getElementById('next-exercise-name');
        const labelEl = document.getElementById('next-exercise-label');
        const detailsEl = document.getElementById('next-exercise-details');
        detailsEl.textContent = '';
        nameEl.classList.remove('water', 'finish');
        if (isBetween) { labelEl.innerText = 'Следующий подход'; nameEl.innerText = `Подход ${runState.currentSet} из ${el.setsCount || 3}`; detailsEl.textContent = restNextDetails(el, runState.currentSet).filter(t => t.startsWith('Цель')).join(' · '); }
        else {
            const next = findNextElement(runState.workout.exercises, runState.index);
            if (!next) { labelEl.innerText = 'Далее'; nameEl.innerText = isWater ? 'Это последнее действие' : 'Это последнее упражнение'; }
            else {
                const nx = next.el;
                labelEl.innerText = 'Далее';
                if (nx.kind === 'exercise') {
                    const num = nx.circuit?.slot ?? getExerciseNumber(runState.workout.exercises, next.idx);
                    if (nx.circuit?.role === 'work' && nx.circuit.round !== el.circuit?.round) labelEl.innerText = FTCore.circuitLabel(nx.circuit) + ' · далее';
                    const info = nx.type === 'timer' ? ` (${formatTime(nx.timerDuration || 60)})` : '';
                    detailsEl.textContent = restNextDetails(nx).join(' · ');
                    nameEl.innerText = (getEffectiveSetting('announceNumbers') ? `${num}. ` : '') + (nx.name || 'Упражнение') + info;
                } else if (nx.kind === 'warmup') { nameEl.innerText = '🔥 Разминка'; }
                else { const isW = nx.restType === 'water'; nameEl.innerText = isW ? '💧 Необходимо попить воды' : '🌊 Отдых'; if (isW) nameEl.classList.add('water'); }
            }
        }
    }
    renderSmartRest();
    const noteBlock = document.getElementById('rest-note-block');
    const toggle = document.getElementById('rest-note-toggle');
    const ta = document.getElementById('rest-note-textarea');
    const noteIdx = isBetween ? runState.index : findPrevExerciseIndex(runState.workout.exercises, runState.index);
    const showNote = !runState.restFinished && noteIdx >= 0;
    toggle.style.display = showNote ? '' : 'none';
    nextBlock.classList.toggle('has-note-control', showNote);
    if (ta.dataset.noteIndex !== String(noteIdx)) { ta.style.display = 'none'; ta.dataset.noteIndex = String(noteIdx); }
    noteBlock.style.display = showNote && ta.style.display === 'block' ? 'block' : 'none';
    if (ta.style.display !== 'block') { toggle.innerText = '📝\nЗаметка'; toggle.setAttribute('aria-label', runState.exerciseNotes[noteIdx] ? 'Редактировать заметку' : 'Добавить заметку'); }
    const pauseBtn = document.getElementById('rest-pause-btn');
    const confirmBtn = document.getElementById('rest-confirm-btn');
    const skipBtn = document.getElementById('rest-skip-btn');
    const undoBtn = document.getElementById('rest-undo-btn');
    const adjustDiv = document.getElementById('rest-adjust');
    const bannerBtn = document.getElementById('rest-banner-btn');
    if (undoBtn) undoBtn.innerText = isBetween ? '↩ Предыдущий подход' : '↩ Предыдущее упражнение';
    if (isBanner) {
        pauseBtn.style.display = 'none'; skipBtn.style.display = 'none';
        undoBtn.style.display = (isBetween || findPrevExerciseIndex(runState.workout.exercises, runState.index) >= 0) ? 'block' : 'none';
        confirmBtn.style.display = 'none'; bannerBtn.style.display = 'block'; adjustDiv.style.display = 'none';
    } else if (runState.restFinished) {
        pauseBtn.style.display = 'none'; skipBtn.style.display = 'none';
        undoBtn.style.display = (isBetween || findPrevExerciseIndex(runState.workout.exercises, runState.index) >= 0) ? 'block' : 'none';
        confirmBtn.style.display = 'block'; bannerBtn.style.display = 'none'; adjustDiv.style.display = 'none';
    } else {
        pauseBtn.style.display = 'block';
        pauseBtn.innerText = runState.restPaused ? '▶ Продолжить' : '❚❚ Пауза';
        undoBtn.style.display = (isBetween || findPrevExerciseIndex(runState.workout.exercises, runState.index) >= 0) ? 'block' : 'none';
        skipBtn.style.display = 'block'; confirmBtn.style.display = 'none'; bannerBtn.style.display = 'none'; adjustDiv.style.display = 'flex';
    }
    document.getElementById('phase-rest').style.display = 'block';
}

function hideAllPhases() {
    ['phase-ready','phase-countdown','phase-work','phase-rest','phase-warmup','phase-finish'].forEach(id => { const el = document.getElementById(id); if (el) el.style.display = 'none'; });
}
/* @ft-end b070 */
