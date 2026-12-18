/* Fit Trainer Pro — Итоги, история, рекорды, экспорт и сравнение.
 * Classic script: declarations only. Shared state and startup remain in app.js.
 * Keep inline-handler compatibility until the next modularization stage. */

/* @ft-start b073 */
function validWorkoutFeeling(v) { return Number.isInteger(v) && v >= 0 && v < 5; }
function workoutFeelingBadge(r) { return validWorkoutFeeling(r.feeling) ? ` <span class="workout-feeling-badge" aria-label="${WORKOUT_FEELINGS[r.feeling]}">${WORKOUT_FEELING_EMOJI[r.feeling]}</span>` : ''; }
function workoutFeelingPanel(r) {
    const v=r.feeling;
    return `<div class="workout-feeling-panel" data-feeling-id="${Number(r.id)}"><div class="workout-feeling-title">Как прошла тренировка?</div><div class="workout-feeling-options" role="group" aria-label="Самочувствие">${WORKOUT_FEELING_EMOJI.map((e,i)=>`<button type="button" class="workout-feeling-option" aria-label="${WORKOUT_FEELINGS[i]}" aria-pressed="${v===i}" onclick="setWorkoutFeeling(${Number(r.id)},${v===i?'null':i})">${e}</button>`).join('')}</div><div class="workout-feeling-caption">${validWorkoutFeeling(v)?WORKOUT_FEELINGS[v]:'Оценка необязательна'}</div></div>`;
}
/* @ft-end b073 */

/* @ft-start b074 */
async function setWorkoutFeeling(id,value) {
    if(value!==null && !validWorkoutFeeling(value) || feelingSaving.has(id)) return;
    const r=DB.history.find(x=>x.id===id); if(!r)return;
    const old=r.feeling; feelingSaving.add(id);
    if(value===null) delete r.feeling; else r.feeling=value;
    try {
        if(!await saveDB('history')) { if(old===undefined)delete r.feeling;else r.feeling=old; return; }
        document.querySelectorAll(`.workout-feeling-panel[data-feeling-id="${id}"]`).forEach(el=>{el.outerHTML=workoutFeelingPanel(r);});
        renderHistoryList();
        if(document.getElementById('screen-activity')?.classList.contains('active'))renderActivity();
    } finally { feelingSaving.delete(id); }
}
function workoutFeelingActivity(rows) {
    const rated=rows.filter(r=>validWorkoutFeeling(r.feeling)).sort((a,b)=>new Date(b.startTime)-new Date(a.startTime));
    if(!rated.length)return '<p class="activity-empty">Пока нет оценок тренировок.</p>';
    return `<div class="workout-feeling-options">${WORKOUT_FEELING_EMOJI.map((e,i)=>`<div class="workout-feeling-count" aria-label="${WORKOUT_FEELINGS[i]}">${e}<span class="feeling-meter"><i style="height:${rated.filter(r=>r.feeling===i).length/rated.length*100}%"></i></span><small>${rated.filter(r=>r.feeling===i).length}</small></div>`).join('')}</div><div class="act-muted">Оценено: ${rated.length} из ${rows.length}</div><details class="feeling-date-list"><summary>Оценки по датам (${rated.length})</summary>${rated.map(r=>`<div class="stat-row"><span>${escapeHtml(r.workoutName||'Тренировка')} · ${formatShortDate(new Date(r.startTime))}</span><b>${WORKOUT_FEELING_EMOJI[r.feeling]}</b></div>`).join('')}</details>`;
}

async function showFinishScreen() {
    if(typeof FTLocalVoice!=='undefined') FTLocalVoice.stop(true);
    if (!runState || runState.phase === 'finish') return;
    if (runNavigationUndo?.session === runState) {
        runNavigationUndo.finish = true; stopTickInterval(); hideAllPhases();
        const ready = document.getElementById('phase-ready');
        ready.textContent = 'Завершение тренировки…'; ready.style.display = 'block'; return;
    }
    const finishingSession = runState;
    recordRestStage(runState, nowMs());
    saveRunState();
    runState._finishSaving = true;
    runState.phase = 'finish';
    if (typeof ftEnergySync === 'function') ftEnergySync();
    if (typeof FTWatch !== 'undefined') FTWatch.finish(runState);
    document.getElementById('run-progress').hidden = true;
    stopTickInterval();
    if (runState && runState.countdownInterval) clearInterval(runState.countdownInterval);
    stopRestAlarm(); stopExerciseAlarm();
    if (runState) stopTimer('warmup');
    disableExitProtection();

    const muteBtnEl = document.getElementById('timer-mute-btn');
    if (muteBtnEl) muteBtnEl.style.display = 'none';
    document.getElementById('timer-reset-btn').hidden = true;

       const runMenuBtn = document.querySelector('#screen-run .top-bar .back-btn[onclick="openRunMenu()"]');
    if (runMenuBtn) {
        runMenuBtn.style.display = '';
        runMenuBtn.style.visibility = 'visible';
        runMenuBtn.style.pointerEvents = 'auto';
        runMenuBtn.innerText = '⋮';
        runMenuBtn.setAttribute('aria-label', 'Действия'); 
    }
    const runTitle = document.getElementById('run-title');
    if (runTitle) {
        runTitle.style.flex = '1';
        runTitle.style.textAlign = 'center';
        runTitle.style.margin = '0';
        runTitle.style.padding = '0 4px';
    }

    const endTime = new Date();
    const totalDuration = Math.max(0, Math.floor((endTime - runState.startTime) / 1000));

    document.getElementById('phase-label').style.display = 'none';
    const phaseHeaderEl = document.getElementById('phase-header-el');
    if (phaseHeaderEl) phaseHeaderEl.style.display = 'none';
    const currentExEl = document.getElementById('current-exercise');
    currentExEl.innerText = '';
    currentExEl.style.display = 'none';
    document.getElementById('start-time-display').style.display = 'none';
    const cb=document.getElementById('ft-run-circuit');if(cb){cb.hidden=true;cb.textContent='';}
    const sb = document.getElementById('set-badge');
    if (sb) sb.style.display = 'none';

    hideAllPhases();
    playBeep(1000, 0.8);
    if (navigator.vibrate && !(runState && runState.isMuted)) navigator.vibrate([300, 100, 300, 100, 300]);
    speak('Тренировка завершена. Отличная работа!');
    if (!['glass', 'native', 'fitness'].includes(DB.settings.appearanceStyle)) fireConfetti();

    const exerciseOriginalIndices = [];
    const exerciseTypes = [];
    runState.workout.exercises.forEach((el, i) => {
        if (el.kind === 'exercise') {
            exerciseOriginalIndices.push(i);
            exerciseTypes.push((['time','timer'].includes(el.type) && !timedReps(el)) ? 'time' : (el.type === 'sets' && el.setMode === 'time' ? 'time' : 'reps'));
        }
    });

    const sessionVol = calcSessionVolume(runState.setResults, runState.setWeights);
    const circuitIds=[...new Set(runState.workout.exercises.filter(e=>e.circuit).map(e=>e.circuit.id))];
    const record = {
        id: Date.now(), workoutId: runState.workout.id, workoutName: runState.workout.name,
        comparisonKey: ftComparisonRunRef(runState).comparisonKey,
        startTime: runState.startTime.toISOString(), endTime: endTime.toISOString(),
        totalDuration, workTime: runState.totalWorkTime,
        warmupSeconds: runState.warmupSeconds || 0,
        exercisesCount: getTotalExerciseCount(runState.workout.exercises),
        exerciseTimes: [...runState.exerciseTimes],
        restLog: structuredRestLog(runState.restLog), restLogPartial: !!runState.restLogPartial,
        exerciseNames: runState.workout.exercises.filter(e => e.kind === 'exercise').map(e => e.name || ''),
        ...(circuitIds.length?{exerciseCircuits:runState.workout.exercises.filter(e=>e.kind==='exercise').map(e=>e.circuit?{round:e.circuit.round,rounds:e.circuit.rounds,slot:e.circuit.slot,slots:e.circuit.slots,block:circuitIds.indexOf(e.circuit.id)+1}:null)}:{}),
        exerciseOriginalIndices,
        exerciseIds: runState.workout.exercises.filter(e => e.kind === "exercise").map(e => e.exerciseId || null),
        exerciseTypes,
        exerciseModes: runState.workout.exercises.filter(e=>e.kind==='exercise').map(smartExerciseMode),
        exerciseMeasured: exerciseOriginalIndices.map(i=>runState.smartMeasured?.[i]===true),
        exerciseSetTargets: exerciseOriginalIndices.map(i=>{const e=runState.workout.exercises[i],recorded=runState.setGoalResults?.[i];return recorded?.length?recorded.slice():Array.isArray(e.setTargets)&&e.type==='sets'&&e.setMode!=='time'?FTCore.setGoals(e):null;}),
        exerciseTargets: runState.workout.exercises.filter(e => e.kind === 'exercise').map(e => e.targetReps || null),
        exerciseNotes: JSON.parse(JSON.stringify(runState.exerciseNotes || {})),
        workoutNote: runState.workoutNoteDraft || '',
        setResults: JSON.parse(JSON.stringify(runState.setResults || {})),
        setWeights: JSON.parse(JSON.stringify(runState.setWeights || {})),
        totalVolume: sessionVol > 0 ? sessionVol : 0,
        isDeload: !!runState.isDeload
    };
    const existingRecord = DB.history.find(r => String(r.workoutId) === String(record.workoutId) && r.startTime === record.startTime);
    if (existingRecord) record.id = existingRecord.id;
    else DB.history.push(record);
    runState.finishRecordId = record.id;
    try {
        FTWatch.event('summary',record.id,record.workoutName+' · '+formatTime(record.totalDuration)+' · упражнений: '+record.exercisesCount+(record.totalVolume>0?' · объём '+record.totalVolume+' кг':''),runState);
        ftSyncPushReminders();
    } catch(e) {}
    try {
        _lastFinishedWorkoutSnapshot = JSON.parse(JSON.stringify(runState.workout));
    } catch(e) { _lastFinishedWorkoutSnapshot = null; }
    invalidateActivityCache();
    let finishPersisted=false;
    try {
        if (historyStoreReady) await FTHistoryStore.write('history', DB.history);
        else if (historyStoreFailed || !Storage.set('ft_history', DB.history)) throw Error('Storage unavailable');
        finishPersisted=true;
        if (runState === finishingSession) clearSavedRunState();
    } catch(e) { showToast('⚠️ Результат не записан на диск. Повторите сохранение или экспортируйте резервную копию.', 10000); }
    finally { finishingSession._finishSaving = false; }
    if (runState !== finishingSession) return;
    ftSyncPushReminders();

    const noteItems = [];
    runState.workout.exercises.forEach((el, i) => {
        if (el.kind === 'exercise' && runState.exerciseNotes[i]) {
            noteItems.push(`<div style="padding:8px 0; border-bottom:1px solid var(--border-soft);"><div style="font-size:0.9rem; color:var(--muted);">${escapeHtml(el.name)}</div><div style="color:var(--text); font-size:0.9rem; margin-top:2px;">${escapeHtml(runState.exerciseNotes[i])}</div></div>`);
        }
    });

    let exListHtml = '';
    const takeRest = restListRows(runState.restLog, true);
    if ((runState.warmupSeconds || 0) > 0) {
        exListHtml += `<div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--border-soft);"><span style="color:var(--warn); font-size:1rem; font-weight:600;">🔥 Разминка</span><span style="color:var(--warn); font-weight:700;">${formatTime(runState.warmupSeconds)}</span></div>`;
    }
    let exCounter = 0;
    runState.workout.exercises.forEach((el, i) => {
        if (el.kind !== 'exercise') return;
        exListHtml += takeRest.before(i);
        exCounter++;
        const t = runState.exerciseTimes[exCounter - 1];
        const sets = runState.setResults[i];
        const weights = (runState.setWeights && runState.setWeights[i]) || [];
        const isSkipped = t !== undefined && t !== null && t < 0;
        const hasSets = Array.isArray(sets) && sets.length;
        const hasWeight = Array.isArray(weights) && weights.length && weights.some(w => w > 0);
        const timeStr = isSkipped ? '⏭' : formatTime(t || 0);
        const timeColor = isSkipped ? 'var(--muted)' : 'var(--accent)';
        exListHtml += resultExerciseRows(takeRest,i,exCounter,el.circuit?FTCore.circuitWorkoutName(el,runState.workout.exercises):el.name,timeStr,timeColor,sets,weights);
    });
    exListHtml += takeRest.before(Infinity);

    // Личные рекорды (сравниваем с историей без только что добавленной записи)
    let prHtml = '';
    if (getEffectiveSetting('trackPRs')) {
        const prItems = [];
        const curId = record.id;
        const savedHist = DB.history;
        DB.history = DB.history.filter(h => h.id !== curId);
        try {
            runState.workout.exercises.forEach((el, i) => {
                if (!el || el.kind !== 'exercise') return;
                const sets = runState.setResults[i];
                if ((!Array.isArray(sets) && !Number.isFinite(sets)) || (el.type === "time" && !timedReps(el)) || (el.type === "sets" && el.setMode === "time")) return;
                const weights = (runState.setWeights && runState.setWeights[i]) || [];
                const news = detectNewPRs(el.name, sets, weights, DB.history, false, {exerciseId:el.exerciseId, workoutId:runState.workout.id, aliases:el.previousNames});
                news.forEach(n => prItems.push({ name: el.name || 'Упражнение', label: n.label, value: n.value, detail: n.detail || '' }));
            });
        } finally {
            DB.history = savedHist;
        }
        if (prItems.length) {
            try { FTWatch.event('pr',record.id,prItems.map(p=>p.name+': '+p.label+' '+p.value).join(' · '),runState); } catch(e) {}
            prHtml = `<div class="card" style="margin-top:12px; border:1px solid var(--warn); background:linear-gradient(135deg,var(--warn-soft),var(--card));">
                <div style="font-weight:800; font-size:1.05rem; margin-bottom:10px; text-align:center;">🏆 Новые рекорды</div>
                ${prItems.map(p => `<div style="display:flex; justify-content:space-between; gap:8px; padding:8px 0; border-bottom:1px solid var(--border-soft);">
                    <div style="min-width:0;"><div style="font-weight:700; font-size:0.9rem;">${escapeHtml(p.name)}</div>
                    <div style="color:var(--muted); font-size:0.78rem;">${escapeHtml(p.label)}${p.detail ? ' · ' + escapeHtml(p.detail) : ''}</div></div>
                    <div style="color:var(--warn); font-weight:800; white-space:nowrap;">${escapeHtml(p.value)}</div>
                </div>`).join('')}
            </div>`;
        }
    }

    let volumeHtml = '';
    if (getEffectiveSetting('showVolumeStats') !== false) {
        const vol = sessionVol > 0 ? sessionVol : calcSessionVolume(runState.setResults, runState.setWeights);
        if (vol > 0) {
            volumeHtml = `<div class="card" style="margin-top:12px; text-align:center;"><div style="color:var(--muted); font-size:0.75rem; text-transform:uppercase; letter-spacing:1px; margin-bottom:6px;">📦 Сегодня подняли</div><div style="font-size:1.5rem; font-weight:800; color:var(--primary);">${formatWeightVal(vol)}</div><div style="color:var(--muted); font-size:0.78rem; margin-top:4px;">тоннаж · повторы × вес</div></div>`;
        }
    }
    document.getElementById('phase-finish').innerHTML = `
        <div class="finish-card" style="margin-top:0;">
            <div class="stage-finish-art" aria-hidden="true"><svg viewBox="0 0 140 140"><circle class="finish-glow" cx="70" cy="70" r="49" fill="currentColor" opacity=".08"/><circle class="finish-track" cx="70" cy="70" r="46" fill="none" stroke="currentColor" opacity=".15"/><circle class="finish-ring" cx="70" cy="70" r="46" pathLength="100" fill="none" stroke="currentColor" stroke-linecap="round"/><path class="finish-check" pathLength="100" d="M47 71 L63 87 L94 54" fill="none" stroke="currentColor" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>${Array.from({length:12},(_,i)=>`<g transform="rotate(${i*30} 70 70)"><circle class="finish-particle" cx="70" cy="12" r="${i%3===0?2.5:1.5}" fill="currentColor"/></g>`).join('')}</svg></div><div class="finish-title"><span class="legacy-finish-title">🎉 Готово!</span><span class="modern-finish-title">Тренировка завершена!</span></div>
            <div class="stats-grid">
                <div class="stat-row"><div class="stat-label">🕐 Начало</div><div class="stat-value">${formatClock(runState.startTime)}</div></div>
                <div class="stat-row"><div class="stat-label">🏁 Конец</div><div class="stat-value">${formatClock(endTime)}</div></div>
                <div class="stat-row"><div class="stat-label">⏱ Длительность</div><div class="stat-value">${formatTime(totalDuration)}</div></div>
                <div class="stat-row"><div class="stat-label">💪 Работа</div><div class="stat-value highlight">${formatTime(runState.totalWorkTime)}</div></div>
                ${Array.isArray(record.restLog) && !record.restLogPartial ? `<div class="stat-row"><div class="stat-label result-rest-label">🌊 Отдых</div><div class="stat-value" style="color:var(--blue)">${formatTime(restSummary(record.restLog).total)}</div></div>` : ''}
                ${(runState.warmupSeconds || 0) > 0 ? `<div class="stat-row"><div class="stat-label result-warm-label">🔥 Разминка</div><div class="stat-value" style="color:var(--warn)">${formatTime(runState.warmupSeconds)}</div></div>` : ''}
            </div>
            <details class="finish-ex-stats">
                <summary>📈 Статистика по упражнениям</summary>
                <div class="finish-ex-stats-body">${exListHtml || '<div style="color:var(--muted);font-size:1rem;padding:6px 0;">Нет данных</div>'}</div>
            </details>
        </div>
        ${finishPersisted?'':'<div class="card" id="ft-finish-save-warning" role="alert"><p>Результат ещё не сохранён. Не закрывайте приложение до успешной записи.</p><button class="btn accent" onclick="retryFinishedWorkout('+Number(record.id)+',this)">Повторить сохранение</button><button class="btn ghost" onclick="exportData()">Сделать бэкап</button></div>'}
        ${workoutFeelingPanel(existingRecord || record)}
        ${volumeHtml}
        ${prHtml}
        ${ftComparisonEnabled('finish')?ftComparisonFinish(record):''}
        ${noteItems.length ? `<details class="finish-section-details" open><summary>📝 Заметки по упражнениям</summary><div class="finish-section-body">${noteItems.join('')}</div></details>` : ''}
        <div class="finish-actions">
            <button type="button" class="btn" onclick="repeatLastWorkout(${runState.workout.id})">🔁 Повторить</button>
            <button type="button" class="btn accent" onclick="shareResult(${record.id})">📤 Поделиться</button>
            <button type="button" id="finish-note-toggle" class="btn ghost" onclick="toggleFinishNote()" aria-expanded="false" aria-controls="finish-note-block">📝 Заметка</button>
            <button type="button" class="btn ghost" onclick="saveCurrentRunAsTemplate()">💾 Сохранить шаблон</button>
        </div>
        <div id="finish-note-card" class="finish-note-wrap" style="margin-top:0;">
            <div id="finish-note-block" style="display:none; margin-top:10px;">
                <textarea id="finish-note" class="input" placeholder="Как самочувствие?" style="min-height:70px;">${escapeHtml(runState.workoutNoteDraft || '')}</textarea>
                <button type="button" class="btn small accent" style="margin-top:8px; width:100%;" onclick="saveWorkoutNote(${record.id})">💾 Сохранить</button>
            </div>
        </div>
        <div class="finish-nav">
            <button type="button" class="btn ghost" onclick="goAfterRunEnd()" id="finish-back-btn">← Назад</button>
            <button type="button" class="btn ghost" onclick="showScreen('screen-home')">🏠 На главную</button>
        </div>
    `;
    document.getElementById('phase-finish').style.display = 'block';
    releaseWakeLock();
    try { applyLargeRunControls(); } catch(e) {}
}
async function retryFinishedWorkout(id,btn){
    const session=runState;if(!session||session.phase!=='finish'||session.finishRecordId!==id||session._finishSaving)return;
    session._finishSaving=true;btn.disabled=true;
    try{if(await saveDB('history')){if(runState===session)clearSavedRunState();document.getElementById('ft-finish-save-warning')?.remove();showToast('Результат сохранён');}else btn.disabled=false;}
    finally{session._finishSaving=false;}
}
function toggleFinishNote() {
    const block = document.getElementById('finish-note-block');
    const toggle = document.getElementById('finish-note-toggle');
    if (!block || !toggle) return;
    const opening = block.style.display === 'none';
    block.style.display = opening ? 'block' : 'none';
    toggle.setAttribute('aria-expanded', String(opening));
}
async function saveWorkoutNote(recordId) {
    const ta = document.getElementById('finish-note');
    const r = DB.history.find(x => x.id === recordId);
    if (!ta || !r || ta._ftSaving) return;
    const value = ta.value, old = r.workoutNote;
    const btn = document.querySelector('#finish-note-block button');
    ta._ftSaving = true;
    if (btn) btn.disabled = true;
    r.workoutNote = value;
    try {
        if (!await saveDB('history')) {
            if (r.workoutNote === value) { if (old === undefined) delete r.workoutNote; else r.workoutNote = old; }
            return;
        }
        showToast('📝 Заметка сохранена');
        // Keep a newly typed draft open if it changed while saving.
        if (document.getElementById('finish-note') !== ta || ta.value !== value) return;
        const block = document.getElementById('finish-note-block');
        const toggle = document.getElementById('finish-note-toggle');
        if (block) block.style.display = 'none';
        if (toggle) { toggle.setAttribute('aria-expanded', 'false'); toggle.innerText = '📝 Заметка ✓'; }
    } finally { ta._ftSaving = false; if (btn) btn.disabled = false; }
}
/* @ft-end b074 */

/* @ft-start b075 */
function repeatLastWorkout(workoutId) {
    // Prefer live workout from DB
    if (workoutId) {
        const w = DB.workouts.find(x => x.id === workoutId);
        if (w) {
            const origin = captureRunOrigin();
            runState = null;
            startWorkout(workoutId, false, origin);
            return;
        }
    }
    // Fallback to snapshot (for temp / quick-start / deleted)
    if (_lastFinishedWorkoutSnapshot) {
        const w = JSON.parse(JSON.stringify(_lastFinishedWorkoutSnapshot));
        w.id = Date.now();
        startTempWorkout(w);
        showToast('Повтор из снимка');
        return;
    }
    showToast('⚠️ Нет данных для повтора');
}

function renderHistory() { renderHistoryList(); renderHistoryStats(); renderHistoryRecords(); renderHistoryPrograms(); }
function switchHistoryTab(tab, el) {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    el.classList.add('active');
    ['list','stats','records','programs'].forEach(t => { document.getElementById('history-tab-' + t).style.display = (t === tab) ? 'block' : 'none'; });
    if (tab === 'programs') renderHistoryPrograms();
}
function getFilteredHistory() {
    const searchEl = document.getElementById('history-search');
    const periodEl = document.getElementById('history-period');
    const q = searchEl ? searchEl.value.toLowerCase().trim() : '';
    const period = periodEl ? periodEl.value : 'all';
    let items = [...DB.history];
    if (period !== 'all') {
        const days = parseInt(period) || 0;
        if (days > 0) { const cutoff = Date.now() - days * 24 * 60 * 60 * 1000; items = items.filter(r => { try { return new Date(r.startTime).getTime() >= cutoff; } catch(e) { return false; } }); }
    }
    if (q) {
        items = items.filter(r => {
            const nameMatch = (r.workoutName || '').toLowerCase().includes(q);
            const noteMatch = (r.workoutNote || '').toLowerCase().includes(q);
            const exMatch = Array.isArray(r.exerciseNames) && r.exerciseNames.some(n => (n || '').toLowerCase().includes(q));
            return nameMatch || noteMatch || exMatch;
        });
    }
    return items;
}
function getHistoryBulkToggleLabel() {
    const items = getFilteredHistory();
    const keys = [...new Set(items.map(r => historyGroupForRecord(r).key))];
    const anyExpanded = keys.some(key => !historyGroupCollapsed[key]);
    return anyExpanded ? 'Свернуть все группы' : 'Развернуть все группы';
}
function toggleAllHistoryGroups() {
    const items = getFilteredHistory();
    const keys = [...new Set(items.map(r => historyGroupForRecord(r).key))];
    if (!keys.length) { showToast('Нет групп для сворачивания'); return; }
    const collapse = keys.some(key => !historyGroupCollapsed[key]);
    keys.forEach(key => { historyGroupCollapsed[key] = collapse; });
    DB.settings.historyGroupCollapsed = historyGroupCollapsed;
    saveDB('settings');
    renderHistoryList();
    showToast(collapse ? 'Все группы свёрнуты' : 'Все группы развёрнуты');
}
function isHistoryProgramsTabActive() {
    const el = document.getElementById('history-tab-programs');
    return !!el && el.style.display !== 'none';
}
function getHistoryProgramDaysToggleLabel() {
    const days = DB.settings.historyProgramDayCollapsed || {};
    const visibleKeys = window.__historyProgramDayKeys || [];
    const anyExpanded = visibleKeys.some(key => !days[key]);
    return anyExpanded ? 'Свернуть все дни' : 'Развернуть все дни';
}
function getHistoryProgramsToggleLabel() {
    const states = DB.settings.historyProgramCollapsed || {};
    const keys = window.__historyProgramKeys || [];
    const anyExpanded = keys.some(key => !states[key]);
    return anyExpanded ? 'Свернуть все программы' : 'Развернуть все программы';
}
function toggleHistoryProgramGroup(key) {
    if (!DB.settings.historyProgramCollapsed || typeof DB.settings.historyProgramCollapsed !== 'object') DB.settings.historyProgramCollapsed = {};
    DB.settings.historyProgramCollapsed[key] = !DB.settings.historyProgramCollapsed[key];
    saveDB('settings');
    renderHistoryPrograms();
}
function toggleAllHistoryPrograms() {
    const keys = window.__historyProgramKeys || [];
    if (!keys.length) { showToast('Нет программ для сворачивания'); return; }
    if (!DB.settings.historyProgramCollapsed || typeof DB.settings.historyProgramCollapsed !== 'object') DB.settings.historyProgramCollapsed = {};
    const collapse = keys.some(key => !DB.settings.historyProgramCollapsed[key]);
    keys.forEach(key => { DB.settings.historyProgramCollapsed[key] = collapse; });
    saveDB('settings');
    renderHistoryPrograms();
    showToast(collapse ? 'Все программы свёрнуты' : 'Все программы развёрнуты');
}
function toggleHistoryProgramDay(key) {
    if (!DB.settings.historyProgramDayCollapsed || typeof DB.settings.historyProgramDayCollapsed !== 'object') DB.settings.historyProgramDayCollapsed = {};
    DB.settings.historyProgramDayCollapsed[key] = !DB.settings.historyProgramDayCollapsed[key];
    saveDB('settings');
    renderHistoryPrograms();
}
function toggleAllHistoryProgramDays() {
    const keys = window.__historyProgramDayKeys || [];
    if (!keys.length) { showToast('Нет дней для сворачивания'); return; }
    if (!DB.settings.historyProgramDayCollapsed || typeof DB.settings.historyProgramDayCollapsed !== 'object') DB.settings.historyProgramDayCollapsed = {};
    const collapse = keys.some(key => !DB.settings.historyProgramDayCollapsed[key]);
    keys.forEach(key => { DB.settings.historyProgramDayCollapsed[key] = collapse; });
    saveDB('settings');
    renderHistoryPrograms();
    showToast(collapse ? 'Все дни свёрнуты' : 'Все дни развёрнуты');
}
function openHistoryActions() {
    const programsTab = isHistoryProgramsTabActive();
    const collapseAction = programsTab
        ? `<button class="btn ghost" onclick="closeTopSheet(); toggleAllHistoryPrograms();">${getHistoryProgramsToggleLabel()}</button><button class="btn ghost" onclick="closeTopSheet(); toggleAllHistoryProgramDays();">${getHistoryProgramDaysToggleLabel()}</button>`
        : `<button class="btn ghost" onclick="closeTopSheet(); toggleAllHistoryGroups();">${getHistoryBulkToggleLabel()}</button>`;
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay action-menu-overlay';
    ov.innerHTML = `<div class="notif-side-sheet"><div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div><h2 class="sheet-title">Действия</h2><button class="btn ghost" onclick="closeTopSheet(); ${historySelectionMode ? 'exitHistoryBulkMode()' : 'enterHistoryBulkMode()'};">${historySelectionMode ? 'Отменить выбор' : 'Выбрать'}</button>${collapseAction}<button class="btn ghost" onclick="closeTopSheet(); renderHistory(); showToast('Обновлено');">Обновить</button><button class="btn ghost" onclick="openGlobalSettingsFrom('screen-history')">⚙️ Общие настройки</button>${DB.history.length > 0 ? `<button class="btn danger" onclick="clearHistory();">Удалить всю историю (${DB.history.length})</button>` : ''}<button class="btn sheet-btn-cancel" onclick="closeTopSheetCancel()">Отмена</button></div>`;
    decorateActionMenu(ov, 'История');
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
}
function enterHistoryBulkMode() { historySelectionMode = true; historySelectedIds = new Set(); renderHistoryList(); }
function exitHistoryBulkMode() { historySelectionMode = false; historySelectedIds = new Set(); const bar = document.getElementById('bulk-action-bar'); if (bar) bar.remove(); renderHistoryList(); }
function toggleHistorySelection(id) { if (historySelectedIds.has(id)) historySelectedIds.delete(id); else historySelectedIds.add(id); renderHistoryList(); }
function toggleSelectAllHistory() {
    const items = getFilteredHistory();
    if (items.length && items.every(r => historySelectedIds.has(r.id))) historySelectedIds.clear();
    else historySelectedIds = new Set(items.map(r => r.id));
    renderHistoryList();
}
async function deleteSelectedHistory() {
    const ids = [...historySelectedIds];
    if (ids.length === 0) return;
    if (!await customConfirm(`Удалить ${ids.length} записей?`, { danger: true, okText: 'Удалить' })) return;
    const originalOrder = DB.history.slice();
    const removed = [];
    const confirmedIds = new Set(ids);
    DB.history = DB.history.filter(r => { if (confirmedIds.has(r.id)) { removed.push(r); return false; } return true; });
    saveDB('history');
    historySelectionMode = false; historySelectedIds = new Set();
    renderHistory();
    showUndoToast(`Удалено ${removed.length} записей`, () => { restoreDeletedRows("history", originalOrder, removed); saveDB('history'); renderHistory(); showToast('Восстановлено'); });
}
function setHistoryGroupMode(mode) {
    if (!['day', 'week', 'month'].includes(mode)) return;
    historyGroupMode = mode;
    DB.settings.historyGroupMode = mode;
    saveDB('settings');
    renderHistoryList();
}
function toggleHistoryGroup(key) {
    historyGroupCollapsed[key] = !historyGroupCollapsed[key];
    DB.settings.historyGroupCollapsed = historyGroupCollapsed;
    saveDB('settings');
    renderHistoryList();
}
function historyGroupForRecord(record) {
    const d = new Date(record.startTime);
    if (historyGroupMode === 'day') {
        const key = formatDateKey(d);
        return { key: 'day:' + key, label: d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' }) };
    }
    if (historyGroupMode === 'month') {
        const key = `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}`;
        let label = d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
        return { key: 'month:' + key, label: label.charAt(0).toUpperCase() + label.slice(1) };
    }
    const mondayKey = formatDateKey(startOfWeekMonday(d));
    return { key: 'week:' + mondayKey, label: 'Неделя · ' + formatWeekRange(mondayKey) };
}
function renderHistoryList() {
    const c = document.getElementById('history-tab-list');
    if (!c) return;
    const items = getFilteredHistory();
    const existingBar = document.getElementById('bulk-action-bar');
    if (existingBar) existingBar.remove();
    if (DB.history.length === 0) {
        c.innerHTML = `<div class="empty-state"><span class="icon">📭</span><div class="title">История пуста</div>
            <div style="margin-bottom:14px;">Сделайте первую тренировку — здесь появятся итоги и тоннаж.</div>
            <button class="btn accent" onclick="showScreen('screen-workouts')" style="max-width:280px;margin:0 auto;">🏋️ К тренировкам</button>
        </div>`;
        return;
    }
    const totalWork = items.reduce((s, r) => s + (r.workTime || 0), 0);
    const totalDuration = items.reduce((s, r) => s + (r.totalDuration || 0), 0);
    const totalWarmup = items.reduce((s, r) => s + (r.warmupSeconds || 0), 0);
    const knownRest = items.filter(r=>Array.isArray(r.restLog)&&!r.restLogPartial);
    const totalRest = knownRest.reduce((sum,r)=>sum+restSummary(r.restLog).total,0);
    const volumes = new Map(items.map(r => [r, getRecordVolume(r)]));
    const totalVolume = [...volumes.values()].reduce((s, v) => s + v, 0);
    const workoutIds = new Set(DB.workouts.map(w => w.id));
    let limitWarn = '';
    const summaryHtml = `<div class="history-summary-card"><div class="history-summary-title">Найдено</div><div class="history-summary-big">${items.length}</div><div class="history-summary-big-sub">${pluralWorkouts(items.length)}</div><div class="history-summary-row"><div class="history-summary-item"><div class="val">${formatTime(Math.floor(totalDuration))}</div><div class="lbl">⏱ общее</div></div><div class="history-summary-item"><div class="val">${formatTime(Math.floor(totalWork))}</div><div class="lbl">💪 работа</div></div>${totalVolume > 0 ? `<div class="history-summary-item"><div class="val">${formatWeightVal(totalVolume)}</div><div class="lbl">📦 тоннаж</div></div>` : ''}${knownRest.length?`<div class="history-summary-item"><div class="val" style="color:var(--blue)">${formatTime(totalRest)}</div><div class="lbl result-rest-label">🌊 Отдых</div></div>`:""}${totalWarmup > 0 ? `<div class="history-summary-item"><div class="val" style="color:var(--warn)">${formatTime(Math.floor(totalWarmup))}</div><div class="lbl result-warm-label">🔥 разминка</div></div>` : ''}</div>${limitWarn}</div>`;
    if (items.length === 0) { c.innerHTML = summaryHtml + '<div class="empty-state"><span class="icon">🔍</span><div class="title">Ничего не найдено</div></div>'; return; }
    const sorted = [...items].sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
    const grouped = new Map();
    sorted.forEach(r => { const g = historyGroupForRecord(r); if (!grouped.has(g.key)) grouped.set(g.key, { ...g, records: [] }); grouped.get(g.key).records.push(r); });
    const historyGroupModeLabel = historyGroupMode === 'day' ? 'дням' : (historyGroupMode === 'week' ? 'неделям' : 'месяцам');
    const groupToolbar = `<div class="history-group-toolbar"><div class="history-group-title-wrap"><div class="history-group-heading">История <span>${items.length}</span></div><div class="history-group-subtitle">Группировка по ${historyGroupModeLabel}</div></div><div class="history-group-controls">${[['day','Дни'],['week','Недели'],['month','Месяцы']].map(([v,l]) => `<button type="button" class="${historyGroupMode===v?'active':''}" aria-pressed="${historyGroupMode===v}" onclick="setHistoryGroupMode('${v}')">${l}</button>`).join('')}</div></div>`;
    c.innerHTML = summaryHtml + groupToolbar + [...grouped.values()].map(group => {
        const isGroupCollapsed = !!historyGroupCollapsed[group.key];
        const recordsHtml = isGroupCollapsed ? "" : group.records.map(r => {
        const wExists = r.workoutId && DB.workouts.find(w => w.id === r.workoutId);
        const hasWarmup = (r.warmupSeconds || 0) > 0;
        const isChecked = historySelectedIds.has(r.id);
        if (historySelectionMode) {
            return `<div class="history-card" onclick="toggleHistorySelection(${r.id})" style="cursor:pointer;"><div class="history-top"><div class="bulk-checkbox ${isChecked ? 'checked' : ''}"></div><div class="history-info"><div class="name">${escapeHtml(r.workoutName)}</div><div class="stats">${formatDate(new Date(r.startTime))} · ${formatTime(r.totalDuration)}</div></div></div></div>`;
        }
        const vol = volumes.get(r);
        const volPart = vol > 0 ? ` · 📦 ${formatWeightVal(vol)}` : '';
        return `<div class="swipe-container" data-history-id="${r.id}"><button class="swipe-delete-btn" data-delete-id="${r.id}">🗑 Удалить</button><div class="history-card" onclick="openHistoryItemDetail(${r.id})">
            <div class="history-top"><div class="history-info"><div class="name">${escapeHtml(r.workoutName)}${r.isDeload ? ' 🏷' : ''}${workoutFeelingBadge(r)}</div><div class="stats">${formatDate(new Date(r.startTime))} · ${formatTime(r.totalDuration)}</div><div class="history-metrics"><span class="metric-work">💪 ${formatTime(r.workTime)}</span>${Array.isArray(r.restLog)&&!r.restLogPartial?`<span class="metric-rest">🌊 ${formatTime(restSummary(r.restLog).total)}</span>`:""}${hasWarmup?`<span class="metric-warm">🔥 ${formatTime(r.warmupSeconds)}</span>`:""}${volPart}</div></div><div class="history-actions">${wExists ? `<button class="icon-btn" onclick="event.stopPropagation(); repeatLastWorkout(${r.workoutId})" title="Повторить" aria-label="Повторить">▶</button>` : ''}<button class="icon-btn" onclick="event.stopPropagation(); shareResult(${r.id})" title="Поделиться" aria-label="Поделиться">📤</button><button class="icon-btn delete" onclick="event.stopPropagation(); deleteHistoryRecord(${r.id})" title="Удалить" aria-label="Удалить">🗑</button></div></div>
            ${r.workoutNote ? `<div style="background:var(--primary-soft); border-left:3px solid var(--primary); border-radius:10px; padding:10px 12px; font-size:0.85rem;">📝 ${escapeHtml(r.workoutNote)}</div>` : ''}
        </div></div>`;
    }).join('');
        return `<section class="history-group"><button type="button" class="history-group-header" onclick="toggleHistoryGroup('${group.key}')"><span class="history-group-name">${group.label}</span><span class="history-group-count">${group.records.length} ${pluralWorkouts(group.records.length)}</span></button><div class="history-group-body" style="${isGroupCollapsed ? 'display:none;' : ''}">${recordsHtml}</div></section>`;
    }).join('');
    c.querySelectorAll('.swipe-container').forEach(container => {
        const id = parseInt(container.dataset.historyId);
        initSwipeDelete(container, () => { const card = container.querySelector('.history-card'); if (card) card.style.transform = ''; deleteHistoryRecord(id); });
    });
    if (historySelectionMode && historySelectedIds.size > 0) {
        const bar = document.createElement('div');
        bar.className = 'bulk-action-bar';
        bar.id = 'bulk-action-bar';
        bar.innerHTML = `<button class="btn danger small" onclick="deleteSelectedHistory()" style="width:100%;">Удалить ${historySelectedIds.size}</button>`;
        document.body.appendChild(bar);
    }
}

function openHistoryItemDetail(id) {
    const r = DB.history.find(x => x.id === id);
    if (!r) { showToast('Запись не найдена'); return; }
    const startT = new Date(r.startTime);
    const endT = r.endTime ? new Date(r.endTime) : new Date(startT.getTime() + (r.totalDuration || 0) * 1000);
    const totalDuration = r.totalDuration || 0;
    const workTime = r.workTime || 0;
    const warmupSeconds = r.warmupSeconds || 0;
    const exNames = r.exerciseNames || [];
    const exTimes = r.exerciseTimes || [];
    const setResults = r.setResults || {};
    const origIdxs = getExerciseOriginalIndices(r);
    let exListHtml = '';
    const takeRest = restListRows(r.restLog);
    if (warmupSeconds > 0) {
        exListHtml += `<div style="display:flex; justify-content:space-between; padding:8px 0; border-bottom:1px solid var(--border-soft);"><span style="color:var(--warn); font-size:0.9rem;">🔥 Разминка</span><span style="color:var(--warn); font-weight:700;">${formatTime(warmupSeconds)}</span></div>`;
    }
    exNames.forEach((name, i) => {
        const t = exTimes[i];
        const origIdx = origIdxs[i] !== undefined ? origIdxs[i] : i;
        exListHtml += takeRest.before(origIdx);
        const sets = setResults[origIdx];
        const weights = ((r.setWeights || {})[origIdx]) || [];
        const isSkipped = t !== undefined && t !== null && t < 0;
        const hasSets = Array.isArray(sets) && sets.length;
        const hasWeight = Array.isArray(weights) && weights.length && weights.some(w => w > 0);
        const timeStr = isSkipped ? '⏭' : formatTime(t || 0);
        const timeColor = isSkipped ? 'var(--muted)' : 'var(--accent)';
        exListHtml += resultExerciseRows(takeRest,origIdx,i+1,r.exerciseCircuits?.[i]?FTCore.circuitExerciseName(name,r.exerciseCircuits[i]):name,timeStr,timeColor,sets,weights);
        if(Array.isArray(r.exerciseSetTargets?.[i])&&new Set(r.exerciseSetTargets[i]).size>1)exListHtml+=`<div class="setting-note">Цели по подходам: ${r.exerciseSetTargets[i].map(n=>Number(n)||0).join(' / ')} повт.</div>`;
    });
    exListHtml += takeRest.before(Infinity);
    let notesHtml = '';
    if (r.exerciseNotes && Object.keys(r.exerciseNotes).length > 0) {
        const items = Object.entries(r.exerciseNotes).map(([idx, note]) => {
            const exIdx = parseInt(idx);
            const name = exNames[origIdxs.indexOf(exIdx)] || 'Упражнение';
            return `<div style="padding:8px 0; border-bottom:1px solid var(--border-soft);"><div style="font-size:0.9rem; color:var(--muted);">${escapeHtml(name)}</div><div style="color:var(--text); font-size:0.9rem; margin-top:2px;">${escapeHtml(note)}</div></div>`;
        }).join('');
        notesHtml = `<div style="margin-top:12px;"><div style="font-size:0.72rem; color:var(--muted); text-transform:uppercase; letter-spacing:1px; margin-bottom:6px;">📝 Заметки</div>${items}</div>`;
    }
    const wExists = r.workoutId && DB.workouts.find(w => w.id === r.workoutId);
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay';
    ov.innerHTML = `<div class="notif-side-sheet result-history-sheet" style="max-height: 85vh;">
        <div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div>
        <h2 class="sheet-title">${escapeHtml(r.workoutName)}</h2>
        <div class="sheet-scroll-area" style="flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:8px; padding-right: 4px;">
            <div class="history-summary-card" style="margin-bottom:0; padding:14px;">
                <div class="history-summary-title">Статистика</div>
                <div class="history-summary-row" style="margin-top:0; padding-top:0; border-top:none;">
                    <div class="history-summary-item"><div class="val">${formatClock(startT)}</div><div class="lbl">🕐 Начало</div></div>
                    <div class="history-summary-item"><div class="val">${formatClock(endT)}</div><div class="lbl">🏁 Конец</div></div>
                    <div class="history-summary-item"><div class="val">${formatTime(totalDuration)}</div><div class="lbl">⏱ Длит.</div></div>
                    <div class="history-summary-item"><div class="val" style="color:var(--accent);">${formatTime(workTime)}</div><div class="lbl">💪 Работа</div></div>
                    ${Array.isArray(r.restLog) && !r.restLogPartial ? `<div class="history-summary-item"><div class="val" style="color:var(--blue)">${formatTime(restSummary(r.restLog).total)}</div><div class="lbl result-rest-label">🌊 Отдых</div></div>` : ''}
                    ${warmupSeconds > 0 ? `<div class="history-summary-item"><div class="val" style="color:var(--warn);">${formatTime(warmupSeconds)}</div><div class="lbl result-warm-label">🔥 Разминка</div></div>` : ''}
                </div>
            </div>
            <div style="font-size:0.75rem; color:var(--muted); text-transform:uppercase; letter-spacing:1px;">Упражнения</div>
            ${exListHtml}
            ${workoutFeelingPanel(r)}
            ${ftComparisonEnabled('history')&&FTComparison.candidates(r,DB.history).length?'<button type="button" class="btn ghost" onclick="openWorkoutComparison('+Number(r.id)+')">Сравнить тренировки</button>':''}
            <button class="btn ghost history-edit-results" onclick="editHistorySets(${r.id})">✏️ Изменить результаты подходов</button>
            ${notesHtml}
            ${r.workoutNote ? `<div style="background:var(--primary-soft); border-left:3px solid var(--primary); border-radius:10px; padding:10px 12px; font-size:0.85rem;">📝 ${escapeHtml(r.workoutNote)}</div>` : ''}
        </div>
        <div class="sheet-fixed-bottom" style="flex-shrink: 0; display: flex; flex-direction: column; gap: 8px; padding-top: 4px;">
            ${wExists ? `<button class="btn accent" onclick="closeTopSheet(); repeatLastWorkout(${r.workoutId})">▶ Повторить</button>` : ''}
            <button class="btn ghost" onclick="shareResult(${r.id})">📤 Поделиться</button>
            <button class="btn sheet-btn-cancel" onclick="closeTopSheet()">Закрыть</button>
        </div>
    </div>`;
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
}

async function deleteHistoryRecord(id) {
    if (!await customConfirm('Удалить запись?', { danger: true, okText: '🗑 Удалить' })) return;
    const idx = DB.history.findIndex(r => r.id === id);
    if (idx < 0) return;
    const removed = DB.history[idx];
    DB.history.splice(idx, 1);
    saveDB('history'); renderHistory();
    showUndoToast('Запись удалена', () => { DB.history.splice(idx, 0, removed); saveDB('history'); renderHistory(); showToast('Восстановлено'); });
}
function renderHistoryStats() {
    const c = document.getElementById('history-tab-stats');
    if (!c) return;
    const items = getFilteredHistory();
    if (DB.history.length === 0) { c.innerHTML = '<div class="empty-state">Нет данных</div>'; return; }
    if (items.length === 0) { c.innerHTML = '<div class="empty-state">Ничего не найдено</div>'; return; }
    const now = new Date();
    const periods = FTComparison.periodCounts(items,now);
    const totalTime = items.reduce((s, r) => s + r.totalDuration, 0);
    const totalWork = items.reduce((s, r) => s + r.workTime, 0);
    const totalWarmup = items.reduce((s, r) => s + (r.warmupSeconds || 0), 0);
    const avgDuration = items.length > 0 ? Math.floor(totalTime / items.length) : 0;
    const avgWork = items.length > 0 ? Math.floor(totalWork / items.length) : 0;
    const top3 = getExerciseTimeTotals(items).slice(0, 3);
    let top3Html = '';
    if (top3.length > 0) {
        top3Html = `<div class="card" style="margin-top:12px;"><div style="font-weight:700; margin-bottom:8px;">🏆 Топ-3 упражнения по времени</div>`;
        top3.forEach(([name, t], i) => { const medal = ['🥇', '🥈', '🥉'][i] || '•'; top3Html += `<div class="stat-row"><div class="stat-label">${medal} ${escapeHtml(name)}</div><div class="stat-value">${formatTime(Math.floor(t))}</div></div>`; });
        top3Html += `</div>`;
    }
    c.innerHTML = `<div class="card"><div class="stat-row"><div class="stat-label">📅 Эта неделя</div><div class="stat-value">${periods.week} трен.</div></div><div class="stat-row"><div class="stat-label">📅 Этот месяц</div><div class="stat-value">${periods.month} трен.</div></div><div class="stat-row"><div class="stat-label">🏆 Найдено</div><div class="stat-value highlight">${items.length}</div></div><div class="stat-row"><div class="stat-label">⏱ Общее время</div><div class="stat-value">${formatTime(Math.floor(totalTime))}</div></div><div class="stat-row"><div class="stat-label">💪 Чистое время</div><div class="stat-value">${formatTime(Math.floor(totalWork))}</div></div>${totalWarmup > 0 ? `<div class="stat-row"><div class="stat-label result-warm-label">🔥 Разминка</div><div class="stat-value">${formatTime(Math.floor(totalWarmup))}</div></div>` : ''}</div><div class="card" style="margin-top:12px;"><div style="font-weight:700; margin-bottom:8px;">📈 В среднем</div><div class="stat-row"><div class="stat-label">⏱ Длительность</div><div class="stat-value">${formatTime(avgDuration)}</div></div><div class="stat-row"><div class="stat-label">💪 Работа</div><div class="stat-value">${formatTime(avgWork)}</div></div></div>${top3Html}`;
    let reps=0, seconds=0, volume=0;
    items.forEach(r=>{volume+=Number(r.totalVolume)||0;const types=ensureExerciseTypesForRecord(r)||[];const indices=getExerciseOriginalIndices(r);(r.exerciseNames||[]).forEach((_,i)=>{if(types[i]!=='reps')return;const sets=r.setResults?.[indices[i]??i];if(!Array.isArray(sets))return;const t=Number(r.exerciseTimes?.[i]);if(t>0){reps+=sets.reduce((a,b)=>a+(Number(b)||0),0);seconds+=t;}});});
    c.innerHTML+=`<div class="card" style="margin-top:12px"><div style="font-weight:700;margin-bottom:8px">📊 Дополнительная статистика</div><div class="stat-row"><div class="stat-label">Повторы (с учётом времени)</div><div class="stat-value">${Math.round(reps)}</div></div><div class="stat-row"><div class="stat-label">Повторов / мин</div><div class="stat-value">${seconds>0?(reps*60/seconds).toFixed(1):'—'}</div></div><div class="stat-row"><div class="stat-label">Тоннаж, кг</div><div class="stat-value">${Math.round(volume)}</div></div></div>`;
}
function getHistoryPersonalRecordAchievements() {
    const sorted = [...(Array.isArray(DB.history) ? DB.history : [])]
        .filter(r => r && r.startTime && Array.isArray(r.exerciseNames))
        .sort((a, b) => new Date(a.startTime) - new Date(b.startTime) || (Number(a.id) || 0) - (Number(b.id) || 0));
    const prior = [];
    const achievements = [];
    sorted.forEach(record => {
        const names = record.exerciseNames || [];
        const originalIndices = getExerciseOriginalIndices(record);
        names.forEach((name, i) => {
            const originalIndex = originalIndices[i] !== undefined ? originalIndices[i] : i;
            const sets = record.setResults && record.setResults[originalIndex];
            if (!name || (!Array.isArray(sets) && !Number.isFinite(sets)) || ensureExerciseTypesForRecord(record)?.[i] === "time") return;
            const weights = (record.setWeights && record.setWeights[originalIndex]) || [];
            const prs = detectNewPRs(name, sets, weights, prior, true, {exerciseId:record.exerciseIds?.[i], workoutId:record.workoutId});
            prs.forEach(pr => achievements.push({
                id: `${record.id || record.startTime}:${i}:${pr.type}`,
                recordId: record.id,
                exercise: name,
                workoutName: record.workoutName || 'Тренировка',
                date: record.startTime,
                type: pr.type,
                label: pr.label,
                value: pr.value,
                detail: pr.detail || ''
            }));
        });
        prior.push(record);
    });
    return achievements.sort((a, b) => new Date(b.date) - new Date(a.date));
}

function toggleHistoryPersonalRecords() {
    DB.settings.historyPersonalRecordsCollapsed = !DB.settings.historyPersonalRecordsCollapsed;
    saveDB('settings');
    renderHistoryRecords();
}
function renderHistoryRecords() {
    const c = document.getElementById('history-tab-records');
    if (!c) return;
    const items = getFilteredHistory();
    if (DB.history.length === 0) { c.innerHTML = '<div class="empty-state">Нет данных</div>'; return; }
    if (items.length === 0) { c.innerHTML = '<div class="empty-state">Ничего не найдено</div>'; return; }
    const visibleIds = new Set(items.map(r => r.id));
    const prAchievements = getHistoryPersonalRecordAchievements().filter(p => visibleIds.has(p.recordId));
    const prCollapsed = !!DB.settings.historyPersonalRecordsCollapsed;
    const prToggleIcon = prCollapsed
        ? '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>';
    const prAchievementsHtml = `<section class="history-pr-section${prCollapsed ? ' collapsed' : ''}"><div class="history-pr-heading"><span class="history-pr-title">🏆 Личные рекорды</span><span class="history-pr-count">${prAchievements.length}</span><button type="button" class="icon-toggle-btn history-pr-toggle" onclick="toggleHistoryPersonalRecords()" aria-label="${prCollapsed ? 'Развернуть личные рекорды' : 'Свернуть личные рекорды'}" title="${prCollapsed ? 'Развернуть' : 'Свернуть'}">${prToggleIcon}</button></div><div class="history-pr-body" style="${prCollapsed ? 'display:none;' : ''}">${prAchievements.length ? prAchievements.map(p => `<article class="history-pr-item"><div class="history-pr-icon">🏅</div><div class="history-pr-info"><div class="history-pr-exercise">${escapeHtml(p.exercise)}</div><div class="history-pr-label">${escapeHtml(p.label)}${p.detail ? ' · ' + escapeHtml(p.detail) : ''}</div><div class="history-pr-meta">${escapeHtml(p.workoutName)} · ${formatDate(new Date(p.date))}</div></div><div class="history-pr-value">${escapeHtml(p.value)}</div></article>`).join('') : `<div class="history-pr-empty-text">В выбранном периоде новых личных рекордов пока нет. Они появятся здесь, когда результат упражнения превысит предыдущий.</div>`}</div></section>`;
    const longest = items.reduce((a, b) => a.totalDuration > b.totalDuration ? a : b);
    const mostWork = items.reduce((a, b) => a.workTime > b.workTime ? a : b);
    let bestVol = null, bestVolVal = 0, bestW = null, bestWVal = 0;
    items.forEach(r => {
        const vol = (typeof getRecordVolume === 'function') ? getRecordVolume(r) : 0;
        if (vol > bestVolVal) { bestVolVal = vol; bestVol = r; }
        const sw = r.setWeights || {};
        Object.keys(sw).forEach(k => {
            (Array.isArray(sw[k]) ? sw[k] : []).forEach(w => {
                const n = Number(w) || 0;
                if (n > bestWVal) { bestWVal = n; bestW = r; }
            });
        });
    });
    let html = prAchievementsHtml + `<div class="record-item"><div class="label">🏅 Самая длинная</div><div class="value">${formatTime(longest.totalDuration)}</div></div><div style="color:var(--muted); font-size:0.8rem; margin:-4px 0 12px 4px;">${escapeHtml(longest.workoutName)}</div>
        <div class="record-item"><div class="label">💪 Больше работы</div><div class="value">${formatTime(mostWork.workTime)}</div></div><div style="color:var(--muted); font-size:0.8rem; margin:-4px 0 12px 4px;">${escapeHtml(mostWork.workoutName)}</div>`;
    if (bestVol && bestVolVal > 0) {
        html += `<div class="record-item"><div class="label">📦 Макс. тоннаж</div><div class="value">${formatWeightVal(bestVolVal)}</div></div><div style="color:var(--muted); font-size:0.8rem; margin:-4px 0 12px 4px;">${escapeHtml(bestVol.workoutName || '')}</div>`;
    }
    if (bestW && bestWVal > 0) {
        html += `<div class="record-item"><div class="label">🏋️ Макс. вес</div><div class="value">${formatWeightVal(bestWVal)}</div></div><div style="color:var(--muted); font-size:0.8rem; margin:-4px 0 12px 4px;">${escapeHtml(bestW.workoutName || '')}</div>`;
    }
    c.innerHTML = html;
}
function renderHistoryPrograms() {
    const c = document.getElementById('history-tab-programs');
    if (!c) return;
    const periodEl = document.getElementById('history-period');
    const period = periodEl ? periodEl.value : 'all';
    const today = new Date(); today.setHours(0,0,0,0);
    const todayKey = formatDateKey(today);
    let cutoff = null;
    if (period !== 'all') {
        const days = parseInt(period) || 0;
        if (days > 0) cutoff = addDays(today, -days + 1);
    }

    // Формируем отдельную историю для каждой программы. Пустые дни без назначенных
    // тренировок не создаём — они не несут полезной информации в истории.
    const programGroups = [];
    const globalOccurrence = new Map();
    let doneCount = 0, missedCount = 0;

    DB.programs.forEach((program, programIndex) => {
        const programKey = 'history-program:' + String(program.id != null ? program.id : programIndex);
        const dayMap = new Map();
        (program.weeks || []).forEach(week => {
            if (!week || !week.days || !week.startDate) return;
            DAY_KEYS.forEach((dayKey, dayIdx) => {
                const ids = Array.isArray(week.days[dayKey]) ? week.days[dayKey] : [];
                if (!ids.length) return;
                const date = addDays(parseDateKey(week.startDate), dayIdx);
                const dateKey = formatDateKey(date);
                if (dateKey > todayKey || (cutoff && date < cutoff)) return;
                if (!dayMap.has(dateKey)) dayMap.set(dateKey, { date, dateKey, items: [] });
                const day = dayMap.get(dateKey);
                ids.forEach(wid => {
                    const occurrenceKey = dateKey + ':' + String(wid);
                    const occurrenceIndex = globalOccurrence.get(occurrenceKey) || 0;
                    globalOccurrence.set(occurrenceKey, occurrenceIndex + 1);
                    const workout = DB.workouts.find(x => x.id === wid);
                    const status = getPlanStatus(wid, date, occurrenceIndex);
                    if (status.status === 'done') doneCount++;
                    else if (status.status === 'missed') missedCount++;
                    day.items.push({ wid, name: workout ? workout.name : '(удалено)', ...status });
                });
            });
        });
        const days = [...dayMap.values()].sort((a, b) => b.dateKey.localeCompare(a.dateKey));
        if (days.length) programGroups.push({ program, programIndex, programKey, days });
    });

    const dayKeys = [];
    const programKeys = programGroups.map(group => group.programKey);
    window.__historyProgramKeys = programKeys;
    const collapsedDays = DB.settings.historyProgramDayCollapsed && typeof DB.settings.historyProgramDayCollapsed === 'object'
        ? DB.settings.historyProgramDayCollapsed : (DB.settings.historyProgramDayCollapsed = {});
    const collapsedPrograms = DB.settings.historyProgramCollapsed && typeof DB.settings.historyProgramCollapsed === 'object'
        ? DB.settings.historyProgramCollapsed : (DB.settings.historyProgramCollapsed = {});
    const total = doneCount + missedCount;
    const pct = total > 0 ? Math.round(doneCount / total * 100) : 0;
    const summaryHtml = `<div class="history-summary-card"><div class="history-summary-title">Выполнение программ</div>${total?`<div class="plan-ring" style="--plan-pct:${pct}%"><b>${pct}%</b></div>`:""}<div class="history-summary-row" style="margin-top:0; padding-top:0; border-top:none;"><div class="history-summary-item"><div class="val" style="color:var(--accent);">${doneCount}</div><div class="lbl">✅ выполнено</div></div><div class="history-summary-item"><div class="val" style="color:var(--danger);">${missedCount}</div><div class="lbl">❌ пропущено</div></div>${total > 0 ? `<div class="history-summary-item"><div class="val">${pct}%</div><div class="lbl">процент</div></div>` : ''}</div></div>`;

    const groupsHtml = programGroups.map(group => {
        const p = group.program;
        const programCollapsed = !!collapsedPrograms[group.programKey];
        const allItems = group.days.flatMap(day => day.items);
        const pDone = allItems.filter(item => item.status === 'done').length;
        const pMissed = allItems.filter(item => item.status === 'missed').length;
        const pTotal = pDone + pMissed;
        const pPct = pTotal ? Math.round(pDone / pTotal * 100) : 0;
        const daysHtml = group.days.map(day => {
            const dayIndex = (day.date.getDay() + 6) % 7;
            const dayName = DAY_NAMES_SHORT[DAY_KEYS[dayIndex]];
            const dd = String(day.date.getDate()).padStart(2, '0');
            const mm = String(day.date.getMonth() + 1).padStart(2, '0');
            const dateStr = `${dayName} ${dd}.${mm}`;
            const dayGroupKey = group.programKey + ':day:' + day.dateKey;
            dayKeys.push(dayGroupKey);
            const dayCollapsed = !!collapsedDays[dayGroupKey];
            const doneOfTotal = day.items.filter(item => item.status === 'done').length;
            const counter = `<div class="program-history-day-count">${doneOfTotal} из ${day.items.filter(x=>x.status!=='cancelled').length}</div>`;
            const itemsHtml = day.items.map(item => {
                if (item.status === 'done') return `<div class="program-history-entry" style="color:var(--accent);" onclick="openHistoryItemDetail(${Number(item.recordId) || 0})">✅ ${escapeHtml(item.name)}${item.time ? ` <span style="color:var(--muted); font-size:0.8em;">(${item.time})</span>` : ''}</div>`;
                if(item.status==='cancelled') return `<div class="program-history-entry">⊘ ${escapeHtml(item.name)} — отменена</div>`;
                if (item.status === 'missed') return `<div class="program-history-entry" style="color:var(--danger);">❌ ${escapeHtml(item.name)}</div>`;
                return `<div class="program-history-entry" style="color:var(--warn);">⏳ ${escapeHtml(item.name)}</div>`;
            }).join('');
            return `<section class="card program-history-day ${dayCollapsed ? 'collapsed' : ''}"><button type="button" class="program-history-day-header" onclick="toggleHistoryProgramDay('${dayGroupKey}')"><span class="program-history-day-title">${dateStr}</span>${counter}<span class="program-history-day-chevron"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="${dayCollapsed ? '6 9 12 15 18 9' : '18 15 12 9 6 15'}"/></svg></span></button><div class="program-history-day-body" style="${dayCollapsed ? 'display:none;' : ''}">${itemsHtml}</div></section>`;
        }).join('');
        const weekCount = (p.weeks || []).length;
        return `<section class="card history-program-group ${programCollapsed ? 'collapsed' : ''}"><button type="button" class="history-program-group-header" onclick="toggleHistoryProgramGroup('${group.programKey}')"><span class="history-program-group-main"><strong>📅 ${escapeHtml(p.name || 'Без названия')}</strong><span>${weekCount} нед. · ${pDone} выполнено · ${pMissed} пропущено</span></span><span class="history-program-group-progress">${pPct}%</span><span class="program-history-day-chevron"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="${programCollapsed ? '6 9 12 15 18 9' : '18 15 12 9 6 15'}"/></svg></span></button><div class="history-program-group-body" style="${programCollapsed ? 'display:none;' : ''}"><div class="history-program-group-track" style="--missed:${pTotal?100-pPct:0}%"><span style="width:${pPct}%"></span></div>${daysHtml}</div></section>`;
    }).join('');

    window.__historyProgramDayKeys = dayKeys;
    if (!programGroups.length) {
        c.innerHTML = '<div class="empty-state"><span class="icon">📭</span><div class="title">Нет данных</div>В выбранном периоде нет запланированных тренировок по программам.</div>';
        return;
    }
    c.innerHTML = summaryHtml + groupsHtml;
}

function shareResult(id) {
    const r = DB.history.find(x => x.id === id);
    if (!r) return;
    const startT = new Date(r.startTime);
    const endT = r.endTime ? new Date(r.endTime) : new Date(startT.getTime() + (r.totalDuration || 0) * 1000);
    let text = `💪 ${r.workoutName || 'Тренировка'}`;
    if (r.isDeload) text += ` (разгрузочная)`;
    text += `\n🕐 ${formatClock(startT)} → ${formatClock(endT)}`;
    text += `\n⏱ ${formatTime(r.totalDuration || 0)} · 💪 ${formatTime(r.workTime || 0)}`;
    if ((r.warmupSeconds || 0) > 0) text += ` · 🔥 ${formatTime(r.warmupSeconds)}`;
    const exNames = r.exerciseNames || [];
    const exTimes = r.exerciseTimes || [];
    const setResults = r.setResults || {};
    const origIdxs = (typeof getExerciseOriginalIndices === 'function') ? getExerciseOriginalIndices(r) : exNames.map((_, i) => i);
    if (exNames.length) {
        text += `\n\nУпражнения:`;
        exNames.forEach((name, i) => {
            const t = exTimes[i];
            const isSkipped = t !== undefined && t !== null && t < 0;
            const sets = setResults[origIdxs[i] !== undefined ? origIdxs[i] : i];
            const setsStr = Array.isArray(sets) && sets.length ? ` (${sets.join('/')})` : '';
            text += `\n${i + 1}. ${name || 'Упражнение'}${setsStr} — ${isSkipped ? '⏭' : formatTime(t || 0)}`;
        });
    }
    text += `\n\n#FitTrainer`;
    if (DB.settings.shareImageCard !== false) {
        try { shareResultImage(r, text); return; } catch (e) { console.error('[share-image]', e); }
    }
    if (navigator.share) navigator.share({ title: 'Тренировка', text }).catch(() => showShareFallback(text));
    else if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => showToast('📋 Скопировано')).catch(() => showShareFallback(text));
    else showShareFallback(text);
}
async function shareResultImage(r, textFallback) {
    const W = 1080;
    const pad = 64;
    const innerPad = 48;
    const isLight = document.body.classList.contains('light');
    const startT = new Date(r.startTime);
    const endT = r.endTime ? new Date(r.endTime) : new Date(startT.getTime() + (r.totalDuration || 0) * 1000);
    const exNames = r.exerciseNames || [];
    const exTimes = r.exerciseTimes || [];
    const setResults = r.setResults || {};
    const origIdxs = (typeof getExerciseOriginalIndices === 'function') ? getExerciseOriginalIndices(r) : exNames.map((_, i) => i);
    const warmupSeconds = r.warmupSeconds || 0;

    // Оценка высоты под контент
    const titleLinesEst = Math.max(1, Math.ceil(String(r.workoutName || 'Тренировка').length / 18));
    const exRows = exNames.length + (warmupSeconds > 0 ? 1 : 0);
    const H = Math.min(2800, Math.max(1400, 560 + titleLinesEst * 70 + 300 + exRows * 78 + 120));

    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    const ctx = canvas.getContext('2d');

    const roundRect = (x, y, w, h, rad) => {
        const rr = Math.min(rad, w / 2, h / 2);
        ctx.beginPath();
        ctx.moveTo(x + rr, y);
        ctx.arcTo(x + w, y, x + w, y + h, rr);
        ctx.arcTo(x + w, y + h, x, y + h, rr);
        ctx.arcTo(x, y + h, x, y, rr);
        ctx.arcTo(x, y, x + w, y, rr);
        ctx.closePath();
    };
    const fillTextEllipsis = (text, x, y, maxW) => {
        let t = String(text || '');
        if (ctx.measureText(t).width <= maxW) { ctx.fillText(t, x, y); return; }
        while (t.length > 1 && ctx.measureText(t + '…').width > maxW) t = t.slice(0, -1);
        ctx.fillText(t + '…', x, y);
    };

    // Фон
    const grd = ctx.createLinearGradient(0, 0, W, H);
    if (isLight) { grd.addColorStop(0, '#f3f3f9'); grd.addColorStop(1, '#e8e6f5'); }
    else { grd.addColorStop(0, '#12121a'); grd.addColorStop(0.5, '#1a1530'); grd.addColorStop(1, '#0a0a10'); }
    ctx.fillStyle = grd;
    ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(167,139,250,0.16)';
    ctx.beginPath(); ctx.arc(W * 0.88, 140, 240, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(52,211,153,0.10)';
    ctx.beginPath(); ctx.arc(100, H - 160, 260, 0, Math.PI * 2); ctx.fill();

    // Карточка
    const cardX = pad, cardY = pad, cardW = W - pad * 2, cardH = H - pad * 2;
    roundRect(cardX, cardY, cardW, cardH, 48);
    ctx.fillStyle = isLight ? 'rgba(255,255,255,0.94)' : 'rgba(22,22,30,0.90)';
    ctx.fill();

    const contentX = cardX + innerPad;
    const contentW = cardW - innerPad * 2;
    let y = cardY + 56;

    // Заголовок приложения
    ctx.fillStyle = isLight ? '#8a8a95' : '#8a8a9c';
    ctx.font = '600 30px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
    ctx.fillText('Fit Trainer Pro', contentX, y);
    y += 70;

    // Название тренировки
    ctx.fillStyle = '#a78bfa';
    ctx.font = '800 54px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
    const title = String(r.workoutName || 'Тренировка');
    const words = title.split(/\s+/);
    let line = '';
    for (let n = 0; n < words.length; n++) {
        const test = (line ? line + ' ' : '') + words[n];
        if (ctx.measureText(test).width > contentW && line) {
            ctx.fillText(line, contentX, y);
            y += 64;
            line = words[n];
        } else line = test;
    }
    if (line) { ctx.fillText(line, contentX, y); y += 64; }
    if (r.isDeload) {
        y += 8;
        ctx.fillStyle = isLight ? '#bd790d' : '#ffc66e';
        ctx.font = '700 28px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
        ctx.fillText('🏷 Разгрузочная', contentX, y);
        y += 40;
    }
    y += 28;

    // Блок статистики (с увеличенными отступами сверху и снизу)
    const statsBoxH = 250;
    roundRect(contentX, y, contentW, statsBoxH, 28);
    ctx.fillStyle = isLight ? 'rgba(124,77,255,0.07)' : 'rgba(167,139,250,0.10)';
    ctx.fill();

    ctx.fillStyle = isLight ? '#8a8a95' : '#8a8a9c';
    ctx.font = '700 24px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('СТАТИСТИКА', contentX + contentW / 2, y + 48);

    const stats = [
        { icon: '🕐', label: 'НАЧАЛО', value: formatClock(startT), color: isLight ? '#079d78' : '#38e0aa' },
        { icon: '🏁', label: 'КОНЕЦ', value: formatClock(endT), color: isLight ? '#079d78' : '#38e0aa' },
        { icon: '⏱', label: 'ДЛИТ.', value: formatTime(r.totalDuration || 0), color: isLight ? '#079d78' : '#38e0aa' },
        { icon: '💪', label: 'РАБОТА', value: formatTime(r.workTime || 0), color: isLight ? '#079d78' : '#38e0aa' },
        { icon: '🔥', label: 'РАЗМИНКА', value: formatTime(warmupSeconds), color: isLight ? '#bd790d' : '#ffc66e' }
    ];
    const colW = contentW / 3;
    stats.slice(0, 3).forEach((s, i) => {
        const cx = contentX + colW * i + colW / 2;
        ctx.fillStyle = s.color;
        ctx.font = '800 36px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
        ctx.fillText(s.value, cx, y + 110);
        ctx.fillStyle = isLight ? '#8a8a95' : '#8a8a9c';
        ctx.font = '600 20px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
        ctx.fillText(`${s.icon} ${s.label}`, cx, y + 140);
    });
    const row2Y = y + 190;
    stats.slice(3).forEach((s, i) => {
        const cx = contentX + contentW * (i === 0 ? 0.33 : 0.67);
        ctx.fillStyle = s.color;
        ctx.font = '800 36px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
        ctx.fillText(s.value, cx, row2Y);
        ctx.fillStyle = isLight ? '#8a8a95' : '#8a8a9c';
        ctx.font = '600 20px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
        ctx.fillText(`${s.icon} ${s.label}`, cx, row2Y + 30);
    });
    ctx.textAlign = 'left';
    y += statsBoxH + 40;

    // Упражнения
    if (exNames.length > 0 || warmupSeconds > 0) {
        ctx.fillStyle = isLight ? '#8a8a95' : '#8a8a9c';
        ctx.font = '700 24px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
        ctx.fillText('УПРАЖНЕНИЯ', contentX, y);
        y += 28;

        if (warmupSeconds > 0) {
            ctx.fillStyle = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
            ctx.fillRect(contentX, y, contentW, 1);
            y += 42;
            ctx.fillStyle = isLight ? '#bd790d' : '#ffc66e';
            ctx.font = '600 32px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
            ctx.fillText('🔥 Разминка', contentX, y);
            ctx.textAlign = 'right';
            ctx.font = '700 32px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
            ctx.fillText(formatTime(warmupSeconds), contentX + contentW, y);
            ctx.textAlign = 'left';
            y += 28;
        }

        exNames.forEach((name, i) => {
            const t = exTimes[i];
            const origIdx = origIdxs[i] !== undefined ? origIdxs[i] : i;
            const sets = setResults[origIdx];
            const isSkipped = t !== undefined && t !== null && t < 0;
            const hasSets = Array.isArray(sets) && sets.length;
            const timeStr = isSkipped ? '⏭' : formatTime(t || 0);
            const timeColor = isSkipped ? (isLight ? '#8a8a95' : '#6c6c80') : (isLight ? '#079d78' : '#38e0aa');

            ctx.fillStyle = isLight ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.04)';
            ctx.fillRect(contentX, y, contentW, 1);
            y += 42;

            const nameStr = `${i + 1}. ${name || 'Упражнение'}`;
            ctx.fillStyle = isLight ? '#5a5a6a' : '#c8c8d4';
            ctx.font = '500 30px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
            const rightReserve = hasSets ? 280 : 140;
            fillTextEllipsis(nameStr, contentX, y, contentW - rightReserve);

            ctx.textAlign = 'right';
            if (hasSets) {
                ctx.fillStyle = isLight ? '#286fc0' : '#75b8ff';
                ctx.font = '600 26px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
                ctx.fillText(`подходы: ${sets.join('/')}`, contentX + contentW - 130, y);
            }
            ctx.fillStyle = timeColor;
            ctx.font = '700 30px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
            ctx.fillText(timeStr, contentX + contentW, y);
            ctx.textAlign = 'left';
            y += 28;
        });
    }

    // Хештег
    ctx.fillStyle = isLight ? '#8a8a95' : '#6c6c80';
    ctx.font = '600 28px -apple-system, BlinkMacSystemFont, Segoe UI, sans-serif';
    ctx.fillText('#FitTrainer', contentX, cardY + cardH - 40);

    const blob = await new Promise(res => canvas.toBlob(res, 'image/png', 0.95));
    if (!blob) {
        if (navigator.share) navigator.share({ title: 'Тренировка', text: textFallback }).catch(() => showShareFallback(textFallback));
        else showShareFallback(textFallback);
        return;
    }
    const file = new File([blob], `fit-trainer-${Date.now()}.png`, { type: 'image/png' });
    try {
        if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
            await navigator.share({ files: [file], title: r.workoutName || 'Тренировка', text: textFallback });
            return;
        }
    } catch (e) {}
    try {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = file.name;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
        URL.revokeObjectURL(url);
        showToast('🖼️ Карточка сохранена');
    } catch (e) {
        showShareFallback(textFallback);
    }
}
async function clearHistory() {
    if (DB.history.length === 0) { showToast('История пуста'); return; }
    // Закрыть меню действий / шторки, чтобы не осталось «второй» слой после подтверждения
    try {
        document.querySelectorAll('.notif-side-overlay.action-menu-overlay, .notif-side-overlay.action-menu-overlay ~ .notif-side-overlay').forEach(el => {
            try { el.remove(); } catch (e) {}
        });
        document.querySelectorAll('.notif-side-overlay').forEach(el => {
            // не трогаем уже открытый confirm
            if (el.querySelector('#cc-ok')) return;
            if (el.classList.contains('action-menu-overlay') || el.querySelector('.sheet-title')) {
                const title = (el.querySelector('.sheet-title') || {}).textContent || '';
                if (/действия|история/i.test(title) || el.classList.contains('action-menu-overlay')) {
                    try { el.remove(); } catch (e) {}
                }
            }
        });
        updateNotifGrabber();
    } catch (e) {}
    if (!await customConfirm('Удалить всю историю?', { title: 'Очистить историю', danger: true, okText: 'Удалить всё', cancelText: 'Отмена' })) return;
    // На всякий случай убрать залипшие оверлеи после confirm
    try {
        document.querySelectorAll('.notif-side-overlay').forEach(el => {
            if (el.querySelector('#cc-ok') || el.querySelector('#cc-cancel')) {
                try { el.remove(); } catch (e) {}
            }
        });
        updateNotifGrabber();
    } catch (e) {}
    const backup = [...DB.history];
    DB.history = [];
    saveDB('history');
    try { if (typeof exitHistoryBulkMode === 'function' && historySelectionMode) exitHistoryBulkMode(); } catch (e) {}
    renderHistory();
    showUndoToast('История очищена', () => {
        const current = Array.isArray(DB.history) ? DB.history : [];
        const backupIds = new Set(backup.map(r => r.id));
        const newOnes = current.filter(r => !backupIds.has(r.id));
        DB.history = [...backup, ...newOnes];
        saveDB('history'); renderHistory(); showToast('Восстановлено');
    });
}
function csvEscape(v) {
    const s = String(v === undefined || v === null ? '' : v);
    if (s.indexOf(';') >= 0 || s.indexOf('"') >= 0 || s.indexOf('\n') >= 0) return '"' + s.replace(/"/g, '""') + '"';
    return s;
}
function exportCSV() {
    if (!DB.history.length) { showToast('История пуста'); return; }
    const headers = ['Дата', 'Начало', 'Конец', 'Тренировка', 'Длительность', 'Длительность_сек', 'Работа', 'Работа_сек', 'Разминка_сек', 'Упражнений', 'Заметка'];
    const rows = DB.history.map(r => {
        const start = new Date(r.startTime);
        const end = r.endTime ? new Date(r.endTime) : new Date(start.getTime() + (r.totalDuration || 0) * 1000);
        return [formatDateKey(start), formatClock(start), formatClock(end), r.workoutName || '', formatTime(r.totalDuration || 0), r.totalDuration || 0, formatTime(r.workTime || 0), r.workTime || 0, r.warmupSeconds || 0, r.exercisesCount || (r.exerciseNames || []).length, r.workoutNote || ''];
    });
    const csv = [headers, ...rows].map(row => row.map(csvEscape).join(';')).join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `fit-trainer-history-${new Date().toISOString().slice(0,10)}.csv`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showToast('📥 CSV экспортирован');
}
/* @ft-end b075 */

/* @ft-start b086 */
async function editHistorySets(id) {
    const r=DB.history.find(x=>x.id===id); if(!r)return;
    const indices=getExerciseOriginalIndices(r), types=ensureExerciseTypesForRecord(r)||[];
    const ov=document.createElement('div'); ov.className='notif-side-overlay';
    const rows=[];
    (r.exerciseNames||[]).forEach((name,i)=>{const k=indices[i]??i;const sets=r.setResults?.[k];if(!Array.isArray(sets))return;sets.forEach((v,j)=>rows.push({name,k,j,v,time:types[i]==='time',weight:r.setWeights?.[k]?.[j]}));});
    if(!rows.length){showToast('Нет подходов для редактирования');return;}
    const groups=new Map();
    rows.forEach((x,i)=>{if(!groups.has(x.k))groups.set(x.k,[]);groups.get(x.k).push({...x,i});});
    ov.innerHTML=`<div class="notif-side-sheet history-edit-sheet" style="max-height:85vh"><h2 class="sheet-title">Результаты подходов</h2><div class="sheet-scroll-area history-edit-scroll">${[...groups.values()].map(group=>`<section class="history-edit-group">${group.length>1?`<div class="history-result-edit-title">${escapeHtml(group[0].name)}</div>`:''}${group.map(x=>`<div class="history-edit-line"><label class="history-edit-value"><span class="history-edit-label">${group.length===1?`<strong class="history-result-edit-title">${escapeHtml(x.name)}</strong>`:''}<span><span class="result-dumbbell" aria-hidden="true">💪</span> ${group.length>1?'Подход '+(x.j+1)+' · ':''}${x.time?'Секунды':'Повторы'}</span></span><input aria-label="${x.time?'Секунды':'Повторы'}" class="input" type="number" min="0" step="${x.time?'0.1':'1'}" data-result="${x.i}" value="${Number(x.v)||0}"></label>${x.weight!=null?`<label class="history-edit-value"><span>Вес, кг</span><input class="input" type="number" min="0" step="0.1" data-weight="${x.i}" value="${Number(x.weight)||0}"></label>`:''}</div>`).join('')}</section>`).join('')}</div><button class="btn accent" data-save>Сохранить</button><button class="btn ghost" data-cancel>Отмена</button></div>`;
    document.body.appendChild(ov); ov.querySelector('[data-cancel]').onclick=()=>ov.remove();
    ov.querySelector('[data-save]').onclick=async()=>{const btn=ov.querySelector('[data-save]');if(btn.disabled)return;const vals=rows.map((x,i)=>({v:ov.querySelector(`[data-result="${i}"]`).valueAsNumber,w:ov.querySelector(`[data-weight="${i}"]`)?.valueAsNumber}));if(vals.some((x,i)=>!Number.isFinite(x.v)||x.v<0||(!rows[i].time&&!Number.isInteger(x.v))||(x.w!==undefined&&(!Number.isFinite(x.w)||x.w<0)))){showToast('Проверьте значения');return;} const old={setResults:JSON.parse(JSON.stringify(r.setResults)),setWeights:JSON.parse(JSON.stringify(r.setWeights||{})),totalVolume:r.totalVolume};btn.disabled=true;rows.forEach((x,i)=>{r.setResults[x.k][x.j]=vals[i].v;if(vals[i].w!==undefined)r.setWeights[x.k][x.j]=vals[i].w;});r.totalVolume=calcSessionVolume(r.setResults,r.setWeights);if(!await saveDB('history')){Object.assign(r,old);btn.disabled=false;return;}ov.remove();closeTopSheet();renderHistory();openHistoryItemDetail(id);showToast('Результаты обновлены');};
}
/* @ft-end b086 */

/* @ft-start b094 */
function ftComparisonRunRef(s){
    const w=s.workout;
    return {workoutId:w.id,startTime:new Date(s.startTime).toISOString(),isDeload:!!s.isDeload,
        comparisonKey:s.isTemp?'quick:'+JSON.stringify([w.name,w.exercises.map(e=>[e.kind,e.name,e.type,e.timerDuration,e.duration,e.setsCount,e.setMode,e.setDuration,e.targetReps,e.restBetweenSets,...(Array.isArray(e.setTargets)?[e.setTargets]:[]),...(e.circuit?[[e.circuit.round,e.circuit.rounds,e.circuit.slot,e.circuit.slots,e.circuit.role]]:[])])]):null};
}
/* @ft-end b094 */

/* @ft-start b096 */
function ftCompareNumber(n){return typeof n!=='number'||!Number.isFinite(n)?'—':Number(n.toFixed(2)).toLocaleString('ru-RU');}
function ftCompareDate(r){return new Date(r.startTime).toLocaleString('ru-RU',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'});}
function ftCompareValue(n,unit){return n==null?'—':unit==='сек'?formatTime(Math.round(n)):ftCompareNumber(n)+(unit?' '+unit:'');}
function ftCompareDelta(a,b,unit){
    if(!Number.isFinite(a)||!Number.isFinite(b))return '';
    const delta=Math.round((a-b)*100)/100;
    return '<span class="ft-compare-delta">'+(delta>0?'+':'')+ftCompareNumber(delta)+' '+unit+'</span>';
}
function ftCompareSummary(label,a,b,unit){
    const pct=unit==='повт.'&&Number.isFinite(a)&&Number.isFinite(b)&&b>0?'<span class="ft-compare-delta">'+(a>b?'+':'')+ftCompareNumber((a-b)/b*100)+'%</span>':'';
    return '<div class="ft-compare-summary"><span>'+label+'</span><b>'+ftCompareValue(b,unit)+' → '+ftCompareValue(a,unit)+'</b>'+ftCompareDelta(a,b,unit)+pct+'</div>';
}
function ftCompareMarkup(current,prior){
    const rows=FTComparison.pairs(current,prior).map(({current:a,prior:b,ambiguous})=>{
        const title=escapeHtml(a?.displayName||b?.displayName||a?.name||b?.name||'Упражнение');
        if(!a||!b)return '<div class="ft-compare-ex"><b>'+title+'</b><small>'+(ambiguous?'Не удалось однозначно сопоставить':a?'Нет в выбранной прошлой записи':'Нет в текущей записи')+'</small></div>';
        if(a.skipped||b.skipped)return '<div class="ft-compare-ex"><b>'+title+'</b><small>'+(a.skipped?'Пропущено в текущей записи':'Пропущено в прошлой записи')+'</small></div>';
        const type=a.type===b.type?a.type:null,unit=type==='time'?'сек':'повт.';
        const same=FTComparison.comparable(a,b);
        const av=FTComparison.metric(a),bv=FTComparison.metric(b);
        const modeDiff=a.mode&&b.mode&&a.mode!==b.mode;
        let content='';
        if(!type||modeDiff)content='<small>Режим упражнения отличается или неизвестен — прямое сравнение недоступно.</small>';
        else if(type==='reps'&&(!a.measured||!b.measured))content='<small>Фактические повторы не подтверждены в одной из записей. Целевые значения не считаются результатом.</small>';
        else if(same){
            content+=ftCompareSummary(type==='time'?'Результат по времени':'Всего повторений',av,bv,unit);
            if(a.values.length||b.values.length){
                const max=Math.max(1,...a.values.filter(Number.isFinite),...b.values.filter(Number.isFinite));
                for(let i=0;i<Math.max(a.values.length,b.values.length);i++){
                    const x=a.values[i]??null,y=b.values[i]??null;
                    content+='<div class="ft-compare-set"><div class="ft-compare-set-head"><span>Подход '+(i+1)+'</span>'+(x==null||y==null?'<small>'+(x==null?'Нет в текущей записи':'Новый подход')+'</small>':ftCompareDelta(x,y,unit))+'</div>'+
                        [ ['Прошлая',y,b.weights[i]],['Текущая',x,a.weights[i]] ].map(([label,v,w],j)=>'<div class="ft-compare-bar-row"><span>'+label+'</span><div class="ft-compare-track"><i class="'+(j?'current':'prior')+'" style="width:'+Math.min(100,(v??0)/max*100)+'%"></i></div><b>'+ftCompareValue(v,unit)+(Number.isFinite(w)?' · '+ftCompareNumber(w)+' кг':'')+'</b></div>').join('')+'</div>';
                }
            }
            const va=FTComparison.volume(a),vb=FTComparison.volume(b);
            if(va!=null&&vb!=null)content+=ftCompareSummary('Тоннаж',va,vb,'кг');
        }else content='<small>Недостаточно данных для сравнения результата.</small>';
        if(a.elapsed!=null&&b.elapsed!=null)content+=ftCompareSummary('Время работы',a.elapsed,b.elapsed,'сек');
        return '<details class="ft-compare-ex"><summary>'+title+'</summary><div class="ft-compare-ex-body">'+content+'</div></details>';
    }).join('');
    return '<div class="ft-compare-dates"><span>Предыдущая: '+escapeHtml(ftCompareDate(prior))+'</span><span>Текущая: '+escapeHtml(ftCompareDate(current))+'</span></div>'+
        (current.isDeload!==prior.isDeload?'<small class="ft-compare-notice">Разгрузочная и обычная тренировки: нагрузка отличается.</small>':'')+
        ftCompareSummary('Длительность',current.totalDuration??null,prior.totalDuration??null,'сек')+
        ftCompareSummary('Работа',current.workTime??null,prior.workTime??null,'сек')+
        ftCompareSummary('Отдых',FTComparison.rest(current),FTComparison.rest(prior),'сек')+
        '<div class="ft-compare-exercises">'+(rows||'<small>Нет данных по упражнениям.</small>')+'</div>';
}
function ftComparisonFinish(record){
    const prior=FTComparison.previous(record,DB.history);if(!prior)return '';
    return '<details class="finish-section-details ft-compare-card"><summary>Сравнение с прошлой тренировкой</summary><div class="finish-section-body">'+ftCompareMarkup(record,prior)+'</div></details>';
}
function openWorkoutComparison(id){
    const current=DB.history.find(r=>r.id===id);if(!current)return;
    const candidates=FTComparison.candidates(current,DB.history);
    if(!candidates.length){showToast('Нет другой записи этой тренировки');return;}
    const ov=document.createElement('div');ov.className='notif-side-overlay';
    ov.innerHTML='<div class="notif-side-sheet result-history-sheet ft-comparison-sheet" role="dialog" aria-modal="true" aria-label="Сравнение тренировок"><div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div><h2 class="sheet-title">Сравнение тренировок</h2><div class="sheet-scroll-area"><div class="setting-item"><label for="ft-compare-select">Запись для сравнения</label><select class="input" id="ft-compare-select">'+candidates.map((r,i)=>'<option value="'+i+'">'+escapeHtml(ftCompareDate(r)+(r.isDeload?' · разгрузка':''))+'</option>').join('')+'</select></div><div data-compare-body></div><details class="ft-compare-card" data-trend><summary>Динамика упражнения</summary><div class="setting-item"><label for="ft-compare-exercise">Упражнение</label><select class="input" id="ft-compare-exercise"></select></div><div data-trend-body></div></details></div><button class="btn sheet-btn-cancel" data-close>Закрыть</button></div>';
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'),ov);
    ov.querySelector('[data-close]').onclick=()=>ov.remove();
    ov.addEventListener('click',e=>{if(e.target===ov)ov.remove();});
    const selector=ov.querySelector('#ft-compare-select'),prior=FTComparison.previous(current,DB.history);
    if(prior)selector.value=String(candidates.indexOf(prior));
    const show=()=>{ov.querySelector('[data-compare-body]').innerHTML=ftCompareMarkup(current,candidates[Number(selector.value)]);};
    selector.onchange=show;show();
    const rows=FTComparison.rows(current),exselect=ov.querySelector('#ft-compare-exercise');
    exselect.innerHTML=rows.map((r,i)=>'<option value="'+i+'">'+escapeHtml(r.displayName||r.name)+'</option>').join('');
    const trend=()=>{const r=rows[Number(exselect.value)],body=ov.querySelector('[data-trend-body]');if(!r){body.textContent='Нет данных';return;}
        const records=[current,...candidates].filter(x=>!!x.isDeload===!!current.isDeload).sort((a,b)=>new Date(a.startTime)-new Date(b.startTime)).slice(-10);
        const pts=records.map(record=>{const pair=record===current?r:FTComparison.pairs(current,record)[Number(exselect.value)]?.prior;return {record,v:FTComparison.comparable(r,pair)?FTComparison.metric(pair):null};}).filter(x=>x.v!=null);
        const max=Math.max(1,...pts.map(x=>x.v));body.innerHTML=pts.length<2?'<small>Недостаточно сопоставимых результатов.</small>':pts.map(({record,v})=>'<div class="ft-compare-bar-row"><span>'+escapeHtml(new Date(record.startTime).toLocaleDateString('ru-RU',{day:'numeric',month:'short'}))+'</span><div class="ft-compare-track"><i class="current" style="width:'+v/max*100+'%"></i></div><b>'+ftCompareValue(v,r.type==='time'?'сек':'повт.')+'</b></div>').join('');
    };exselect.onchange=trend;trend();
}
/* @ft-end b096 */
