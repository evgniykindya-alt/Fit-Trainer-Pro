window.addEventListener('error', (e) => { 
    console.error('[FT error]', e.error || e.message);
    try {
        const log = readStoredArray('ft_error_log');
        log.push({ ts: Date.now(), msg: String(e.message || e.error || 'Unknown'), src: String(e.filename || ''), line: e.lineno });
        while (log.length > 50) log.shift();
        writeAuxLog('ft_error_log', log);
    } catch(err) {}
});
window.addEventListener('unhandledrejection', (e) => { 
    console.error('[FT unhandled]', e.reason);
    try {
        const log = readStoredArray('ft_error_log');
        log.push({ ts: Date.now(), msg: 'Promise rejection: ' + String(e.reason || 'Unknown') });
        while (log.length > 50) log.shift();
        writeAuxLog('ft_error_log', log);
    } catch(err) {}
});

const APP_VERSION = '1.2.217';
const TAB_ID = 'tab_' + Math.random().toString(36).slice(2) + '_' + Date.now();
const TAB_LOCK_KEY = 'ft_tab_lock';
/** Чужой lock «жив», если heartbeat был недавно (учитываем throttling фона) */
const TAB_LOCK_STALE_MS = 8000;
const TAB_HEARTBEAT_MS = 1500;
/** После refresh/kill ждём, пока «мертвый» lock протухнет, прежде чем считать его второй вкладкой */
const TAB_LOCK_CONFIRM_MS = 8500;
let tabLockInterval = null;
let multiTabWarningShown = false;
let tabLockCheckTimer = null;
let tabLockChannel = null;
let isPrimaryTab = false;
let tabLockListenersBound = false;
let swRegistrationGlobal = null;
let swError = false;
/* @ft-block b001 */
window.addEventListener('online', updateFooter);
window.addEventListener('offline', updateFooter);

/* @ft-block b002 */

const SCHEMA_VERSION = 2;
(function initSchema() {
    try {
        const v = parseInt(localStorage.getItem('ft_schema_version') || '0', 10);
        if (v < SCHEMA_VERSION) localStorage.setItem('ft_schema_version', String(SCHEMA_VERSION));
    } catch(e) {}
})();

/* @ft-block b003 */
if (!checkStorageAvailable()) {
    setTimeout(() => showToast('⚠️ Хранилище недоступно — данные не сохраняются.', 12000), 1500);
}

/* @ft-block b004 */

/* @ft-block b005 */
let pendingRunDiscard = false;
/* @ft-block b006 */

const Storage = {
    get(key, defaultValue) {
        try { const item = localStorage.getItem(key); return item ? JSON.parse(item) : defaultValue; }
        catch (e) { return defaultValue; }
    },
    set(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); return true; }
        catch (e) { console.warn('[Storage.set]', key, e); return false; }
    }
};

// Безопасное чтение списков из localStorage: повреждённая запись не должна
// ломать интерфейс журналов и диагностики.
const auxLogs = new Map();
let auxReady = false;
/* @ft-block b007 */

(async function() {
    try {
        if (navigator.storage && navigator.storage.persist) {
            const granted = await navigator.storage.persist();
            if (!granted) setTimeout(() => showToast('⚠️ Браузер может удалить данные при очистке кэша', 5000), 8000);
        }
    } catch(e) {}
})();

const DB = {
    workouts: Storage.get('ft_workouts', []),
    templates: Storage.get('ft_templates', []),
    programs: Storage.get('ft_programs', []),
    history: Storage.get('ft_history', []),
    measurements: Storage.get('ft_measurements', []),
    settings: Storage.get('ft_settings', {})
};
DB.settings = Object.assign({
    wakeLock: false, voice: false, countdown: false, resetCountdown: false, smartProgression: true, smartPlateau: true, smartDecline: true, smartRest: true,
    workoutSettingsPriority: 'workout',
    defaultAutoStart: true, continuousBeep: false, overtimeStopwatch: false, finalWarnSeconds: 5,
    alarmSound: 'alarm', hiddenBuiltins: [],
    minuteBeep: false, minuteBeepInterval: 60,
    announceNumbers: true, announceWorkoutName: true, announceExerciseName: true, announceExerciseGoal: true, announceRestName: true, countdownDuration: 3, showStartTime: false,
    themeMode: 'auto', appearanceStyle: 'glass', timerFont: 'theme', appFontEnabled: false, stageMotion: true, energyDisplay: {enabled:false}, voiceRate: 1, voiceURI: null,
    announceButtons: false,
    notifyScheduledWorkouts: true, planReminderGroup: true, notifyShowCompleted: true,
    showActivityCalendar: true,
    autoBackupReminder: true, lastBackupAt: 0, lastBackupRecordCount: 0,
    askReps: true, askWeight: false,
    showLastExercise: true, autoFillWeight: true, autoFillReps: true, trackPRs: true, shareImageCard: true,
    roundWeight: false, largeRunControls: false, showVolumeStats: true, confirmSkipExercise: false,
    hiddenMenuItems: [],
    hiddenBottomNavItems: [],
    showBottomNav: true, bottomNavTransparency: null,
    accordions: {},
    dismissedUntil: {},
    lastNotifAutoShow: '',
    snoozeDuration: 2,
    fontSizeMode: 'normal',
    highContrast: false,
    compactWorkouts: false,
    streakGuard: true, streakGuardHour: 18,
    weeklyDigest: true,
    quietHours: false, quietHoursStart: 22, quietHoursEnd: 8,
    programsCalendarCollapsed: false,
    builtinTemplatesCollapsed: false,
    weekMetric: 'work',
    weekRange: 8,
    homeStreakCollapsed: false,
    homePlanCollapsed: false,
    progressMode: 'sets', hideQuickStart: false, quickStartCollapsed: false,
    measurementsChartCollapsed: false,
    measurementsSummaryCollapsed: false,
    measurementsCurrentCollapsed: false,
    measurementsBodyCollapsed: false,
    historyPersonalRecordsCollapsed: false
}, DB.settings);
if ('announceConfirm' in DB.settings) delete DB.settings.announceConfirm;
if (!Array.isArray(DB.settings.hiddenBuiltins)) DB.settings.hiddenBuiltins = [];
if (!['auto','light','dark'].includes(DB.settings.themeMode)) DB.settings.themeMode = 'auto';
DB.settings.appearanceStyle = normalizeAppearanceStyle(DB.settings.appearanceStyle);
DB.settings.timerFont = normalizeTimerFont(DB.settings.timerFont);
DB.settings.appFontEnabled = DB.settings.appFontEnabled === true;
DB.settings.bottomNavTransparency = normalizeBottomNavTransparency(DB.settings.bottomNavTransparency);
if (![0.8, 1, 1.3].includes(DB.settings.voiceRate)) DB.settings.voiceRate = 1;
if (!['voice','beep','off'].includes(DB.settings.soundMode)) DB.settings.soundMode = 'beep';
if ('voice' in DB.settings) delete DB.settings.voice;
if (typeof DB.settings.autoBackupReminder !== 'boolean') DB.settings.autoBackupReminder = true;
if (typeof DB.settings.lastBackupAt !== 'number') DB.settings.lastBackupAt = 0;
if (typeof DB.settings.lastBackupRecordCount !== 'number') DB.settings.lastBackupRecordCount = 0;
if (typeof DB.settings.askReps !== 'boolean') DB.settings.askReps = true;
if (typeof DB.settings.askWeight !== 'boolean') DB.settings.askWeight = false;
if (typeof DB.settings.showLastExercise !== 'boolean') DB.settings.showLastExercise = true;
if (typeof DB.settings.autoFillWeight !== 'boolean') DB.settings.autoFillWeight = true;
if (typeof DB.settings.autoFillReps !== 'boolean') DB.settings.autoFillReps = true;
if (typeof DB.settings.trackPRs !== 'boolean') DB.settings.trackPRs = true;
if (typeof DB.settings.shareImageCard !== 'boolean') DB.settings.shareImageCard = true;
if (typeof DB.settings.roundWeight !== 'boolean') DB.settings.roundWeight = false;
if ('showProgressionHint' in DB.settings) delete DB.settings.showProgressionHint;
if (typeof DB.settings.largeRunControls !== 'boolean') DB.settings.largeRunControls = false;
if (typeof DB.settings.showVolumeStats !== 'boolean') DB.settings.showVolumeStats = true;
if (typeof DB.settings.confirmSkipExercise !== 'boolean') DB.settings.confirmSkipExercise = false;
if ('weightUnit' in DB.settings) delete DB.settings.weightUnit;
if (typeof DB.settings.announceWorkoutName !== 'boolean') DB.settings.announceWorkoutName = true;
if (typeof DB.settings.announceExerciseName !== 'boolean') DB.settings.announceExerciseName = true;
if (typeof DB.settings.announceExerciseGoal !== 'boolean') DB.settings.announceExerciseGoal = true;
if (typeof DB.settings.announceRestName !== 'boolean') DB.settings.announceRestName = true;
if (typeof DB.settings.overtimeStopwatch !== 'boolean') DB.settings.overtimeStopwatch = false;
if (typeof DB.settings.finalWarnSeconds !== 'number' || ![0,5,10,15,20,30].includes(DB.settings.finalWarnSeconds)) DB.settings.finalWarnSeconds = 5;
if (typeof DB.settings.showActivityCalendar !== 'boolean') DB.settings.showActivityCalendar = true;
if (typeof DB.settings.notifyScheduledWorkouts !== 'boolean') DB.settings.notifyScheduledWorkouts = true;
if (typeof DB.settings.notifyShowCompleted !== 'boolean') DB.settings.notifyShowCompleted = true;
if (typeof DB.settings.showBottomNav !== 'boolean') DB.settings.showBottomNav = true;
if (!DB.settings.accordions || typeof DB.settings.accordions !== 'object') DB.settings.accordions = {};
if (!DB.settings.dismissedUntil || typeof DB.settings.dismissedUntil !== 'object' || Array.isArray(DB.settings.dismissedUntil)) DB.settings.dismissedUntil = {};
if (typeof DB.settings.lastNotifAutoShow !== 'string') DB.settings.lastNotifAutoShow = '';
if (![1,2,3,4,24].includes(DB.settings.snoozeDuration)) DB.settings.snoozeDuration = 2;
if (!['small','normal','large'].includes(DB.settings.fontSizeMode)) DB.settings.fontSizeMode = 'normal';
if (typeof DB.settings.highContrast !== 'boolean') DB.settings.highContrast = false;
if (typeof DB.settings.compactWorkouts !== 'boolean') DB.settings.compactWorkouts = false;
if (typeof DB.settings.streakGuard !== 'boolean') DB.settings.streakGuard = true;
if (typeof DB.settings.streakGuardHour !== 'number') DB.settings.streakGuardHour = 18;
if (typeof DB.settings.weeklyDigest !== 'boolean') DB.settings.weeklyDigest = true;
if (typeof DB.settings.quietHours !== 'boolean') DB.settings.quietHours = false;
if (typeof DB.settings.quietHoursStart !== 'number') DB.settings.quietHoursStart = 22;
if (typeof DB.settings.quietHoursEnd !== 'number') DB.settings.quietHoursEnd = 8;
if (typeof DB.settings.programsCalendarCollapsed !== 'boolean') DB.settings.programsCalendarCollapsed = false;
if (!DB.settings.historyProgramDayCollapsed || typeof DB.settings.historyProgramDayCollapsed !== 'object' || Array.isArray(DB.settings.historyProgramDayCollapsed)) DB.settings.historyProgramDayCollapsed = {};
if (!DB.settings.historyProgramCollapsed || typeof DB.settings.historyProgramCollapsed !== 'object' || Array.isArray(DB.settings.historyProgramCollapsed)) DB.settings.historyProgramCollapsed = {};
if (typeof DB.settings.builtinTemplatesCollapsed !== 'boolean') DB.settings.builtinTemplatesCollapsed = false;
if (typeof DB.settings.weekMetric !== 'string') DB.settings.weekMetric = 'work';
if (![4,8,12].includes(DB.settings.weekRange)) DB.settings.weekRange = 8;
if (typeof DB.settings.homeStreakCollapsed !== 'boolean') DB.settings.homeStreakCollapsed = false;
if (typeof DB.settings.homePlanCollapsed !== 'boolean') DB.settings.homePlanCollapsed = false;
if (!['sets','exercises'].includes(DB.settings.progressMode)) DB.settings.progressMode = 'sets';
if (typeof DB.settings.hideQuickStart !== 'boolean') DB.settings.hideQuickStart = false;
if (typeof DB.settings.quickStartCollapsed !== 'boolean') DB.settings.quickStartCollapsed = false;
if (typeof DB.settings.measurementsChartCollapsed !== 'boolean') DB.settings.measurementsChartCollapsed = false;
if (typeof DB.settings.measurementsSummaryCollapsed !== 'boolean') DB.settings.measurementsSummaryCollapsed = false;
if (typeof DB.settings.measurementsCurrentCollapsed !== 'boolean') DB.settings.measurementsCurrentCollapsed = false;
if (typeof DB.settings.measurementsBodyCollapsed !== 'boolean') DB.settings.measurementsBodyCollapsed = false;
if (typeof DB.settings.historyPersonalRecordsCollapsed !== 'boolean') DB.settings.historyPersonalRecordsCollapsed = false;
// Миграция: старое «summary» → current+body
if (DB.settings.measurementsSummaryCollapsed) {
    if (DB.settings.measurementsCurrentCollapsed === false) DB.settings.measurementsCurrentCollapsed = true;
    if (DB.settings.measurementsBodyCollapsed === false) DB.settings.measurementsBodyCollapsed = true;
}
if (!DB.settings.accordions || typeof DB.settings.accordions !== 'object') DB.settings.accordions = {};
if (!Array.isArray(DB.settings.accordions.measurementsOrder)) {
    DB.settings.accordions.measurementsOrder = ['current', 'body'];
} else {
    DB.settings.accordions.measurementsOrder = DB.settings.accordions.measurementsOrder.filter(k => k === 'current' || k === 'body');
    if (!DB.settings.accordions.measurementsOrder.includes('current')) DB.settings.accordions.measurementsOrder.unshift('current');
    if (!DB.settings.accordions.measurementsOrder.includes('body')) DB.settings.accordions.measurementsOrder.push('body');
}
if (!Array.isArray(DB.measurements)) DB.measurements = [];
const HIDEABLE_MENU_KEYS = ['templates','programs','activity','history','measurements'];
if (!Array.isArray(DB.settings.hiddenMenuItems)) DB.settings.hiddenMenuItems = [];
DB.settings.hiddenMenuItems = DB.settings.hiddenMenuItems.filter(k => HIDEABLE_MENU_KEYS.includes(k));
if (!Array.isArray(DB.settings.hiddenBottomNavItems)) DB.settings.hiddenBottomNavItems = [];
DB.settings.hiddenBottomNavItems = DB.settings.hiddenBottomNavItems.filter(k => HIDEABLE_MENU_KEYS.includes(k));

const activityCache = { key: null, value: null };
/* @ft-block b008 */

/* @ft-block b009 */
/* @ft-block b010 */
/* @ft-block b011 */

/* @ft-block b012 */
/* @ft-block b013 */
/* @ft-block b014 */
/* @ft-block b015 */

const customConfirmQueue = [];
let customConfirmBusy = false;
/* @ft-block b016 */

const askRepsQueue = [];
let askRepsBusy = false;
/** @deprecated use askSetResult */
/* @ft-block b017 */

/* @ft-block b018 */

// History is never pruned for quota recovery.
let historyStoreReady = false;
let historyStoreFailed = false;
/* @ft-block b019 */

const DAY_KEYS = ['mon','tue','wed','thu','fri','sat','sun'];
const DAY_NAMES_SHORT = { mon:'Пн', tue:'Вт', wed:'Ср', thu:'Чт', fri:'Пт', sat:'Сб', sun:'Вс' };
const DAY_NAMES_FULL = { mon:'Понедельник', tue:'Вторник', wed:'Среда', thu:'Четверг', fri:'Пятница', sat:'Суббота', sun:'Воскресенье' };

const BUILTIN_TEMPLATES = [
    { builtin: true, id: 'bt_1', name: 'Пресс 10 минут', autoStart: true, exercises: [
        { kind: 'exercise', name: 'Скручивания', type: 'sets', setsCount: 3, setMode: 'reps', targetReps: 15, restBetweenSets: 30, notes: '' },
        { kind: 'rest', restType: 'rest', duration: 30, notes: '' },
        { kind: 'exercise', name: 'Подъём ног', type: 'sets', setsCount: 3, setMode: 'reps', targetReps: 12, restBetweenSets: 30, notes: '' },
        { kind: 'rest', restType: 'rest', duration: 30, notes: '' },
        { kind: 'exercise', name: 'Планка', type: 'sets', setsCount: 2, setMode: 'time', setDuration: 45, restBetweenSets: 30, notes: '' },
        { kind: 'rest', restType: 'rest', duration: 30, notes: '' },
        { kind: 'exercise', name: 'Велосипед', type: 'reps', targetReps: 20, notes: '' }
    ]},
    { builtin: true, id: 'bt_2', name: 'Отжимания прогрессия', autoStart: true, exercises: [
        { kind: 'exercise', name: 'Отжимания классические', type: 'sets', setsCount: 3, setMode: 'reps', targetReps: 12, restBetweenSets: 60, notes: '' },
        { kind: 'rest', restType: 'rest', duration: 60, notes: '' },
        { kind: 'exercise', name: 'Отжимания узкие', type: 'sets', setsCount: 3, setMode: 'reps', targetReps: 10, restBetweenSets: 60, notes: '' },
        { kind: 'rest', restType: 'rest', duration: 60, notes: '' },
        { kind: 'exercise', name: 'Отжимания широкие', type: 'sets', setsCount: 3, setMode: 'reps', targetReps: 10, restBetweenSets: 60, notes: '' },
        { kind: 'rest', restType: 'rest', duration: 60, notes: '' },
        { kind: 'exercise', name: 'Алмазные', type: 'reps', targetReps: 8, notes: '' }
    ]},
    { builtin: true, id: 'bt_3', name: 'Планка Challenge', autoStart: false, exercises: [
        { kind: 'warmup', name: 'Разминка', duration: 180, mode: 'timer' },
        { kind: 'exercise', name: 'Планка на локтях', type: 'time', notes: 'Максимум' },
        { kind: 'rest', restType: 'rest', duration: 60, notes: '' },
        { kind: 'exercise', name: 'Планка на руках', type: 'time', notes: '' },
        { kind: 'rest', restType: 'rest', duration: 60, notes: '' },
        { kind: 'exercise', name: 'Боковая планка (лево)', type: 'time', notes: '' },
        { kind: 'rest', restType: 'rest', duration: 45, notes: '' },
        { kind: 'exercise', name: 'Боковая планка (право)', type: 'time', notes: '' }
    ]},
    { builtin: true, id: 'bt_4', name: 'Растяжка', autoStart: false, exercises: [
        { kind: 'warmup', name: 'Разминка', duration: null, mode: 'free' },
        { kind: 'exercise', name: 'Наклон к ногам', type: 'time', notes: '30 сек' },
        { kind: 'rest', restType: 'rest', duration: 90, notes: '' },
        { kind: 'exercise', name: 'Бабочка', type: 'time', notes: '' },
        { kind: 'rest', restType: 'rest', duration: 90, notes: '' },
        { kind: 'exercise', name: 'Поза ребёнка', type: 'time', notes: '' },
        { kind: 'rest', restType: 'rest', duration: 120, notes: '' },
        { kind: 'exercise', name: 'Кошка-корова', type: 'time', notes: '' },
        { kind: 'rest', restType: 'water', duration: null, notes: '' }
    ]}
];

// Migration runs after persistent storage has loaded.

/* @ft-block b020 */

let availableVoices = [];
/* @ft-block b021 */

const SNOOZE_OPTIONS = [{ v: 1, t: '1 час' }, { v: 2, t: '2 часа' }, { v: 3, t: '3 часа' }, { v: 4, t: '4 часа' }, { v: 24, t: 'До завтра' }];
/* @ft-block b022 */

const ACTIVITY_CARDS_DEFAULT = ['week','heatmap','timeofday','weeks','besthour','exercise-progress','plan','total'];
const ACTIVITY_CARDS_LABELS = {
    week: '📈 Неделя',
    heatmap: '📅 Активность 30 дней',
    timeofday: '🕐 Когда вы тренируетесь',
    weeks: '📈 Работа по неделям',
    besthour: '⏰ Лучшее время',
    'exercise-progress': '📈 Прогресс по упражнениям',
    plan: '📋 Выполнение программ (30 дней)',
    total: '🏆 Всего'
};
/* @ft-block b023 */

let activityExerciseSelected = null;
let activityExercisePeriod = 30;
let activityExerciseMetric = 'max';
let activityTableSort = 'date-desc';
let activityExerciseWorkoutFilter = 'all';

/* @ft-block b024 */

let exitProtectionActive = false;
/* @ft-block b025 */
window.addEventListener('popstate', async () => {
    if (!exitProtectionActive) return;
    if (!runState || runState.phase === 'finish') { disableExitProtection(); return; }
    const exited = await confirmExit();
    if (!exited) { try { history.pushState({ ftProtected: true, ts: Date.now() }, '', location.href); } catch(err) {} }
});
window.addEventListener('beforeunload', (e) => {
    if (!exitProtectionActive) return;
    if (!runState || runState.phase === 'finish') return;
    e.preventDefault(); e.returnValue = 'Тренировка не завершена. Выйти?';
    return e.returnValue;
});

let audioCtx = null;
let audioResumeJob=null, audioResumeFailed=false, audioFreshGesture=false;
/* @ft-block b026 */
let timerResetPending = false;
/* @ft-block b027 */
document.addEventListener('click', (e) => {
    if (!getEffectiveSetting('announceButtons') || !isVoiceMode()) return;
    if (!runState || runState.phase === 'finish') return;
    if (runState.isMuted) return;
    const runScreen = document.getElementById('screen-run');
    if (!runScreen || !runScreen.classList.contains('active')) return;
    try {
        const btn = e.target.closest('button, .menu-btn, .sound-option, .tab');
        if (!btn) return;
        if (!btn.closest('#screen-run')) return;
        if (btn.classList.contains('sheet-btn-cancel')) return;
        if (btn.classList.contains('icon-btn')) { const t = btn.getAttribute('title') || btn.getAttribute('aria-label') || ''; if (t) speakButton(t); return; }
        let txt = (btn.innerText || btn.textContent || '').trim();
        if (!txt) { const t = btn.getAttribute('title') || btn.getAttribute('aria-label') || ''; if (t) txt = t; }
        if (txt) speakButton(txt);
    } catch(err) {}
}, true);

/* @ft-block b028 */

const ALARM_SOUNDS = {
    classic: { name: 'Классический', desc: 'Один бип', playOnce: (ctx) => {
        const osc = ctx.createOscillator(); const gain = ctx.createGain();
        osc.type = 'sine'; osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.3);
        osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.3);
    }, loopPattern: [{ type: 'beep', dur: 300, freq: 880, wave: 'sine' }, { type: 'silence', dur: 700 }] },
    alarm: { name: 'Будильник', desc: 'Бип-бип', playOnce: (ctx) => {
        [0, 0.2].forEach(o => {
            const osc = ctx.createOscillator(); const gain = ctx.createGain();
            osc.type = 'square'; osc.frequency.value = 650;
            gain.gain.setValueAtTime(0.15, ctx.currentTime + o);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + o + 0.18);
            osc.connect(gain); gain.connect(ctx.destination);
            osc.start(ctx.currentTime + o); osc.stop(ctx.currentTime + o + 0.18);
        });
    }, loopPattern: [{ type: 'beep', dur: 180, freq: 650, wave: 'square' }, { type: 'silence', dur: 100 }, { type: 'beep', dur: 180, freq: 650, wave: 'square' }, { type: 'silence', dur: 600 }] },
    soft: { name: 'Мягкий', desc: 'Низкий тон', playOnce: (ctx) => {
        const osc = ctx.createOscillator(); const gain = ctx.createGain();
        osc.type = 'triangle'; osc.frequency.value = 440;
        gain.gain.setValueAtTime(0.25, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
        osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.5);
    }, loopPattern: [{ type: 'beep', dur: 400, freq: 440, wave: 'triangle' }, { type: 'silence', dur: 800 }] },
    siren: { name: 'Сирена', desc: 'Плавная', playOnce: (ctx) => {
        const osc = ctx.createOscillator(); const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(500, ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(900, ctx.currentTime + 0.3);
        osc.frequency.linearRampToValueAtTime(500, ctx.currentTime + 0.6);
        gain.gain.setValueAtTime(0.25, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.6);
        osc.connect(gain); gain.connect(ctx.destination); osc.start(); osc.stop(ctx.currentTime + 0.6);
    }, loopPattern: [{ type: 'siren', dur: 600, freqStart: 500, freqEnd: 900 }, { type: 'silence', dur: 600 }] }
};
const MINUTE_BEEP_INTERVALS = [{ v: 60, t: 'Каждую минуту' }, { v: 120, t: 'Каждые 2 мин' }, { v: 300, t: 'Каждые 5 мин' }, { v: 600, t: 'Каждые 10 мин' }];
const COUNTDOWN_INTERVALS = [{ v: 3, t: '3 сек' }, { v: 5, t: '5 сек' }, { v: 10, t: '10 сек' }, { v: 15, t: '15 сек' }, { v: 20, t: '20 сек' }];

/* @ft-block b029 */

const RUN_STATE_KEY = 'ft_run_state';
let lastRunCheckpoint = 0;
let hiddenAt = 0;
let ftVoiceHiddenStage = null;
let runStateSaveQuotaRetryDone = false;

/* @ft-block b030 */
let activeRunJournal = null, runJournalReady = false;
/* @ft-block b031 */

let notifGrabberBound = false;
/* @ft-block b032 */
const INDIVIDUAL_NOTIF_DELAYS = [0.5,1,2,4,24];
/* @ft-block b033 */

/* @ft-block b034 */

const REST_PRESETS = [
    { v: 10, t: '10 сек' }, { v: 15, t: '15 сек' }, { v: 30, t: '30 сек' }, { v: 45, t: '45 сек' },
    { v: 60, t: '1 мин' }, { v: 90, t: '1 мин 30 сек' }, { v: 120, t: '2 мин' }, { v: 180, t: '3 мин' }, { v: 300, t: '5 мин' }
];

let liveEditor = null;
let editingId = null, editingIsTemplate = false, editorExercises = [];
let editorUsesPersonalSettings = false;
let editingProgramId = null, editorProgram = null;
let previewWorkoutId = null;
let restAlarmTimeout = null, restVoiceTimeout = null;
let exerciseAlarmTimeout = null, exerciseVoiceTimeout = null;
let restAlarmGeneration = 0, exerciseAlarmGeneration = 0;
let previewCtx = null;
let collapsedWeeks = {};
let collapsedEditorElements = {};
let allEditorCollapsed = false;
let homeSelectedExerciseIndex = 0;
let programsCalendarMonth = new Date();
let historySelectionMode = false;
let historySelectedIds = new Set();
let historyGroupMode = DB.settings.historyGroupMode || 'week';
let historyGroupCollapsed = DB.settings.historyGroupCollapsed && typeof DB.settings.historyGroupCollapsed === 'object' ? DB.settings.historyGroupCollapsed : {};
let templatesSelectionMode = false;
let templatesSelectedIds = new Set();
let programsSelectionMode = false;
let programsSelectedIds = new Set();
let measurementsSelectionMode = false;
let measurementsSelectedIds = new Set();
let workoutsSelectionMode = false;
let workoutsSelectedIds = new Set();

let wakeLockSentinel = null, wakeLockPending = null, wakeLockGeneration = 0;
/* @ft-block b035 */

/* @ft-block b036 */
const NO_NAV_SCREENS = ['screen-run', 'screen-editor', 'screen-program-editor', 'screen-preview'];

let settingsReturnScreen = 'screen-home';
/* @ft-block b037 */

// Screen history is independent of browser history and never reopens stale editors or runs.
const swipeScreens = new Set(['screen-home','screen-workouts','screen-templates','screen-programs','screen-activity','screen-history','screen-measurements','screen-settings']);
let swipeTrail = [], swipeIndex = -1, swipeReplay = false;
/* @ft-block b038 */
let edgeTouch=null;
document.addEventListener('touchstart',e=>{
    edgeTouch=null;
    if (DB.settings.swipeNavigation===false || e.touches.length!==1 || e.target.closest('input,textarea,select,button,a,canvas,svg,.notif-grabber,.notif-side-grabber,.swipe-container,.swipe-action-container,[draggable=true]')) return;
    const t=e.touches[0],w=window.innerWidth;
    if (t.clientX>30 && t.clientX<w-30) return;
    edgeTouch={x:t.clientX,y:t.clientY,w,id:t.identifier,locked:false,ts:Date.now()};
},{passive:true});
document.addEventListener('touchmove',e=>{
    if (!edgeTouch || e.touches.length!==1) { edgeTouch=null; return; }
    const t=e.touches[0],dx=t.clientX-edgeTouch.x,dy=t.clientY-edgeTouch.y;
    if (!edgeTouch.locked && (Date.now()-edgeTouch.ts>300 || document.querySelector(".ft-dragging"))) {edgeTouch=null;return;}
    if (!edgeTouch.locked && Math.abs(dy)>12 && Math.abs(dy)>Math.abs(dx)) {edgeTouch=null;return;}
    if (Math.abs(dx)>14 && Math.abs(dx)>Math.abs(dy)*1.7) edgeTouch.locked=true;
    if (edgeTouch.locked && e.cancelable) e.preventDefault();
},{passive:false});
document.addEventListener('touchcancel',()=>{edgeTouch=null;},{passive:true});
document.addEventListener('touchend',e=>{
    const start=edgeTouch;edgeTouch=null;
    if (!start || !start.locked || DB.settings.swipeNavigation===false) return;
    const t=Array.from(e.changedTouches).find(t=>t.identifier===start.id);
    if (!t) return;
    const dir=swipeDirection(start.x,start.y,t.clientX,t.clientY,start.w);
    if (dir && !document.querySelector(".ft-dragging")) performScreenSwipe(dir);
},{passive:true});
/* @ft-block b039 */

document.addEventListener('touchstart', (e) => {
    document.querySelectorAll('.swipe-container .history-card').forEach(card => {
        if (card.style.transform && !card.contains(e.target)) { card.style.transition = 'transform 0.2s'; card.style.transform = ''; }
    });
}, { passive: true });

// Единый свайп удаления для всех карточек с уже существующим действием удаления.
// Свайп только открывает красную кнопку; удаление выполняется штатным обработчиком карточки.
const GENERIC_SWIPE_WIDTH = 112;
// Свайп удаления намеренно оставлен только в истории замеров.
// История тренировок использует отдельный механизм .swipe-container ниже.
const genericSwipeSelectors = '.measure-item';
let openedGenericSwipe = null;
const initializedGenericSwipe = new WeakSet();

/* @ft-block b040 */

// MutationObserver покрывает и повторно отрисованные списки, не вмешиваясь в их бизнес-логику.
const genericSwipeObserver = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
        mutation.addedNodes.forEach((node) => { if (node.nodeType === 1) scanGenericSwipeDeletes(node); });
    }
});
if (document.body) {
    scanGenericSwipeDeletes();
    genericSwipeObserver.observe(document.body, { childList: true, subtree: true });
} else {
    document.addEventListener('DOMContentLoaded', () => {
        scanGenericSwipeDeletes();
        genericSwipeObserver.observe(document.body, { childList: true, subtree: true });
    }, { once: true });
}

document.addEventListener('touchstart', (e) => {
    const target = e.target;
    const wrapper = target && target.closest ? target.closest('.swipe-action-container') : null;
    if (!wrapper) closeGenericSwipe();
    document.querySelectorAll('.swipe-container .history-card').forEach(card => {
        if (card.style.transform && !card.contains(target)) { card.style.transition = 'transform 0.18s ease'; card.style.transform = ''; const wrap = card.closest('.swipe-container'); if (wrap) wrap.classList.remove('swipe-open', 'swipe-gesture-active'); }
    });
}, { passive: true });

/* @ft-block b041 */

let draggedItem = null, dragPlaceholder = null, dragOffsetY = 0, longPressTimer = null;
let dragContext = null;
/* @ft-block b042 */
document.addEventListener('touchmove', handleGlobalTouchMove, { passive: false });
document.addEventListener('touchend', handleGlobalTouchEnd);
document.addEventListener('touchcancel', handleGlobalTouchEnd);
document.addEventListener('click', function(e) {
    if (window.__activityDragJustEnded && e.target.closest?.('#activity-reorder-list .activity-card')) { e.preventDefault(); e.stopImmediatePropagation(); return; }
    if (!window.__programDragJustEnded) return;
    if (e.target.closest && e.target.closest('.program-draggable-card')) {
        e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    }
}, true);
/* @ft-block b043 */

/* @ft-block b044 */

let activityTab = 'overview', activityRange = 'week', activityMonth = new Date(), activityProgram = '';
/* @ft-block b045 */

// Keep existing pictograms; add a semantic icon to every plain action label.
/* @ft-block b046 */

/* @ft-block b047 */

const MEASURE_METRICS = [
    { key: 'weight', label: 'Вес', unit: 'кг', step: 0.001, max: 500 },
    { key: 'chest', label: 'Грудь', unit: 'см', step: 0.5, max: 300 },
    { key: 'waist', label: 'Талия', unit: 'см', step: 0.5, max: 300 },
    { key: 'hips', label: 'Бёдра', unit: 'см', step: 0.5, max: 300 },
    { key: 'neck', label: 'Шея', unit: 'см', step: 0.5, max: 100 },
    { key: 'shoulders', label: 'Плечи', unit: 'см', step: 0.5, max: 300 },
    { key: 'biceps', label: 'Бицепс', unit: 'см', step: 0.5, max: 100 },
    { key: 'forearm', label: 'Предплечье', unit: 'см', step: 0.5, max: 80 },
    { key: 'thigh', label: 'Бедро', unit: 'см', step: 0.5, max: 150 },
    { key: 'calf', label: 'Голень', unit: 'см', step: 0.5, max: 80 }
];
let measurementsActiveMetric = 'weight';
let measurementsRange = 'all';
let measurementHistoryGroupMode = 'week';

/* @ft-block b048 */

let editingMeasurementId = null;

/* @ft-block b049 */

/* @ft-block b050 */

/* @ft-block b051 */

/* @ft-block b052 */
window.deleteWeek = deleteWeek;
/* @ft-block b053 */
let saveProgramInProgress=false;
/* @ft-block b054 */
window.deleteProgram = deleteProgram;
window.deleteProgramById = deleteProgramById;

/* @ft-block b055 */
let _editorDragJustEnded = false;
/* @ft-block b056 */
let saveWorkoutInProgress = false;
/* @ft-block b057 */

let runState = null;
let ftEnergyController = null;
var ftEnergyReady = true;
/* @ft-block b058 */
// No wake lock requests; consume wake gestures only while the display is dimmed.
window.addEventListener('load',()=>{
    if(typeof FTEnergyDisplay==='undefined')return;
    const get=()=>ftEnergyGetController();
    FTEnergyDisplay.bindWakeInput(document,get,'PointerEvent' in window);
    document.addEventListener('focusin',()=>ftEnergySync(),true);
    document.addEventListener('focusout',()=>setTimeout(ftEnergySync,0),true);
    document.addEventListener('visibilitychange',ftEnergyWake);
    window.addEventListener('pageshow',ftEnergyWake);
    window.addEventListener('pagehide',()=>ftEnergyGetController()?.suspend());
    // Modals are appended to body; do not dim interactive sheets.
    if(typeof MutationObserver!=='undefined')new MutationObserver(()=>{if(runState)ftEnergySync();}).observe(document.body,{childList:true});
    ftEnergySync();
});

let runNavigationUndo = null;
let runReturnScreen = 'screen-home';
const RING_CIRCUMFERENCE = 2 * Math.PI * 54;
/** Монотонные часы: Date.now() для длительностей (не копятся секунды с setInterval). */
const durationClock = FTRunJournal.createClock(Date.now(), performance.now(), document.hidden);
/* @ft-block b059 */
// После фона / блокировки экрана сразу догоняем UI по реальному времени
if (typeof document !== 'undefined') {
    window.addEventListener('pagehide', () => { ftSuspendRunVoice(); if (runState && runState.phase !== 'finish') saveRunState(); });
    document.addEventListener('freeze', () => { ftSuspendRunVoice(); if (runState && runState.phase !== 'finish') saveRunState(); });
    window.addEventListener('pageshow', ftResumeRunVoice);
    document.addEventListener('resume', ftResumeRunVoice);
    window.addEventListener('focus', ftResumeRunVoice);
}
/* @ft-block b060 */
/* === СЕКУНДОМЕР-ТОЧКА === */
const RING_RADIUS = 54;
/* @ft-block b061 */
/* @ft-block b062 */
/* @ft-block b063 */
/* @ft-block b064 */
let runProgressHistoryCache = null;
/* @ft-block b065 */
let startWorkoutInProgress = false;
/* @ft-block b066 */
let finishExerciseInProgress = false;
/* @ft-block b067 */
// A subsequent deliberate interaction commits the previous navigation, not a stale snapshot.
document.addEventListener('click', e => {
    const pending = runNavigationUndo;
    if (!pending || e.target.closest?.('#run-navigation-undo, [data-restore-navigation]')) return;
    if (!e.target.closest?.('#screen-run button, .bottom-sheet-overlay button, .notif-side-overlay button')) return;
    if (pending.finish) { e.preventDefault(); e.stopImmediatePropagation(); }
    commitRunNavigation();
}, true);
let skipExerciseInProgress = false;
/* @ft-block b068 */

/* @ft-block b069 */
setInterval(() => { refreshRunStartElapsed(); }, 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshRunStartElapsed(); });
window.addEventListener('pageshow', refreshRunStartElapsed);

/* @ft-block b070 */
/* @ft-block b071 */

/* @ft-block b072 */

const WORKOUT_FEELINGS = ['Очень тяжело','Тяжело','Нормально','Хорошо','Отлично'];
const WORKOUT_FEELING_EMOJI = ['😫','😕','😐','🙂','😄'];
/* @ft-block b073 */
const feelingSaving = new Set();
/* @ft-block b074 */
let _lastFinishedWorkoutSnapshot = null;

/* @ft-block b075 */
/* @ft-block b076 */
/* @ft-block b077 */
/* @ft-block b078 */
/* @ft-block b079 */
const FINAL_WARN_INTERVALS = [
    { v: 5, t: '5 секунд' },
    { v: 10, t: '10 секунд' },
    { v: 15, t: '15 секунд' },
    { v: 20, t: '20 секунд' },
    { v: 30, t: '30 секунд' }
];
/* @ft-block b080 */
/* @ft-block b081 */
let ftBackupShownDay="";
/* @ft-block b082 */
const NOTIF_DISMISSED_KEY = 'ft_notif_dismissed';
/* @ft-block b083 */
document.addEventListener('touchstart', (e) => {
    if(e.target.closest('#day-selected-list [data-day-index]')) return;
    const sheet = e.target.closest('.notif-side-sheet');
    // Comparison uses its own grabber handler; do not treat vertical content scrolling as dismissal.
    if (!sheet || sheet.classList.contains('ft-comparison-sheet')) return;
    const grip = e.target.closest('.notif-side-grabber');
    if (!grip && sheet.scrollTop > 0) return;
    let startX = e.touches[0].clientX;
    let dx = 0;
    let dragging = false;
    const overlay = sheet.parentElement;
    const onMove = (ev) => {
        const current = ev.touches[0].clientX;
        dx = current - startX;
        if (dx < 0) dx = 0;
        if (dx > 4) dragging = true;
        if (dragging) { sheet.style.transition = 'none'; sheet.style.transform = `translateX(${dx}px)`; if (overlay) overlay.style.background = `rgba(0,0,0,${Math.max(0, 0.5 - dx/500)})`; }
    };
    const onEnd = () => {
        document.removeEventListener('touchmove', onMove);
        document.removeEventListener('touchend', onEnd);
        sheet.style.transition = 'transform 0.2s ease-out';
        if (overlay) overlay.style.background = '';
        if (dx > 100) {
            sheet.style.transform = `translateX(100%)`;
            if (overlay) overlay.style.opacity = '0';
            // Важно: если это диалог ввода повторов/веса — резолвим промис, иначе зависает finishExercise
            let handled = false;
            try {
                if (overlay && typeof overlay._ftOnDismiss === 'function') {
                    overlay._ftOnDismiss();
                    handled = true;
                }
            } catch(e) {}
            if (!handled) {
                setTimeout(() => { try { if (overlay && overlay.parentNode) overlay.remove(); } catch(e) {} updateNotifGrabber(); }, 200);
            }
        }
        else { sheet.style.transform = ''; }
        startX = 0; dx = 0; dragging = false;
    };
    document.addEventListener('touchmove', onMove, { passive: true });
    document.addEventListener('touchend', onEnd);
}, { passive: true });

(function setupPullToRefresh() {
    const appContainer = document.querySelector('.app-container');
    if (!appContainer) return;
    let indicator = document.getElementById('ptr-indicator');
    if (!indicator) {
        indicator = document.createElement('div');
        indicator.id = 'ptr-indicator';
        indicator.className = 'ptr-indicator';
        indicator.textContent = 'Потяните';
        document.body.appendChild(indicator);
    }
    let startY = 0, pulling = false, threshold = 90;
    function canPull() {
        // Не мешаем тренировке и оверлеям
        if (document.querySelector('.notif-side-overlay, .bottom-sheet-overlay, .multi-tab-warning')) return false;
        const run = document.getElementById('screen-run');
        if (run && run.classList.contains('active')) return false;
        return appContainer.scrollTop <= 2;
    }
    function refreshActiveScreen() {
        const active = document.querySelector('.screen.active');
        if (!active) return;
        const id = active.id;
        try {
            if (id === 'screen-home') {
                if (typeof ensureNoStuckRunState === 'function') ensureNoStuckRunState();
                renderStreakBanner(); renderHomeTodayBanner(); applyHomeMenuVisibility();
                if (typeof applyQuickStartCollapsed === 'function') applyQuickStartCollapsed();
                updateFooter(); updateNotifGrabber();
            } else if (id === 'screen-history') renderHistory();
            else if (id === 'screen-activity') renderActivity();
            else if (id === 'screen-workouts') renderWorkoutsList();
            else if (id === 'screen-measurements') renderMeasurements();
            else if (id === 'screen-programs') renderPrograms();
            else if (id === 'screen-templates') renderTemplates();
            else if (id === 'screen-settings') { if (typeof renderSettings === 'function') renderSettings(); }
            else if (id === 'screen-editor') { /* не сбрасываем редактор */ }
            else if (id === 'screen-run') { if (typeof renderRun === 'function') renderRun(); }
        } catch (err) { console.error('[ptr]', err); }
    }
    appContainer.addEventListener('touchstart', (e) => {
        if (canPull()) { startY = e.touches[0].clientY; pulling = true; }
        else pulling = false;
    }, { passive: true });
    appContainer.addEventListener('touchmove', (e) => {
        if (!pulling) return;
        const dy = e.touches[0].clientY - startY;
        if (dy > 36) {
            indicator.classList.add('active');
            indicator.classList.remove('refreshing');
            // Короткие фразы — всегда в одну строку
            indicator.textContent = dy > threshold ? 'Отпустите для обновления' : 'Потяните для обновления';
        } else {
            indicator.classList.remove('active');
        }
    }, { passive: true });
    appContainer.addEventListener('touchend', (e) => {
        if (!pulling) return;
        pulling = false;
        const dy = e.changedTouches[0].clientY - startY;
        if (dy > threshold) {
            indicator.classList.add('active', 'refreshing');
            indicator.textContent = 'Обновляем…';
            refreshActiveScreen();
            (async () => {
                const updateResult = await checkForAppUpdate();
                if (updateResult === 'waiting') {
                    indicator.textContent = 'Устанавливаем обновление…';
                    // Сначала подписываемся на смену worker, затем отправляем SKIP_WAITING.
                    // Так не пропускаем controllerchange и не перезагружаем старую версию.
                    let reloaded = false;
                    const onControllerChange = () => {
                        if (reloaded || !isSafeToApplyAppUpdate()) return;
                        reloaded = true;
                        navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
                        setTimeout(() => location.reload(), 250);
                    };
                    navigator.serviceWorker.addEventListener('controllerchange', onControllerChange);
                    const activated = await activateWaitingAppUpdate();
                    if (!activated) navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
                    setTimeout(() => {
                        if (!reloaded) navigator.serviceWorker.removeEventListener('controllerchange', onControllerChange);
                    }, 10000);
                } else if (updateResult === 'deferred') {
                    indicator.textContent = 'Обновление отложено до завершения работы';
                } else if (updateResult === 'failed') {
                    indicator.textContent = 'Обновление не готово · повторите позже';
                } else if (updateResult === 'downloading') {
                    indicator.textContent = 'Обновление загружается · повторите позже';
                } else if (updateResult === 'offline') {
                    indicator.textContent = 'Данные обновлены · нет связи для проверки версии';
                } else if (updateResult === 'unavailable') {
                    indicator.textContent = 'Данные экрана обновлены';
                } else {
                    indicator.textContent = 'Данные обновлены · версия актуальна';
                }
                setTimeout(() => {
                    indicator.classList.remove('refreshing', 'active');
                    indicator.textContent = 'Потяните для обновления';
                }, updateResult === 'waiting' ? 1800 : 1400);
            })();
        } else {
            indicator.classList.remove('active', 'refreshing');
            indicator.textContent = 'Потяните для обновления';
        }
    }, { passive: true });
})();

document.addEventListener('click', handleAudioGesture, { capture: true });
document.addEventListener('touchend', handleAudioGesture, { capture: true, passive: false });
function ftSuspendRunVoice() {
    if (hiddenAt) return;
    hiddenAt = Date.now();
    if(typeof audioRecovery!=='undefined')audioRecovery=null;
    if(typeof audioGestureJob!=='undefined')audioGestureJob=null;
    if(typeof hideAudioUnlockPrompt==='function')hideAudioUnlockPrompt();
    if (runState && (isVoiceMode()||typeof isBeepMode==='function'&&isBeepMode())) {
        const phase=runState.phase,flag=phase==='work'?'timerFinished':phase+'Finished';
        ftVoiceHiddenStage={session:runState,index:runState.index,set:runState.currentSet,phase,flag,finished:!!runState[flag]};
        if(typeof suspendNativeWarning==='function')suspendNativeWarning();
        if(typeof suspendIntervalSpeech==='function')suspendIntervalSpeech();
        const pending=typeof beginCurrentElementFlow==='function'&&beginCurrentElementFlow.pendingTitle;
        if(pending?.session===runState){pending.interrupt();try{speechSynthesis.cancel();}catch(e){}}
        if(typeof FTLocalVoice!=='undefined' && FTLocalVoice.active()){if(FTLocalVoice.suspend)FTLocalVoice.suspend();else FTLocalVoice.stop();try{speechSynthesis.cancel();}catch(e){}}
    }
}
function ftResumeRunVoice() {
    if(document.hidden || !hiddenAt) return;
    nowMs();
    const previousVoiceStage=ftVoiceHiddenStage;ftVoiceHiddenStage=null;
    const hiddenMs=Math.max(0,Date.now()-hiddenAt);
    hiddenAt=0; // Consume once: focus, pageshow and visibilitychange may all fire.
    const sameStage=previousVoiceStage && runState===previousVoiceStage.session && runState.index===previousVoiceStage.index && runState.currentSet===previousVoiceStage.set && runState.phase===previousVoiceStage.phase;
    const finishedVoiceStage=sameStage && !previousVoiceStage.finished && !!runState[previousVoiceStage.flag];
    // Reconnect audio only; the periodic timer decides whether an interval was missed.
    if(runState && (isVoiceMode()||typeof isBeepMode==='function'&&isBeepMode()) && !runState.isMuted){
        if(typeof audioLog==='function')audioLog('возврат, интервал '+(getEffectiveSetting('minuteBeep')?(getEffectiveSetting('minuteBeepInterval')||60)+' с':'выкл'));
        if(typeof wakeRunAudio==='function')wakeRunAudio(hiddenMs);else unlockAudio();
        try{if(typeof FTLocalVoice!=='undefined' && FTLocalVoice.active()) FTLocalVoice.foreground(hiddenMs);}catch(e){}
    }
    if(!runState&&typeof audioCtx!=='undefined'&&audioCtx&&typeof wakeRunAudio==='function')wakeRunAudio(hiddenMs);
    if (runState?.phase === 'countdown') {
        FTRunJournal.countdownRemaining(runState, Date.now(), performance.now(), !!runState.countdownWasHidden);
        runState.countdownWasHidden = false;
    }
    if ((DB.settings.themeMode || 'auto') === 'auto') applyTheme();
    if (runState && runState.phase !== 'finish') {
        acquireWakeLock();
        try { restartTicker(); renderRun(); } catch (e) { try { ensureTicker(); updateTimersUI(); } catch (e2) {} }
        const title=typeof beginCurrentElementFlow==='function'&&beginCurrentElementFlow.pendingTitle;
        if(title?.interrupted){
            beginCurrentElementFlow.pendingTitle=null;
            if(FTRunJournal.readyTargetMatches(runState,title.session,title.index,title.element))beginCurrentElementFlow(title.fromAuto);
        }
        if(sameStage && (isVoiceMode()||typeof isBeepMode==='function'&&isBeepMode()) && runState===previousVoiceStage.session && runState.phase===previousVoiceStage.phase && runState.index===previousVoiceStage.index && runState.currentSet===previousVoiceStage.set && !runState.isMuted && !runState._menuOpen && !runState[runState.phase+'Paused']){
            // If the alarm was started in the background, no unheard repetitions count.
            // Reconnect only a genuinely expired alarm; ordinary short restores stay silent.
            const continuous=typeof getEffectiveSetting==='function'&&getEffectiveSetting('continuousBeep');
            if(continuous&&runState.phase==='rest'&&runState.restFinished&&!runState.restBannerMode&&(finishedVoiceStage||previousVoiceStage.finished&&(hiddenMs>=60000||!isVoiceMode())))startRestAlarm();
            else if(continuous&&runState.phase==='work'&&runState.timerFinished&&(finishedVoiceStage||previousVoiceStage.finished&&(hiddenMs>=60000||!isVoiceMode())))startExerciseAlarm();
            else if(finishedVoiceStage&&!isVoiceMode())playEndBeep();
            else if(finishedVoiceStage)speakCritical(previousVoiceStage.phase==='rest'?'отдых закончен':previousVoiceStage.phase==='warmup'?'разминка завершена':'упражнение сделано',true);
        }
        saveRunState();
    }
    updateFooter();
    if (document.getElementById('screen-home').classList.contains('active')) { try { renderHomeTodayBanner(); renderStreakBanner(); } catch(e) {} }
    updateNotifGrabber();
}
document.addEventListener('visibilitychange', () => {
    nowMs();
    if (!document.hidden) { ftResumeRunVoice(); return; }
    ftSuspendRunVoice();
    if (runState?.phase === 'countdown') {
        FTRunJournal.countdownRemaining(runState, Date.now(), performance.now(), false);
        runState.countdownWasHidden = true;
    }
    if (runState && runState.phase !== 'finish') {
        try { restartTicker(); } catch (e) {}
        saveRunState();
    }
});

if ('speechSynthesis' in window) {
    try { refreshVoices(); if (speechSynthesis.onvoiceschanged !== undefined) speechSynthesis.onvoiceschanged = () => refreshVoices(); } catch(e) {}
}
try {
    applyTheme();
    try {
        const mq = window.matchMedia('(prefers-color-scheme: light)');
        if (mq && mq.addEventListener) mq.addEventListener('change', () => { if ((DB.settings.themeMode || 'auto') === 'auto') applyTheme(); });
    } catch(e) {}
} catch(e) {}
try { applyFontSize(); applyCompactWorkouts(); } catch(e) {}

/* @ft-block b084 */

try { navigator.serviceWorker?.addEventListener('message', event => ftQueuePushOpen(event.data)); } catch(e) {}
ftReadPushLaunch();

window.addEventListener('load', async () => {
    const blocker = document.createElement('div'); blocker.style.cssText='position:fixed;inset:0;z-index:99999;background:var(--bg);display:grid;place-items:center'; blocker.textContent='Загрузка данных…'; document.body.appendChild(blocker);
    try { await initHistoryStorage(); if(typeof FTLocalVoice!=='undefined'){await FTLocalVoice.migrate();await FTLocalVoice.load();FTLocalVoice.prepare(DB.settings.voiceURI);} initFitHomeOrder(); } finally { blocker.remove(); }
    setInterval(() => { if (!document.hidden) {checkScheduledNotifications();checkAutoBackupReminder();} }, 60000);
    // A failed /state cancellation must be retried even when the workout's
    // phase has not changed again; a page reload must not be required.
    setInterval(() => { if(!document.hidden&&typeof ftWatchSyncCurrent==='function')ftWatchSyncCurrent(true); }, 20000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkScheduledNotifications(); });
    setTimeout(async () => {
        try { initTabLock(); } catch(e) {}
        try {
            if (typeof forceClearRunState === 'function' && runState && runState.phase === 'finish') forceClearRunState();
            if (typeof ensureNoStuckRunState === 'function') ensureNoStuckRunState();
            if (typeof runDataIntegrityCheck === 'function') runDataIntegrityCheck(false);
            renderStreakBanner(); renderHomeTodayBanner(); applyHomeMenuVisibility();
            if (typeof applyQuickStartCollapsed === 'function') applyQuickStartCollapsed();
        } catch(e) {}
        try { updateFooter(); } catch(e) {}
        try { initNotifGrabber(); updateNotifGrabber(); } catch(e) {}
        const pushLaunchPending=!!ftPushPending;
        ftPushReady=true;ftDrainPushOpen();
        try { await initServiceWorker(); } catch(e) { console.error('[SW]', e); }
        if(!pushLaunchPending&&!ftPushPending)try { showManualUpdateResult(); await offerResumeSavedSession(); } catch(e) { console.error(e); }
        setTimeout(() => {
            try { checkScheduledNotifications(); } catch(e) { console.error('[notif]', e); }
            setTimeout(() => { try { checkAutoBackupReminder(); } catch(e) { console.error('[backup]', e); } }, 1500);
        }, 500);
    }, 200);
});

// Long press on the card itself; ordinary taps and scrolling remain available.
/* @ft-block b085 */
// Home order is initialized after storage hydration.


/* @ft-block b086 */
/* @ft-block b087 */

// Bottom navigation: preview on drag, commit once on release.
/* @ft-block b088 */
setupBottomNavSlide();

/* @ft-block b089 */
/* @ft-block b090 */

// Independent, opt-in server bridge; failures cannot alter local workout timing.
/* @ft-block b091 */

// Schedule reminders on the VPS from the currently synced local data.
// Never change local settings, history or timers from this bridge.
var ftReminderDebounce;
/* @ft-block b092 */

// Workout comparison — presentation only, no mutation of historic records or timer state.
/* @ft-block b093 */
/* @ft-block b094 */
/* @ft-block b095 */
/* @ft-block b096 */
/* @ft-block b097 */
