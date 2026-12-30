/* Import controller; shared application state is resolved at call time. */
function openImportPicker(mode) {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none;';
    document.body.appendChild(input);

    

    const cleanup = () => { try { input.remove(); } catch(e) {} };

    input.addEventListener('change', (event) => {
        const file = event.target.files[0];
        if (!file) { cleanup(); return; }
        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                if (mode === 'workout') {
                    importWorkoutFromJson(e.target.result);
                } else {
                    importDataFromJson(e.target.result);
                }
            } catch (err) { showToast('Ошибка: ' + err.message); }
            cleanup();
        };
        reader.onerror = () => { showToast('Не удалось прочитать файл'); cleanup(); };
        reader.readAsText(file);
    });

    input.addEventListener('cancel', cleanup);
    try { input.click(); } catch (err) { cleanup(); showToast('Не удалось открыть файл'); return; }
    setTimeout(cleanup, 5 * 60 * 1000);
}

async function importWorkoutFromJson(text) {
    if (importInProgress) return;
    importInProgress = true;
    try {
        const data = JSON.parse(text);
        if (data.type !== 'fit-trainer-workout' || !data.workout) { showToast('Не файл тренировки'); return; }
        const w = data.workout;
        if (!FTCore.workoutValid(w)) { showToast('Неверный формат'); return; }
        FTCore.validateBackup({workouts:[{...w,id:1}]});
        if (!historyStoreReady) throw Error('Хранилище недоступно или выполняется импорт');
        const nw = { id: Date.now(), name: w.name + ' (импорт)', autoStart: w.autoStart || false, exercises: w.exercises, settings: w.settings || null, ...(typeof w.usePersonalSettings === "boolean" ? {usePersonalSettings:w.usePersonalSettings} : {}) };
        while (DB.workouts.some(x => String(x.id) === String(nw.id))) nw.id++;
        DB.workouts.push(nw);
        if (!await saveDB('workouts')) { DB.workouts = DB.workouts.filter(x => x !== nw); return; }
        showToast(`Импортировано: ${nw.name}`);
        showScreen('screen-workouts');
    } catch(err) { showToast('Ошибка: ' + err.message); }
    finally { importInProgress = false; }
}

let importInProgress = false;
let importStaging = false;
async function importDataFromJson(text) {
    if (importInProgress) return;
    importInProgress = true;
    let previous = null;
    try {
        let data;
        try { data = JSON.parse(text); } catch(e) { showToast('Файл повреждён или не является JSON'); return; }
        if (data && data.type === 'fit-trainer-backup-encrypted') {
            const password = await askBackupPassword({ title: 'Импорт бэкапа', info: 'Файл зашифрован. Введите пароль, который использовали при экспорте.', confirmText: '🔓 Расшифровать', mode: 'decrypt' });
            if (!password) return;
            const decryptedText = await decryptBackupData(data, password);
            if (!decryptedText) { showToast('Неверный пароль или повреждённый файл', 4000); return; }
            try { data = JSON.parse(decryptedText); } catch(e) { showToast('Расшифрованные данные повреждены'); return; }
        }
        FTCore.validateBackup(data);
        const ok = await customConfirm(`Импортировать данные?\nТренировок: ${data.workouts?.length || 0}\nШаблонов: ${data.templates?.length || 0}\nПрограмм: ${data.programs?.length || 0}\nЗаписей: ${data.history?.length || 0}\nЗамеров: ${data.measurements?.length || 0}\n\nТекущие данные будут ЗАМЕНЕНЫ.`, { title: 'Импорт данных', okText: '📥 Импортировать', danger: true });
        if (!ok) return;
        if (!historyStoreReady) throw Error("Хранилище недоступно; импорт отменён");
        if (startWorkoutInProgress || (runState && runState.phase !== "finish") || loadSavedRunState()) throw Error("Сначала завершите или отмените сохранённую тренировку");
        previous = JSON.parse(JSON.stringify(DB));
        importStaging = true;
        if (data.workouts && Array.isArray(data.workouts)) DB.workouts = data.workouts;
        if (data.templates && Array.isArray(data.templates)) DB.templates = data.templates;
        if (data.programs && Array.isArray(data.programs)) DB.programs = data.programs;
        if (data.history && Array.isArray(data.history)) DB.history = data.history;
        if (data.measurements && Array.isArray(data.measurements)) DB.measurements = data.measurements;
        if (data.settings) { DB.settings = Object.assign(DB.settings, data.settings); DB.settings.appFontEnabled = data.settings.appFontEnabled === true; if ('announceConfirm' in DB.settings) delete DB.settings.announceConfirm; }
        if (!Array.isArray(DB.settings.hiddenBuiltins)) DB.settings.hiddenBuiltins = [];
        if (!['voice','beep','off'].includes(DB.settings.soundMode)) DB.settings.soundMode = 'beep';
        if ('voice' in DB.settings) delete DB.settings.voice;
        if (!['auto','light','dark'].includes(DB.settings.themeMode)) DB.settings.themeMode = 'auto';
        DB.settings.appearanceStyle = normalizeAppearanceStyle(DB.settings.appearanceStyle);
        DB.settings.timerFont = normalizeTimerFont(DB.settings.timerFont);
        DB.settings.appFontEnabled = DB.settings.appFontEnabled === true;
        DB.settings.bottomNavTransparency = normalizeBottomNavTransparency(DB.settings.bottomNavTransparency);
        if (![0.8,1,1.3].includes(DB.settings.voiceRate)) DB.settings.voiceRate = 1;
        if (typeof DB.settings.autoBackupReminder !== 'boolean') DB.settings.autoBackupReminder = true;
        if (typeof DB.settings.lastBackupAt !== 'number') DB.settings.lastBackupAt = 0;
        if (typeof DB.settings.lastBackupRecordCount !== 'number') DB.settings.lastBackupRecordCount = 0;
        if (typeof DB.settings.askReps !== 'boolean') DB.settings.askReps = true;
        if (typeof DB.settings.askWeight !== 'boolean') DB.settings.askWeight = false;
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
        if (!Array.isArray(DB.settings.hiddenMenuItems)) DB.settings.hiddenMenuItems = [];
        if (!Array.isArray(DB.settings.hiddenBottomNavItems)) DB.settings.hiddenBottomNavItems = [];
        DB.settings.hiddenMenuItems = DB.settings.hiddenMenuItems.filter(k => HIDEABLE_MENU_KEYS.includes(k));
        DB.settings.hiddenBottomNavItems = DB.settings.hiddenBottomNavItems.filter(k => HIDEABLE_MENU_KEYS.includes(k));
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
        if (typeof DB.settings.quickStartCollapsed !== 'boolean') DB.settings.quickStartCollapsed = false;
        validateAndMigrateDB();
        await FTHistoryStore.writeAll(DB);
        previous = null;
        importStaging = false;
        applyTheme(); applyFontSize(); applyCompactWorkouts(); applyHomeMenuVisibility();
        invalidateActivityCache();
        showToast('Импорт успешен');
        showScreen('screen-home');
    } catch(err) { if (previous) { Object.assign(DB, previous); invalidateActivityCache(); } showToast('Ошибка: ' + err.message); }
    finally { importInProgress = false; importStaging = false; }
}
