/* Fit Trainer Pro — Платформа, управление вкладками и общие UI-компоненты.
 * Classic script: declarations only. Shared state and startup remain in app.js.
 * Keep inline-handler compatibility until the next modularization stage. */

/* @ft-start b001 */
function updateFooter() {
    const el = document.getElementById('app-footer');
    if (!el) return;
    let modeText, isError = false;
    if (!navigator.onLine) { modeText = 'офлайн режим'; }
    else if (swError) { modeText = 'ошибка кэша'; isError = true; }
    else { modeText = 'онлайн режим'; }
    el.textContent = `v${APP_VERSION} · ${modeText}`;
    el.classList.toggle('error', isError);
}

function isSafeToApplyAppUpdate() {
    // Не перезагружаем страницу во время тренировки или редактирования данных.
    const active = document.querySelector('.screen.active');
    if (!active) return false;
    if (active.id === 'screen-run' || active.id === 'screen-editor' || active.id === 'screen-program-editor') return false;
    if (runState && runState.phase !== 'finish') return false;
    if (runState?._finishSaving || startWorkoutInProgress || pendingRunDiscard || saveWorkoutInProgress || saveProgramInProgress || importInProgress || importStaging) return false;
    if (document.querySelector('.notif-side-overlay, .bottom-sheet-overlay, .multi-tab-warning')) return false;
    return true;
}

async function activateWaitingAppUpdate() {
    const reg = swRegistrationGlobal;
    if (!reg || !reg.waiting || !isSafeToApplyAppUpdate()) return false;
    try {
        if (historyStoreFailed || importInProgress) return false;
        if (historyStoreReady) await FTHistoryStore.flush();
        if (!isSafeToApplyAppUpdate()) return false;
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        return true;
    } catch (e) {
        console.warn('[SW] cannot activate waiting update', e);
        return false;
    }
}

async function checkForAppUpdate(waitMs=12000) {
    if (!('serviceWorker' in navigator) || !swRegistrationGlobal) return 'unavailable';
    try {
        if(swRegistrationGlobal.waiting)return isSafeToApplyAppUpdate()?'waiting':'deferred';
        await swRegistrationGlobal.update();
        // Большая сборка может загружаться дольше на мобильной сети.
        const installing = swRegistrationGlobal.installing;
        if (installing) {
            const state = await new Promise(resolve => {
                let timeout;
                const done = () => {
                    clearTimeout(timeout);
                    installing.removeEventListener('statechange', onState);
                    resolve(installing.state);
                };
                const onState = () => {
                    if (['installed','activated','redundant'].includes(installing.state)) done();
                };
                timeout = setTimeout(done, waitMs);
                installing.addEventListener('statechange', onState);
                onState();
            });
            if (state === 'redundant') return 'failed';
            if (state === 'installing' || state === 'parsed') return 'downloading';
        }
        if (swRegistrationGlobal.waiting) {
            return isSafeToApplyAppUpdate() ? 'waiting' : 'deferred';
        }
        return 'checked';
    } catch (e) {
        console.warn('[SW] update check failed', e);
        return 'offline';
    }
}

// Manual updates use the verified release cache, not a destructive cache reset.
async function installedAppVersion() {
    const controller=navigator.serviceWorker?.controller;
    if(!controller||typeof MessageChannel==='undefined')return null;
    return new Promise(resolve=>{
        const channel=new MessageChannel();
        const finish=value=>{clearTimeout(timer);channel.port1.close();resolve(value);};
        const timer=setTimeout(()=>finish(null),900);
        channel.port1.onmessage=e=>finish(/^\d+\.\d+\.\d+$/.test(e.data?.version)?e.data.version:null);
        try{controller.postMessage({type:'FT_APP_VERSION'},[channel.port2]);}catch(e){finish(null);}
    });
}
async function manualAppUpdate() {
    const button=document.getElementById('check-app-update'), status=document.getElementById('app-update-status');
    if(!button||!status||button.disabled)return;
    const say=message=>{status.textContent=message;};
    const safe=()=>isSafeToApplyAppUpdate()&&historyStoreReady&&!historyStoreFailed&&isPrimaryTab;
    const reload=async()=>{
        if(!safe())return false;
        // Flush pending settings/history writes and recheck after the asynchronous transaction.
        await FTHistoryStore.flush();
        if(!safe())return false;
        say('Обновление установлено. Открываем новую версию…');
        try{sessionStorage.setItem('ft_manual_update_from',APP_VERSION);}catch(e){}
        location.reload();
        return true;
    };
    button.disabled=true;
    try{
        say('Проверяем и загружаем обновления…');
        if(!('serviceWorker' in navigator)){say('Этот браузер не поддерживает обновление приложения.');return;}
        if(!swRegistrationGlobal)swRegistrationGlobal=await navigator.serviceWorker.getRegistration();
        const result=await checkForAppUpdate(60000);
        if(result==='waiting'){
            if(!safe()){say('Обновление скачано. Завершите текущую работу и повторите проверку.');return;}
            say('Устанавливаем обновление…');
            const service=navigator.serviceWorker, previous=service.controller;
            let onChange, timer;
            const changed=new Promise(resolve=>{
                onChange=()=>{if(service.controller&&service.controller!==previous)resolve(true);};
                service.addEventListener('controllerchange',onChange);
                timer=setTimeout(()=>resolve(false),30000);
            });
            try{
                if(!await activateWaitingAppUpdate()){say('Не удалось безопасно установить обновление. Повторите позже.');return;}
                onChange();
                const ok=await changed;
                if(!ok){say('Установка ещё не завершена. Повторите проверку позже.');return;}
                if(!await reload())say('Новая версия готова. Завершите текущую работу и повторите проверку.');
            }finally{clearTimeout(timer);service.removeEventListener('controllerchange',onChange);}
            return;
        }
        // An update may have activated in another tab, or while the user was editing.
        const version=await installedAppVersion();
        const newer=version&&version.split('.').map(Number).some((n,i,a)=>n>Number(APP_VERSION.split('.')[i])&&a.slice(0,i).every((v,j)=>v===Number(APP_VERSION.split('.')[j])));
        if(newer){if(!await reload())say('Новая версия готова. Завершите текущую работу и повторите проверку.');return;}
        const messages={deferred:'Обновление скачано. Установите после завершения текущей работы.',downloading:'Обновление ещё загружается. Повторите проверку немного позже.',failed:'Сборка ещё не готова. Текущая версия сохранена.',offline:'Не удалось связаться с сервером. Текущая версия сохранена.',unavailable:'Обновление пока недоступно.',checked:'Новых обновлений нет. Установлена v'+APP_VERSION+'.'};
        say(messages[result]||'Проверка завершена.');
    }catch(e){say('Не удалось безопасно обновить приложение. Данные не очищены.');}
    finally{button.disabled=false;}
}
function showManualUpdateResult() {
    let from=null;
    try{from=sessionStorage.getItem('ft_manual_update_from');sessionStorage.removeItem('ft_manual_update_from');}catch(e){}
    if(!from||runState&&runState.phase!=='finish')return;
    showScreen('screen-settings');
    ftOpenSettingsPage('about');
    const status=document.getElementById('app-update-status');
    if(status)status.textContent=from!==APP_VERSION?'Обновлено: v'+APP_VERSION:'Версия пока не изменилась. Повторите проверку.';
}
async function initServiceWorker() {
    if (!('serviceWorker' in navigator) || location.protocol === 'file:') return;
    try {
        // Сброс залипшего SW: откройте сайт с ?resetsw=1
        if (/[?&]resetsw=1\b/.test(location.search)) {
            try {
                const regs = await navigator.serviceWorker.getRegistrations();
                await Promise.all(regs.map((r) => r.unregister()));
                if (window.caches) {
                    const keys = await caches.keys();
                    await Promise.all(keys.filter(k => k.startsWith('fit-trainer-')).map((k) => caches.delete(k)));
                }
            } catch (e) {}
            try {
                const u = new URL(location.href);
                u.searchParams.delete('resetsw');
                history.replaceState(null, '', u.pathname + u.search + u.hash);
            } catch (e) {}
        }
        swRegistrationGlobal = await navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' });
        // Проверяем обновления, но не активируем их автоматически: это может прервать работу.
        swRegistrationGlobal.addEventListener('updatefound', () => {
            const worker = swRegistrationGlobal.installing;
            if (!worker) return;
            worker.addEventListener('statechange', () => {
                if (worker.state === 'installed' && navigator.serviceWorker.controller) {
                    showToast('Доступно обновление. Откройте настройки → О приложении.', 4500);
                }
            });
        });
        try { await swRegistrationGlobal.update(); } catch (e) {}
        updateFooter();
    } catch (e) {
        console.warn('[SW] registration failed', e);
        swError = true;
        updateFooter();
    }
}
/* @ft-end b001 */

/* @ft-start b002 */
function readTabLock() {
    try {
        const raw = localStorage.getItem(TAB_LOCK_KEY);
        if (!raw) return null;
        const lock = JSON.parse(raw);
        if (!lock || typeof lock !== 'object' || !lock.id) return null;
        return lock;
    } catch (e) { return null; }
}
function writeTabLock() {
    try {
        localStorage.setItem(TAB_LOCK_KEY, JSON.stringify({ id: TAB_ID, ts: Date.now() }));
        isPrimaryTab = true;
    } catch (e) {}
}
function releaseTabLock() {
    try {
        const lock = readTabLock();
        if (lock && lock.id === TAB_ID) localStorage.removeItem(TAB_LOCK_KEY);
        isPrimaryTab = false;
    } catch (e) {}
}
/** Чужой lock ещё «живой» (недавно обновлялся) */
function isForeignActiveLock(lock, now = Date.now()) {
    if (!lock || !lock.id || lock.id === TAB_ID) return false;
    const age = now - (Number(lock.ts) || 0);
    return age >= 0 && age < TAB_LOCK_STALE_MS;
}
function dismissMultiTabWarning() {
    try {
        const ov = document.querySelector('.multi-tab-warning');
        if (ov) ov.remove();
    } catch (e) {}
    multiTabWarningShown = false;
}
function showMultiTabWarning() {
    if (multiTabWarningShown) return;
    if (document.querySelector('.multi-tab-warning')) return;
    // Ещё раз проверить: возможно lock уже протух
    try {
        if (!isForeignActiveLock(readTabLock())) {
            writeTabLock();
            return;
        }
    } catch (e) {}
    multiTabWarningShown = true;
    isPrimaryTab = false;
    const ov = document.createElement('div');
    ov.className = 'multi-tab-warning';
    ov.innerHTML = `<div class="mtw-card">
        <div class="mtw-icon">⚠️</div>
        <div class="mtw-title">Открыто в другой вкладке</div>
        <div class="mtw-text">Приложение уже запущено в другом окне. Чтобы избежать потери данных, используйте одну вкладку.</div>
        <button class="btn accent" onclick="stealTabLock()">Использовать эту вкладку</button>
    </div>`;
    document.body.appendChild(ov);
}
/**
 * iOS может убить PWA без pagehide. Свежий lock после refresh не = вторая вкладка:
 * ждём подтверждения, что чужой процесс продолжает heartbeat.
 */
function scheduleTabLockCheck(delay = TAB_LOCK_CONFIRM_MS) {
    if (tabLockCheckTimer) return;
    tabLockCheckTimer = setTimeout(() => {
        tabLockCheckTimer = null;
        try {
            if (!checkTabLock()) showMultiTabWarning();
            else dismissMultiTabWarning();
        } catch (e) {}
    }, delay);
}
/** true = эта вкладка владеет (или только что забрала) lock */
function checkTabLock() {
    try {
        const now = Date.now();
        const lock = readTabLock();
        if (isForeignActiveLock(lock, now)) {
            isPrimaryTab = false;
            return false;
        }
        writeTabLock();
        return true;
    } catch (e) {
        isPrimaryTab = true;
        return true;
    }
}
function startTabLockHeartbeat() {
    if (tabLockInterval) clearInterval(tabLockInterval);
    tabLockInterval = setInterval(() => {
        try {
            const now = Date.now();
            const lock = readTabLock();
            if (isForeignActiveLock(lock, now)) {
                isPrimaryTab = false;
                // Видимая вкладка — показать сразу; иначе отложить до возврата
                if (document.visibilityState === 'visible') showMultiTabWarning();
                else scheduleTabLockCheck(Math.min(TAB_LOCK_CONFIRM_MS, 2000));
                return;
            }
            // Свободен или наш — продлеваем (в т.ч. в фоне, пока браузер даёт тики)
            writeTabLock();
            try {
                if (tabLockChannel) tabLockChannel.postMessage({ type: 'heartbeat', id: TAB_ID, ts: now });
            } catch (e) {}
            if (multiTabWarningShown) {
                const cur = readTabLock();
                if (cur && cur.id === TAB_ID) dismissMultiTabWarning();
            }
        } catch (e) {}
    }, TAB_HEARTBEAT_MS);
}
function stealTabLock() {
    try {
        writeTabLock();
        dismissMultiTabWarning();
        try {
            if (tabLockChannel) tabLockChannel.postMessage({ type: 'steal', id: TAB_ID, ts: Date.now() });
        } catch (e) {}
        startTabLockHeartbeat();
    } catch (e) {}
}
function bindTabLockListeners() {
    if (tabLockListenersBound) return;
    tabLockListenersBound = true;
    try {
        if (typeof BroadcastChannel !== 'undefined') {
            tabLockChannel = new BroadcastChannel('ft_tab_lock_ch');
            tabLockChannel.onmessage = (ev) => {
                try {
                    const data = ev && ev.data;
                    if (!data || data.id === TAB_ID) return;
                    if (data.type === 'steal' || data.type === 'heartbeat' || data.type === 'claim') {
                        const lock = readTabLock();
                        if (isForeignActiveLock(lock) || data.type === 'steal') {
                            isPrimaryTab = false;
                            if (document.visibilityState === 'visible') showMultiTabWarning();
                            else scheduleTabLockCheck(1500);
                        }
                    }
                } catch (e) {}
            };
        }
    } catch (e) { tabLockChannel = null; }

    window.addEventListener('storage', (e) => {
        if (e.key !== TAB_LOCK_KEY || !e.newValue) return;
        try {
            const lock = JSON.parse(e.newValue);
            if (isForeignActiveLock(lock)) {
                isPrimaryTab = false;
                if (document.visibilityState === 'visible') showMultiTabWarning();
                else scheduleTabLockCheck(1500);
            }
        } catch (err) {}
    });

    window.addEventListener('pagehide', releaseTabLock);
    window.addEventListener('beforeunload', releaseTabLock);
    document.addEventListener('visibilitychange', () => {
        try {
            if (document.visibilityState === 'visible') {
                const lock = readTabLock();
                if (isForeignActiveLock(lock)) {
                    // Другая вкладка жива — не ждём полный grace, достаточно короткой проверки
                    scheduleTabLockCheck(2000);
                } else if (!multiTabWarningShown) {
                    writeTabLock();
                }
            }
        } catch (e) {}
    });
}
/**
 * Старт: слушатели + heartbeat + отложенная проверка чужого лока
 * (чтобы refresh / kill PWA не давали ложное предупреждение).
 */
function initTabLock() {
    try {
        bindTabLockListeners();
        const claimed = checkTabLock();
        startTabLockHeartbeat();
        if (claimed) {
            try {
                if (tabLockChannel) tabLockChannel.postMessage({ type: 'claim', id: TAB_ID, ts: Date.now() });
            } catch (e) {}
            return;
        }
        // Чужой lock есть — мог остаться от прошлого процесса. Ждём heartbeat.
        scheduleTabLockCheck(TAB_LOCK_CONFIRM_MS);
    } catch (e) {}
}
/* @ft-end b002 */

/* @ft-start b004 */
function getToastContainer() {
    let c = document.getElementById('toast-container');
    if (!c) { c = document.createElement('div'); c.id = 'toast-container'; document.body.appendChild(c); }
    return c;
}
function showToast(text, duration = 2500) {
    try {
        const t = document.createElement('div');
        t.className = 'ft-toast';
        t.textContent = text;
        getToastContainer().appendChild(t);
        setTimeout(() => { try { t.remove(); } catch(e) {} }, duration);
    } catch(e) {}
}
function showUndoToast(text, onUndo, duration = 3000) {
    try {
        const t = document.createElement('div');
        t.className = 'ft-toast';
        t.style.cssText = 'display:flex;align-items:center;gap:12px;min-width:220px;justify-content:space-between;';
        const span = document.createElement('span');
        span.textContent = text; span.style.flex = '1'; t.appendChild(span);
        const btn = document.createElement('button');
        btn.textContent = 'Отменить';
        btn.style.cssText = 'background:transparent;border:none;color:var(--accent);font-weight:700;font-size:0.9rem;cursor:pointer;padding:4px 8px;white-space:nowrap;';
        t.appendChild(btn);
        t.classList.add('ft-undo-toast');
        t.style.setProperty('--undo-duration', duration + 'ms');
        const bar = document.createElement('i'); bar.className = 'ft-undo-progress'; t.appendChild(bar);
        getToastContainer().appendChild(t);
        let removed = false;
        const remove = () => { if (removed) return; removed = true; try { t.remove(); } catch(e) {} };
        btn.onclick = () => { if (removed) return; remove(); try { onUndo(); } catch(e) { console.error(e); } };
        setTimeout(remove, duration);
        return t;
    } catch(e) {}
}
/* @ft-end b004 */

/* @ft-start b006 */
async function confirmRunDiscardWindow(saved) {
    if (!saved || pendingRunDiscard) return false;
    pendingRunDiscard = true;
    try {
        const commit = await new Promise(resolve => {
            showUndoToast('Отмена тренировки', () => resolve(false), 3000);
            setTimeout(() => resolve(true), 3000);
        });
        const current = loadSavedRunState();
        return commit && !runState && !!current && current.startTime === saved.startTime && current.workoutId === saved.workoutId;
    } finally { pendingRunDiscard = false; }
}
/* @ft-end b006 */

/* @ft-start b012 */
function hasOpenOverlay() { return !!document.querySelector('.notif-side-overlay') || !!document.querySelector('.bottom-sheet-overlay') || !!document.querySelector('.multi-tab-warning'); }
function formatAge(sec) {
    sec = Math.max(0, Math.floor(sec));
    if (sec < 60) return 'только что';
    if (sec < 3600) return `${Math.floor(sec/60)} мин назад`;
    if (sec < 86400) return `${Math.floor(sec/3600)} ч назад`;
    return `${Math.floor(sec/86400)} дн назад`;
}
/* @ft-end b012 */

/* @ft-start b015 */
function setupSideSwipe(sheet, overlay, onDismiss) {
    if (!sheet || !overlay) return;
    const controller = new AbortController();
    const signal = controller.signal;
    let startX = 0, startY = 0, dragging = false, swiping = false, currentX = 0;
    const grabber = sheet.querySelector('.notif-side-grabber');
    const startEl = grabber || sheet;
    const onStart = (e) => {
        startX = e.touches ? e.touches[0].clientX : e.clientX;
        startY = e.touches ? e.touches[0].clientY : e.clientY;
        dragging = true; swiping = false; currentX = 0;
        sheet.style.transition = 'none';
    };
    const onMove = (e) => {
        if (!dragging) return;
        const cx = e.touches ? e.touches[0].clientX : e.clientX;
        const cy = e.touches ? e.touches[0].clientY : e.clientY;
        const dx = cx - startX, dy = cy - startY;
        if (!swiping && Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 10) {
            dragging = false; sheet.style.transition = 'transform 0.2s'; sheet.style.transform = ''; return;
        }
        if (dx > 10) swiping = true;
        if (swiping) {
            if (e.cancelable) e.preventDefault();
            currentX = Math.max(0, dx);
            sheet.style.transform = `translateX(${currentX}px)`;
        }
    };
    const onEnd = () => {
        if (!dragging) return;
        dragging = false;
        sheet.style.transition = 'transform 0.2s ease-out';
        if (currentX > 100) {
            sheet.style.transform = `translateX(100%)`;
            overlay.style.opacity = '0';
            if (typeof onDismiss === 'function') onDismiss();
            setTimeout(() => { try { overlay.remove(); } catch(e) {} if (typeof updateNotifGrabber === 'function') updateNotifGrabber(); }, 200);
        } else { sheet.style.transform = ''; }
    };
    startEl.addEventListener('touchstart', onStart, { passive: true, signal });
    startEl.addEventListener('mousedown', onStart, { signal });
    document.addEventListener('touchmove', onMove, { passive: false, signal });
    document.addEventListener('mousemove', onMove, { signal });
    document.addEventListener('touchend', onEnd, { signal });
    document.addEventListener('mouseup', onEnd, { signal });
    const cleanupInterval = setInterval(() => {
        if (!document.body.contains(overlay)) { try { controller.abort(); } catch(e) {} clearInterval(cleanupInterval); }
    }, 500);
}
/* @ft-end b015 */

/* @ft-start b016 */
function customConfirm(message, options = {}) {
    return new Promise((resolve) => {
        customConfirmQueue.push({ message, options, resolve });
        if (!customConfirmBusy) processNextConfirm();
    });
}
function _resetStuckConfirmIfNeeded() {
    // Если флаг «занято» завис, а диалога уже нет — разблокируем очередь
    if (!customConfirmBusy) return;
    const hasConfirm = !!document.querySelector('.notif-side-overlay #cc-ok');
    if (!hasConfirm) customConfirmBusy = false;
}
function processNextConfirm() {
    _resetStuckConfirmIfNeeded();
    if (customConfirmBusy || customConfirmQueue.length === 0) return;
    const item = customConfirmQueue.shift();
    customConfirmBusy = true;
    const okText = item.options.okText || 'OK';
    const cancelText = item.options.cancelText || 'Отмена';
    const isDanger = item.options.danger !== false;
    const title = item.options.title || 'Подтверждение';
    const notice = item.options.smartNotice;
    const values = Array.isArray(notice?.values) ? notice.values.filter(Number.isFinite).slice(-5) : [];
    const smart = values.length >= 3 && ['plateau','decline'].includes(notice.kind);
    const bodyHtml = smart ? `<div class="ft-smart-notice ${notice.kind==='decline'?'decline':'plateau'}">
        <div class="ft-smart-notice-name">${escapeHtml(notice.name)}</div>
        <div class="ft-smart-notice-key"><strong>${notice.kind==='decline'?'−'+escapeHtml(String(notice.percent))+'%':values.length}</strong><span>${notice.kind==='decline'?'снижение результата':'тренировок без роста'}</span></div>
        <div class="ft-smart-notice-metric">${escapeHtml(notice.metric)}</div>
        <div class="ft-smart-notice-values">${values.map((n,i)=>`<div class="ft-smart-notice-value ${i===values.length-1?'latest':''}"><small>${i===values.length-1?'Посл.':i+1}</small><strong>${n}</strong></div>`).join('')}</div>
        <div class="ft-smart-notice-description">${escapeHtml(notice.description)}</div>
    </div>` : `<div style="text-align:center; white-space:pre-line; padding: 4px 8px; line-height: 1.5; color: var(--text); flex: 1; overflow-y: auto;">${escapeHtml(item.message)}</div>`;
    const overlay = document.createElement('div');
    overlay.className = 'notif-side-overlay';
    overlay.setAttribute('data-ft-confirm', '1');
    overlay.innerHTML = `<div class="notif-side-sheet">
        <div class="notif-side-grabber" id="confirm-grabber"><div class="notif-side-grabber-bar"></div></div>
        <h2 class="sheet-title">${escapeHtml(title)}</h2>
        ${bodyHtml}
        ${item.options.warningText?'<div class="ft-backup-warning" role="note">'+escapeHtml(item.options.warningText)+'</div>':''}
        <button type="button" class="btn ${isDanger ? 'danger' : 'accent'}" id="cc-ok">${escapeHtml(okText)}</button>
        <button type="button" class="btn ghost" id="cc-cancel">${escapeHtml(cancelText)}</button>
        ${item.options.snoozeText?'<button type="button" class="btn ghost" id="cc-snooze">'+escapeHtml(item.options.snoozeText)+'</button>':''}
    </div>`;
    document.body.appendChild(overlay);
    let resolved = false;
    const finish = (r) => {
        if (resolved) return;
        resolved = true;
        try { if (observer) observer.disconnect(); } catch(e) {}
        const s = overlay.querySelector('.notif-side-sheet');
        if (s) s.style.transform = 'translateX(100%)';
        overlay.style.opacity = '0';
        setTimeout(() => {
            try { overlay.remove(); } catch(e) {}
            customConfirmBusy = false;
            try { item.resolve(r==='snooze'?'snooze':!!r); } catch(e) {}
            try { updateNotifGrabber(); } catch(e) {}
            setTimeout(() => processNextConfirm(), 50);
        }, 200);
    };
    const okBtn = overlay.querySelector('#cc-ok');
    const cancelBtn = overlay.querySelector('#cc-cancel');
    const snoozeBtn = overlay.querySelector('#cc-snooze');
    if(snoozeBtn)snoozeBtn.onclick=e=>{e.preventDefault();e.stopPropagation();finish('snooze');};
    if (okBtn) okBtn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); finish(true); };
    if (cancelBtn) cancelBtn.onclick = (e) => { e.preventDefault(); e.stopPropagation(); finish(item.options.cancelValue==='snooze'&&e.isTrusted!==false?'snooze':false); };
    overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(false); });
    setupSideSwipe(overlay.querySelector('.notif-side-sheet'), overlay, () => finish(false));
    // Если оверлей сняли извне (глобальный свайп / closeTopSheet) — не оставляем очередь в тупике
    let observer = null;
    try {
        observer = new MutationObserver(() => {
            if (!resolved && !document.body.contains(overlay)) finish(false);
        });
        observer.observe(document.body, { childList: true, subtree: true });
    } catch(e) {}
}
/* @ft-end b016 */

/* @ft-start b017 */
function askRepsCount(defaultValue) {
    return askSetResult({ askReps: true, askWeight: false, defaultReps: defaultValue, defaultWeight: 0 }).then(r => r === null ? null : (r.reps ?? 0));
}
function askSetResult({ askReps = true, askWeight = false, defaultReps = 0, defaultWeight = 0, goalPrompt = null, allowGoal = false, goalLabel = null, targetReps = null, previousReps = null, compareReps = null, targetWeight = null, allowWeightGoal = false, weightGoalLabel = null } = {}) {
    return new Promise((resolve) => {
        askRepsQueue.push({ askReps: !!askReps, askWeight: !!askWeight, defaultReps, defaultWeight, goalPrompt, allowGoal, goalLabel, targetReps, previousReps, compareReps, targetWeight, allowWeightGoal, weightGoalLabel, resolve });
        if (!askRepsBusy) processNextAskReps();
    });
}
function processNextAskReps() {
    if (askRepsBusy || askRepsQueue.length === 0) return;
    const item = askRepsQueue.shift();
    askRepsBusy = true;
    const needReps = !!item.askReps;
    const needWeight = !!item.askWeight;
    const defReps = Math.max(0, parseInt(item.defaultReps) || 0);
    const defWeight = Math.max(0, parseFloat(item.defaultWeight) || 0);
    let title = 'Результат подхода';
    if (needReps && !needWeight) title = 'Сколько раз сделал?';
    else if (!needReps && needWeight) title = 'Какой вес?';
    else if (needReps && needWeight) title = 'Повторы и вес';
    if (item.goalPrompt) title = 'Повысить цель?';
    const goalLine = item.goalPrompt ? `<div style="text-align:center;color:var(--muted)">${escapeHtml(item.goalPrompt.name)}<br>Две тренировки подряд выше цели: ${item.goalPrompt.results.join(' / ')}<br>Текущая цель: ${item.goalPrompt.target}</div>` : ''; 
    // Повторы: -3 / +3 и -1 / +1. Вес: шаг зависит от «Округлять вес».
    const fieldBlockReps = (id, value, opts) => `
        ${opts.label ? `<div class="ask-field-label" style="text-align:center; color:var(--muted); font-size:0.78rem; text-transform:uppercase; letter-spacing:1px; font-weight:600; margin-bottom:8px;">${opts.label}</div>` : ''}
        <div class="reps-row-main">
            <button class="btn small ghost reps-btn" data-target="${id}" data-d="-3">-3</button>
            <input type="number" id="${id}" class="input reps-input" min="0" max="${opts.max}" step="${opts.step}" inputmode="${opts.inputmode}" autocomplete="off" value="${value}">
            <button class="btn small ghost reps-btn" data-target="${id}" data-d="+3">+3</button>
        </div>
        <div class="reps-row-aux">
            <button class="btn small ghost reps-btn" data-target="${id}" data-d="-1">-1</button>
            <button class="btn small ghost reps-btn" data-target="${id}" data-d="+1">+1</button>
        </div>`;
    const wRounded = isWeightRounded();
    const wStepBig = wRounded ? 2.5 : 1;
    const wStepSmall = wRounded ? 0.5 : 0.001;
    const wValStr = wRounded
        ? String(quantizeWeight(defWeight || 0))
        : quantizeWeight(defWeight || 0).toFixed(3);
    const fieldBlockWeight = (id) => `
        <div class="ask-field-label" style="text-align:center; color:var(--muted); font-size:0.78rem; text-transform:uppercase; letter-spacing:1px; font-weight:600; margin-bottom:8px;">Вес (кг)${FTCore.validWeightGoal(item.targetWeight)?' · цель: <strong class="ft-ask-weight-target">'+FTCore.weightGoalText(item.targetWeight)+'</strong>':''}</div>
        <div class="reps-row-main">
            <button class="btn small ghost reps-btn" data-target="${id}" data-d="${-wStepBig}">-${wStepBig}</button>
            <input type="number" id="${id}" class="input reps-input" min="0" max="9999" step="${weightInputStep()}" inputmode="decimal" autocomplete="off" value="${wValStr}">
            <button class="btn small ghost reps-btn" data-target="${id}" data-d="${wStepBig}">+${wStepBig}</button>
        </div>
        <div class="reps-row-aux">
            <button class="btn small ghost reps-btn" data-target="${id}" data-d="${-wStepSmall}">-${wStepSmall}</button>
            <button class="btn small ghost reps-btn" data-target="${id}" data-d="${wStepSmall}">+${wStepSmall}</button>
        </div>`;
    let bodyHtml = '';
    const dual = needReps && needWeight;
    if (dual) {
        bodyHtml = fieldBlockReps('ask-reps-input', defReps, { label: 'Повторы', max: 999, step: 1, inputmode: 'numeric' })
            + `<div class="ask-divider" role="separator" aria-hidden="true"></div>`
            + fieldBlockWeight('ask-weight-input');
    } else if (needReps) {
        bodyHtml = fieldBlockReps('ask-reps-input', defReps, { label: '', max: 999, step: 1, inputmode: 'numeric' });
    } else if (needWeight) {
        bodyHtml = fieldBlockWeight('ask-weight-input');
    }
    const overlay = document.createElement('div');
    overlay.className = 'notif-side-overlay action-menu-overlay';
    overlay.innerHTML = `<div class="notif-side-sheet ask-set-sheet${dual ? ' ask-set-dual' : ''}">
        <div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div>
        <h2 class="sheet-title">${title}</h2>
        ${goalLine}
        ${needReps && !item.goalPrompt && (item.targetReps != null || item.previousReps != null) ? `<div class="ask-reps-context"><span>Цель: <strong>${item.targetReps ?? '—'}</strong></span><span>Прошлый раз: <strong>${item.previousReps ?? '—'}</strong></span></div>` : ''}
        ${bodyHtml}
        ${needReps&&!item.goalPrompt&&Number.isFinite(item.compareReps)?'<div class="ft-compare-live" data-compare-live aria-live="polite"></div>':''}
        ${item.allowGoal ? `<label class="checkbox-row"><input type="checkbox" id="ask-as-goal">${escapeHtml(item.allowWeightGoal?(item.goalLabel||'Установить результат как цель').replace('Установить','Повторы'):(item.goalLabel||'Установить результат как цель'))} со следующей тренировки</label>` : ''}
        ${needWeight&&item.allowWeightGoal ? `<label class="checkbox-row ft-ask-weight-goal"><input type="checkbox" id="ask-weight-as-goal">${escapeHtml(item.weightGoalLabel||'Вес как цель')} со следующей тренировки</label>` : ''}
        <button class="btn accent ask-save-btn" id="ask-reps-save" style="width: 100%;">${item.goalPrompt ? 'Изменить цель' : '✅ Сохранить'}</button>
        <button class="btn ghost ask-cancel-btn" id="ask-reps-cancel" style="width: 100%; margin: 0;">${item.goalPrompt ? 'Оставить прежнюю' : 'Отмена'}</button>
    </div>`;
    document.body.appendChild(overlay);
    const repsInput = overlay.querySelector('#ask-reps-input');
    const weightInput = overlay.querySelector('#ask-weight-input');
    const compareLive=overlay.querySelector('[data-compare-live]');
    const showLive=()=>{if(!compareLive||!repsInput)return;const value=repsInput.valueAsNumber;if(!Number.isFinite(value)||value<0){compareLive.textContent='';return;}const d=value-item.compareReps;compareLive.textContent='К прошлому подходу: '+(d>0?'+':'')+d+' повт.';};
    if(compareLive){repsInput.addEventListener('input',showLive);showLive();}
    overlay.querySelectorAll('[data-d]').forEach(btn => {
        btn.onclick = () => {
            const targetId = btn.dataset.target;
            const input = overlay.querySelector('#' + targetId);
            if (!input) return;
            const d = parseFloat(btn.dataset.d);
            const isWeight = targetId === 'ask-weight-input';
            const cur = isWeight ? (parseFloat(input.value) || 0) : (parseInt(input.value) || 0);
            const next = isWeight
                ? quantizeWeight(cur + d)
                : Math.max(0, Math.min(999, cur + d));
            input.value = isWeight
                ? (isWeightRounded() ? String(next) : next.toFixed(3))
                : String(next);
            showLive();
        };
    });
    let resolved = false;
    const finish = (val) => {
        if (resolved) return;
        resolved = true;
        try {
            if (overlay._ftAskObserver) { overlay._ftAskObserver.disconnect(); overlay._ftAskObserver = null; }
        } catch(e) {}
        const s = overlay.querySelector('.notif-side-sheet');
        if (s) s.style.transform = 'translateX(100%)';
        overlay.style.opacity = '0';
        // Сразу снимаем busy/флаги логики, чтобы кнопка «Завершить» не зависала,
        // даже если DOM-оверлей ещё анимируется.
        askRepsBusy = false;
        try { item.resolve(val); } catch(e) {}
        setTimeout(() => {
            try { if (overlay.parentNode) overlay.remove(); } catch(e) {}
            try { updateNotifGrabber(); } catch(e) {}
            setTimeout(() => processNextAskReps(), 50);
        }, 200);
    };
    // Единый хук для любого способа закрытия (свайп, closeTopSheet, клик по фону)
    overlay._ftOnDismiss = () => finish(null);
    overlay.dataset.ftAskDialog = '1';
    // Если оверлей удалили из DOM без вызова finish (глобальный свайп / closeTopSheet) — всё равно резолвим
    try {
        const obs = new MutationObserver(() => {
            if (!document.body.contains(overlay) && !resolved) finish(null);
        });
        obs.observe(document.body, { childList: true });
        overlay._ftAskObserver = obs;
    } catch(e) {}
    setupSideSwipe(overlay.querySelector('.notif-side-sheet'), overlay, () => finish(null));
    overlay.querySelector('#ask-reps-save').onclick = () => {
        const result = {};
        if (needReps) result.reps = Math.max(0, Math.min(999, parseInt(repsInput && repsInput.value) || 0));
        if (needWeight) {
            const w = parseFloat(weightInput && weightInput.value);
            result.weight = isNaN(w) ? 0 : quantizeWeight(w);
        }
        if (item.goalPrompt && !(result.reps > 0)) return;
        result.asGoal = !!overlay.querySelector('#ask-as-goal')?.checked;
        if(needWeight&&item.allowWeightGoal)result.weightAsGoal=!!overlay.querySelector('#ask-weight-as-goal')?.checked;
        finish(result);
    };
    overlay.querySelector('#ask-reps-cancel').onclick = () => finish(null);
    overlay.addEventListener('click', (e) => { if (e.target === overlay) finish(null); });
    const onKey = (e) => {
        if (e.key === 'Enter') { e.preventDefault(); overlay.querySelector('#ask-reps-save').click(); }
        if (e.key === 'Escape') { e.preventDefault(); finish(null); }
    };
    if (repsInput) repsInput.addEventListener('keydown', onKey);
    if (weightInput) weightInput.addEventListener('keydown', onKey);
}

function showShareFallback(text) {
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay';
    ov.innerHTML = `<div class="notif-side-sheet">
        <div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div>
        <h2 class="sheet-title">Скопировать текст</h2>
        <textarea class="input share-textarea" readonly>${escapeHtml(text)}</textarea>
        <button class="btn accent" id="share-copy-btn">📋 Копировать</button>
        <button class="btn ghost" id="share-close-btn">Закрыть</button>
    </div>`;
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    const ta = ov.querySelector('textarea');
    ov.querySelector('#share-copy-btn').onclick = () => {
        try { ta.select(); document.execCommand('copy'); ov.querySelector('#share-copy-btn').textContent = '✅ Скопировано'; }
        catch(e) { try { navigator.clipboard.writeText(text); ov.querySelector('#share-copy-btn').textContent = '✅ Скопировано'; } catch(err) {} }
    };
    ov.querySelector('#share-close-btn').onclick = () => ov.remove();
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
}
/* @ft-end b017 */
