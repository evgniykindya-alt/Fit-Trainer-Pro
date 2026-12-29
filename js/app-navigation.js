/* Fit Trainer Pro — Навигация, свайпы, управление списками.
 * Classic script: declarations only. Shared state and startup remain in app.js.
 * Keep inline-handler compatibility until the next modularization stage. */

/* @ft-start b036 */
function resetWorkoutFilters() {
    const s = document.getElementById('workout-search'); const o = document.getElementById('workout-sort');
    if (s) s.value = ''; if (o) o.value = 'custom';
}
function resetHistoryFilters() {
    const s = document.getElementById('history-search'); const o = document.getElementById('history-period');
    if (s) s.value = ''; if (o) o.value = 'all';
}
/* @ft-end b036 */

/* @ft-start b037 */
function pauseRunForSettings() {
    if (!runState || runState.phase === 'finish' || runState._settingsPaused) return;
    const p = { pausedWork: false, pausedRest: false, pausedWarmup: false, pausedCountdown: false };
    if (runState.phase === 'work' && !runState.workPaused) { pauseTimer('work'); p.pausedWork = true; if (runState.timerFinished) stopExerciseAlarm(); }
    if (runState.phase === 'rest' && !runState.restPaused) { pauseTimer('rest'); p.pausedRest = true; if (runState.restFinished) stopRestAlarm(); }
    if (runState.phase === 'warmup' && !runState.warmupPaused && !runState.warmupFinished) { pauseTimer('warmup'); p.pausedWarmup = true; }
    if (runState.phase === 'countdown' && !runState.countdownRestored) {
        runState.countdownRemainingMs = FTRunJournal.countdownRemaining(runState, Date.now(), performance.now(), document.hidden || !!runState.countdownWasHidden);
        // Зафиксировать оставшееся по wall-clock перед паузой
        if (Number.isFinite(runState.countdownRemainingMs)) {
            runState.countdownValue = Math.max(1, Math.ceil(runState.countdownRemainingMs/1000));
        }
        clearInterval(runState.countdownInterval);
        runState.countdownInterval = null;
        p.pausedCountdown = true;
    }
    runState._settingsPaused = p;
    runState._menuOpen = true;
    saveRunState();
    renderRun();
}
function resumeRunAfterSettings() {
    if (!runState || !runState._settingsPaused) return;
    const p = runState._settingsPaused;
    runState._settingsPaused = null;
    runState._menuOpen = false;
    if (p.pausedWork && runState.phase === 'work') {
        resumeTimer('work');
        if (runState.timerFinished) { if (getEffectiveSetting('continuousBeep')) startExerciseAlarm(); else scheduleFinishedExercise(); }
    }
    if (p.pausedRest && runState.phase === 'rest') { resumeTimer('rest'); if (runState.restFinished && getEffectiveSetting('continuousBeep')) startRestAlarm(); }
    if (p.pausedWarmup && runState.phase === 'warmup') resumeTimer('warmup');
    if (p.pausedCountdown && runState.phase === 'countdown') {
        startCountdown(FTRunJournal.countdownRemaining(runState, Date.now(), performance.now(), document.hidden || !!runState.countdownWasHidden) / 1000);
    }
    saveRunState();
    renderRun();
}
function closeSettings() {
    if (ftSettingsBack()) return;
    const target = settingsReturnScreen || 'screen-home';
    settingsReturnScreen = 'screen-home';
    if (target === 'screen-run' && (!runState || runState.phase === 'finish')) {
        showScreen('screen-home');
        return;
    }
    showScreen(target);
    if (target === 'screen-run') resumeRunAfterSettings();
    if (target === "screen-editor" && !editorUsesPersonalSettings) initWorkoutSettingsFields(null);
}
/* @ft-end b037 */

/* @ft-start b038 */
function recordSwipeScreen(prev,id) {
    if (swipeReplay || prev === id) return;
    swipeTrail = !swipeScreens.has(id) ? [] : id === 'screen-home' ? [id] : ['screen-home', id];
    swipeIndex = swipeTrail.length - 1;
}
function swipeDirection(x,y,endX,endY,width) {
    const dx=endX-x,dy=endY-y;
    if (Math.abs(dx)<70 || Math.abs(dx)<Math.abs(dy)*1.7) return 0;
    return x<=30 && dx>0 ? -1 : x>=width-30 && dx<0 ? 1 : 0;
}
function performScreenSwipe(direction) {
    if (direction===-1 && hasOpenOverlay()) {
        const overlays=document.querySelectorAll('.notif-side-overlay');
        const top=overlays[overlays.length-1];
        if (!top || document.querySelector('.multi-tab-warning,.bottom-sheet-overlay')) return;
        if (top.dataset.ftConfirm==='1') top.querySelector('#cc-cancel')?.click();
        else closeTopSheet();
        return;
    }
    if (hasOpenOverlay()) return;
    const active=document.querySelector('.screen.active')?.id;
    if (active === 'screen-run' && direction === -1) { confirmExit(); return; }
    if (direction === -1 && active === 'screen-settings') {
        closeSettings(); return;
    }
    if (isWorkoutActive()) return;
    // Nested screens use their own back action, preserving editor cancellation
    // and the correct parent (workouts, templates or programs).
    if (direction === -1 && ['screen-editor','screen-program-editor','screen-preview'].includes(active)) {
        document.querySelector('.screen.active .top-bar .back-btn')?.click();
        return;
    }
    if (!swipeScreens.has(active) || swipeTrail[swipeIndex]!==active) return;
    const next=swipeIndex+direction;
    if (next<0 || next>=swipeTrail.length) return;
    swipeReplay=true;
    try { showScreen(swipeTrail[next]); swipeIndex=next; } finally { swipeReplay=false; }
}
/* @ft-end b038 */

/* @ft-start b039 */
let ftProgramNavPending=false;
async function navigateBottomTab(id){
    if(document.querySelector('.screen.active')?.id!=='screen-program-editor'){showScreen(id);return;}
    if(ftProgramNavPending||saveProgramInProgress||hasOpenOverlay())return;
    if(!ftProgramEditorDirty()){showScreen(id);return;}
    ftProgramNavPending=true;
    try{
        const confirmed=await customConfirm('Сохранить изменения программы перед переходом?',{title:'Несохранённая программа',danger:false,okText:'Сохранить и перейти',cancelText:'Остаться'});
        if(confirmed&&document.querySelector('.screen.active')?.id==='screen-program-editor'){
            const saved=await saveProgram();
            if(saved&&id!=='screen-programs')showScreen(id);
        }
    }finally{ftProgramNavPending=false;}
}
function showScreen(id) {
    const targetScreen = document.getElementById(id);
    if (!targetScreen) { console.warn('[showScreen] not found:', id); return; }
    const prevActive = document.querySelector('.screen.active');
    const prevId = prevActive ? prevActive.id : null;
    if (id === 'screen-settings' && prevId !== id && settingsReturnScreen === 'screen-home' && prevId && swipeScreens.has(prevId)) settingsReturnScreen=prevId;
    if (prevId === 'screen-settings' && id !== prevId) settingsReturnScreen='screen-home';
    recordSwipeScreen(prevId,id);
    if (prevId === 'screen-workouts' && id !== 'screen-workouts') { resetWorkoutFilters(); exitWorkoutsBulkMode(); }
    if (prevId === 'screen-history' && id !== 'screen-history') { resetHistoryFilters(); exitHistoryBulkMode(); }
    if (prevId === 'screen-templates' && id !== 'screen-templates') exitTemplatesBulkMode();
    if (prevId === 'screen-programs' && id !== 'screen-programs') exitProgramsBulkMode();
    if (prevId === 'screen-measurements' && id !== 'screen-measurements') exitMeasurementsBulkMode();
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    targetScreen.classList.add('active');
    if (typeof ftEnergySync === 'function') ftEnergySync();
    document.querySelector('.app-container').scrollTop = 0;
    if(id==='screen-run')targetScreen.querySelector('.run-scroll-content')?.scrollTo(0,0);
    applyNavVisibility();
    if (id !== 'screen-settings' && previewCtx) { try { previewCtx.close(); } catch(e) {} previewCtx = null; }
    try { if (id === 'screen-home') { if (typeof ensureNoStuckRunState === 'function') ensureNoStuckRunState(); renderHomeTodayBanner(); renderStreakBanner(); applyHomeMenuVisibility(); if (typeof applyQuickStartCollapsed === 'function') applyQuickStartCollapsed(); updateFooter(); } } catch(e) { console.error('[showScreen home]', e); }
    try { if (id === 'screen-workouts') renderWorkoutsList(); } catch(e) { console.error('[showScreen workouts]', e); }
    try { if (id === 'screen-history') renderHistory(); } catch(e) { console.error('[showScreen history]', e); }
    try { if (id === 'screen-settings') { renderSettings(); ftSettingsEnter(); } } catch(e) { console.error('[showScreen settings]', e); }
    try { if (id === 'screen-templates') renderTemplates(); } catch(e) { console.error('[showScreen templates]', e); }
    try { if (id === 'screen-programs') renderPrograms(); } catch(e) { console.error('[showScreen programs]', e); }
    try { if (id === 'screen-activity') renderActivity(); } catch(e) { console.error('[showScreen activity]', e); const c = document.getElementById('activity-content'); if (c) c.innerHTML = '<div class="empty-state"><span class="icon">⚠️</span><div class="title">Ошибка загрузки</div>Обновите страницу или проверьте консоль.</div>'; }
    try { if (id === 'screen-measurements') renderMeasurements(); } catch(e) { console.error('[showScreen measurements]', e); const c = document.getElementById('measurements-content'); if (c) c.innerHTML = '<div class="empty-state"><span class="icon">⚠️</span><div class="title">Ошибка загрузки</div>Обновите страницу.</div>'; }
    updateNotifGrabber();
}
// Navigation only: a notification never starts or resumes a timer.
function ftPushDestination(tag) {
    const m=/^ft-(over-end|timer|periodic|over|work|rest|warmup|water|warning|next|pause|start|resume|finish|summary|pr|plan|digest|measure|streak|backup)-(.+)$/.exec(tag);
    if(!m)return null;
    const type=m[1],id=m[2];
    return {type,id,tag,run:['timer','periodic','over','over-end','work','rest','warmup','water','warning','next','pause','start','resume'].includes(type)};
}
function ftPushSessionMatches(route,session) {
    const start=+new Date(session?.startTime);
    if(!Number.isFinite(start)||start<=0)return false;
    const tag=route.tag;
    try{
        const map=JSON.parse(localStorage.getItem('ft_push_route_index_v1')||'{}');
        const key=['periodic','over'].includes(route.type)?tag.replace(/\d+$/,''):tag;
        if(Object.prototype.hasOwnProperty.call(map,key))return map[key]===String(start);
    }catch(e){}
    // Existing notifications from before this release still carry full IDs
    // for pause/start/resume. Some timer tags have only the issued revision.
    if(route.type==='timer'){
        const revision=Number(route.id);
        const issued=Math.floor(revision/1000);
        return /^\d{16}$/.test(route.id)&&issued>=start&&issued<=Date.now()+1000;
    }
    const id=route.type==='resume'?route.id.replace(/^resume-/,''):route.id;
    if(route.type==='resume')return id.split(':')[0]===String(start);
    return id.split(':')[0]===String(start)||(['warning','next','periodic','over','over-end'].includes(route.type)&&id.split(':').includes(String(start)));
}
function ftPushDate(id) {
    const m=/(?:^|-)(\d{4}-\d{2}-\d{2})(?:-|$)/.exec(id);
    if(!m)return null;
    const [y,mo,d]=m[1].split('-').map(Number),date=new Date(y,mo-1,d);
    return date.getFullYear()===y&&date.getMonth()===mo-1&&date.getDate()===d?date:null;
}
function ftOpenPushDestination(route) {
    if(route.run){
        if(isWorkoutActive()){
            if(!ftPushSessionMatches(route,runState)){showToast('Это уведомление относится к другой тренировке');return;}
            // Settings has its own pause/return contract; do not bypass it.
            if(runState._settingsPaused||runState._menuOpen||runState._queueEditing){showToast('Вернитесь к тренировке через закрытие текущего меню');return;}
            showScreen('screen-run');renderRun();return;
        }
        const saved=loadSavedRunState();
        if(!saved||!ftPushSessionMatches(route,saved)||!['ready','work','rest','warmup','countdown'].includes(saved.phase)||
            DB.history.some(r=>+new Date(r.startTime)===+new Date(saved.startTime))){
            showToast('Тренировка из уведомления уже завершена или недоступна');return;
        }
        restoreRunState(saved);return;
    }
    // A finish notification for the already visible result needs no reload.
    if(runState?.phase==='finish'&&(['finish','summary','pr'].includes(route.type))&&
        (route.type==='finish'?String(+new Date(runState.startTime))===route.id:String(runState.finishRecordId)===route.id)){
        showScreen('screen-run');return;
    }
    // Never hide an in-progress workout or an unsaved finish screen.
    if(isWorkoutActive()||runState?.phase==='finish'){
        showToast('Сначала завершите или сверните текущую тренировку');return;
    }
    if(['finish','summary','pr'].includes(route.type)){
        const record=DB.history.find(r=>route.type==='finish'?String(+new Date(r.startTime))===route.id:String(r.id)===route.id);
        showScreen('screen-history');
        if(record)openHistoryItemDetail(record.id);
        return;
    }
    if(route.type==='plan'){
        const date=ftPushDate(route.id);
        if(date)programsCalendarMonth=new Date(date.getFullYear(),date.getMonth(),1);
        showScreen('screen-programs');
        if(date)showCalendarDay(date.getFullYear(),date.getMonth(),date.getDate());
        return;
    }
    if(route.type==='digest'){
        showScreen('screen-activity');setActivityTab('overview');
        const date=ftPushDate(route.id);
        if(date)showWeekActivityDetail(formatDateKey(date));
        return;
    }
    if(route.type==='measure'){showScreen('screen-measurements');return;}
    if(route.type==='streak'){showScreen('screen-activity');setActivityTab('overview');return;}
    if(route.type==='backup'){
        settingsReturnScreen='screen-home';
        showScreen('screen-settings');
        ftOpenSettingsPage('data');
    }
}
let ftPushReady=false,ftPushPending=null,ftPushRetry=null,ftPushLastClick='';
function ftDrainPushOpen() {
    clearTimeout(ftPushRetry);ftPushRetry=null;
    if(!ftPushReady||!ftPushPending)return;
    const pending=ftPushPending;
    if(Date.now()>pending.expires){ftPushPending=null;return;}
    if(!isPrimaryTab||hasOpenOverlay()||pendingRunDiscard||startWorkoutInProgress||importInProgress||runState?._finishSaving){
        if(!pending.notified&&hasOpenOverlay()&&isPrimaryTab){pending.notified=true;showToast('Закройте текущее окно для перехода по уведомлению');}
        ftPushRetry=setTimeout(ftDrainPushOpen,500);return;
    }
    ftPushPending=null;
    if(['screen-editor','screen-program-editor'].includes(document.querySelector('.screen.active')?.id)){
        showToast('Сначала сохраните или закройте редактор');return;
    }
    try{ftOpenPushDestination(pending.route);}catch(e){console.warn('[Push navigation]',e);showToast('Не удалось открыть уведомление');}
}
function ftQueuePushOpen(message) {
    if(!message||message.type!=='FT_PUSH_OPEN'||typeof message.tag!=='string'||message.tag.length>200)return;
    const route=ftPushDestination(message.tag);
    if(!route||typeof message.clickId!=='string'||!message.clickId||message.clickId.length>100||message.clickId===ftPushLastClick)return;
    ftPushLastClick=message.clickId;
    ftPushPending={route,expires:Date.now()+30000,notified:false};
    ftDrainPushOpen();
}
function ftReadPushLaunch() {
    try{
        const url=new URL(window.location.href);
        if(!url.searchParams.has('ftpush'))return;
        ftQueuePushOpen({type:'FT_PUSH_OPEN',tag:url.searchParams.get('ftpush'),clickId:url.searchParams.get('ftclick')||String(Date.now())});
        url.searchParams.delete('ftpush');url.searchParams.delete('ftclick');
        window.history.replaceState(window.history.state,'',url.href);
    }catch(e){}
}
/* @ft-end b039 */

/* @ft-start b040 */
function closeGenericSwipe(except) {
    if (!openedGenericSwipe || openedGenericSwipe === except) return;
    const old = openedGenericSwipe;
    openedGenericSwipe = null;
    const card = old.querySelector('.swipe-action-card');
    if (card) { card.style.transition = 'transform 180ms ease'; card.style.transform = ''; }
    old.classList.remove('swipe-action-open');
}

function initGenericSwipeDelete(item) {
    if (!item || initializedGenericSwipe.has(item) || item.closest('.swipe-container, .swipe-action-container')) return;
    const deleteButton = item.querySelector('.icon-btn.delete, .measure-item-actions button:last-child, .delete-btn');
    if (!deleteButton || deleteButton.disabled) return;
    // Не оборачиваем элементы в режиме массового выбора или элементы, которые сейчас перетаскиваются.
    if (item.classList.contains('dragging') || item.querySelector('.bulk-checkbox.checked')) return;

    const parent = item.parentNode;
    if (!parent) return;
    const wrapper = document.createElement('div');
    wrapper.className = 'swipe-action-container';
    wrapper.setAttribute('data-swipe-delete', 'true');
    const computed = window.getComputedStyle(item);
    wrapper.style.margin = computed.margin;
    // Контейнер и красная кнопка повторяют радиус самой карточки,
    // чтобы при сдвиге не появлялись квадратные красные уголки.
    wrapper.style.borderRadius = computed.borderRadius || '12px';
    parent.insertBefore(wrapper, item);

    const reveal = document.createElement('button');
    reveal.type = 'button';
    reveal.className = 'swipe-action-reveal';
    reveal.setAttribute('aria-label', 'Удалить');
    reveal.innerHTML = '<span aria-hidden="true">🗑</span><span>Удалить</span>';
    reveal.style.borderRadius = 'inherit';
    wrapper.appendChild(reveal);
    wrapper.appendChild(item);
    item.classList.add('swipe-action-card');
    item.style.margin = '0';
    initializedGenericSwipe.add(item);

    let startX = null, startY = null, currentX = 0, tracking = false, axis = null, suppressClick = false;
    const close = () => {
        item.style.transition = 'transform 180ms ease';
        item.style.transform = '';
        wrapper.classList.remove('swipe-action-open', 'swipe-gesture-active');
        if (openedGenericSwipe === wrapper) openedGenericSwipe = null;
        currentX = 0;
    };

    item.addEventListener('touchstart', (e) => {
        if (!e.touches || e.touches.length !== 1) return;
        const target = e.target;
        if (target && target.closest && target.closest('button, input, textarea, select, a, .bulk-checkbox, [contenteditable="true"]')) return;
        closeGenericSwipe(wrapper);
        if (openedGenericSwipe && openedGenericSwipe !== wrapper) closeGenericSwipe();
        const touch = e.touches[0];
        startX = touch.clientX; startY = touch.clientY;
        tracking = true; axis = null;
        currentX = wrapper.classList.contains('swipe-action-open') ? -GENERIC_SWIPE_WIDTH : 0;
    }, { passive: true });

    item.addEventListener('touchmove', (e) => {
        if (!tracking || startX === null || !e.touches || e.touches.length !== 1) return;
        const touch = e.touches[0];
        const dx = touch.clientX - startX, dy = touch.clientY - startY;
        if (!axis) {
            if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
            axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
            if (axis === 'y') { tracking = false; startX = null; startY = null; return; }
            item.style.transition = 'none';
            wrapper.classList.add('swipe-gesture-active');
        }
        if (axis !== 'x') return;
        e.preventDefault();
        const base = wrapper.classList.contains('swipe-action-open') ? -GENERIC_SWIPE_WIDTH : 0;
        currentX = Math.max(-GENERIC_SWIPE_WIDTH - 18, Math.min(0, base + dx));
        item.style.transform = `translate3d(${currentX}px,0,0)`;
    }, { passive: false });

    const finish = () => {
        if (!tracking || startX === null) return;
        tracking = false;
        const wasHorizontal = axis === 'x';
        startX = null; startY = null;
        if (!wasHorizontal) { axis = null; return; }
        item.style.transition = 'transform 180ms cubic-bezier(.2,.75,.25,1)';
        if (currentX <= -GENERIC_SWIPE_WIDTH * 0.38) {
            item.style.transform = `translate3d(-${GENERIC_SWIPE_WIDTH}px,0,0)`;
            wrapper.classList.add('swipe-action-open');
            openedGenericSwipe = wrapper;
            suppressClick = true;
            // Не даём свайпу активировать карточку (например, открыть редактор программы).
            setTimeout(() => { suppressClick = false; }, 450);
        } else {
            close();
        }
        wrapper.classList.remove('swipe-gesture-active');
        axis = null;
    };
    item.addEventListener('click', (e) => {
        if (!suppressClick) return;
        e.preventDefault(); e.stopPropagation();
        if (typeof e.stopImmediatePropagation === 'function') e.stopImmediatePropagation();
    }, true);
    item.addEventListener('touchend', finish, { passive: true });
    item.addEventListener('touchcancel', () => { if (tracking && axis === 'x') close(); tracking = false; startX = null; startY = null; axis = null; wrapper.classList.remove('swipe-gesture-active'); }, { passive: true });

    reveal.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        close();
        // Повторно ищем штатную кнопку: список мог быть обновлён между свайпом и нажатием.
        const action = item.querySelector('.icon-btn.delete, .measure-item-actions button:last-child, .delete-btn');
        if (action && !action.disabled) action.click();
    });
}

function scanGenericSwipeDeletes(root = document) {
    if (!root || !root.querySelectorAll) return;
    if (root.matches && root.matches(genericSwipeSelectors)) initGenericSwipeDelete(root);
    root.querySelectorAll(genericSwipeSelectors).forEach(initGenericSwipeDelete);
}
/* @ft-end b040 */

/* @ft-start b041 */
function initSwipeDelete(container, onDelete) {
    const card = container.querySelector('.history-card');
    if (!card || card.dataset.swipeInitialized === 'true') return;
    const btn = container.querySelector('.swipe-delete-btn');
    if (!btn) return;
    card.dataset.swipeInitialized = 'true';
    const width = 112;
    let startX = null, startY = null, axis = null, baseOffset = 0, currentOffset = 0;
    const setOffset = (value) => { card.style.transform = value ? `translate3d(${value}px,0,0)` : ''; };
    card.addEventListener('touchstart', (e) => {
        if (!e.touches || e.touches.length !== 1) return;
        const target = e.target;
        if (target && target.closest && target.closest('button, a, input, textarea, select')) return;
        startX = e.touches[0].clientX;
        startY = e.touches[0].clientY;
        axis = null;
        const isOpen = container.classList.contains('swipe-open');
        baseOffset = isOpen ? -width : 0;
        currentOffset = baseOffset;
        // Не трогаем transform/transition, пока не подтверждён горизонтальный жест.
    }, { passive: true });
    card.addEventListener('touchmove', (e) => {
        if (startX === null || !e.touches || e.touches.length !== 1) return;
        const dx = e.touches[0].clientX - startX;
        const dy = e.touches[0].clientY - startY;
        if (!axis) {
            if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
            axis = Math.abs(dx) > Math.abs(dy) * 1.2 ? 'x' : 'y';
            if (axis === 'y') { startX = null; startY = null; return; }
            card.style.transition = 'none';
            container.classList.add('swipe-gesture-active');
        }
        if (axis !== 'x') return;
        e.preventDefault();
        currentOffset = Math.max(-width, Math.min(0, baseOffset + dx));
        setOffset(currentOffset);
    }, { passive: false });
    const finish = (cancelled = false) => {
        if (startX === null) return;
        const wasHorizontal = axis === 'x';
        startX = null; startY = null;
        if (!wasHorizontal) { axis = null; return; }
        card.style.transition = 'transform 0.2s cubic-bezier(.2,.75,.25,1)';
        const open = !cancelled && currentOffset <= -width * 0.42;
        if (open) {
            currentOffset = -width;
            setOffset(-width);
            container.classList.add('swipe-open');
        } else {
            currentOffset = 0;
            setOffset(0);
            container.classList.remove('swipe-open');
        }
        container.classList.remove('swipe-gesture-active');
        axis = null;
    };
    card.addEventListener('touchend', () => finish(false), { passive: true });
    card.addEventListener('touchcancel', () => finish(true), { passive: true });
    if (btn) btn.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        card.style.transition = 'transform 0.18s ease';
        setOffset(0);
        container.classList.remove('swipe-open', 'swipe-gesture-active');
        onDelete();
    });
}
/* @ft-end b041 */

/* @ft-start b042 */
function initDragAndDrop(item, opts) {
    opts = opts || {};
    const containerSelector = opts.containerSelector || '#workouts-list';
    const itemSelector = opts.itemSelector || '.workout-item';
    const dbKey = opts.dbKey || 'workouts';
    item._dragOpts = { containerSelector, itemSelector, dbKey };
    item.setAttribute('draggable', 'true');
    item.addEventListener('dragstart', (e) => { draggedItem = item; dragContext = item._dragOpts; item.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; });
    item.addEventListener('dragend', () => { cleanupDrag(); });
    item.addEventListener('dragover', (e) => { e.preventDefault(); const c = document.querySelector(dragContext ? dragContext.containerSelector : containerSelector); if (c) updatePlaceholderPosition(getDragAfterElement(c, e.clientY)); });
    item.addEventListener('drop', (e) => { e.preventDefault(); finalizeDrop(); });
    item.addEventListener('touchstart', (e) => {
        if (e.target.closest('.icon-btn') || e.target.closest('.btn') || e.target.closest('button') || e.target.closest('input') || e.target.closest('select') || e.target.closest('textarea')) return;
        const t = e.touches[0];
        longPressTimer = setTimeout(() => { dragContext = item._dragOpts; startDragging(item, t.clientY); }, 350);
    }, { passive: true });
}
/* @ft-end b042 */

/* @ft-start b043 */
function startDragging(item, cy) {
    if (!item._dragOpts) return;
    draggedItem = item; dragContext = item._dragOpts;
    dragPlaceholder = document.createElement('div'); dragPlaceholder.className = 'drag-placeholder';
    item.classList.add('dragging');
    dragPlaceholder.style.height = item.offsetHeight + 'px';
    item.parentNode.insertBefore(dragPlaceholder, item);
    const r = item.getBoundingClientRect();
    dragOffsetY = cy - r.top;
    item.style.top = (cy - dragOffsetY) + 'px';
    item.style.left = r.left + 'px';
    item.style.width = r.width + 'px';
    document.body.classList.add('no-scroll');
}
function handleGlobalTouchMove(e) {
    if (!draggedItem) { clearTimeout(longPressTimer); return; }
    e.preventDefault();
    const t = e.touches[0];
    const ny = t.clientY - dragOffsetY;
    draggedItem.style.top = ny + 'px';
    draggedItem.style.transform = 'none';
    const eb = document.elementFromPoint(t.clientX, t.clientY); if (!eb) return;
    const sel = (dragContext && dragContext.itemSelector) || '.workout-item';
    const contSel = (dragContext && dragContext.containerSelector) || '#workouts-list';
    const ti = eb.closest(sel);
    document.querySelectorAll('.drag-placeholder').forEach(p => p.classList.remove('active-drop'));
    if (ti && ti !== draggedItem) {
        const l = document.querySelector(contSel);
        if (!l || !l.contains(ti)) return;
        const b = ti.getBoundingClientRect();
        const o = t.clientY - b.top - (b.height / 2);
        if (o > 0) { if (ti.nextSibling && ti.nextSibling !== dragPlaceholder) l.insertBefore(dragPlaceholder, ti.nextSibling); else if (ti.nextSibling !== dragPlaceholder) l.appendChild(dragPlaceholder); }
        else if (ti !== dragPlaceholder) l.insertBefore(dragPlaceholder, ti);
        dragPlaceholder.classList.add('active-drop');
    }
}
function handleGlobalTouchEnd() { clearTimeout(longPressTimer); if (draggedItem) finalizeDrop(); }
function updatePlaceholderPosition(a) {
    if (!draggedItem) return;
    const l = document.querySelector(dragContext ? dragContext.containerSelector : '#workouts-list');
    if (!l) return;
    if (!dragPlaceholder) { dragPlaceholder = document.createElement('div'); dragPlaceholder.className = 'drag-placeholder'; dragPlaceholder.style.height = draggedItem.offsetHeight + 'px'; }
    if (a == null) l.appendChild(dragPlaceholder); else l.insertBefore(dragPlaceholder, a);
}
function finalizeDrop() {
    if (!draggedItem || !dragPlaceholder) return;
    const wasEditor = dragContext && dragContext.dbKey === 'editorExercises';
    if (dragPlaceholder.parentNode) dragPlaceholder.parentNode.insertBefore(draggedItem, dragPlaceholder);
    const wasProgram = dragContext && dragContext.dbKey === 'programs';
    if (dragContext?.dbKey === 'activityModernOrder') { window.__activityDragJustEnded = true; setTimeout(()=>{window.__activityDragJustEnded=false;},350); }
    saveNewOrder();
    if (wasProgram) {
        window.__programDragJustEnded = true;
        setTimeout(() => { window.__programDragJustEnded = false; }, 350);
    }
    cleanupDrag();
    if (wasEditor) {
        _editorDragJustEnded = true;
        setTimeout(() => { _editorDragJustEnded = false; }, 250);
    }
}
function cleanupDrag() {
    if (draggedItem) {
        draggedItem.classList.remove('dragging');
        draggedItem.style.top = '';
        draggedItem.style.left = '';
        draggedItem.style.width = '';
        draggedItem.style.transform = '';
        draggedItem = null;
    }
    if (dragPlaceholder) { dragPlaceholder.remove(); dragPlaceholder = null; }
    dragContext = null;
    document.body.classList.remove('no-scroll');
    document.querySelectorAll('.drag-placeholder').forEach(p => p.classList.remove('active-drop'));
}
function getDragAfterElement(c, y) {
    if (!c) return null;
    const sel = (dragContext && dragContext.itemSelector) || '.workout-item';
    const els = [...c.querySelectorAll(`${sel}:not(.dragging)`)];
    if (els.length === 0) return null;
    const result = els.reduce((cl, ch) => { const b = ch.getBoundingClientRect(); const o = y - b.top - b.height / 2; return (o < 0 && o > cl.offset) ? { offset: o, element: ch } : cl; }, { offset: Number.NEGATIVE_INFINITY });
    return result.element || null;
}
function saveNewOrder() {
    if (!dragContext) return;
    const container = document.querySelector(dragContext.containerSelector);
    if (!container) return;
    const sel = dragContext.itemSelector, dbKey = dragContext.dbKey;

    if (dbKey === 'activityModernOrder') {
        const keys = Array.from(container.children).filter(el=>el.matches(sel)).map(el=>el.dataset.cardKey);
        DB.settings.accordions.activityOrderByTab ||= {};
        DB.settings.accordions.activityOrderByTab[activityTab] = keys;
        saveDB('settings');
        return;
    }
    if (dbKey === 'activityOrder') {
        const els = Array.from(container.querySelectorAll(sel));
        const keys = els.map(el => el.dataset.cardKey).filter(Boolean);
        if (keys.length === 0) return;
        DB.settings.accordions = DB.settings.accordions || {};
        DB.settings.accordions.activityOrder = keys;
        saveDB('settings');
        try { renderActivity(); } catch(e) { console.warn('[saveNewOrder activity]', e); }
        return;
    }
    if (dbKey === 'measurementsOrder') {
        const els = Array.from(container.querySelectorAll(sel));
        const keys = els.map(el => el.dataset.measureSection).filter(Boolean);
        if (keys.length === 0) return;
        DB.settings.accordions = DB.settings.accordions || {};
        DB.settings.accordions.measurementsOrder = keys;
        try { saveDB('settings'); } catch(e) { saveDB('settings'); }
        try { renderMeasurements(); } catch(e) { console.warn('[saveNewOrder measurements]', e); }
        return;
    }

    if(dbKey==='circuitSlots'){
        const index=Number(container.id.replace('ft-circuit-slots-',''));
        const order=Array.from(container.querySelectorAll(sel)).map(el=>Number(el.dataset.circuitSlot));
        ftCircuitReorderSlots(index,order);return;
    }
    if (dbKey === 'editorExercises'&&sel==='.ft-editor-unit'){
        const order=Array.from(container.querySelectorAll(sel)).map(el=>Number(el.dataset.editorIndex));
        const units=ftEditorUnits(editorExercises),byIndex=new Map(units.map(u=>[u.start,u]));
        if(order.length!==units.length||new Set(order).size!==units.length||order.some(i=>!byIndex.has(i)))return;
        const reordered=order.flatMap(i=>{const u=byIndex.get(i);return editorExercises.slice(u.start,u.end);});
        if(liveEditor&&reordered.slice(0,liveEditor.session.index+1).some((el,i)=>el!==editorExercises[i])){renderEditorExercises();return;}
        editorExercises=reordered;collapsedEditorElements={};allEditorCollapsed=false;updateCollapseAllBtn();renderEditorExercises();return;
    }
    if (dbKey === 'editorExercises') {
        const els = Array.from(container.querySelectorAll(sel));
        const oldIdxs = els.map(el => parseInt(el.dataset.editorIndex)).filter(n => !isNaN(n));
        if (oldIdxs.length === 0 || oldIdxs.length !== editorExercises.length) return;
        const prevCollapsed = { ...collapsedEditorElements };
        const reordered = oldIdxs.map(i => editorExercises[i]).filter(Boolean);
        if (reordered.length !== editorExercises.length) return;
        if (liveEditor && reordered.slice(0, liveEditor.session.index + 1).some((el, i) => el !== editorExercises[i])) { renderEditorExercises(); showToast("Нельзя перемещать текущие и выполненные элементы"); return; }
        editorExercises = reordered;
        const nextCollapsed = {};
        oldIdxs.forEach((oldI, newI) => {
            if (prevCollapsed[oldI]) nextCollapsed[newI] = true;
        });
        collapsedEditorElements = nextCollapsed;
        allEditorCollapsed = editorExercises.length > 0 && editorExercises.every((_, i) => !!collapsedEditorElements[i]);
        try { updateCollapseAllBtn(); } catch(e) {}
        renderEditorExercises();
        return;
    }
    if (dbKey === 'runQueueOrder') {
        try { if (typeof window._runQueueOnReorder === 'function') window._runQueueOnReorder(); } catch(e) {}
        return;
    }

    const els = Array.from(container.querySelectorAll(sel));
    const ids = els.map(el => parseInt(el.dataset.id)).filter(n => !isNaN(n));
    const db = DB[dbKey]; if (!Array.isArray(db)) return;
    const ro = []; ids.forEach(id => { const w = db.find(x => x.id === id); if (w) ro.push(w); });
    db.forEach(w => { if (!ro.includes(w)) ro.push(w); });
    DB[dbKey] = ro; saveDB(dbKey);
}
/* @ft-end b043 */

/* @ft-start b046 */
function actionMenuMissingIcon(label) {
    if (!/^[А-Яа-яЁё]/.test(label.trim())) return '';
    const icons = [
        [/^Отменить выбор/i, '☒'], [/^Выбрать/i, '☑'],
        [/^Обновить/i, '🔄'], [/^Удалить/i, '🗑️'],
        [/^Свернуть/i, '▴'], [/^Развернуть/i, '▾'],
        [/^Изменить порядок/i, '↕️'], [/^Завершить сейчас/i, '🏁'],
        [/^Закрыть|^Отмена/i, '✕']
    ];
    return icons.find(([pattern]) => pattern.test(label.trim()))?.[1] || '•';
}

function decorateActionMenu(overlay, sectionName) {
    try {
        const sheet = overlay && overlay.querySelector('.notif-side-sheet');
        if (!sheet) return;
        const title = sheet.querySelector('.sheet-title');
        if (title) title.textContent = `${sectionName} · ДЕЙСТВИЯ`;
        const descriptions = [
            [/создать тренировку/i, 'Открыть редактор и собрать новую тренировку.'],
            [/создать шаблон/i, 'Создать шаблон, который можно использовать повторно.'],
            [/создать программу/i, 'Составить план тренировок и расписание.'],
            [/добавить замер/i, 'Записать новые показатели и отслеживать изменения.'],
            [/выбрать/i, 'Отметить несколько элементов для группового действия.'],
            [/обновить статистику/i, 'Пересчитать и обновить данные на экране.'],
            [/обновить/i, 'Обновить список и показать актуальные данные.'],
            [/вернуть исходный порядок/i, 'Восстановить стандартный порядок карточек.'],
            [/свернуть|развернуть/i, 'Изменить отображение всех разделов сразу.'],
            [/сбросить поиск/i, 'Очистить поисковый запрос и вернуть полный список.'],
            [/сделать бэкап/i, 'Создать зашифрованную резервную копию данных приложения. Для восстановления понадобится пароль.'],
            [/сбросить настройки/i, 'Вернуть параметры приложения к исходным значениям. Тренировки, программы и история сохранятся.'],
            [/удалить все мои шаблоны/i, 'Удалить пользовательские шаблоны. Это действие потребует подтверждения.'],
            [/восстановить скрытые/i, 'Вернуть в список ранее скрытые встроенные шаблоны.'],
            [/удалить все/i, 'Удалить все элементы этого раздела. Перед удалением будет запрос подтверждения.'],
            [/удалить всю историю/i, 'Очистить записи истории тренировок. Перед удалением будет запрос подтверждения.'],
            [/изменить порядок/i, 'Переставить упражнения в текущей тренировке.'],
            [/общие настройки/i, 'Открыть общие настройки приложения.'],
            [/завершить сейчас/i, 'Завершить текущую тренировку и сохранить результат.'],
            [/отменить тренировку/i, 'Прервать тренировку без сохранения результата.'],
            [/поделиться результатом/i, 'Поделиться итогами завершённой тренировки.'],
            [/сохранить как шаблон/i, 'Сохранить эту тренировку как шаблон для будущего использования.'],
            [/повторить тренировку/i, 'Запустить эту тренировку ещё раз.'],
            [/на главную/i, 'Вернуться на главный экран приложения.'],
            [/назад/i, 'Вернуться к предыдущему экрану.'],
        ];
        Array.from(sheet.children).forEach((child) => {
            if (!child.matches('button.btn')) return;
            if (child.parentElement && child.parentElement.classList.contains('action-menu-item')) return;
            const label = (child.textContent || '').replace(/\s+/g, ' ').trim();
            const icon = actionMenuMissingIcon(label);
            if (icon) {
                const glyph = document.createElement('span');
                glyph.className = 'action-menu-icon';
                glyph.setAttribute('aria-hidden', 'true');
                glyph.textContent = icon;
                child.prepend(glyph);
                child.classList.add('action-menu-has-icon');
            }
            if (child.classList.contains('sheet-btn-cancel')) return;
            const match = descriptions.find(([pattern]) => pattern.test(label));
            const desc = match ? match[1] : 'Выполнить действие в текущем разделе.';
            const wrapper = document.createElement('div');
            wrapper.className = 'action-menu-item';
            child.parentNode.insertBefore(wrapper, child);
            wrapper.appendChild(child);
            const existingCaption = wrapper.nextElementSibling;
            if (existingCaption && existingCaption.tagName === 'DIV' && !existingCaption.classList.contains('notif-side-grabber') && !existingCaption.classList.contains('action-menu-item')) {
                existingCaption.classList.add('action-menu-description');
                wrapper.appendChild(existingCaption);
            } else {
                const caption = document.createElement('div');
                caption.className = 'action-menu-description';
                caption.textContent = desc;
                wrapper.appendChild(caption);
            }
        });
    } catch (e) { console.warn('[decorateActionMenu]', e); }
}

function openActivityMenu() {
    if (hasOpenOverlay()) return;
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay action-menu-overlay';
    ov.innerHTML = `<div class="notif-side-sheet">
        <div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div>
        <h2 class="sheet-title">Активность</h2>
        <button class="btn ghost" onclick="closeTopSheet(); toggleAllActivityCards();">${getActivityBulkToggleLabel()}</button>
        <button class="btn ghost" onclick="closeTopSheet(); resetActivityOrder();">Восстановить порядок</button>
        <button class="btn ghost" onclick="closeTopSheet(); refreshActivity();">Обновить статистику</button>
        <button class="btn ghost" onclick="openGlobalSettingsFrom('screen-activity')">⚙️ Общие настройки</button>
        <button class="btn sheet-btn-cancel" onclick="closeTopSheet()">Закрыть</button>
    </div>`;
    decorateActionMenu(ov, 'Активность');
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) closeTopSheet(); });
}

function showDayActivityDetail(key) {
    const date = parseDateKey(key);
    const records = DB.history.filter(r => formatDateKey(new Date(r.startTime)) === key);
    const months = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
    const dateStr = `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
    if (records.length === 0) { showToast(`${dateStr} · нет тренировок`); return; }
    const sorted = [...records].sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
    const totalWorkTime = sorted.reduce((s, r) => s + (r.workTime || 0), 0);
    const totalDuration = sorted.reduce((s, r) => s + (r.totalDuration || 0), 0);
    let listHtml = '';
    sorted.forEach(r => {
        const wExists = r.workoutId && DB.workouts.find(w => w.id === r.workoutId);
        const startT = new Date(r.startTime);
        const endT = r.endTime ? new Date(r.endTime) : new Date(startT.getTime() + (r.totalDuration || 0) * 1000);
        listHtml += `<div class="history-card" style="margin:0; cursor:pointer;" onclick="openHistoryItemDetail(${r.id})">
            <div class="history-top"><div class="history-info"><div class="name">${escapeHtml(r.workoutName || 'Тренировка')}${r.isDeload ? ' 🏷' : ''}</div><div class="stats">🕐 ${formatClock(startT)} → ${formatClock(endT)} · ⏱ ${formatTime(r.totalDuration)} · 💪 ${formatTime(r.workTime)}</div></div><div class="history-actions">${wExists ? `<button class="icon-btn" onclick="event.stopPropagation(); closeTopSheet(); repeatLastWorkout(${r.workoutId})" title="Повторить" aria-label="Повторить">▶</button>` : ''}<button class="icon-btn" onclick="event.stopPropagation(); shareResult(${r.id})" title="Поделиться" aria-label="Поделиться">📤</button></div></div>
            ${r.workoutNote ? `<div style="background:var(--primary-soft); border-left:3px solid var(--primary); border-radius:10px; padding:10px 12px; font-size:0.85rem;">📝 ${escapeHtml(r.workoutNote)}</div>` : ''}
        </div>`;
    });
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay';
    ov.innerHTML = `<div class="notif-side-sheet" style="max-height: 85vh;"><div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div><h2 class="sheet-title">${dateStr}</h2><div style="color:var(--muted); font-size:0.85rem; text-align:center; flex-shrink:0;">${sorted.length} тренировок · ${formatTime(Math.floor(totalDuration))} всего</div><div class="sheet-scroll-area" style="flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:8px; padding-right: 4px;">${listHtml}</div><div class="sheet-fixed-bottom" style="flex-shrink: 0; display: flex; flex-direction: column; gap: 8px; padding-top: 4px;"><button class="btn sheet-btn-cancel" onclick="closeTopSheet()">Закрыть</button></div></div>`;
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
}
function closeTopSheet() {
    const o = document.querySelectorAll('.notif-side-overlay');
    if (o.length) {
        const last = o[o.length - 1];
        try { if (typeof last._ftOnDismiss === 'function') { last._ftOnDismiss(); return; } } catch(e) {}
        try { last.remove(); } catch(e) {}
    }
    updateNotifGrabber();
}
/* @ft-end b046 */

/* @ft-start b085 */
function bindFitReorder(container, selector, commit, allowButtons=false) {
    if(!container)return;
    let state=null, suppressUntil=0;
    const clear=()=>{if(!state)return;clearTimeout(state.timer);state.items.forEach(el=>el.classList.remove('ft-dragging','ft-drop-target'));state=null;};
    const begin=(x,y,target,id)=>{
        if(state)return;
        const item=target.closest(selector);
        if(!item||!container.contains(item)||target.closest('input,select,textarea,a,.icon-btn,.icon-toggle-btn')||(!allowButtons&&target.closest('button')))return;
        const items=[...container.querySelectorAll(selector)],from=items.indexOf(item);
        if(from<0)return;
        state={x,y,id,item,items,from,to:from,active:false};
        state.timer=setTimeout(()=>{if(!state)return;state.active=true;if(state.mouse){try{container.setPointerCapture(state.id);}catch(e){}}item.classList.add('ft-dragging');window.getSelection()?.removeAllRanges();},350);
    };
    const move=(x,y,e)=>{
        if(!state)return;
        if(!state.active){if(Math.hypot(x-state.x,y-state.y)>10)clear();return;}
        if(e.cancelable)e.preventDefault();
        const hit=document.elementFromPoint(x,y)?.closest(selector),idx=state.items.indexOf(hit);
        if(idx>=0){state.to=idx;state.items.forEach((el,i)=>el.classList.toggle('ft-drop-target',i===idx&&i!==state.from));}
    };
    const end=(cancel=false)=>{if(!state)return;const {active,from,to}=state;clear();if(active){suppressUntil=Date.now()+450;if(!cancel&&from!==to)commit(from,to);}};
    container.addEventListener('touchstart',e=>{if(e.touches.length===1){const t=e.touches[0];begin(t.clientX,t.clientY,e.target,t.identifier);}else end(true);},{passive:true});
    container.addEventListener('touchmove',e=>{const t=[...e.touches].find(t=>t.identifier===state?.id);if(t)move(t.clientX,t.clientY,e);},{passive:false});
    container.addEventListener('touchend',()=>end());container.addEventListener('touchcancel',()=>end(true));
    container.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===0){begin(e.clientX,e.clientY,e.target,e.pointerId);if(state)state.mouse=true;}});
    container.addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&state?.id===e.pointerId)move(e.clientX,e.clientY,e);});
    container.addEventListener('pointerup',e=>{if(e.pointerType==='mouse'&&state?.id===e.pointerId)end();});
    container.addEventListener('pointercancel',e=>{if(e.pointerType==='mouse'&&state?.id===e.pointerId)end(true);});
    container.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'&&state&&!state.active)end(true);});
    container.addEventListener('click',e=>{if(Date.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
    container.addEventListener('contextmenu',e=>{if(state||e.target.closest(selector))e.preventDefault();});
}
function initFitHomeOrder(){
    const home=document.getElementById('screen-home'),grid=home?.querySelector('.menu-grid');if(!grid||grid.dataset.reorderReady)return;
    grid.dataset.reorderReady='1';
    const banners=['streak-banner-home','home-today-banner','quick-start-section'].map(id=>document.getElementById(id)).filter(Boolean);
    const items=[...banners,...grid.children];
    items.forEach(el=>{const wrap=document.createElement('div');wrap.className='ft-home-item'+(!el.classList.contains('menu-btn')||el.classList.contains('menu-wide')?' menu-wide':'');wrap.dataset.homeId=el.id;wrap.append(el);grid.append(wrap);});
    const order=Array.isArray(DB.settings.homeMenuOrder)?DB.settings.homeMenuOrder:[];
    const rows=[...grid.children];const saved=order.map(id=>rows.find(el=>el.dataset.homeId===id)).filter(Boolean);
    const merged=order.some(id=>banners.some(b=>b.id===id))?[...saved,...rows.filter(el=>!saved.includes(el))]:[...rows.filter(el=>banners.some(b=>b.id===el.dataset.homeId)),...saved,...rows.filter(el=>!saved.includes(el)&&!banners.some(b=>b.id===el.dataset.homeId))];
    const topIds=new Set(banners.map(b=>b.id));
    const top=merged.filter(el=>topIds.has(el.dataset.homeId)), bottom=merged.filter(el=>!topIds.has(el.dataset.homeId));
    [...top,...bottom].forEach(el=>grid.append(el));applyHomeMenuVisibility();
    bindFitReorder(grid,'.ft-home-item',(from,to)=>{const rows=[...grid.children];if(topIds.has(rows[from].dataset.homeId)!==topIds.has(rows[to].dataset.homeId))return;rows.splice(to,0,rows.splice(from,1)[0]);rows.forEach(el=>grid.append(el));DB.settings.homeMenuOrder=rows.map(el=>el.dataset.homeId);saveDB('settings');},true);
}
/* @ft-end b085 */

/* @ft-start b088 */
function setupBottomNavSlide() {
    const nav = document.getElementById('bottom-nav');
    if (!nav || nav.querySelector('.nav-slide-pill')) return;
    const pill = document.createElement('span');
    pill.className = 'nav-slide-pill'; pill.setAttribute('aria-hidden','true'); nav.prepend(pill);
    let gesture = null;
    const enabled = () => true;
    const buttons = () => Array.from(nav.querySelectorAll('.nav-btn')).filter(b => !b.disabled && b.getClientRects().length);
    const nearest = x => buttons().reduce((best,b) => { const r=b.getBoundingClientRect(); const d=Math.abs(x-r.left-r.width/2); return !best || d<best.d ? {b,d} : best; },null)?.b;
    function preview(b) {
        nav.querySelectorAll('.nav-preview').forEach(el=>el.classList.remove('nav-preview'));
        if (!b) { nav.classList.remove('nav-slide-ready'); return; }
        const r=b.getBoundingClientRect(), n=nav.getBoundingClientRect();
        pill.style.width=r.width+'px'; pill.style.height=r.height+'px';
        pill.style.transform=`translate(${r.left-n.left-nav.clientLeft}px,${r.top-n.top-nav.clientTop}px)`;
        b.classList.add('nav-preview'); nav.classList.add('nav-slide-ready');
    }
    function sync() { if (!gesture) preview(enabled() ? buttons().find(b=>b.classList.contains('active')) : null); }
    function begin(id,x,y,target) {
        if (!enabled() || gesture || !target.closest('.nav-btn')) return;
        gesture={id,x,y,drag:false};
        preview(nearest(x));
    }
    function move(id,x,y,event) {
        if (!gesture || gesture.id!==id) return;
        const dx=Math.abs(x-gesture.x),dy=Math.abs(y-gesture.y);
        if (!gesture.drag && dy>12 && dy>dx) { cancel(); return; }
        if (!gesture.drag && dx<6) return;
        gesture.drag=true; nav.classList.add('nav-sliding');
        if (event.cancelable) event.preventDefault();
        preview(nearest(x));
    }
    function cancel() { gesture=null; nav.classList.remove('nav-sliding'); sync(); }
    function finish(id,x,y,event) {
        if (!gesture || gesture.id!==id) return;
        const drag=gesture.drag;
        gesture=null; nav.classList.remove('nav-sliding');
        if (drag) {
            if (event.cancelable) event.preventDefault();
            const r=nav.getBoundingClientRect();
            const b=enabled() && y>=r.top-24 && y<=r.bottom+24 ? nearest(x) : null;
            if (b && !b.classList.contains('active')) navigateBottomTab(b.dataset.screen);
        }
        sync();
    }
    nav.addEventListener('touchstart',e=>{
        if(e.touches.length!==1){cancel();return;}
        const t=e.changedTouches[0]; begin(t.identifier,t.clientX,t.clientY,e.target);
    },{passive:true});
    nav.addEventListener('touchmove',e=>{
        if(e.touches.length!==1){cancel();return;}
        const t=e.touches[0]; move(t.identifier,t.clientX,t.clientY,e);
    },{passive:false});
    nav.addEventListener('touchend',e=>{
        const t=Array.from(e.changedTouches).find(t=>t.identifier===gesture?.id);
        if(t) finish(t.identifier,t.clientX,t.clientY,e);
    },{passive:false});
    nav.addEventListener('touchcancel',cancel);
    // Mouse and keyboard retain native button clicks; touch drag is handled above.
    const observer = new MutationObserver(records=>{if(records.some(r=>r.attributeName==='style' || (r.oldValue||'').split(' ').includes('active')!==r.target.classList.contains('active'))) sync();});
    nav.querySelectorAll('.nav-btn').forEach(b=>observer.observe(b,{attributes:true,attributeOldValue:true,attributeFilter:['class','style']}));
    // Observe body visibility/theme separately; avoid observing our own preview mutations.
    new MutationObserver(sync).observe(document.body,{attributes:true,attributeFilter:['class','data-appearance']});
    window.addEventListener('resize',sync);
    if (window.ResizeObserver) new ResizeObserver(sync).observe(nav);
    window.addEventListener('blur',cancel);
    sync();
}
/* @ft-end b088 */
