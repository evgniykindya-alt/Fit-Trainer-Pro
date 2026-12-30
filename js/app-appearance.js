/* Fit Trainer Pro — Темы, визуальные настройки и параметры звука.
 * Classic script: declarations only. Shared state and startup remain in app.js.
 * Keep inline-handler compatibility until the next modularization stage. */

/* @ft-start b014 */
function applyFontSize() {
    document.documentElement.classList.remove('font-small', 'font-large');
    if (DB.settings.fontSizeMode === 'small') document.documentElement.classList.add('font-small');
    else if (DB.settings.fontSizeMode === 'large') document.documentElement.classList.add('font-large');
}
function applyCompactWorkouts() { document.body.classList.toggle('compact-workouts', !!DB.settings.compactWorkouts); }
function applyHomeMenuVisibility() {
    const quick = document.getElementById('quick-start-section');
    if (quick) { quick.style.display = DB.settings.hideQuickStart ? 'none' : ''; const wrapper = quick.closest('.ft-home-item'); if(wrapper) wrapper.hidden = !!DB.settings.hideQuickStart; }
    const narrowIdToKey = {
        'menu-btn-templates': 'templates', 'menu-btn-programs': 'programs',
        'menu-btn-activity': 'activity', 'menu-btn-history': 'history',
        'menu-btn-measurements': 'measurements'
    };
    Object.keys(narrowIdToKey).forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        el.style.display = DB.settings.hiddenMenuItems.includes(narrowIdToKey[id]) ? 'none' : '';
        el.classList.remove('menu-wide');
    });
    const visibleNarrowCount = Object.keys(narrowIdToKey).filter(id => {
        const el = document.getElementById(id);
        return el && el.style.display !== 'none';
    }).length;
    const settingsBtn = document.getElementById('menu-btn-settings');
    if (settingsBtn) { settingsBtn.classList.toggle('menu-wide', (visibleNarrowCount % 2 === 0)); }
    document.querySelectorAll('.ft-home-item').forEach(w=>{const b=w.querySelector('.menu-btn');if(!b||b.parentElement!==w)return;w.hidden=b.style.display==='none';w.classList.toggle('menu-wide',b.classList.contains('menu-wide'));});
    document.querySelectorAll('.nav-btn[data-hideable]').forEach(btn => {
        btn.style.display = DB.settings.hiddenBottomNavItems.includes(btn.dataset.hideable) ? 'none' : '';
    });
}
function applyNavVisibility() {
    const active = document.querySelector('.screen.active');
    if (!active) return;
    const id = active.id;
    const contextSettings = id === 'screen-settings' && ['screen-run','screen-editor','screen-program-editor','screen-preview'].includes(settingsReturnScreen);
    const showNav = !contextSettings && (id==='screen-program-editor'||!NO_NAV_SCREENS.includes(id)) && id !== 'screen-home' && DB.settings.showBottomNav !== false;
    document.body.classList.toggle('nav-visible', showNav);
    document.querySelectorAll('.nav-btn').forEach(btn => { const active=btn.dataset.screen === (id==='screen-program-editor'?'screen-programs':id); btn.classList.toggle('active',active); if(active)btn.setAttribute('aria-current','page');else btn.removeAttribute('aria-current'); });
}
/* @ft-end b014 */

/* @ft-start b020 */
function applyTheme() {
    try {
        const mode = DB.settings.themeMode || 'auto';
        let effective = mode;
        if (mode === 'auto') effective = (window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches) ? 'light' : 'dark';
        document.body.classList.toggle('light', effective === 'light');
        const style = normalizeAppearanceStyle(DB.settings.appearanceStyle);
        document.body.dataset.appearance = style;
        syncClassicClockTypography(style);
        applyTimerFont();
        applyBottomNavTransparency(DB.settings.bottomNavTransparency);
        renderBottomNavTransparency();
        document.body.classList.toggle('stage-motion-off', DB.settings.stageMotion === false);
        document.documentElement.dataset.appearance = style;
        document.documentElement.classList.toggle('appearance-light', effective === 'light');
        const meta = document.querySelector('meta[name="theme-color"]');
        if (meta) meta.setAttribute('content', style === 'original' ? (effective === 'light' ? '#f5f5f8' : '#0a0a10') : getComputedStyle(document.body).getPropertyValue('--bg').trim());
    } catch(e) {}
}
// Only visual sizing: long time strings (hours) must also fit inside the Classic ring.
let classicClockObserver = null;
function syncClassicClockTypography(style) {
    if(style !== 'original'){
        if(classicClockObserver){classicClockObserver.disconnect();classicClockObserver=null;}
        return;
    }
    if(classicClockObserver || typeof MutationObserver === 'undefined')return;
    const clocks=['work-timer','warmup-timer','rest-timer'].map(id=>document.getElementById(id)).filter(Boolean);
    const fit=el=>{
        const text=(el.textContent||'').trim();
        const digits=text.replace(/:/g,'').length, separators=text.length-digits;
        const max=text.length<=5?68:Math.min(68,Math.floor(296/Math.max(1,digits+separators*.45)));
        el.style.setProperty('--classic-clock-fit',max+'px');
    };
    classicClockObserver=new MutationObserver(records=>{
        const changed=new Set();
        for(const record of records){const el=record.target.nodeType===3?record.target.parentElement:record.target;if(clocks.includes(el))changed.add(el);}
        for(const el of changed)fit(el);
    });
    for(const el of clocks){fit(el);classicClockObserver.observe(el,{childList:true,characterData:true,subtree:true});}
}
function normalizeAppearanceStyle(style) {
    return ['original','glass','native','fitness'].includes(style) ? style : 'glass';
}
// null retains the theme's original background, gradient and blur.
function normalizeBottomNavTransparency(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return null;
    return Math.max(0, Math.min(90, Math.round(value)));
}
function applyBottomNavTransparency(value) {
    const custom = normalizeBottomNavTransparency(value);
    const body = document.body;
    if (!body) return;
    if (custom === null) {
        delete body.dataset.navTransparency;
        delete body.dataset.navHighTransparency;
        body.style?.removeProperty('--ft-nav-fill');
        body.style?.removeProperty('--ft-nav-alpha');
        body.style?.removeProperty('--ft-nav-blur');
    } else {
        body.dataset.navTransparency = String(custom);
        if (custom > 70) body.dataset.navHighTransparency = 'true';
        else delete body.dataset.navHighTransparency;
        body.style?.setProperty('--ft-nav-fill', (100-custom)+'%');
        body.style?.setProperty('--ft-nav-alpha', ((100-custom)/100).toFixed(2));
        body.style?.setProperty('--ft-nav-blur', (1+21*(90-custom)/90).toFixed(2)+'px');
    }
}
function renderBottomNavTransparency() {
    const range = document.getElementById('set-nav-transparency');
    if (!range || range.type !== 'range') return;
    const label = document.getElementById('set-nav-transparency-value');
    const reset = document.getElementById('set-nav-transparency-reset');
    const current = normalizeBottomNavTransparency(DB.settings.bottomNavTransparency);
    const style = normalizeAppearanceStyle(DB.settings.appearanceStyle);
    const light = document.body.classList.contains('light');
    const themeValue = style === 'glass' ? (light ? 28 : 42) : style === 'original' ? (light ? 35 : 38) : style === 'fitness' ? (light ? 32 : 36) : 0;
    range.value = String(current ?? themeValue);
    const show = value => {
        if (label) label.textContent = value === null ? 'По стилю' : value+'%';
        range.setAttribute('aria-valuetext', value === null ? 'По стилю оформления' : value+' процентов');
        if (reset) reset.disabled = value === null;
    };
    show(current);
    // Preview during the drag; save only once when the value is committed.
    range.oninput = () => { const v = normalizeBottomNavTransparency(Number(range.value)); applyBottomNavTransparency(v); show(v); };
    range.onchange = () => {
        DB.settings.bottomNavTransparency = normalizeBottomNavTransparency(Number(range.value));
        applyBottomNavTransparency(DB.settings.bottomNavTransparency); show(DB.settings.bottomNavTransparency); saveDB('settings');
    };
    if (reset) reset.onclick = () => {
        DB.settings.bottomNavTransparency = null;
        applyBottomNavTransparency(null); renderBottomNavTransparency(); saveDB('settings');
    };
}
function selectStageMotion(enabled) {
    DB.settings.stageMotion = !!enabled; saveDB('settings'); applyTheme();
}
const FT_TIMER_FONTS=[
    {id:'theme',name:'По теме',note:'Прежний'},
    {id:'rounded',name:'Округлый',note:'Nunito'},
    {id:'sport',name:'Спортивный',note:'Barlow Condensed'},
    {id:'mono',name:'Моно',note:'DM Mono'}
];
function normalizeTimerFont(value){return ['theme','rounded','sport','mono'].includes(value)?value:'theme';}
let ftTimerFontObserver=null,ftTimerFontResize=null;
function applyTimerFont(){
    const mode=normalizeTimerFont(DB.settings.timerFont);
    document.body.dataset.timerFont=mode;
    if(DB.settings.appFontEnabled === true && mode!=='theme') document.body.dataset.appFont=mode;
    else delete document.body.dataset.appFont;
    const clocks=['work-timer','warmup-timer','rest-timer','countdown-timer'].map(id=>document.getElementById(id)).filter(Boolean);
    if(ftTimerFontObserver){ftTimerFontObserver.disconnect();ftTimerFontObserver=null;}
    if(ftTimerFontResize){ftTimerFontResize.disconnect();ftTimerFontResize=null;}
    if(mode==='theme'){clocks.forEach(el=>el.style.removeProperty('--ft-timer-fit'));return;}
    const fit=el=>{
        const text=(el.textContent||'').trim();
        const width=el.closest('.timer-ring-wrap')?.clientWidth||220;
        const max=Math.floor(width*.88/Math.max(1,text.length*.64));
        const value=Math.max(22,max)+'px';
        if(el.style.getPropertyValue('--ft-timer-fit')!==value)el.style.setProperty('--ft-timer-fit',value);
    };
    clocks.forEach(fit);
    if(typeof MutationObserver!=='undefined'){
        ftTimerFontObserver=new MutationObserver(records=>{
            const changed=new Set();
            for(const r of records){const el=r.target.nodeType===3?r.target.parentElement:r.target;if(clocks.includes(el))changed.add(el);}
            changed.forEach(fit);
        });
        clocks.forEach(el=>ftTimerFontObserver.observe(el,{childList:true,characterData:true,subtree:true}));
    }
    if(typeof ResizeObserver!=='undefined'){
        ftTimerFontResize=new ResizeObserver(()=>clocks.forEach(fit));
        clocks.forEach(el=>{const ring=el.closest('.timer-ring-wrap');if(ring)ftTimerFontResize.observe(ring);});
    }
}
function renderTimerFontOptions(){
    const c=document.getElementById('timer-font-options');if(!c)return;
    const active=normalizeTimerFont(DB.settings.timerFont);
    const option=document.getElementById('app-font-option');
    if(option)option.checked=DB.settings.appFontEnabled===true;
    const hint=document.getElementById('app-font-hint');
    if(hint)hint.textContent=DB.settings.appFontEnabled!==true?'Если выключено — только цифры таймеров. Работает без интернета.':({theme:'Прежний шрифт интерфейса и таймера.',rounded:'Nunito — весь текст, включая русский.',sport:'Barlow Condensed; русский текст — Roboto Condensed.',mono:'DM Mono; русский текст — IBM Plex Mono.'})[active]+' Работает без интернета.';
    c.innerHTML=FT_TIMER_FONTS.map(f=>`<button type="button" class="ft-timer-font-card" data-font-choice="${f.id}" aria-pressed="${f.id===active}" onclick="selectTimerFont('${f.id}')"><span class="ft-timer-font-card-label">${f.name}</span><span class="ft-timer-font-sample">08:45</span><span class="ft-timer-font-card-note">${f.note}</span></button>`).join('');
}
function selectAppFont(enabled){
    DB.settings.appFontEnabled=enabled===true;saveDB('settings');applyTimerFont();renderTimerFontOptions();
}
function selectTimerFont(mode){
    if(normalizeTimerFont(mode)!==mode)return;
    DB.settings.timerFont=mode;saveDB('settings');applyTimerFont();renderTimerFontOptions();
}
function renderAppearanceStyleOptions() {
    const motion = document.getElementById('stage-motion-option');
    if (motion) motion.checked = DB.settings.stageMotion !== false;
    const select = document.getElementById('appearance-style-options');
    if (select) select.value = normalizeAppearanceStyle(DB.settings.appearanceStyle);
    renderTimerFontOptions();
}
function selectAppearanceStyle(style) {
    if (normalizeAppearanceStyle(style) !== style) return;
    DB.settings.appearanceStyle = style;
    saveDB('settings'); applyTheme(); renderAppearanceStyleOptions();
}
function renderThemeModeOptions() {
    const c = document.getElementById('theme-mode-options');
    if (!c) return;
    const modes = [{ v: 'auto', name: '🌗 Авто', desc: 'Как в системе' }, { v: 'light', name: '☀️ Светлая', desc: 'Всегда светлая' }, { v: 'dark', name: '🌙 Тёмная', desc: 'Всегда тёмная' }];
    const cur = DB.settings.themeMode || 'auto';
    c.innerHTML = modes.map(m => `<div class="sound-option ${cur === m.v ? 'selected' : ''}" onclick="selectThemeMode('${m.v}')"><div class="radio"></div><div class="sound-info"><div class="sound-name">${m.name}</div><div class="sound-desc">${m.desc}</div></div></div>`).join('');
}
function selectThemeMode(mode) { if (!['auto','light','dark'].includes(mode)) return; DB.settings.themeMode = mode; saveDB('settings'); applyTheme(); renderThemeModeOptions(); }
function renderFontSizeOptions() {
    const c = document.getElementById('font-size-options');
    if (!c) return;
    const opts = [{ v: 'small', name: '🔡 Мелкий', desc: 'Больше на экране' }, { v: 'normal', name: '🔤 Обычный', desc: 'Стандартный' }, { v: 'large', name: '🔠 Крупный', desc: 'Легче читать' }];
    const cur = DB.settings.fontSizeMode || 'normal';
    c.innerHTML = opts.map(m => `<div class="sound-option ${cur === m.v ? 'selected' : ''}" onclick="selectFontSize('${m.v}')"><div class="radio"></div><div class="sound-info"><div class="sound-name">${m.name}</div><div class="sound-desc">${m.desc}</div></div></div>`).join('');
}
function selectFontSize(v) { if (!['small','normal','large'].includes(v)) return; DB.settings.fontSizeMode = v; saveDB('settings'); applyFontSize(); renderFontSizeOptions(); }
/* @ft-end b020 */

/* @ft-start b021 */
function refreshVoices() {
    if (!('speechSynthesis' in window)) return;
    try { availableVoices = speechSynthesis.getVoices() || []; } catch(e) { availableVoices = []; }
    renderVoiceOptions();
}
function renderVoiceOptions() {
    const c = document.getElementById('voice-options');
    if (!c) return;
    const ru = availableVoices.filter(v => (v.lang || '').toLowerCase().startsWith('ru'));
    let html = `<div class="sound-option ${!DB.settings.voiceURI ? 'selected' : ''}" onclick="selectVoice(null)"><div class="radio"></div><div class="sound-info"><div class="sound-name">По умолчанию</div><div class="sound-desc">Системный голос</div></div></div>`;
    if (ru.length === 0) html += `<div style="color:var(--muted); font-size:0.85rem; padding:10px; text-align:center;">Русские голоса не найдены</div>`;
    else ru.forEach(v => {
        const sel = DB.settings.voiceURI === v.voiceURI;
        const safe = String(v.voiceURI).replace(/'/g, '&#39;');
        html += `<div class="sound-option ${sel ? 'selected' : ''}" onclick="selectVoice('${safe}')"><div class="radio"></div><div class="sound-info"><div class="sound-name">${escapeHtml(v.name || 'Голос')}</div><div class="sound-desc">${v.lang}</div></div><button class="preview-btn" onclick="event.stopPropagation(); previewVoice('${safe}')" aria-label="Прослушать">▶</button></div>`;
    });
    c.innerHTML = html;
    if(typeof FTLocalVoice!=='undefined') FTLocalVoice.render();
}
function selectVoice(uri) { if(typeof FTLocalVoice!=='undefined') FTLocalVoice.stop(); DB.settings.voiceURI = uri || null; saveDB('settings'); renderVoiceOptions(); if (isVoiceMode()) speakCritical('голос выбран'); }
function previewVoice(uri) {
    if(typeof FTLocalVoice!=='undefined') FTLocalVoice.stop();
    try {
        speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance('Приготовься. Одна минута');
        u.lang = 'ru-RU'; u.rate = DB.settings.voiceRate || 1;
        const v = availableVoices.find(x => x.voiceURI === uri);
        if (v) u.voice = v;
        speechSynthesis.speak(u);
    } catch(e) {}
}
function renderVoiceRateOptions() {
    const c = document.getElementById('voice-rate-options');
    if (!c) return;
    const rates = [{ v: 0.8, name: '🐢 Медленная', desc: 'Понятнее' }, { v: 1.0, name: '🚶 Обычная', desc: 'Как в системе' }, { v: 1.3, name: '🐇 Быстрая', desc: 'Меньше пауз' }];
    const cur = DB.settings.voiceRate || 1;
    c.innerHTML = rates.map(r => `<div class="sound-option ${cur === r.v ? 'selected' : ''}" onclick="selectVoiceRate(${r.v})"><div class="radio"></div><div class="sound-info"><div class="sound-name">${r.name}</div><div class="sound-desc">${r.desc}</div></div></div>`).join('');
}
function selectVoiceRate(v) { DB.settings.voiceRate = v; saveDB('settings'); renderVoiceRateOptions(); if (isVoiceMode()) speakCritical('скорость изменена'); }
/* @ft-end b021 */

/* @ft-start b022 */
function renderSnoozeDurationOptions() {
    const c = document.getElementById('snooze-duration-options');
    if (!c) return;
    const cur = DB.settings.snoozeDuration || 2;
    c.innerHTML = SNOOZE_OPTIONS.map(o => `<div class="sound-option ${cur === o.v ? 'selected' : ''}" onclick="selectSnoozeDuration(${o.v})"><div class="radio"></div><div class="sound-info"><div class="sound-name">${o.t}</div></div></div>`).join('');
}
function selectSnoozeDuration(v) { DB.settings.snoozeDuration = v; saveDB('settings'); renderSnoozeDurationOptions(); }
/* @ft-end b022 */

/* @ft-start b058 */
function ftEnergyGetController() {
    if(!ftEnergyReady)return null;
    if (ftEnergyController || typeof FTEnergyDisplay === 'undefined') return ftEnergyController;
    ftEnergyController = FTEnergyDisplay.createController({
        read: () => ({
            settings: FTCore.energyPolicy(runState,DB.settings),
            session: runState,
            active: !document.hidden && document.getElementById('screen-run')?.classList.contains('active'),
            blocked: !!(document.querySelector('.notif-side-overlay,.bottom-sheet-overlay,.multi-tab-warning,dialog[open]') ||
                document.activeElement?.matches('input,textarea,select,[contenteditable="true"]') ||
                (runNavigationUndo && runNavigationUndo.session === runState))
        }),
        apply: (dim,cfg) => {
            const shade=document.getElementById('ft-energy-shade'),button=document.getElementById('ft-energy-wake');
            if(!shade||!button)return;
            shade.style.setProperty('--ft-energy-opacity',String(1-cfg.brightness/100));
            shade.hidden=!dim;
            button.hidden=!dim;
            document.body.classList.toggle('ft-energy-black',dim&&cfg.black);
            document.documentElement.classList.toggle('ft-energy-black',dim&&cfg.black);
            document.body.classList.toggle('ft-energy-motion',dim&&cfg.motionOff);
        }
    });
    return ftEnergyController;
}
function ftEnergySync() { ftEnergyGetController()?.sync(); }
function ftEnergyWake() { ftEnergyGetController()?.wake(); }
function renderEnergyDisplaySettings() {
    if(typeof FTEnergyDisplay==='undefined')return;
    const cfg=FTEnergyDisplay.normalize(DB.settings.energyDisplay);
    const get=key=>document.getElementById('set-energy-'+key);
    const preview=document.querySelector('.ft-energy-preview');
    function updatePreview(current){
        const label=document.getElementById('set-energy-brightness-value');
        if(label)label.textContent=current.brightness+'%';
        preview?.style.setProperty('--ft-energy-preview-opacity',String(1-current.brightness/100));
        preview?.classList.toggle('is-black',current.black);
    }
    function persist(){
        const next={};
        for(const [key,value] of Object.entries(FTEnergyDisplay.defaults)){
            const el=get(key);if(!el)continue;
            next[key]=typeof value==='boolean'?el.checked:Number(el.value);
        }
        DB.settings.energyDisplay=FTEnergyDisplay.normalize(next);
        updatePreview(DB.settings.energyDisplay);
        saveDB('settings');
        ftEnergyWake();
        ftRefreshSettingsVisibility();
    }
    for(const [key,value] of Object.entries(cfg)){
        const el=get(key);if(!el)continue;
        if(typeof value==='boolean')el.checked=value;else el.value=String(value);
        el.onchange=persist;
    }
    const slider=get('brightness');if(slider)slider.oninput=()=>updatePreview({...cfg,black:get('black').checked,brightness:Number(slider.value)});
    updatePreview(cfg);
}
/* @ft-end b058 */

/* @ft-start b079 */
function updateBackupInfo() {
    const el = document.getElementById('last-backup-info');
    if (!el) return;
    if (DB.settings.lastBackupAt) { el.textContent = formatDate(new Date(DB.settings.lastBackupAt)); }
    else { el.textContent = 'Ещё не делался'; }
}
function updateAnnounceVisibility() {
    const voiceOn = DB.settings.soundMode === 'voice';
    const el = document.getElementById('announce-buttons-row');
    if (el) el.classList.toggle('disabled', !voiceOn);
    document.querySelectorAll('#screen-settings .announce-opt-row').forEach(row => {
        row.classList.toggle('disabled', !voiceOn);
    });
    const hint = document.getElementById('settings-announce-voice-hint');
    if (hint) hint.style.display = voiceOn ? 'none' : 'block';
}
function updateWorkoutAnnounceHint() {
    const smEl = document.getElementById('workout-sound-mode');
    const hint = document.getElementById('workout-announce-voice-hint');
    // In global priority mode the workout sound selector is disabled — show hint based on global mode
    const globalMode = !editorUsesPersonalSettings;
    const mode = globalMode
        ? (DB.settings.soundMode === 'voice' ? 'voice' : 'beep')
        : (smEl?.value || 'beep');
    const voiceOn = mode === 'voice';
    if (hint) hint.style.display = voiceOn ? 'none' : 'block';
    // Dim/disable announce checkboxes when not in voice mode (same UX as global settings)
    const announceIds = [
        'workout-announce-numbers',
        'workout-announce-workout-name',
        'workout-announce-exercise-name',
        'workout-announce-exercise-goal',
        'workout-announce-rest-name'
    ];
    announceIds.forEach(id => {
        const el = document.getElementById(id);
        if (!el) return;
        const row = el.closest('.checkbox-row');
        if (row) row.classList.toggle('disabled', !voiceOn);
        // Don't force-disable the input if the whole editor is in global-priority mode
        // (setWorkoutSettingsFieldsDisabled already handles that). Only dim when voice is off.
        el.disabled = globalMode || !voiceOn;
    });
}
function renderSoundModeOptions() {
    const c = document.getElementById('sound-mode-options');
    if (!c) return;
    const modes = [{ v: 'voice', name: '🗣 Озвучивать', desc: 'Голосом' }, { v: 'beep', name: '🔔 Пикать', desc: 'Короткие сигналы' }, {v:'off',name:'Без звука',desc:'Таймеры без звучания'}];
    c.innerHTML = modes.map(m => { const sel = DB.settings.soundMode === m.v; return `<div class="sound-option ${sel ? 'selected' : ''}" onclick="selectSoundMode('${m.v}')"><div class="radio"></div><div class="sound-info"><div class="sound-name">${m.name}</div><div class="sound-desc">${m.desc}</div></div></div>`; }).join('');
    updateAnnounceVisibility();ftRefreshSettingsVisibility();
}
function selectSoundMode(mode) {
    if(typeof FTLocalVoice!=='undefined') FTLocalVoice.stop();
    if (!['voice','beep','off'].includes(mode)) return;
    DB.settings.soundMode = mode;
    saveDB('settings');
    renderSoundModeOptions();
    try { updateWorkoutAnnounceHint(); } catch(e) {}
}
function renderSoundOptions() {
    const c = document.getElementById('sound-options');
    c.innerHTML = Object.keys(ALARM_SOUNDS).map(k => { const s = ALARM_SOUNDS[k]; const sel = DB.settings.alarmSound === k; return `<div class="sound-option ${sel ? 'selected' : ''}" onclick="selectAlarmSound('${k}')"><div class="radio"></div><div class="sound-info"><div class="sound-name">${s.name}</div><div class="sound-desc">${s.desc}</div></div><button class="preview-btn" onclick="event.stopPropagation(); previewAlarmSound('${k}')" aria-label="Прослушать">▶</button></div>`; }).join('');
}
function selectAlarmSound(k) { DB.settings.alarmSound = k; saveDB('settings'); renderSoundOptions(); }
function renderMinuteBeepOptions() {
    const c = document.getElementById('minute-beep-options');
    c.style.display = DB.settings.minuteBeep ? 'block' : 'none';
    document.getElementById('minute-beep-interval-options').innerHTML = MINUTE_BEEP_INTERVALS.map(o => { const sel = DB.settings.minuteBeepInterval === o.v; return `<div class="sound-option ${sel ? 'selected' : ''}" onclick="selectMinuteBeepInterval(${o.v})"><div class="radio"></div><div class="sound-info"><div class="sound-name">${o.t}</div></div></div>`; }).join('');
}
function selectMinuteBeepInterval(v) { DB.settings.minuteBeepInterval = v; saveDB('settings'); renderMinuteBeepOptions(); }
function renderCountdownIntervals() {
    const c = document.getElementById('countdown-interval-options');
    c.style.display = (DB.settings.countdown || DB.settings.resetCountdown) ? 'block' : 'none';
    document.getElementById('countdown-interval-list').innerHTML = COUNTDOWN_INTERVALS.map(o => { const sel = DB.settings.countdownDuration === o.v; return `<div class="sound-option ${sel ? 'selected' : ''}" onclick="selectCountdownInterval(${o.v})"><div class="radio"></div><div class="sound-info"><div class="sound-name">${o.t}</div></div></div>`; }).join('');
}
function selectCountdownInterval(v) { DB.settings.countdownDuration = v; saveDB('settings'); renderCountdownIntervals(); }
/* @ft-end b079 */

/* @ft-start b080 */
function renderFinalWarnOptions() {
    const wrap = document.getElementById('final-warn-options');
    const list = document.getElementById('final-warn-seconds-list');
    const enabled = Number(DB.settings.finalWarnSeconds) > 0;
    if (wrap) wrap.style.display = enabled ? 'block' : 'none';
    if (!list) return;
    const cur = [5,10,15,20,30].includes(Number(DB.settings.finalWarnSeconds)) ? Number(DB.settings.finalWarnSeconds) : 5;
    list.innerHTML = FINAL_WARN_INTERVALS.map(o => {
        const sel = cur === o.v;
        return `<div class="sound-option ${sel ? 'selected' : ''}" onclick="selectFinalWarnSeconds(${o.v})"><div class="radio"></div><div class="sound-info"><div class="sound-name">${o.t}</div></div></div>`;
    }).join('');
}
function selectFinalWarnSeconds(v) {
    if (![5,10,15,20,30].includes(Number(v))) return;
    DB.settings.finalWarnSeconds = Number(v);
    saveDB('settings');
    const fw = document.getElementById('set-final-warn');
    if (fw) fw.checked = true;
    renderFinalWarnOptions();
}
/* @ft-end b080 */
