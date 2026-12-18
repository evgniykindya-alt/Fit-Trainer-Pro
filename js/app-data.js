/* Fit Trainer Pro — Хранилище, целостность данных и резервные копии.
 * Classic script: declarations only. Shared state and startup remain in app.js.
 * Keep inline-handler compatibility until the next modularization stage. */

/* @ft-start b003 */
function checkStorageAvailable() {
    try { localStorage.setItem('__ft_test__', '1'); localStorage.removeItem('__ft_test__'); return true; }
    catch(e) { return false; }
}
/* @ft-end b003 */

/* @ft-start b005 */
function restoreDeletedRows(key, order, removed) {
    const current = DB[key];
    for (const row of removed) {
        if (current.some(x => x.id === row.id)) continue;
        const pos = order.findIndex(x => x.id === row.id);
        const next = order.slice(pos + 1).find(x => current.some(y => y.id === x.id));
        const prev = order.slice(0, pos).reverse().find(x => current.some(y => y.id === x.id));
        const at = next ? current.findIndex(x => x.id === next.id) : prev ? current.findIndex(x => x.id === prev.id) + 1 : Math.min(pos, current.length);
        current.splice(at, 0, row);
    }
}
/* @ft-end b005 */

/* @ft-start b007 */
function writeAuxLog(key, value) {
    if (auxReady) {
        auxLogs.set(key, value);
        return FTHistoryStore.write(key, value).then(() => true, e => { console.error(e); showToast("Не удалось сохранить журнал", 5000); return false; });
    }
    return Promise.resolve(Storage.set(key, value));
}
async function initAuxLogs() {
    for (const key of ["ft_error_log", "ft_notif_history"]) {
        const disk = await FTHistoryStore.read(key);
        const value = Array.isArray(disk) ? disk : readStoredArray(key);
        await FTHistoryStore.write(key, value);
        auxLogs.set(key, value);
    }
    auxReady = true;
}
function readStoredArray(key) {
    if (auxReady && auxLogs.has(key)) return auxLogs.get(key).filter(item => item && typeof item === "object" && !Array.isArray(item));
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return [];
        const value = JSON.parse(raw);
        return Array.isArray(value)
            ? value.filter(item => item && typeof item === 'object' && !Array.isArray(item))
            : [];
    } catch (e) {
        console.warn('[Storage.array]', key, e);
        return [];
    }
}
/* @ft-end b007 */

/* @ft-start b010 */
function calcSessionVolume(setResults, setWeights) {
    let vol = 0;
    if (!setResults || typeof setResults !== 'object') return 0;
    Object.keys(setResults).forEach(k => {
        const sets = setResults[k];
        if (!Array.isArray(sets)) return;
        const weights = (setWeights && setWeights[k]) || [];
        sets.forEach((reps, i) => {
            const r = Number(reps) || 0;
            const w = Number(weights[i]) || 0;
            if (r > 0 && w > 0) vol += r * w;
        });
    });
    return vol;
}
function getRecordVolume(r) {
    if (!r) return 0;
    if (typeof r.totalVolume === 'number' && r.totalVolume > 0) return r.totalVolume;
    return calcSessionVolume(r.setResults, r.setWeights);
}
/** Проверка и лёгкая починка данных (дубликаты, битые записи, застрявшая тренировка). */
function runDataIntegrityCheck(showResult) {
    const report = { historyRemoved: 0, historyDupes: 0, measurementsDupes: 0, workoutsFixed: 0, stuckCleared: false };
    try {
        // Застрявшая тренировка в памяти / localStorage
        try {
            if (typeof ensureNoStuckRunState === 'function') ensureNoStuckRunState();
            const saved = typeof loadSavedRunState === 'function' ? loadSavedRunState() : null;
            if (saved && saved.phase === 'finish') {
                if (typeof clearSavedRunState === 'function') clearSavedRunState();
                report.stuckCleared = true;
            }
            if (runState && runState.phase === 'finish') {
                const onRun = document.getElementById('screen-run') && document.getElementById('screen-run').classList.contains('active');
                if (!onRun) {
                    if (typeof forceClearRunState === 'function') forceClearRunState(true);
                    report.stuckCleared = true;
                }
            }
        } catch (e) {}

        // История: только объекты с id и датой; убрать дубликаты id
        if (Array.isArray(DB.history)) {
            const seen = new Set();
            const cleaned = [];
            for (const r of DB.history) {
                if (!r || typeof r !== 'object') { report.historyRemoved++; continue; }
                if (!r.id || !r.startTime) { report.historyRemoved++; continue; }
                if (seen.has(r.id)) { report.historyDupes++; continue; }
                seen.add(r.id);
                if (typeof r.totalVolume !== 'number' || !(r.totalVolume > 0)) {
                    const v = calcSessionVolume(r.setResults, r.setWeights);
                    if (v > 0) r.totalVolume = v;
                }
                cleaned.push(r);
            }
            if (cleaned.length !== DB.history.length) {
                DB.history = cleaned;
                saveDB('history');
            }
        }

        // Замеры: дубликаты id
        if (Array.isArray(DB.measurements)) {
            const seen = new Set();
            const cleaned = [];
            for (const m of DB.measurements) {
                if (!m || typeof m !== 'object' || !m.id) { report.measurementsDupes++; continue; }
                if (seen.has(m.id)) { report.measurementsDupes++; continue; }
                seen.add(m.id);
                cleaned.push(m);
            }
            if (cleaned.length !== DB.measurements.length) {
                DB.measurements = cleaned;
                saveDB('measurements');
            }
        }

        // Тренировки: пустые имена
        if (Array.isArray(DB.workouts)) {
            DB.workouts.forEach(w => {
                if (w && (!w.name || !String(w.name).trim())) {
                    w.name = 'Без названия';
                    report.workoutsFixed++;
                }
                if (w && !Array.isArray(w.exercises)) {
                    w.exercises = [];
                    report.workoutsFixed++;
                }
            });
            if (report.workoutsFixed) saveDB('workouts');
        }
    } catch (e) {
        console.warn('[integrity]', e);
    }
    if (showResult) {
        const parts = [];
        if (report.historyRemoved) parts.push(`удалено битых записей истории: ${report.historyRemoved}`);
        if (report.historyDupes) parts.push(`дубликатов истории: ${report.historyDupes}`);
        if (report.measurementsDupes) parts.push(`дубликатов замеров: ${report.measurementsDupes}`);
        if (report.workoutsFixed) parts.push(`починено тренировок: ${report.workoutsFixed}`);
        if (report.stuckCleared) parts.push('сброшена застрявшая тренировка');
        showToast(parts.length ? ('🩺 ' + parts.join(' · ')) : '🩺 Данные в порядке', 4500);
    }
    return report;
}
/* @ft-end b010 */

/* @ft-start b018 */
function bufToB64(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin);
}
function b64ToBuf(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
}
async function deriveBackupKey(password, salt, iterations) {
    const enc = new TextEncoder();
    const baseKey = await crypto.subtle.importKey('raw', enc.encode(password), { name: 'PBKDF2' }, false, ['deriveKey']);
    return crypto.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations, hash: 'SHA-256' },
        baseKey,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
    );
}
async function encryptBackupData(jsonString, password) {
    if (!crypto || !crypto.subtle) throw new Error('Web Crypto недоступен в этом браузере');
    const iterations = 200000;
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await deriveBackupKey(password, salt, iterations);
    const enc = new TextEncoder();
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(jsonString));
    return {
        type: 'fit-trainer-backup-encrypted',
        version: 1,
        kdf: 'PBKDF2-SHA256',
        iterations,
        salt: bufToB64(salt),
        iv: bufToB64(iv),
        ciphertext: bufToB64(ciphertext),
        createdAt: new Date().toISOString()
    };
}
async function decryptBackupData(envelope, password) {
    try {
        if (!crypto || !crypto.subtle) return null;
        const iterations = envelope.iterations ?? 200000;
        if(!Number.isInteger(iterations)||iterations<10000||iterations>1000000||typeof envelope.salt!=='string'||typeof envelope.iv!=='string'||typeof envelope.ciphertext!=='string') return null;
        const salt = b64ToBuf(envelope.salt);
        const iv = b64ToBuf(envelope.iv);
        if(salt.byteLength!==16||iv.byteLength!==12) return null;
        const key = await deriveBackupKey(password, salt, iterations);
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, b64ToBuf(envelope.ciphertext));
        return new TextDecoder().decode(plain);
    } catch(e) { return null; }
}
function askBackupPassword(opts = {}) {
    return new Promise((resolve) => {
        const mode = opts.mode || 'decrypt';
        const title = opts.title || (mode === 'encrypt' ? 'Пароль для бэкапа' : 'Импорт бэкапа');
        const info = opts.info || '';
        const confirmText = opts.confirmText || (mode === 'encrypt' ? '🔒 Зашифровать' : '🔓 Расшифровать');
        const minLen = 8;
        const overlay = document.createElement('div');
        overlay.className = 'notif-side-overlay';
        overlay.innerHTML = `<div class="notif-side-sheet" style="padding-bottom: 20px;">
            <div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div>
            <h2 class="sheet-title" style="margin-bottom: 4px;">${escapeHtml(title)}</h2>
            ${info ? `<div class="sheet-info" style="margin-bottom: 8px; text-align:center; background: var(--card-2); border-radius: var(--r-sm); padding: 10px;"><div class="sheet-info-details" style="font-size: 0.85rem; color: var(--muted);">${escapeHtml(info)}</div></div>` : ''}
            <input type="password" id="bk-pass1" class="pw-field" placeholder="Пароль (минимум ${minLen} символов)" autocomplete="new-password" autocapitalize="off" spellcheck="false">
            ${mode === 'encrypt' ? `<input type="password" id="bk-pass2" class="pw-field" placeholder="Повторите пароль" autocomplete="new-password" autocapitalize="off" spellcheck="false">` : ''}
            <div class="pw-error" id="bk-error"></div>
            <div class="pw-hint">Пароль нигде не сохраняется. Если забудете — бэкап не восстановить.</div>
            <button class="btn accent" id="bk-ok" style="margin-top:8px;">${escapeHtml(confirmText)}</button>
            <button class="btn ghost" id="bk-cancel" style="margin-top:4px;">Отмена</button>
        </div>`;
        document.body.appendChild(overlay);
        setupSideSwipe(overlay.querySelector('.notif-side-sheet'), overlay);
        const p1 = overlay.querySelector('#bk-pass1');
        const p2 = overlay.querySelector('#bk-pass2');
        const errEl = overlay.querySelector('#bk-error');
        const okBtn = overlay.querySelector('#bk-ok');
        const cancelBtn = overlay.querySelector('#bk-cancel');
        setTimeout(() => { try { p1.focus(); } catch(e) {} }, 100);
        const finish = (val) => {
            const s = overlay.querySelector('.notif-side-sheet');
            if (s) s.style.transform = 'translateX(100%)';
            overlay.style.opacity = '0';
            setTimeout(() => { try { overlay.remove(); } catch(e) {} resolve(val); }, 200);
        };
        const submit = () => {
            const v1 = p1.value || '';
            if (v1.length < minLen) { errEl.textContent = `Минимум ${minLen} символов`; return; }
            if (mode === 'encrypt') {
                const v2 = p2 ? (p2.value || '') : '';
                if (v1 !== v2) { errEl.textContent = 'Пароли не совпадают'; return; }
            }
            finish(v1);
        };
        okBtn.onclick = submit;
        cancelBtn.onclick = () => finish(null);
        p1.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); if (mode === 'encrypt' && p2) p2.focus(); else submit(); }
            if (e.key === 'Escape') { e.preventDefault(); finish(null); }
        });
        if (p2) p2.addEventListener('keydown', (e) => {
            if (e.key === 'Enter') { e.preventDefault(); submit(); }
            if (e.key === 'Escape') { e.preventDefault(); finish(null); }
        });
        overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(null); });
    });
}
/* @ft-end b018 */

/* @ft-start b019 */
async function initHistoryStorage() {
    try {
        const loaded = await FTHistoryStore.init(DB);
        try { await initRunJournal(); } catch(e) { showToast("⚠️ Резервное хранилище активной тренировки недоступно", 6000); }
        loaded.settings = Object.assign({}, DB.settings, loaded.settings);
        Object.assign(DB, loaded);
        importStaging = true;
        try { validateAndMigrateDB(); await FTHistoryStore.writeAll(DB); } finally { importStaging = false; }
        historyStoreReady = true;
        // Only reconcile after the history has been successfully hydrated and persisted.
        // On failed storage, retain the active journal for recovery instead.
        if (FTRunJournal.completedRecord(loadSavedRunState(), DB.history)) clearSavedRunState();
        if (FTHistoryStore.isFallback()) showToast("⚠️ Используется резервное локальное хранилище", 8000);
        try { await initAuxLogs(); } catch(e) { console.error("Auxiliary storage", e); }
        invalidateActivityCache();
    } catch(e) {
        historyStoreReady = false;
        historyStoreFailed = true;
        showToast('⚠️ Ошибка хранилища. Сделайте резервную копию.', 8000);
    }
    applyTheme(); applyFontSize(); applyCompactWorkouts(); applyHomeMenuVisibility();
}
function saveDB(key) {
    if (importStaging) return Promise.resolve(false);
    if (['history','settings','programs','workouts','measurements'].includes(key)) setTimeout(ftSyncPushReminders,300);
    if (key === 'history') invalidateActivityCache();
    if (historyStoreReady) {
        return FTHistoryStore.write(key, DB[key]).then(() => true, e => { console.error(e); showToast(e.conflict ? '⚠️ Данные изменены в другой вкладке. Экспортируйте копию перед перезагрузкой.' : '⚠️ Данные не сохранены. Экспортируйте резервную копию.', 8000); return false; });
    }
    if (historyStoreFailed) { showToast('⚠️ Хранилище недоступно. Экспортируйте данные.', 6000); return Promise.resolve(false); }
    const ok = Storage.set('ft_' + key, DB[key]);
    if (!ok) showToast('⚠️ Не удалось сохранить. Сделайте резервную копию.', 6000);
    return Promise.resolve(ok);
}
/* @ft-end b019 */

/* @ft-start b030 */
function saveRunState() {
    if (typeof ftWatchSyncCurrent === "function") ftWatchSyncCurrent();
    ftSyncPushReminders();
    if (!runState || runState.phase === 'finish') return;
    const savedAtTs = Date.now();
    const timerNow = nowMs();
    const countdownMs = runState.phase === 'countdown' ? FTRunJournal.countdownRemaining(runState, savedAtTs, performance.now(), document.hidden || !!runState.countdownWasHidden) : null;
    const snapshot = {
        workoutId: runState.workout.id, workoutName: runState.workout.name,
        returnOrigin: runState.returnOrigin ? JSON.parse(JSON.stringify(runState.returnOrigin)) : null,
        index: runState.index, phase: runState.phase,
        progressionSeen: [...(runState.progressionSeen || [])],
        smartSeen: [...(runState.smartSeen || [])], smartRestOffer: runState.smartRestOffer || null, smartMeasured: {...(runState.smartMeasured||{})},
        resetCountdownPhase: runState.phase === 'countdown' ? runState.resetCountdownPhase || null : null,
        countdownValue: countdownMs === null ? null : Math.ceil(countdownMs / 1000),
        countdownRemainingMs: countdownMs,
        workPushAttempt: runState.workPushAttempt || null, restPushAttempt: runState.restPushAttempt || null, warmupPushAttempt: runState.warmupPushAttempt || null,
        workDuration: runState.workDuration,
        currentSet: runState.currentSet || 1,
        restPhase: runState.restPhase || null,
        setResults: JSON.parse(JSON.stringify(runState.setResults || {})),
        setGoalResults: JSON.parse(JSON.stringify(runState.setGoalResults || {})),
        setWeights: JSON.parse(JSON.stringify(runState.setWeights || {})),
        exerciseNotes: JSON.parse(JSON.stringify(runState.exerciseNotes || {})),
        workoutNoteDraft: runState.workoutNoteDraft || '',
        currentExerciseWorkTime: runState.currentExerciseWorkTime || 0,
        lastSetElapsed: runState.lastSetElapsed || 0,
        warmupFinished: !!runState.warmupFinished,
        warmupBeepPlayed: !!runState.warmupBeepPlayed,
        warmupMode: runState.warmupMode || 'timer',
        warmupSeconds: runState.warmupSeconds || 0,
        warmupDuration: runState.warmupDuration || 0,
        warmupElapsedBeforePause: FTRunJournal.elapsed(runState, 'warmup', timerNow),
        startTime: runState.startTime instanceof Date ? runState.startTime.getTime() : (runState.startTime || Date.now()),
        totalWorkTime: runState.totalWorkTime,
        exerciseTimes: [...(runState.exerciseTimes || [])],
        restLog: structuredRestLog(runState.restLog), restLogPartial: !!runState.restLogPartial, restResetSeconds: 0,
        lastFinishedWorkElapsed: runState.lastFinishedWorkElapsed,
        workElapsedBeforePause: FTRunJournal.elapsed(runState, 'work', timerNow),
        restElapsedBeforePause: FTRunJournal.elapsed(runState, 'rest', timerNow),
        restDuration: runState.restDuration, restFinished: runState.restFinished,
        restBeepPlayed: !!runState.restBeepPlayed,
        restBannerMode: !!runState.restBannerMode,
        timerFinished: !!runState.timerFinished,
        timerBeepPlayed: !!runState.timerBeepPlayed,
        isMuted: runState.isMuted || false,
        isDeload: runState.isDeload || false,
        deloadPercent: runState.deloadPercent ?? 35,
        removedExercises: JSON.parse(JSON.stringify(runState._removedExercises || [])),
        isTemp: !!runState.isTemp,
        // Для быстрых стартов сохраняем полный объект тренировки (её нет в DB.workouts)
        workoutSnapshot: JSON.parse(JSON.stringify(runState.workout)),
        savedAt: savedAtTs
    };
    lastRunCheckpoint = timerNow;
    persistRunJournal(snapshot);
}
function readLocalRunJournal() {
    try { const raw = localStorage.getItem(RUN_STATE_KEY); return raw ? FTRunJournal.normalize(JSON.parse(raw)) : null; } catch(e) { return null; }
}
/* @ft-end b030 */

/* @ft-start b031 */
async function initRunJournal() {
    const disk = await FTHistoryStore.read('activeRun');
    activeRunJournal = FTRunJournal.latest(readLocalRunJournal(), disk);
    runJournalReady = true;
    if (activeRunJournal) await FTHistoryStore.write('activeRun', activeRunJournal);
}
function persistRunJournal(snapshot) {
    activeRunJournal = FTRunJournal.next(FTRunJournal.latest(activeRunJournal, readLocalRunJournal()), snapshot);
    let localOK = false;
    try { localStorage.setItem(RUN_STATE_KEY, JSON.stringify(activeRunJournal)); localOK = true; } catch(e) {}
    const warn = () => { if (!runStateSaveQuotaRetryDone) { runStateSaveQuotaRetryDone = true; showToast('⚠️ Не удалось сохранить текущую тренировку. История не удалена.', 6000); } };
    if (localOK) runStateSaveQuotaRetryDone = false;
    if (runJournalReady) FTHistoryStore.write('activeRun', activeRunJournal).then(() => { runStateSaveQuotaRetryDone = false; }, () => { if (!localOK) warn(); });
    else if (!localOK) warn();
}
function clearSavedRunState() { if (loadSavedRunState()) persistRunJournal(null); if (typeof FTWatch !== "undefined" && isPrimaryTab) FTWatch.sync(null,0); ftSyncPushReminders(); }
function loadSavedRunState() { return FTRunJournal.latest(activeRunJournal, readLocalRunJournal())?.snapshot || null; }
/* @ft-end b031 */

/* @ft-start b077 */
function showErrorLog() {
    const log = readStoredArray('ft_error_log');
    if (log.length === 0) { showToast('Ошибок нет'); return; }
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay';
    ov.innerHTML = `<div class="notif-side-sheet" style="max-height:80vh;"><div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div><h2 class="sheet-title">Лог ошибок (${log.length})</h2><div style="flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:6px; font-size:0.8rem;">${log.slice().reverse().map(e => `<div style="background:var(--card-2); border-radius:8px; padding:8px 10px;"><div style="color:var(--muted); font-size:0.7rem;">${new Date(e.ts).toLocaleString('ru-RU')}</div><div style="color:var(--danger); margin-top:2px; word-break:break-word;">${escapeHtml(e.msg)}</div>${e.src ? `<div style="color:var(--muted-2); font-size:0.7rem; margin-top:2px;">${escapeHtml(e.src)}:${e.line}</div>` : ''}</div>`).join('')}</div><button class="btn danger" onclick="clearErrorLog()">🗑 Очистить лог</button><button class="btn sheet-btn-cancel" onclick="closeTopSheet()">Закрыть</button></div>`;
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
}
async function clearErrorLog() { const backup = readStoredArray('ft_error_log').slice(); if (!await writeAuxLog('ft_error_log', [])) return; closeTopSheet(); updateErrorLogInfo(); showUndoToast('Лог очищен', async () => { await writeAuxLog('ft_error_log', [...backup, ...readStoredArray('ft_error_log')]); updateErrorLogInfo(); }); }
function updateErrorLogInfo() {
    const el = document.getElementById('error-log-info');
    if (!el) return;
    try {
        const log = readStoredArray('ft_error_log');
        if (log.length === 0) { el.innerHTML = '✅ Ошибок нет'; }
        else { el.innerHTML = `⚠️ <a href="#" onclick="showErrorLog(); return false;" style="color:var(--danger); text-decoration:underline;">Ошибок в логе: ${log.length}</a>`; }
    } catch(e) { el.textContent = ''; }
}
/* @ft-end b077 */

/* @ft-start b081 */
function _markBackupDone() {
    DB.settings.lastBackupAt = Date.now();
    DB.settings.lastBackupRecordCount = DB.history.length;
    saveDB('settings');
    try { updateBackupInfo(); } catch(e) {}
}
function _downloadJsonBlob(obj, filename) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
}
async function exportData() {
    try {
        const payload = JSON.parse(JSON.stringify({ workouts: DB.workouts, templates: DB.templates, programs: DB.programs, history: DB.history, measurements: DB.measurements, settings: DB.settings, exportedAt: new Date().toISOString() }));
        const password = await askBackupPassword({ mode: 'encrypt', title: 'Пароль для бэкапа', info: 'Файл будет зашифрован. Пароль понадобится при импорте.', confirmText: '🔒 Зашифровать' });
        if (!password) return;
        let envelope;
        try { envelope = await encryptBackupData(JSON.stringify(payload), password); }
        catch(e) { showToast('Ошибка шифрования: ' + (e.message || e), 4000); return; }
        _downloadJsonBlob(envelope, `fit-trainer-backup-${new Date().toISOString().slice(0,10)}.enc.json`);
        _markBackupDone();
        showToast('💾 Бэкап сохранён', 3500);
    } catch(e) { showToast('Ошибка: ' + (e.message || e), 4000); }
}
/** Полный бэкап без пароля — удобно для личного архива. */
async function exportDataPlain() {
    try {
        const ok = await customConfirm('Сохранить бэкап БЕЗ пароля?\n\nФайл можно открыть любым редактором.', {
            title: 'Бэкап без пароля', warningText: 'Это небезопасно: данные не зашифрованы. Любой, кто получит файл, сможет их прочитать.', okText: '📄 Скачать JSON', cancelText: 'Отмена', danger: false
        });
        if (!ok) return;
        const payload = {
            type: 'fit-trainer-backup',
            workouts: DB.workouts, templates: DB.templates, programs: DB.programs,
            history: DB.history, measurements: DB.measurements, settings: DB.settings,
            exportedAt: new Date().toISOString()
        };
        _downloadJsonBlob(payload, `fit-trainer-backup-${new Date().toISOString().slice(0,10)}.json`);
        _markBackupDone();
        showToast('📄 JSON-бэкап сохранён', 3500);
    } catch (e) { showToast('Ошибка: ' + (e.message || e), 4000); }
}
function importData(event) {
    const file = event.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = e => importDataFromJson(e.target.result);
    reader.onerror = () => showToast('Не удалось прочитать файл');
    reader.readAsText(file);
    event.target.value = '';
}
/* @ft-end b081 */
