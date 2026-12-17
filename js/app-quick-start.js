/* Fit Trainer Pro — Быстрые тренировки и интервальные пресеты.
 * Classic script: declarations only. Shared state and startup remain in app.js.
 * Keep inline-handler compatibility until the next modularization stage. */

/* @ft-start b072 */
function _quickStartToggleIcon(collapsed) {
    return collapsed
        ? '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>';
}
function toggleQuickStart() {
    const body = document.getElementById('quick-start-body');
    const btn = document.getElementById('quick-start-toggle-btn');
    if (!body) return;
    const collapsed = body.style.display === 'none';
    const nextCollapsed = !collapsed;
    body.style.display = nextCollapsed ? 'none' : 'grid';
    if (btn) {
        btn.innerHTML = _quickStartToggleIcon(nextCollapsed);
        btn.setAttribute('aria-label', nextCollapsed ? 'Развернуть' : 'Свернуть');
    }
    try {
        DB.settings.quickStartCollapsed = nextCollapsed;
        saveDB('settings');
    } catch(e) {}
}
function applyQuickStartCollapsed() {
    const body = document.getElementById('quick-start-body');
    const btn = document.getElementById('quick-start-toggle-btn');
    if (!body) return;
    const collapsed = !!(DB.settings && DB.settings.quickStartCollapsed);
    body.style.display = collapsed ? 'none' : 'grid';
    if (btn) {
        btn.innerHTML = _quickStartToggleIcon(collapsed);
        btn.setAttribute('aria-label', collapsed ? 'Развернуть' : 'Свернуть');
    }
}

// Независимые параметры раздела «Быстрый старт».
function getQuickStartSettings() {
    const old = DB.settings.quickStartPrefs;
    const legacy = FTCore.quickPrefs(old);
    // Materialize the separate profile once, retaining legacy effective defaults.
    const q = {...FTCore.scopeSnapshot(ftScopeGlobals(),legacy),profile:legacy.profile};
    DB.settings.quickStartPrefs = q;
    if (JSON.stringify(old) !== JSON.stringify(q)) saveDB('settings');
    if (![0,5,10,15,20,30].includes(Number(q.finalWarnSeconds))) q.finalWarnSeconds = 5;
    return q;
}
function saveQuickStartSettings() { saveDB('settings'); }
function setQuickStartProfile(profile) {
    const q = getQuickStartSettings();
    const presets = {
        standard: { autoStart:true, countdown:false, countdownDuration:3, soundMode:'beep', announceNumbers:true, announceWorkoutName:true, announceExerciseName:true, announceExerciseGoal:true, announceRestName:true, askReps:true, askWeight:false, continuousBeep:false, overtimeStopwatch:false, finalWarnSeconds:5, minuteBeep:false, minuteBeepInterval:60, showStartTime:false },
        automatic: { autoStart:true, countdown:true, countdownDuration:3, soundMode:'voice', announceNumbers:true, announceWorkoutName:true, announceExerciseName:true, announceExerciseGoal:true, announceRestName:true, askReps:true, askWeight:false, continuousBeep:true, overtimeStopwatch:true, finalWarnSeconds:5, minuteBeep:true, minuteBeepInterval:60, showStartTime:true }
    };
    q.profile = profile;
    if (presets[profile]) Object.assign(q, FTCore.quickDefaults, presets[profile], {profile, progressMode:'sets', resetCountdown: profile === 'automatic'});
    saveQuickStartSettings(); renderQuickStartSettingsSheet();
}
function updateQuickStartSetting(key, value) {
    const q = getQuickStartSettings();
    if (key === 'finalWarnEnabled') {
        if (value) {
            if (![5,10,15,20,30].includes(Number(q.finalWarnSeconds))) q.finalWarnSeconds = 5;
        } else {
            q.finalWarnSeconds = 0;
        }
    } else {
        q[key] = value;
    }
    q.profile = 'custom';
    saveQuickStartSettings();
    const badge = document.getElementById('quick-start-profile-current');
    if (badge) badge.textContent = 'Свой';
    ['standard','automatic','custom'].forEach(id => { const b = document.getElementById('quick-start-profile-' + id); if (b) b.style.border = id === 'custom' ? '2px solid var(--primary)' : '1px solid var(--border)'; });
    updateQuickStartDependentRows();
    // Перерисовать лист, чтобы чекбокс finalWarnEnabled и select синхронизировались
    if (key === 'finalWarnEnabled') try { renderQuickStartSettingsSheet(); } catch(e) {}
}

function updateQuickStartDependentRows() {
    const q = getQuickStartSettings();
    const countdownRow = document.getElementById('quick-start-countdown-duration');
    const minuteBeepRow = document.getElementById('quick-start-minute-beep-interval');
    const finalWarnRow = document.getElementById('quick-start-final-warn-seconds');
    if (countdownRow) countdownRow.hidden = !(q.countdown || q.resetCountdown);
    if (minuteBeepRow) minuteBeepRow.hidden = !q.minuteBeep;
    if (finalWarnRow) finalWarnRow.hidden = !(Number(q.finalWarnSeconds) > 0);
    document.querySelectorAll('#quick-start-settings-content [data-quick-mode]').forEach(row=>{
        row.hidden=row.dataset.quickMode!==q.soundMode;
        row.querySelectorAll('input,select').forEach(ctrl=>ctrl.disabled=row.hidden);
    });
    ftRefreshScopeUI();
}
function openQuickStartSettingsSheet() {
    if (hasOpenOverlay()) return;
    const ov = document.createElement('div'); ov.className = 'notif-side-overlay'; ov.id = 'quick-start-settings-overlay';
    ov.classList.add('quick-start-settings-overlay');
    ov.innerHTML = '<div class="notif-side-sheet quick-start-settings-sheet" role="dialog" aria-modal="true" aria-label="Настройки быстрого старта"><div id="quick-start-settings-content"></div><button class="btn sheet-btn-cancel" onclick="closeTopSheet(); notifySaved(&quot;✅ Настройки быстрого старта&quot;);">Готово</button></div>';
    document.body.appendChild(ov); setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', e => { if (e.target === ov) ov.remove(); });
    renderQuickStartSettingsSheet();
}
function renderQuickStartSettingsSheet() {
    const root = document.getElementById('quick-start-settings-content'); if (!root) return;
    const q = getQuickStartSettings();
    refreshVoices();
    const check = (key, title, desc='') => `<label ${key.startsWith('announce')?'data-quick-mode="voice"':''} style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 0;border-bottom:1px solid var(--border-soft);"><span style="min-width:0"><strong style="display:block;font-size:.92rem;font-weight:600">${title}</strong>${desc ? `<small style="color:var(--muted)">${desc}</small>` : ''}</span><input type="checkbox" ${q[key] ? 'checked' : ''} onchange="updateQuickStartSetting('${key}',this.checked)" style="width:22px;height:22px;accent-color:var(--primary);flex:0 0 auto"></label>`;
    root.innerHTML = `<h2 class="sheet-title quick-start-settings-title"><span>Настройки быстрого старта</span></h2>
      <p style="color:var(--muted);font-size:.84rem;margin:-4px 0 14px">Эти параметры хранятся отдельно и не меняют настройки обычных тренировок.</p>
      <div style="font-weight:700;margin:8px 0">Профиль</div>
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:7px;margin-bottom:16px">
        <button id="quick-start-profile-standard" class="menu-btn" style="padding:10px 5px;min-height:62px;border:${q.profile==='standard'?'2px solid var(--primary)':'1px solid var(--border)'}" onclick="setQuickStartProfile('standard')"><span>⚡</span><small>Стандартный</small></button>
        <button id="quick-start-profile-automatic" class="menu-btn" style="padding:10px 5px;min-height:62px;border:${q.profile==='automatic'?'2px solid var(--primary)':'1px solid var(--border)'}" onclick="setQuickStartProfile('automatic')"><span>🤖</span><small>Авто</small></button>
        <button id="quick-start-profile-custom" class="menu-btn" style="padding:10px 5px;min-height:62px;border:${q.profile==='custom'?'2px solid var(--primary)':'1px solid var(--border)'}" onclick="setQuickStartProfile('custom')"><span>🎛️</span><small>Свой</small></button>
      </div>
      <div style="font-weight:700;margin:8px 0">Запуск и отсчёт</div>
      ${check('autoStart','Автоматически запускать первый интервал','Не нужно нажимать «Старт» после открытия экрана')}
      ${check('countdown','Обратный отсчёт перед упражнением')}
      ${check('resetCountdown','Обратный отсчёт при сбросе')}
      ${check('wakeLock','Не выключать экран')}
      <label>Расчёт прогресса<select class="input" onchange="updateQuickStartSetting('progressMode',this.value)">${[['sets','По подходам'],['exercises','По упражнениям']].map(([v,t])=>`<option value="${v}" ${q.progressMode===v?'selected':''}>${t}</option>`).join('')}</select></label>
      <div id="quick-start-countdown-duration" class="quick-start-dependent-setting" ${q.countdown || q.resetCountdown ? '' : 'hidden'}><div style="padding:10px 0 14px"><label style="font-size:.88rem;color:var(--muted)">Длительность отсчёта</label><select class="input" style="margin-top:6px" onchange="updateQuickStartSetting('countdownDuration',parseInt(this.value))"><option value="3" ${q.countdownDuration===3?'selected':''}>3 секунды</option><option value="5" ${q.countdownDuration===5?'selected':''}>5 секунд</option><option value="10" ${q.countdownDuration===10?'selected':''}>10 секунд</option><option value="15" ${q.countdownDuration===15?'selected':''}>15 секунд</option><option value="20" ${q.countdownDuration===20?'selected':''}>20 секунд</option></select></div></div>
      <div style="font-weight:700;margin:8px 0">Звук и озвучивание</div>
      <div style="padding:8px 0 12px"><label style="font-size:.88rem;color:var(--muted)">Режим оповещений</label><select class="input" style="margin-top:6px" onchange="updateQuickStartSetting('soundMode',this.value)"><option value="beep" ${q.soundMode==='beep'?'selected':''}>🔔 Звуковые сигналы</option><option value="voice" ${q.soundMode==='voice'?'selected':''}>🗣 Голосовое озвучивание</option><option value="off" ${q.soundMode==='off'?'selected':''}>Без звука</option></select></div>
      <label data-quick-mode="voice">Скорость речи<select class="input" onchange="updateQuickStartSetting('voiceRate',Number(this.value))">${[0.8,1,1.3].map(v=>`<option value="${v}" ${q.voiceRate===v?'selected':''}>${v}×</option>`).join('')}</select></label>
      <label data-quick-mode="voice">Голос<select class="input" id="quick-start-voice" onchange="updateQuickStartSetting('voiceURI',this.value||null)"></select></label>
      <label data-quick-mode="beep">Звук сигнала<select class="input" onchange="updateQuickStartSetting('alarmSound',this.value)">${Object.entries(ALARM_SOUNDS).map(([k,v])=>`<option value="${k}" ${q.alarmSound===k?'selected':''}>${escapeHtml(v.name)}</option>`).join('')}</select></label>
      ${check('announceButtons','Озвучивать кнопки')}
      ${check('announceWorkoutName','Озвучивать название тренировки')}
      ${check('announceNumbers','Озвучивать номера упражнений и подходов')}
      ${check('announceExerciseName','Озвучивать название упражнения')}
      ${check('announceExerciseGoal','Озвучивать цель и время упражнения')}
      ${check('announceRestName','Озвучивать название отдыха')}
      ${check('askReps','Спрашивать количество повторов')}
      ${check('askWeight','Спрашивать вес')}
      ${check('minuteBeep','Периодический сигнал во время упражнения')}
      <div id="quick-start-minute-beep-interval" class="quick-start-dependent-setting" ${q.minuteBeep ? '' : 'hidden'}><div style="padding:10px 0 14px"><label style="font-size:.88rem;color:var(--muted)">Интервал сигнала</label><select class="input" style="margin-top:6px" onchange="updateQuickStartSetting('minuteBeepInterval',parseInt(this.value))"><option value="15" ${q.minuteBeepInterval===15?'selected':''}>Каждые 15 секунд</option><option value="30" ${q.minuteBeepInterval===30?'selected':''}>Каждые 30 секунд</option><option value="60" ${q.minuteBeepInterval===60?'selected':''}>Каждую минуту</option><option value="120" ${q.minuteBeepInterval===120?'selected':''}>Каждые 2 минуты</option><option value="300" ${q.minuteBeepInterval===300?'selected':''}>Каждые 5 минут</option><option value="600" ${q.minuteBeepInterval===600?'selected':''}>Каждые 10 минут</option></select></div></div>
      ${check('continuousBeep','Повторять сигнал, когда время вышло','Сигнал продолжается до перехода дальше')}
      <div style="font-weight:700;margin:8px 0">Таймеры</div>
      ${check('overtimeStopwatch','Секундомер после «время вышло»','Если выкл — на экране 0:00; если вкл — счёт вверх')}
      <label style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:11px 0;border-bottom:1px solid var(--border-soft);"><span style="min-width:0"><strong style="display:block;font-size:.92rem;font-weight:600">Предупреждение до конца</strong><small style="color:var(--muted)">Подсветка таймера и сигнал за несколько секунд до окончания</small></span><input type="checkbox" ${Number(q.finalWarnSeconds)>0 ? 'checked' : ''} onchange="updateQuickStartSetting('finalWarnEnabled',this.checked)" style="width:22px;height:22px;accent-color:var(--primary);flex:0 0 auto"></label>
      <div id="quick-start-final-warn-seconds" class="quick-start-dependent-setting" ${Number(q.finalWarnSeconds)>0 ? '' : 'hidden'}><div style="padding:10px 0 14px"><label style="font-size:.88rem;color:var(--muted)">За сколько секунд</label><select class="input" style="margin-top:6px" onchange="updateQuickStartSetting('finalWarnSeconds',parseInt(this.value))"><option value="5" ${Number(q.finalWarnSeconds)===5||Number(q.finalWarnSeconds)===0?'selected':''}>5 сек</option><option value="10" ${Number(q.finalWarnSeconds)===10?'selected':''}>10 сек</option><option value="15" ${Number(q.finalWarnSeconds)===15?'selected':''}>15 сек</option><option value="20" ${Number(q.finalWarnSeconds)===20?'selected':''}>20 сек</option><option value="30" ${Number(q.finalWarnSeconds)===30?'selected':''}>30 сек</option></select></div></div>
      <div style="font-weight:700;margin:8px 0">Отображение</div>
      ${check('showStartTime','Показывать время начала тренировки')}
      ${check('largeRunControls','Крупные кнопки управления')}
      ${check('showVolumeStats','Показывать объём нагрузки')}
      ${check('confirmSkipExercise','Подтверждать пропуск упражнения')}
      ${check('showLastExercise','Показывать прошлый результат')}
      ${check('autoFillReps','Подставлять прошлые повторы')}
      ${check('autoFillWeight','Подставлять прошлый вес')}
      ${check('trackPRs','Отслеживать личные рекорды')}
      ${check('smartProgression','Умная прогрессия нагрузки','Для упражнений с заданной целью повторений')}
      ${check('skipWarmup','Пропускать разминку при автозапуске')}
      ${check('roundWeight','Округлять вес')}

      ${ftScopeExtraMarkup('quick',q)}
      <p style="font-size:.78rem;color:var(--muted);margin:12px 0 0">Активный профиль: <strong id="quick-start-profile-current">${q.profile==='custom'?'Свой':q.profile==='automatic'?'Автоматический':'Стандартный'}</strong>. Изменение любого параметра автоматически переключает профиль на «Свой».</p>`;
    const voiceSelect = document.getElementById('quick-start-voice');
    if (voiceSelect) {
        voiceSelect.add(new Option('Системный голос',''));
        for (const v of availableVoices) voiceSelect.add(new Option(v.name+' ('+v.lang+')',v.voiceURI));
        if(typeof FTLocalVoice!=='undefined') for(const v of FTLocalVoice.options()) voiceSelect.add(new Option(v.name,v.voiceURI));
        if (q.voiceURI && !Array.from(voiceSelect.options).some(o=>o.value===q.voiceURI)) voiceSelect.add(new Option('Сохранённый голос',q.voiceURI));
        voiceSelect.value = q.voiceURI || '';
    }
    updateQuickStartDependentRows();
}
function getQuickStartWorkoutSettings() {
    const {profile, autoStart, ...settings} = getQuickStartSettings();
    return settings;
}

async function quickStartPreset(type) {
    if(typeof FTLocalVoice!=='undefined') FTLocalVoice.unlock();
    if (importStaging || startWorkoutInProgress || pendingRunDiscard) return;
    startWorkoutInProgress = true;
    try {
    ensureNoStuckRunState();
    if (isWorkoutActive()) {
        showToast('⚠️ Тренировка уже запущена');
        return;
    }
    if (runState?._finishSaving) return;
    if (runState) forceClearRunState(true);
    if (type === 'custom') { openQuickTimerSheet(); return; }

    // Если есть сохранённая незавершённая (в т.ч. быстрый старт) — спросить как в обычных
    const saved = loadSavedRunState();
    if (saved && saved.workoutId && saved.phase && saved.phase !== 'finish' &&
        ['ready','work','rest','countdown','warmup'].includes(saved.phase)) {
        const ageSec = saved.savedAt ? (Date.now() - saved.savedAt) / 1000 : 0;
        const age = saved.savedAt ? ` (${formatAge(ageSec)})` : '';
        const choice = await showStartNewConfirm(saved, age);
        if (choice === 'resume') {
            const current = loadSavedRunState();
            if (current && current.startTime === saved.startTime && current.workoutId === saved.workoutId) restoreRunState(current);
            return;
        }
        if (choice === 'discard') { if (await confirmRunDiscardWindow(saved)) { clearSavedRunState(); disableExitProtection(); updateNotifGrabber(); renderHomeTodayBanner(); showToast('Тренировка отменена'); } return; }
        if (choice === 'new') { if (!await confirmRunDiscardWindow(saved)) return; clearSavedRunState(); disableExitProtection(); showToast('▶ Новая тренировка'); }
        else { return; }
    }

    const quickPrefs = getQuickStartSettings();
    let workout = null;
    if (type === 'tabata') {
        workout = { id: Date.now(), name: 'Tabata ⚡', autoStart: quickPrefs.autoStart, exercises: [] };
        for (let i = 0; i < 8; i++) {
            workout.exercises.push({ kind: 'exercise', name: 'Раунд ' + (i+1), type: 'timer', timerDuration: 20 });
            if (i < 7) workout.exercises.push({ kind: 'rest', restType: 'rest', duration: 10 });
        }
    } else if (type === 'emom') {
        workout = { id: Date.now(), name: 'EMOM 10 мин', autoStart: quickPrefs.autoStart, exercises: [] };
        for (let i = 0; i < 10; i++) {
            workout.exercises.push({ kind: 'exercise', name: 'Минута ' + (i+1), type: 'timer', timerDuration: 50 });
            if (i < 9) workout.exercises.push({ kind: 'rest', restType: 'rest', duration: 10 });
        }
    } else if (type === 'hiit4020') {
        workout = { id: Date.now(), name: 'HIIT 40/20', autoStart: quickPrefs.autoStart, exercises: [] };
        for (let i = 0; i < 8; i++) {
            workout.exercises.push({ kind: 'exercise', name: 'Работа ' + (i+1), type: 'timer', timerDuration: 40 });
            if (i < 7) workout.exercises.push({ kind: 'rest', restType: 'rest', duration: 20 });
        }
    } else if (type === 'custom') {
        openQuickTimerSheet();
        return;
    }
    if (workout) {
        // Быстрые интервалы должны переходить дальше без режима «время вышло».
        workout.quickStart = true;
        workout.settings = { ...(workout.settings || {}), ...getQuickStartWorkoutSettings() };
        startTempWorkout(workout);
    }
    } finally { startWorkoutInProgress = false; }
}

function startTempWorkout(workout, origin = captureRunOrigin()) {
    if (importStaging || runState?._finishSaving) { showToast("Дождитесь окончания сохранения"); return; }
    if (loadSavedRunState()) { showToast("Сначала завершите или отмените сохранённую тренировку"); return; }
    ensureNoStuckRunState();
    if (isWorkoutActive()) {
        showToast('⚠️ Тренировка уже запущена');
        return;
    }
    if (runState) forceClearRunState();
    clearSavedRunState();

    // FULL runState object — same shape as startWorkout (critical for renderRun / timers)
    runState = {
        workout: workout,
        index: 0,
        phase: 'ready',
        currentSet: 1,
        restPhase: null,
        setResults: {},
        setWeights: {},
        exerciseNotes: {},
        workoutNoteDraft: '',
        currentExerciseWorkTime: 0,
        lastSetElapsed: 0,
        warmupFinished: false,
        warmupBeepPlayed: false,
        warmupMode: 'timer',
        warmupSeconds: 0,
        warmupDuration: 0,
        warmupElapsedBeforePause: 0,
        warmupStartTime: null,
        warmupPaused: false,
        countdownInterval: null,
        restOvertimeInterval: null,
        tickInterval: null,
        workStartTime: null,
        workElapsedBeforePause: 0,
        workPaused: false,
        restStartTime: null,
        restElapsedBeforePause: 0,
        restPaused: false,
        restDuration: 0,
        restBeepPlayed: false,
        restFinished: false,
        restOvertime: 0,
        restBannerMode: false,
        timerFinished: false,
        startTime: new Date(),
        totalWorkTime: 0,
        lastFinishedWorkElapsed: 0,
        exerciseTimes: [], restLog: [], restResetSeconds: 0,
        lastBeepTargetTime: undefined,
        setFinishing: false,
        countdownValue: 3,
        workoutNameAnnounced: false,
        _flowStarting: false,
        isMuted: false,
        timerBeepPlayed: false,
        isDeload: false,
        deloadPercent: 0,
        _removedExercises: [],
        isTemp: true
    };

    try {
        const titleEl = document.getElementById('run-title');
        if (titleEl) titleEl.innerText = workout.name || 'Быстрый старт';
    } catch(e) {}

    runReturnScreen = origin.screen;
    runState.returnOrigin = origin;
    acquireWakeLock();
    enableExitProtection();
    try { _restoreRunHeaderForNewWorkout(); } catch(e) {}
    if(typeof FTLocalVoice!=='undefined') FTLocalVoice.prepareRun();
    renderRun();
    showScreen('screen-run');
    saveRunState();
    if (workout.autoStart) scheduleReadyFlow(400);
}

function openQuickTimerSheet() {
    if (hasOpenOverlay()) return;
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay';
    ov.innerHTML = `<div class="notif-side-sheet">
        <div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div>
        <h2 class="sheet-title">🎯 Быстрый таймер</h2>
        <div style="display:flex; flex-direction:column; gap:10px;">
            <div>
                <label style="color:var(--muted); font-size:0.85rem;">Работа (сек)</label>
                <input type="number" id="qt-work" class="input" value="40" min="5" max="600" style="margin:4px 0 0;">
            </div>
            <div>
                <label style="color:var(--muted); font-size:0.85rem;">Отдых (сек)</label>
                <input type="number" id="qt-rest" class="input" value="20" min="0" max="300" style="margin:4px 0 0;">
            </div>
            <div>
                <label style="color:var(--muted); font-size:0.85rem;">Раундов</label>
                <input type="number" id="qt-rounds" class="input" value="8" min="1" max="50" style="margin:4px 0 0;">
            </div>
            <div>
                <label style="color:var(--muted); font-size:0.85rem;">Название (необяз.)</label>
                <input type="text" id="qt-name" class="input" placeholder="Мой интервал" style="margin:4px 0 0;">
            </div>
        </div>
        <button class="btn accent" onclick="startCustomQuickTimer()">▶ Старт</button>
        <button class="btn sheet-btn-cancel" onclick="closeTopSheetCancel()">Отмена</button>
    </div>`;
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
}

async function startCustomQuickTimer() {
    if(typeof FTLocalVoice!=='undefined') FTLocalVoice.unlock();
    if (importStaging || startWorkoutInProgress || isWorkoutActive() || runState?._finishSaving) return;
    startWorkoutInProgress = true;
    try {
    const workValue = parseInt(document.getElementById('qt-work')?.value, 10);
    const restValue = parseInt(document.getElementById('qt-rest')?.value, 10);
    const roundsValue = parseInt(document.getElementById('qt-rounds')?.value, 10);
    const work = Math.min(600, Math.max(5, Number.isFinite(workValue) ? workValue : 40));
    // Ноль — допустимая длительность отдыха: не подменяем его значением по умолчанию.
    const rest = Math.min(300, Math.max(0, Number.isFinite(restValue) ? restValue : 20));
    const rounds = Math.max(1, Math.min(50, Number.isFinite(roundsValue) ? roundsValue : 8));
    const name = (document.getElementById('qt-name')?.value || '').trim() || `Интервал ${work}/${rest}`;
    closeTopSheet();
    const workout = {
        id: Date.now(),
        name: name,
        autoStart: getQuickStartSettings().autoStart,
        quickStart: true,
        settings: getQuickStartWorkoutSettings(),
        exercises: []
    };
    for (let i = 0; i < rounds; i++) {
        workout.exercises.push({ kind: 'exercise', name: `Раунд ${i+1}`, type: 'timer', timerDuration: work });
        if (i < rounds - 1 && rest > 0) {
            workout.exercises.push({ kind: 'rest', restType: 'rest', duration: rest });
        }
    }
    const saved = loadSavedRunState();
    if (saved) {
        const choice = await showStartNewConfirm(saved, '');
        if (choice === 'resume') {
            const current = loadSavedRunState();
            if (current && current.startTime === saved.startTime && current.workoutId === saved.workoutId) restoreRunState(current);
            return;
        }
        if (choice === 'discard') { if (await confirmRunDiscardWindow(saved)) { clearSavedRunState(); disableExitProtection(); updateNotifGrabber(); renderHomeTodayBanner(); showToast('Тренировка отменена'); } return; }
        if (choice !== 'new' || importStaging || isWorkoutActive()) return;
        if (!await confirmRunDiscardWindow(saved)) return;
        clearSavedRunState();
    }
    startTempWorkout(workout);
    } finally { startWorkoutInProgress = false; }
}
/* @ft-end b072 */
