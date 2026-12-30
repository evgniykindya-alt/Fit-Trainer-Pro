/* Fit Trainer Pro — Настройки приложения и диагностика.
 * Classic script: declarations only. Shared state and startup remain in app.js.
 * Keep inline-handler compatibility until the next modularization stage. */

/* @ft-start b076 */
async function resetAllSettings() {
    if (!await customConfirm('Сбросить все настройки к значениям по умолчанию?\nТренировки, программы и история останутся.', { danger: true, okText: '↺ Сбросить' })) return;
    const oldSettings = DB.settings;
    DB.settings = {
        wakeLock: false, countdown: false, resetCountdown: false, smartProgression: true, smartPlateau: true, smartDecline: true, smartRest: true, defaultAutoStart: true, continuousBeep: false, overtimeStopwatch: false, finalWarnSeconds: 5,
        workoutSettingsPriority: 'workout',
        alarmSound: 'alarm', hiddenBuiltins: [], minuteBeep: false, minuteBeepInterval: 60,
        announceNumbers: true, announceWorkoutName: true, announceExerciseName: true, announceExerciseGoal: true, announceRestName: true, countdownDuration: 3, showStartTime: false,
        themeMode: 'auto', appearanceStyle: 'glass', timerFont: 'theme', appFontEnabled: false, stageMotion: true, energyDisplay: {enabled:false}, voiceRate: 1, voiceURI: null, announceButtons: false,
        notifyScheduledWorkouts: true, planReminderGroup: true, notifyShowCompleted: true, showActivityCalendar: true,
        autoBackupReminder: true, lastBackupAt: 0, lastBackupRecordCount: 0, askReps: true, askWeight: false,
        showLastExercise: true, autoFillWeight: true, autoFillReps: true, trackPRs: true, shareImageCard: true,
        hiddenMenuItems: [], hiddenBottomNavItems: [], showBottomNav: true, bottomNavTransparency: null, accordions: {}, dismissedUntil: {},
        lastNotifAutoShow: '', snoozeDuration: 2, fontSizeMode: 'normal',
        highContrast: false, compactWorkouts: false, streakGuard: true, streakGuardHour: 18,
        weeklyDigest: true, quietHours: false, quietHoursStart: 22, quietHoursEnd: 8,
        programsCalendarCollapsed: false, builtinTemplatesCollapsed: false, soundMode: 'beep',
        weekMetric: 'work', weekRange: 8,
        homeStreakCollapsed: false, homePlanCollapsed: false, progressMode: 'sets', hideQuickStart: false, quickStartCollapsed: false
    };
    if (!['voice','beep','off'].includes(DB.settings.soundMode)) DB.settings.soundMode = 'beep';
    saveDB('settings');
    applyTheme(); applyFontSize(); applyCompactWorkouts(); applyHomeMenuVisibility();
    renderSettings();
    showUndoToast('Настройки сброшены', () => { DB.settings = oldSettings; saveDB('settings'); applyTheme(); applyFontSize(); applyCompactWorkouts(); applyHomeMenuVisibility(); renderSettings(); });
}
/* @ft-end b076 */

/* @ft-start b078 */
const FT_SETTINGS_DESCRIPTIONS = {
    appearance:'Тема, цвет, шрифты', home:'Видимость разделов и списки',
    bottomnav:'Нижняя панель, прозрачность, свайпы',
    behavior:'Управление, запуск, экран', timers:'Отсчёт, интервалы, автозапуск',
    sound:'Голос, озвучка, сигналы', strength:'Запрос и автоподстановка',
    progression:'Нагрузка, застой, рекомендации', statistics:'Рекорды и объём нагрузки',
    'energy-display':'Яркость во время тренировки', comparison:'Прошлые и текущие результаты',
    sharing:'Карточка и отправка итогов', notify:'Расписание, замеры, тихие часы',
    watch:'iPhone, Apple Watch, подключение', data:'Импорт, экспорт, резервная копия',
    about:'Версия, обновления, диагностика'
};
let ftSettingsRootScroll=0, ftSettingsRootQuery='', ftSettingsRootFocus=null;
function ftSettingsScreen(){return document.getElementById('screen-settings');}
function ftSettingsGroups(){return Array.from(ftSettingsScreen().querySelectorAll('details.settings-group[data-group]'));}
function ftSettingsLabel(group){
    const raw=group.querySelector('summary').textContent.trim();
    const m=raw.match(/^(\p{Extended_Pictographic}[\uFE0F\uFE0E]?)[\s]+(.*)$/u);
    return {icon:m?m[1]:'⚙️',title:m?m[2]:raw};
}
function ftSettingsBuildIndex(){
    const screen=ftSettingsScreen();
    if(screen.querySelector('.ft-settings-index'))return;
    const root=document.createElement('div');root.className='ft-settings-index';
    const empty=document.createElement('p');empty.className='ft-settings-empty';empty.textContent='Ничего не найдено. Попробуйте другое слово.';empty.hidden=true;
    let section=null,list=null;
    for(const node of Array.from(screen.children)){
        if(node.hasAttribute('data-ft-main-section')){
            section=document.createElement('section');section.className='ft-settings-category';
            const title=document.createElement('h2');title.textContent=node.querySelector('h2').textContent;
            section.append(title);
            list=document.createElement('div');list.className='ft-settings-list';section.append(list);
            const context=node.querySelector('p');if(context){const note=document.createElement('p');note.className='ft-settings-context';note.textContent=context.textContent;section.append(note);}
            root.append(section);
        } else if(node.matches('details.settings-group[data-group]')&&list){
            const key=node.dataset.group,{icon,title}=ftSettingsLabel(node);
            const row=document.createElement('button');row.type='button';row.className='ft-settings-link';row.dataset.ftSettingsTarget=key;
            const glyph=document.createElement('span');glyph.className='ft-settings-link-icon';glyph.setAttribute('aria-hidden','true');glyph.textContent=icon;
            const copy=document.createElement('span');copy.className='ft-settings-link-copy';
            const name=document.createElement('span');name.className='ft-settings-link-title';name.textContent=title;
            const desc=document.createElement('span');desc.className='ft-settings-link-desc';desc.textContent=FT_SETTINGS_DESCRIPTIONS[key]||'';
            copy.append(name,desc);
            const chevron=document.createElement('span');chevron.className='ft-settings-chevron';chevron.setAttribute('aria-hidden','true');chevron.textContent='›';
            row.append(glyph,copy,chevron);row.addEventListener('click',()=>ftOpenSettingsPage(key));list.append(row);
        }
    }
    root.append(empty);screen.querySelector('#settings-search').after(root);
    screen.dataset.ftSettingsPage='root';
    const heading=document.createElement('h2');heading.className='ft-settings-page-heading';heading.tabIndex=-1;heading.hidden=true;
    root.after(heading);
}
function ftSettingsUpdateIndex(q=''){
    const screen=ftSettingsScreen(),root=screen.querySelector('.ft-settings-index');
    if(!root)return;
    const groups=ftSettingsGroups(),query=q.trim().toLowerCase();
    for(const row of root.querySelectorAll('[data-ft-settings-target]')){
        const group=groups.find(g=>g.dataset.group===row.dataset.ftSettingsTarget);
        const desc=row.querySelector('.ft-settings-link-desc');
        const matched=group&&!group.classList.contains('setting-search-hidden');
        row.hidden=!!query&&!matched&&!((row.querySelector('.ft-settings-link-title').textContent+' '+(FT_SETTINGS_DESCRIPTIONS[row.dataset.ftSettingsTarget]||'')).toLowerCase().includes(query));
        // Keep matching section names readable rather than exposing inactive controls in search.
        desc.textContent=FT_SETTINGS_DESCRIPTIONS[row.dataset.ftSettingsTarget]||'';
        if(query&&matched){
            const candidate=Array.from(group.querySelector('.group-body').children).find(el=>!el.classList.contains('setting-search-hidden')&&!el.hidden&&el.textContent.toLowerCase().includes(query));
            if(candidate){
                const snippet=(candidate.querySelector('label,.sound-section-title')?.textContent||'').trim();
                if(snippet&&snippet.length<=70)desc.textContent=snippet;
            }
        }
    }
    for(const section of root.querySelectorAll('.ft-settings-category'))section.hidden=!section.querySelector('.ft-settings-link:not([hidden])');
    root.querySelector('.ft-settings-empty').hidden=!!root.querySelector('.ft-settings-link:not([hidden])');
}
function ftSettingsSetPage(key,restore=false){
    ftSettingsBuildIndex();
    const screen=ftSettingsScreen(), groups=ftSettingsGroups(),scroller=document.querySelector('.app-container');
    const group=groups.find(g=>g.dataset.group===key);
    const chosen=group?key:'root';
    screen.dataset.ftSettingsPage=chosen;
    for(const g of groups){g.classList.toggle('ft-settings-current',g===group);if(g===group)g.open=true;}
    const heading=screen.querySelector('.ft-settings-page-heading');
    const title=screen.querySelector('.top-bar h1');
    heading.hidden=!group;
    heading.textContent=group?ftSettingsLabel(group).title:'';
    title.textContent='Настройки';
    const back=screen.querySelector('.top-bar .back-btn');
    back.setAttribute('aria-label',group?'Назад к настройкам':'Назад');
    screen.querySelector('.top-bar [aria-label="Действия"]').hidden=!!group;
    // A detail page always shows its entire existing form, including only valid dependent fields.
    const search=screen.querySelector('#settings-search');
    search.value=group?'':(restore?ftSettingsRootQuery:'');
    filterSettings(search.value);
    scroller.scrollTop=restore&&!group?ftSettingsRootScroll:0;
    if(group)heading.focus({preventScroll:true});
    else if(restore&&ftSettingsRootFocus){
        screen.querySelector('[data-ft-settings-target="'+ftSettingsRootFocus+'"]')?.focus({preventScroll:true});
    }
}
function ftOpenSettingsPage(key){
    ftSettingsBuildIndex();
    if(ftSettingsScreen().dataset.ftSettingsPage==='root'){
        ftSettingsRootScroll=document.querySelector('.app-container').scrollTop;
        ftSettingsRootQuery=document.getElementById('settings-search').value;
        ftSettingsRootFocus=key;
    }
    ftSettingsSetPage(key);
}
function ftSettingsBack(){
    if(!ftSettingsScreen().dataset.ftSettingsPage||ftSettingsScreen().dataset.ftSettingsPage==='root')return false;
    ftSettingsSetPage('root',true);return true;
}
function ftSettingsEnter(){
    ftSettingsRootScroll=0;ftSettingsRootQuery='';ftSettingsRootFocus=null;
    ftSettingsSetPage('root');
}
function resetSettingsSearch() {
    const input = document.getElementById('settings-search');
    if (input) input.value = '';
    filterSettings('');
    const scroller = document.querySelector('.app-container');
    if (scroller) scroller.scrollTo({ top: 0, behavior: 'smooth' });
}
function openSettingsActions() {
    if (hasOpenOverlay()) return;
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay action-menu-overlay';
    const hasSearch = !!((document.getElementById('settings-search')?.value || '').trim());
    ov.innerHTML = `<div class="notif-side-sheet">
        <div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div>
        <h2 class="sheet-title">Настройки · Действия</h2>
        ${hasSearch ? '<button class="btn ghost" onclick="closeTopSheet(); resetSettingsSearch();">✕ Сбросить поиск</button>' : ''}
        <button class="btn ghost" onclick="closeTopSheet(); exportData();">💾 Сделать бэкап</button>
        <div style="color:var(--muted);font-size:.78rem;line-height:1.4;text-align:center;">Создаёт зашифрованную резервную копию всех данных приложения. Для восстановления понадобится пароль.</div>
        <button class="btn danger" onclick="closeTopSheet(); resetAllSettings();">↺ Сбросить настройки</button>
        <div style="color:var(--muted);font-size:.78rem;line-height:1.4;text-align:center;">Сброс вернёт параметры приложения к исходным значениям. Тренировки, программы и история сохранятся.</div>
        <button class="btn sheet-btn-cancel" onclick="closeTopSheet()">Закрыть</button>
    </div>`;
    decorateActionMenu(ov, 'Настройки');
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) closeTopSheet(); });
}

// Keep search visibility separate from functional visibility. Clearing a search
// never reveals an inactive setting or changes the stored preferences.
function ftRefreshSettingsVisibility() {
    const screen=document.getElementById('screen-settings');
    if(!screen)return;
    for(const panel of screen.querySelectorAll('[data-setting-when]')){
        const controls=panel.dataset.settingWhen.split('|').map(id=>document.getElementById(id)).filter(Boolean);
        const visible=controls.some(c=>c.checked&&!c.disabled);
        panel.hidden=!visible;
        if(!panel.id)panel.id='setting-options-'+panel.dataset.settingWhen.replace(/\|/g,'-');
        controls.forEach(c=>{c.setAttribute('aria-controls',panel.id);c.setAttribute('aria-expanded',String(visible));});
    }
    for(const panel of screen.querySelectorAll('[data-setting-value]')){
        const [id,value]=panel.dataset.settingValue.split(':');
        panel.hidden=document.getElementById(id)?.value!==value;
    }
    for(const panel of screen.querySelectorAll('[data-setting-mode]'))panel.hidden=DB.settings.soundMode!==panel.dataset.settingMode;
    const interv=document.getElementById('ft-watch-periodic-interval');
    const mode=document.getElementById('ft-watch-periodic-mode');
    for(const btn of screen.querySelectorAll('[data-periodic-seconds]')){
        const active=mode?.value==='fixed'&&Number(interv?.value)===Number(btn.dataset.periodicSeconds);
        btn.setAttribute('aria-pressed',String(active));btn.classList.toggle('is-selected',active);
    }
}
function filterSettings(q) {
    q = (q || '').toLowerCase().trim();
    document.querySelectorAll('#screen-settings .settings-group').forEach(group => {
        const body = group.querySelector('.group-body');
        if (!body) return;
        const summaryMatch=!!q&&group.querySelector('summary')?.textContent.toLowerCase().includes(q);
        let any=false,sectionMatch=false,heading=null,headingHasMatch=false;
        const finishHeading=()=>{if(heading)heading.classList.toggle('setting-search-hidden',!!q&&!headingHasMatch&&!sectionMatch&&!summaryMatch);};
        for(const row of body.children){
            if(row.classList.contains('settings-section-label')||row.classList.contains('sound-section-title')){
                finishHeading();heading=row;headingHasMatch=false;sectionMatch=!!q&&row.textContent.toLowerCase().includes(q);
                row.classList.toggle('setting-search-hidden',!!q&&!sectionMatch&&!summaryMatch);
                continue;
            }
            const match=!q||summaryMatch||sectionMatch||(row.textContent||'').toLowerCase().includes(q);
            row.classList.toggle('setting-search-hidden',!match);
            if(match){any=true;headingHasMatch=true;}
        }
        finishHeading();
        group.classList.toggle('setting-search-hidden',!!q&&!any);
        // Search matches live in the index; opening a page must not change saved accordions.
    });
    document.querySelectorAll("[data-ft-main-section]").forEach(section=>{let next=section.nextElementSibling,visible=false;while(next&&next.matches(".settings-group")){if(!next.classList.contains("setting-search-hidden"))visible=true;next=next.nextElementSibling;}section.hidden=!!q&&!visible;});
    ftRefreshSettingsVisibility();
    ftSettingsUpdateIndex(q);
}
function setWorkoutSettingsPriority(mode, opts) {
    if (mode !== 'global' && mode !== 'workout') return;
    DB.settings.workoutSettingsPriority = mode;
    try { saveDB('settings'); } catch(e) {}
}
async function enablePersonalSettingsForThisWorkout() {
    const choice = await customConfirm(
        'Сейчас у этой тренировки общие параметры.\n\nНастроить отдельно только её? Остальные тренировки не изменятся.\n\nЕсли нужно поменять правила для всех — выберите «Общие параметры».',
        {
            title: 'Параметры тренировки',
            okText: 'Только эту тренировку',
            cancelText: 'Общие параметры',
            danger: false
        }
    );
    if (choice === true) {
        ftRenderEditorExtras(null);
        editorUsesPersonalSettings = true;
        document.getElementById("editor-settings-group").open = true;
        updateEditorWorkoutSettingsMode();
        showToast('✅ Параметры только для этой тренировки');
        return;
    }
    if (choice === false) {
        openGlobalWorkoutSettingsFromEditor();
    }
}
function openGlobalWorkoutSettingsFromEditor() {
    try { settingsReturnScreen = 'screen-editor'; } catch(e) {}
    showScreen('screen-settings');
    ftOpenSettingsPage("behavior");
}
function notifySaved(msg) {
    showToast(msg || '✅ Сохранено');
}
function notifyCancelled(msg) {
    showToast(msg || 'Отменено');
}
function closeTopSheetCancel() {
    closeTopSheet();
    notifyCancelled();
}
function renderWorkoutSettingsPriority() { /* персональность на уровне тренировки */ }
function renderSettings() {
    if (typeof renderEnergyDisplaySettings === "function") renderEnergyDisplaySettings();
    renderComparisonSettings();
    if (typeof FTWatch !== "undefined") FTWatch.render();
    const pm = document.getElementById('set-progress-mode');
    pm.value = DB.settings.progressMode === 'exercises' ? 'exercises' : 'sets';
    pm.onchange = () => { DB.settings.progressMode = pm.value; saveDB('settings'); };
    const hq = document.getElementById('set-hide-quick-start');
    hq.checked = !!DB.settings.hideQuickStart;
    hq.onchange = () => { DB.settings.hideQuickStart = hq.checked; saveDB('settings'); applyHomeMenuVisibility(); };
    const swipeToggle=document.getElementById('set-swipe-navigation');
    if (swipeToggle) { swipeToggle.checked=DB.settings.swipeNavigation!==false; swipeToggle.onchange=()=>{DB.settings.swipeNavigation=swipeToggle.checked;edgeTouch=null;saveDB('settings');}; }
    const mr=document.getElementById('set-measure-reminder'), mt=document.getElementById('set-measure-time');
    if(mr&&mt){mr.checked=!!DB.settings.measureReminder;mt.value=DB.settings.measureReminderTime||'12:00';mt.disabled=!mr.checked;mr.onchange=()=>{DB.settings.measureReminder=mr.checked;mt.disabled=!mr.checked;saveDB('settings');FTWatch.render();updateNotifGrabber();};mt.onchange=()=>{DB.settings.measureReminderTime=mt.value||'12:00';saveDB('settings');FTWatch.render();updateNotifGrabber();};}

    renderWorkoutSettingsPriority();
    document.getElementById('set-wakelock').checked = DB.settings.wakeLock;
    document.getElementById('set-countdown').checked = DB.settings.countdown;
    document.getElementById('set-smart-progression').checked = DB.settings.smartProgression !== false;
    for(const [id,key] of [['set-smart-plateau','smartPlateau'],['set-smart-decline','smartDecline'],['set-smart-rest','smartRest']]) document.getElementById(id).checked=DB.settings[key]!==false;
    document.getElementById('set-reset-countdown').checked = !!DB.settings.resetCountdown;
    document.getElementById('set-default-auto').checked = DB.settings.defaultAutoStart;
    document.getElementById('set-continuous-beep').checked = DB.settings.continuousBeep;
    const otsSetEl = document.getElementById('set-overtime-stopwatch');
    if (otsSetEl) otsSetEl.checked = !!DB.settings.overtimeStopwatch;
    const fwSetEl = document.getElementById('set-final-warn');
    if (fwSetEl) fwSetEl.checked = Number(DB.settings.finalWarnSeconds) > 0;
    document.getElementById('set-minute-beep').checked = DB.settings.minuteBeep;
    document.getElementById('set-announce-numbers').checked = DB.settings.announceNumbers;
    const awnSetEl = document.getElementById('set-announce-workout-name');
    if (awnSetEl) awnSetEl.checked = DB.settings.announceWorkoutName !== false;
    const aenSetEl = document.getElementById('set-announce-exercise-name');
    if (aenSetEl) aenSetEl.checked = DB.settings.announceExerciseName !== false;
    const aegSetEl = document.getElementById('set-announce-exercise-goal');
    if (aegSetEl) aegSetEl.checked = DB.settings.announceExerciseGoal !== false;
    const arnSetEl = document.getElementById('set-announce-rest-name');
    if (arnSetEl) arnSetEl.checked = DB.settings.announceRestName !== false;
    document.getElementById('set-show-start-time').checked = DB.settings.showStartTime;
    document.getElementById('set-announce-buttons').checked = DB.settings.announceButtons;
    document.getElementById('set-notify-scheduled').checked = DB.settings.notifyScheduledWorkouts;
    document.getElementById('set-notify-show-completed').checked = DB.settings.notifyShowCompleted;
    const showActivityEl = document.getElementById('set-show-activity');
    if (showActivityEl) showActivityEl.checked = DB.settings.showActivityCalendar !== false;
    const askRepsEl = document.getElementById('set-ask-reps');
    if (askRepsEl) askRepsEl.checked = DB.settings.askReps;
    const askWeightEl = document.getElementById('set-ask-weight');
    if (askWeightEl) askWeightEl.checked = !!DB.settings.askWeight;
    const sleSet = document.getElementById('set-show-last-exercise');
    if (sleSet) sleSet.checked = DB.settings.showLastExercise !== false;
    const afwSet = document.getElementById('set-auto-fill-weight');
    if (afwSet) afwSet.checked = DB.settings.autoFillWeight !== false;
    const afrSet = document.getElementById('set-auto-fill-reps');
    if (afrSet) afrSet.checked = DB.settings.autoFillReps !== false;
    const tprSet = document.getElementById('set-track-prs');
    if (tprSet) tprSet.checked = DB.settings.trackPRs !== false;
    const rwSet = document.getElementById('set-round-weight');
    if (rwSet) rwSet.checked = !!DB.settings.roundWeight;
    const svsSet = document.getElementById('set-show-volume-stats');
    if (svsSet) svsSet.checked = DB.settings.showVolumeStats !== false;
    const lrcSet = document.getElementById('set-large-run-controls');
    if (lrcSet) lrcSet.checked = !!DB.settings.largeRunControls;
    document.getElementById('set-confirm-finish').checked=!!DB.settings.confirmFinish;
    document.getElementById('set-skip-warmup').checked=!!DB.settings.skipWarmup;
    const cskSet = document.getElementById('set-confirm-skip');
    if (cskSet) cskSet.checked = !!DB.settings.confirmSkipExercise;
    const sicSet = document.getElementById('set-share-image-card');
    if (sicSet) sicSet.checked = DB.settings.shareImageCard !== false;
    const backupChk = document.getElementById('set-auto-backup');
    if (backupChk) backupChk.checked = DB.settings.autoBackupReminder;
    const showNavChk = document.getElementById('set-show-bottom-nav');
    if (showNavChk) showNavChk.checked = DB.settings.showBottomNav !== false;
    const cwEl = document.getElementById('set-compact-workouts');
    if (cwEl) cwEl.checked = !!DB.settings.compactWorkouts;
    const sgEl = document.getElementById('set-streak-guard');
    if (sgEl) sgEl.checked = !!DB.settings.streakGuard;
    const sghEl = document.getElementById('set-streak-guard-hour');
    if (sghEl) sghEl.value = ftReminderPreferences().times.streak;
    for(const [id,key] of [['set-plan-time','plan'],['set-digest-time','digest'],['set-digest-day','digestDay'],['set-backup-time','backup']]){const e=document.getElementById(id);if(e){const pref=ftReminderPreferences();e.value=key==='digestDay'?String(pref.digestDay):pref.times[key];e.onchange=()=>{ftSetReminderPreference(key,e.value);FTWatch.render();updateNotifGrabber();};}}
    const pg=document.getElementById('set-plan-group');if(pg){pg.checked=DB.settings.planReminderGroup!==false;pg.onchange=()=>{DB.settings.planReminderGroup=pg.checked;saveDB('settings');ftSyncPushReminders();};}
    const sghRow = document.getElementById('streak-guard-hour-row');
    if (sghRow) sghRow.style.display = DB.settings.streakGuard ? 'flex' : 'none';
    const wdEl = document.getElementById('set-weekly-digest');
    if (wdEl) wdEl.checked = !!DB.settings.weeklyDigest;
    const qhEl = document.getElementById('set-quiet-hours');
    if (qhEl) qhEl.checked = !!DB.settings.quietHours;
    const qsEl = document.getElementById('set-quiet-start');
    if (qsEl) qsEl.value = String(DB.settings.quietHoursStart);
    const qeEl = document.getElementById('set-quiet-end');
    if (qeEl) qeEl.value = String(DB.settings.quietHoursEnd);
    const qhRow = document.getElementById('quiet-hours-row');
    if (qhRow) qhRow.style.display = DB.settings.quietHours ? 'flex' : 'none';
    const vib = document.getElementById('vibration-warning');
    if (vib) vib.style.display = (typeof navigator.vibrate === 'function') ? 'none' : 'flex';
    const hideMapInit = { 'set-hide-templates': 'templates', 'set-hide-programs': 'programs', 'set-hide-activity': 'activity', 'set-hide-history': 'history', 'set-hide-measurements': 'measurements' };
    Object.keys(hideMapInit).forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.checked = DB.settings.hiddenMenuItems.includes(hideMapInit[id]);
        el.onchange = () => {
            const key = hideMapInit[id];
            if (el.checked) { if (!DB.settings.hiddenMenuItems.includes(key)) DB.settings.hiddenMenuItems.push(key); }
            else DB.settings.hiddenMenuItems = DB.settings.hiddenMenuItems.filter(k => k !== key);
            saveDB('settings');
            applyHomeMenuVisibility();
        };
    });
    const hideNavMapInit = { 'set-hide-nav-templates': 'templates', 'set-hide-nav-programs': 'programs', 'set-hide-nav-activity': 'activity', 'set-hide-nav-history': 'history', 'set-hide-nav-measurements': 'measurements' };
    Object.keys(hideNavMapInit).forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.checked = DB.settings.hiddenBottomNavItems.includes(hideNavMapInit[id]);
        el.onchange = () => {
            const key = hideNavMapInit[id];
            if (el.checked) { if (!DB.settings.hiddenBottomNavItems.includes(key)) DB.settings.hiddenBottomNavItems.push(key); }
            else DB.settings.hiddenBottomNavItems = DB.settings.hiddenBottomNavItems.filter(k => k !== key);
            saveDB('settings');
            applyHomeMenuVisibility();
        };
    });
    renderThemeModeOptions(); renderAppearanceStyleOptions(); if(typeof renderBottomNavTransparency==='function')renderBottomNavTransparency(); renderFontSizeOptions(); renderSoundModeOptions(); renderSoundOptions(); renderVoiceOptions(); renderVoiceRateOptions(); renderMinuteBeepOptions(); renderCountdownIntervals(); renderFinalWarnOptions(); renderSnoozeDurationOptions();
    updateAnnounceVisibility(); updateBackupInfo(); updateErrorLogInfo();
    // The full-screen settings pages do not alter the legacy saved accordion preferences.
    ftSettingsBuildIndex();
    const selectedGroup=ftSettingsScreen().querySelector('.settings-group.ft-settings-current');
    if(selectedGroup)selectedGroup.open=true;
    const map = {
        'set-wakelock': 'wakeLock', 'set-countdown': 'countdown', 'set-reset-countdown': 'resetCountdown', 'set-smart-progression': 'smartProgression', 'set-smart-plateau':'smartPlateau','set-smart-decline':'smartDecline','set-smart-rest':'smartRest', 'set-default-auto': 'defaultAutoStart',
        'set-continuous-beep': 'continuousBeep', 'set-overtime-stopwatch': 'overtimeStopwatch', 'set-final-warn': '_finalWarnToggle', 'set-minute-beep': 'minuteBeep',
        'set-announce-numbers': 'announceNumbers', 'set-announce-workout-name': 'announceWorkoutName',
        'set-announce-exercise-name': 'announceExerciseName', 'set-announce-exercise-goal': 'announceExerciseGoal', 'set-announce-rest-name': 'announceRestName',
        'set-show-start-time': 'showStartTime', 'set-announce-buttons': 'announceButtons',
        'set-notify-scheduled': 'notifyScheduledWorkouts', 'set-notify-show-completed': 'notifyShowCompleted',
        'set-show-activity': 'showActivityCalendar', 'set-auto-backup': 'autoBackupReminder', 'set-ask-reps': 'askReps', 'set-ask-weight': 'askWeight',
        'set-show-last-exercise': 'showLastExercise', 'set-auto-fill-weight': 'autoFillWeight', 'set-auto-fill-reps': 'autoFillReps', 'set-track-prs': 'trackPRs', 'set-share-image-card': 'shareImageCard',
        'set-round-weight': 'roundWeight', 'set-show-volume-stats': 'showVolumeStats', 'set-large-run-controls': 'largeRunControls', 'set-confirm-skip': 'confirmSkipExercise', 'set-confirm-finish':'confirmFinish','set-skip-warmup':'skipWarmup',
        'set-show-bottom-nav': 'showBottomNav', 'set-compact-workouts': 'compactWorkouts',
        'set-streak-guard': 'streakGuard', 'set-weekly-digest': 'weeklyDigest', 'set-quiet-hours': 'quietHours'
    };
    Object.keys(map).forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.onchange = () => {
            if (id === 'set-final-warn') {
                if (el.checked) {
                    if (![5,10,15,20,30].includes(Number(DB.settings.finalWarnSeconds))) DB.settings.finalWarnSeconds = 5;
                } else {
                    DB.settings.finalWarnSeconds = 0;
                }
                saveDB('settings');
                renderFinalWarnOptions();
                return;
            }
            DB.settings[map[id]] = el.checked;
            saveDB('settings');
            if (id === 'set-notify-scheduled' && el.checked) { try { localStorage.removeItem(NOTIF_DISMISSED_KEY); } catch(e) {} }
            if (id === 'set-continuous-beep') renderSoundOptions();
            if (id === 'set-minute-beep') renderMinuteBeepOptions();
            if (id === 'set-countdown' || id === 'set-reset-countdown') renderCountdownIntervals();
            if (id === 'set-show-activity') renderStreakBanner();
            if (id === 'set-show-bottom-nav') { applyNavVisibility(); updateNotifGrabber(); }
            if (['set-notify-scheduled','set-streak-guard','set-weekly-digest','set-auto-backup','set-notify-show-completed'].includes(id)) { updateNotifGrabber(); FTWatch.render(); }
            if (id === 'set-wakelock') { if (runState && getEffectiveSetting('wakeLock')) acquireWakeLock(); else releaseWakeLock(); }
            if (id === 'set-compact-workouts') applyCompactWorkouts();
            if (id === 'set-streak-guard') { const row = document.getElementById('streak-guard-hour-row'); if (row) row.style.display = el.checked ? 'flex' : 'none'; }
            if (id === 'set-quiet-hours') { updateNotifGrabber(); const row = document.getElementById('quiet-hours-row'); if (row) row.style.display = el.checked ? 'flex' : 'none'; }
        };
    });
    const sgHour = document.getElementById('set-streak-guard-hour');
    if (sgHour) sgHour.onchange = () => { ftSetReminderPreference('streak',sgHour.value); FTWatch.render(); updateNotifGrabber(); };
    const qsSel = document.getElementById('set-quiet-start');
    if (qsSel) qsSel.onchange = () => { DB.settings.quietHoursStart = parseInt(qsSel.value); saveDB('settings'); };
    const qeSel = document.getElementById('set-quiet-end');
    if (qeSel) qeSel.onchange = () => { DB.settings.quietHoursEnd = parseInt(qeSel.value); saveDB('settings'); };
    const screen=document.getElementById('screen-settings');
    if(screen&&!screen.dataset.dependencyBound){
        screen.dataset.dependencyBound='1';
        screen.addEventListener('change',ftRefreshSettingsVisibility);
    }
    ftRefreshSettingsVisibility();
}
/* @ft-end b078 */

/* @ft-start b093 */
function ftComparisonEnabled(where){const c=FTComparison.settings(DB.settings.comparison);return c.enabled&&c[where];}
/* @ft-end b093 */

/* @ft-start b095 */
function renderComparisonSettings(){
    const cfg=FTComparison.settings(DB.settings.comparison);
    for(const key of Object.keys(cfg)){
        const e=document.getElementById('set-compare-'+key);if(!e)continue;
        e.checked=cfg[key];e.onchange=async()=>{
            const old=DB.settings.comparison;
            DB.settings.comparison={...FTComparison.settings(old),[key]:e.checked};
            if(!await saveDB('settings')){DB.settings.comparison=old;renderComparisonSettings();}
            ftRefreshSettingsVisibility();
        };
    }
}
/* @ft-end b095 */

/* @ft-start b097 */
async function openFitDiagnostics(){
    if(hasOpenOverlay())return;
    const ov=document.createElement('div');ov.className='notif-side-overlay ft-diagnostics-overlay';
    ov.innerHTML='<div class="notif-side-sheet result-history-sheet ft-diagnostics-sheet" role="dialog" aria-modal="true" aria-label="Диагностика"><div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div><h2 class="sheet-title">Диагностика</h2><div class="sheet-scroll-area ft-diagnostics" data-results aria-live="polite" role="region" aria-label="Результаты диагностики" tabindex="0">Проверка…</div><div class="sheet-fixed-bottom ft-diagnostics-actions"><button class="btn ghost" data-refresh>Повторить проверку</button><button class="btn ghost" data-backup>Сделать бэкап</button><button class="btn sheet-btn-cancel" data-close>Закрыть</button></div></div>';
    document.body.appendChild(ov);setupSideSwipe(ov.querySelector('.notif-side-sheet'),ov);
    ov.querySelector('[data-close]').onclick=()=>ov.remove();ov.querySelector('[data-backup]').onclick=()=>{ov.remove();exportData();};ov.addEventListener('click',e=>{if(e.target===ov)ov.remove();});
    let busy=false;
    const check=async()=>{if(busy)return;busy=true;const btn=ov.querySelector('[data-refresh]');btn.disabled=true;const results=[];
        const add=(name,value)=>results.push([name,value]);
        add('Версия приложения',APP_VERSION);
        add('Сеть',navigator.onLine?'Доступна':'Офлайн');
        add('Хранилище',historyStoreFailed?'Ошибка':!historyStoreReady?'Не готово':FTHistoryStore.isFallback()?'Резервное локальное':'IndexedDB');
        try{if(historyStoreReady)await FTHistoryStore.flush();add('Очередь сохранения',historyStoreReady?'Нет ошибок':'Не проверена');}catch{add('Очередь сохранения','Ошибка записи');}
        add('История',DB.history.length+' записей');add('Тренировки',String(DB.workouts.length));
        add('Бэкап',DB.settings.lastBackupAt?new Date(DB.settings.lastBackupAt).toLocaleString('ru-RU'):'Не создавался');
        add('Журнал ошибок',String(readStoredArray('ft_error_log').length));
        try{const reg=await navigator.serviceWorker?.getRegistration();add('Офлайн-кэш',reg?.active&&navigator.serviceWorker.controller?'Активен':swError?'Ошибка':'Не активирован');add('Обновление',reg?.waiting?'Доступно':reg?.installing?'Загружается':'Нет ожидающего');const cacheName='fit-trainer-ft-v'+APP_VERSION;const names=await caches.keys();add('Кэш текущей версии',names.includes(cacheName)?'Найден':'Не найден');}catch{add('Офлайн-кэш','Не удалось проверить');}
        try{const push=await FTWatch.diagnostics();add('Push',push.enabled?(push.error?'Сервер недоступен':'Сервер доступен'):'Отключён');if(push.enabled){add('Сервер',push.version==null?'Не проверен':'1.'+push.version);add('Подписка',push.subscribed==null?'Не проверена':push.subscribed?'Есть':'Нет');}}catch{add('Push','Не удалось проверить');}
        ov.querySelector('[data-results]').innerHTML=results.map(([name,value])=>'<div class="stat-row"><span class="stat-label">'+escapeHtml(name)+'</span><b class="stat-value">'+escapeHtml(value)+'</b></div>').join('');
        btn.disabled=false;busy=false;
    };ov.querySelector('[data-refresh]').onclick=check;await check();
}
/* @ft-end b097 */
