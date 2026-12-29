/* Fit Trainer Pro — Тренировки, шаблоны, редактор упражнений.
 * Classic script: declarations only. Shared state and startup remain in app.js.
 * Keep inline-handler compatibility until the next modularization stage. */

/* @ft-start b050 */
function renderWorkoutsList() {
    const c = document.getElementById('workouts-list');
    if (!c) return;
    const searchEl = document.getElementById('workout-search');
    const sortEl = document.getElementById('workout-sort');
    const q = searchEl ? searchEl.value.toLowerCase().trim() : '';
    const sortBy = sortEl ? sortEl.value : 'custom';
    let workouts = [...DB.workouts];
    if (q) { workouts = workouts.filter(w => { if ((w.name || '').toLowerCase().includes(q)) return true; if (Array.isArray(w.exercises)) { return w.exercises.some(e => e && e.kind === 'exercise' && (e.name || '').toLowerCase().includes(q)); } return false; }); }
    if (sortBy === 'name') workouts.sort((a, b) => (a.name || '').localeCompare(b.name || '', 'ru'));
    else if (sortBy === 'duration') workouts.sort((a, b) => estimateWorkoutDuration(b) - estimateWorkoutDuration(a));
    else if (sortBy === 'exercises') workouts.sort((a, b) => getTotalExerciseCount(b.exercises) - getTotalExerciseCount(a.exercises));
    // Нижние «Создать / Импорт» — только если есть хотя бы одна тренировка
    const bottomActions = document.getElementById('workouts-bottom-actions');
    if (bottomActions) bottomActions.style.display = DB.workouts.length > 0 ? '' : 'none';

    if (workouts.length === 0) {
        c.innerHTML = DB.workouts.length === 0
            ? `<div class="empty-state"><span class="icon">🏋️</span><div class="title">Пока нет тренировок</div>
                <div style="margin-bottom:14px;">Создайте первую или возьмите готовый шаблон.</div>
                <button class="btn accent" onclick="openEditor(null, false)" style="max-width:280px;margin:0 auto 8px;">+ Создать тренировку</button>
                <button class="btn ghost" onclick="showScreen('screen-templates')" style="max-width:280px;margin:0 auto;">📋 Открыть шаблоны</button>
            </div>`
            : '<div class="empty-state"><span class="icon">🔍</span><div class="title">Ничего не найдено</div>Попробуйте изменить запрос.</div>';
        const existingBar = document.getElementById('workouts-bulk-bar');
        if (existingBar) existingBar.remove();
        return;
    }
    c.innerHTML = workouts.map(w => {
        const exCount = getTotalExerciseCount(w.exercises);
        const totalSec = estimateWorkoutDuration(w);
        const totalMin = Math.round(totalSec / 60);
        const isChecked = workoutsSelectedIds.has(w.id);
        if (workoutsSelectionMode) {
            return `<div class="workout-item" data-id="${w.id}" onclick="toggleWorkoutSelection(${w.id})" style="cursor:pointer;"><div style="display:flex; align-items:center; gap:10px;"><div class="bulk-checkbox ${isChecked ? 'checked' : ''}"></div><div style="flex:1; min-width:0;"><div class="workout-name">${escapeHtml(w.name || 'Без названия')}</div><div class="workout-meta">${exCount} упр. · ~${totalMin} мин всего</div></div></div></div>`;
        }
        return `<div class="workout-item" data-id="${w.id}">
            <div class="workout-name">${escapeHtml(w.name || 'Без названия')}</div>
            <div class="workout-meta-row"><div class="workout-meta">${exCount} упр. · ~${totalMin} мин всего</div><div class="workout-actions"><button class="icon-btn" onclick="showPreview(${w.id})" title="Просмотр" aria-label="Просмотр">👁</button><button class="icon-btn" onclick="duplicateWorkout(${w.id})" title="Копия" aria-label="Дублировать">📋</button><button class="icon-btn" onclick="openEditor(${w.id}, false)" title="Редактировать" aria-label="Редактировать">✏️</button><button class="icon-btn delete" onclick="deleteWorkoutById(${w.id})" title="Удалить" aria-label="Удалить">🗑</button></div></div>
            <button class="btn accent btn-start-workout" onclick="startWorkout(${w.id}, false)">▶ Начать тренировку</button>
        </div>`;
    }).join('');
    const allowDrag = (sortBy === 'custom' && !q && !workoutsSelectionMode);
    c.querySelectorAll('.workout-item').forEach(el => { if (allowDrag) initDragAndDrop(el); else el.setAttribute('draggable', 'false'); });
    const existingBar = document.getElementById('workouts-bulk-bar');
    if (existingBar) existingBar.remove();
    if (workoutsSelectionMode && workoutsSelectedIds.size > 0) {
        const bar = document.createElement('div');
        bar.className = 'bulk-action-bar';
        bar.id = 'workouts-bulk-bar';
        bar.innerHTML = `<button class="btn danger small" onclick="deleteSelectedWorkouts()" style="width:100%;">Удалить ${workoutsSelectedIds.size}</button>`;
        document.body.appendChild(bar);
    }
}
function duplicateWorkout(id) {
    const w = DB.workouts.find(x => x.id === id);
    if (!w) return;
    const copy = JSON.parse(JSON.stringify(w));
    copy.id = Date.now(); copy.name = w.name + ' (копия)';
    DB.workouts.push(copy); saveDB('workouts'); renderWorkoutsList();
    showToast('📋 Тренировка скопирована');
}
async function deleteWorkoutById(id) {
    if (!await customConfirm('Удалить тренировку?', { danger: true, okText: '🗑 Удалить' })) return;
    const idx = DB.workouts.findIndex(w => w.id === id);
    if (idx < 0) return;
    const removed = DB.workouts[idx];
    DB.workouts.splice(idx, 1);
    saveDB('workouts'); renderWorkoutsList();
    showUndoToast('Тренировка удалена', () => { if (!DB.workouts.some(x => x.id === removed.id)) DB.workouts.splice(idx, 0, removed); saveDB('workouts'); renderWorkoutsList(); showToast('Восстановлено'); });
}

function openGlobalSettingsFrom(screenId) {
    try { closeTopSheet(); } catch(e) {}
    settingsReturnScreen = screenId || 'screen-home';
    showScreen('screen-settings');
}
function openWorkoutsActions() {
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay action-menu-overlay';
    ov.innerHTML = `<div class="notif-side-sheet"><div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div><h2 class="sheet-title">Действия</h2><button class="btn accent" onclick="closeTopSheet(); if(workoutsSelectionMode) exitWorkoutsBulkMode(); openEditor(null, false);">+ Создать тренировку</button><button class="btn ghost" onclick="closeTopSheet(); ${workoutsSelectionMode ? 'exitWorkoutsBulkMode()' : 'enterWorkoutsBulkMode()'};">${workoutsSelectionMode ? 'Отменить выбор' : 'Выбрать'}</button><button class="btn ghost" onclick="closeTopSheet(); renderWorkoutsList(); showToast('Обновлено');">Обновить</button><button class="btn ghost" onclick="openGlobalSettingsFrom('screen-workouts')">⚙️ Общие настройки</button>${DB.workouts.length > 0 ? `<button class="btn danger" onclick="closeTopSheet(); deleteAllWorkouts();">Удалить все (${DB.workouts.length})</button>` : ''}<button class="btn sheet-btn-cancel" onclick="closeTopSheetCancel()">Отмена</button></div>`;
    decorateActionMenu(ov, 'Тренировки');
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
}
function enterWorkoutsBulkMode() { workoutsSelectionMode = true; workoutsSelectedIds = new Set(); renderWorkoutsList(); }
function exitWorkoutsBulkMode() { workoutsSelectionMode = false; workoutsSelectedIds = new Set(); const bar = document.getElementById('workouts-bulk-bar'); if (bar) bar.remove(); renderWorkoutsList(); }
function toggleWorkoutSelection(id) { if (workoutsSelectedIds.has(id)) workoutsSelectedIds.delete(id); else workoutsSelectedIds.add(id); renderWorkoutsList(); }
async function deleteSelectedWorkouts() {
    const ids = [...workoutsSelectedIds];
    if (ids.length === 0) return;
    if (!await customConfirm(`Удалить ${ids.length} тренировок?`, { danger: true, okText: 'Удалить' })) return;
    const originalOrder = DB.workouts.slice();
    const removed = [];
    DB.workouts = DB.workouts.filter(w => { if (workoutsSelectedIds.has(w.id)) { removed.push(w); return false; } return true; });
    saveDB('workouts');
    workoutsSelectionMode = false; workoutsSelectedIds = new Set();
    renderWorkoutsList();
    showUndoToast(`Удалено ${removed.length} тренировок`, () => { restoreDeletedRows("workouts", originalOrder, removed); saveDB('workouts'); renderWorkoutsList(); showToast('Восстановлено'); });
}
async function deleteAllWorkouts() {
    if (DB.workouts.length === 0) { showToast('Нет тренировок'); return; }
    if (!await customConfirm(`Удалить все ${DB.workouts.length} тренировок?`, { danger: true, okText: 'Удалить всё' })) return;
    const backup = [...DB.workouts];
    DB.workouts = [];
    saveDB('workouts'); renderWorkoutsList();
    showUndoToast(`Удалено ${backup.length} тренировок`, () => { restoreDeletedRows("workouts", backup, backup); saveDB('workouts'); renderWorkoutsList(); showToast('Восстановлено'); });
}

function openTemplatesActions() {
    const hiddenCount = DB.settings.hiddenBuiltins.length;
    const userCount = DB.templates.length;
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay action-menu-overlay';
    ov.innerHTML = `<div class="notif-side-sheet"><div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div><h2 class="sheet-title">Действия</h2><button class="btn accent" onclick="closeTopSheet(); if(templatesSelectionMode) exitTemplatesBulkMode(); openEditor(null, true);">+ Создать шаблон</button><button class="btn ghost" onclick="closeTopSheet(); ${templatesSelectionMode ? 'exitTemplatesBulkMode()' : 'enterTemplatesBulkMode()'};">${templatesSelectionMode ? 'Отменить выбор' : 'Выбрать'}</button><button class="btn ghost" onclick="closeTopSheet(); renderTemplates(); showToast('Обновлено');">Обновить</button><button class="btn ghost" onclick="openGlobalSettingsFrom('screen-templates')">⚙️ Общие настройки</button>${userCount > 0 ? `<button class="btn danger" onclick="closeTopSheet(); deleteAllTemplates();">Удалить все мои шаблоны (${userCount})</button>` : ''}${hiddenCount > 0 ? `<button class="btn ghost" onclick="closeTopSheet(); restoreBuiltins();">🔄 Восстановить скрытые (${hiddenCount})</button>` : ''}<button class="btn sheet-btn-cancel" onclick="closeTopSheetCancel()">Отмена</button></div>`;
    decorateActionMenu(ov, 'Шаблоны');
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
}
function enterTemplatesBulkMode() { templatesSelectionMode = true; templatesSelectedIds = new Set(); renderTemplates(); }
function exitTemplatesBulkMode() { templatesSelectionMode = false; templatesSelectedIds = new Set(); const bar = document.getElementById('templates-bulk-bar'); if (bar) bar.remove(); renderTemplates(); }
function toggleTemplateSelection(id) { if (templatesSelectedIds.has(id)) templatesSelectedIds.delete(id); else templatesSelectedIds.add(id); renderTemplates(); }
async function deleteSelectedTemplates() {
    const ids = [...templatesSelectedIds];
    if (ids.length === 0) return;
    if (!await customConfirm(`Удалить ${ids.length} шаблонов?`, { danger: true, okText: 'Удалить' })) return;
    const originalOrder = DB.templates.slice();
    const removed = [];
    DB.templates = DB.templates.filter(t => { if (templatesSelectedIds.has(t.id)) { removed.push(t); return false; } return true; });
    saveDB('templates');
    templatesSelectionMode = false; templatesSelectedIds = new Set();
    renderTemplates();
    showUndoToast(`Удалено ${removed.length} шаблонов`, () => { restoreDeletedRows("templates", originalOrder, removed); saveDB('templates'); renderTemplates(); showToast('Восстановлено'); });
}
async function deleteAllTemplates() {
    if (DB.templates.length === 0) return;
    if (!await customConfirm(`Удалить все ${DB.templates.length} моих шаблонов?`, { danger: true, okText: 'Удалить всё' })) return;
    const backup = [...DB.templates];
    DB.templates = [];
    saveDB('templates'); renderTemplates();
    showUndoToast(`Удалено ${backup.length} шаблонов`, () => { restoreDeletedRows("templates", backup, backup); saveDB('templates'); renderTemplates(); showToast('Восстановлено'); });
}

function openProgramsActions() {
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay action-menu-overlay';
    ov.innerHTML = `<div class="notif-side-sheet"><div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div><h2 class="sheet-title">Действия</h2><button class="btn accent" onclick="closeTopSheet(); if(programsSelectionMode) exitProgramsBulkMode(); openProgramEditor(null);">+ Создать программу</button><button class="btn ghost" onclick="closeTopSheet(); ${programsSelectionMode ? 'exitProgramsBulkMode()' : 'enterProgramsBulkMode()'};">${programsSelectionMode ? 'Отменить выбор' : 'Выбрать'}</button><button class="btn ghost" onclick="closeTopSheet(); renderPrograms(); showToast('Обновлено');">Обновить</button><button class="btn ghost" onclick="openGlobalSettingsFrom('screen-programs')">⚙️ Общие настройки</button>${DB.programs.length > 0 ? `<button class="btn danger" onclick="closeTopSheet(); deleteAllPrograms();">Удалить все (${DB.programs.length})</button>` : ''}<button class="btn sheet-btn-cancel" onclick="closeTopSheetCancel()">Отмена</button></div>`;
    decorateActionMenu(ov, 'Программы');
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
}
function enterProgramsBulkMode() { programsSelectionMode = true; programsSelectedIds = new Set(); renderPrograms(); }
function exitProgramsBulkMode() { programsSelectionMode = false; programsSelectedIds = new Set(); const bar = document.getElementById('programs-bulk-bar'); if (bar) bar.remove(); renderPrograms(); }
function toggleProgramSelection(id) { if (programsSelectedIds.has(id)) programsSelectedIds.delete(id); else programsSelectedIds.add(id); renderPrograms(); }
async function deleteSelectedPrograms() {
    const ids = [...programsSelectedIds];
    if (ids.length === 0) return;
    if (!await customConfirm(`Удалить ${ids.length} программ?`, { danger: true, okText: 'Удалить' })) return;
    const originalOrder = DB.programs.slice();
    const removed = [];
    DB.programs = DB.programs.filter(p => { if (programsSelectedIds.has(p.id)) { removed.push(p); return false; } return true; });
    saveDB('programs');
    programsSelectionMode = false; programsSelectedIds = new Set();
    renderPrograms();
    showUndoToast(`Удалено ${removed.length} программ`, () => { restoreDeletedRows("programs", originalOrder, removed); saveDB('programs'); renderPrograms(); showToast('Восстановлено'); });
}
async function deleteAllPrograms() {
    if (DB.programs.length === 0) return;
    if (!await customConfirm(`Удалить все ${DB.programs.length} программ?`, { danger: true, okText: 'Удалить всё' })) return;
    const backup = [...DB.programs];
    DB.programs = [];
    saveDB('programs'); renderPrograms();
    showUndoToast(`Удалено ${backup.length} программ`, () => { restoreDeletedRows("programs", backup, backup); saveDB('programs'); renderPrograms(); showToast('Восстановлено'); });
}
/* @ft-end b050 */

/* @ft-start b055 */
function toggleBuiltinTemplates() {
    DB.settings.builtinTemplatesCollapsed = !DB.settings.builtinTemplatesCollapsed;
    saveDB('settings');
    renderTemplates();
}
function updateBuiltinToggleBtn() {
    const btn = document.getElementById('toggle-builtin-btn');
    if (!btn) return;
    const collapsed = !!DB.settings.builtinTemplatesCollapsed;
    btn.innerHTML = collapsed ? '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>';
    btn.setAttribute('aria-label', collapsed ? 'Развернуть готовые шаблоны' : 'Свернуть готовые шаблоны');
}
function renderTemplates() {
    const userList = document.getElementById('user-templates-list');
    const builtinList = document.getElementById('builtin-templates-list');
    const userTitle = document.getElementById('user-templates-title');
    const builtinTitle = document.getElementById('builtin-templates-title');
    const builtinTitleRow = document.getElementById('builtin-templates-title-row');
    const toggleBtn = document.getElementById('toggle-builtin-btn');
    const emptyEl = document.getElementById('templates-empty');
    if (!userList || !builtinList) return;
    if (DB.templates.length > 0) {
        userTitle.style.display = 'block'; userList.style.display = 'block';
        userList.innerHTML = DB.templates.map(t => {
            const isChecked = templatesSelectedIds.has(t.id);
            if (templatesSelectionMode) {
                return `<div class="template-card" data-id="${t.id}" onclick="toggleTemplateSelection(${t.id})" style="cursor:pointer;"><div class="template-card-meta-row" style="align-items:center;"><div class="bulk-checkbox ${isChecked ? 'checked' : ''}"></div><div style="flex:1; min-width:0; margin-left:8px;"><div class="template-card-name" style="cursor:pointer;">${escapeHtml(t.name)}</div><div class="template-card-meta">${getTotalExerciseCount(t.exercises)} упр. · ${t.autoStart ? 'автозапуск' : 'ручной'}</div></div></div></div>`;
            }
            return `<div class="template-card" data-id="${t.id}"><div class="template-card-name" onclick="showTemplatePreview(${t.id}, false)">${escapeHtml(t.name)}</div><div class="template-card-meta-row"><div class="template-card-meta">${getTotalExerciseCount(t.exercises)} упр. · ${t.autoStart ? 'автозапуск' : 'ручной'}</div><div class="template-card-actions"><button class="icon-btn add" onclick="createFromTemplate(${t.id}, false)" title="Добавить" aria-label="Добавить в тренировки">+</button><button class="icon-btn" onclick="showTemplatePreview(${t.id}, false)" title="Просмотр" aria-label="Просмотр">👁</button><button class="icon-btn" onclick="openEditor(${t.id}, true)" title="Редактировать" aria-label="Редактировать">✏️</button><button class="icon-btn delete" onclick="deleteTemplate(${t.id})" title="Удалить" aria-label="Удалить">🗑</button></div></div></div>`;
        }).join('');
        if (!templatesSelectionMode) { userList.querySelectorAll('.template-card').forEach(el => { initDragAndDrop(el, { containerSelector: '#user-templates-list', itemSelector: '.template-card', dbKey: 'templates' }); }); }
    } else { userTitle.style.display = 'none'; userList.style.display = 'none'; userList.innerHTML = ''; }
    const visible = BUILTIN_TEMPLATES.filter(t => !DB.settings.hiddenBuiltins.includes(t.id));
    if (visible.length > 0) {
        builtinTitle.style.display = 'block';
        if (toggleBtn) toggleBtn.style.display = 'flex';
        if (builtinTitleRow) builtinTitleRow.style.display = 'flex';
        builtinList.style.display = DB.settings.builtinTemplatesCollapsed ? 'none' : 'block';
        updateBuiltinToggleBtn();
        if (!DB.settings.builtinTemplatesCollapsed) {
            builtinList.innerHTML = visible.map(t => `<div class="template-card"><div class="template-card-name" onclick="showTemplatePreview('${t.id}', true)">${escapeHtml(t.name)}</div><div class="template-card-meta-row"><div class="template-card-meta">${getTotalExerciseCount(t.exercises)} упр.</div><div class="template-card-actions"><button class="icon-btn add" onclick="createFromTemplate('${t.id}', true)" title="Добавить" aria-label="Добавить в тренировки">+</button><button class="icon-btn" onclick="showTemplatePreview('${t.id}', true)" title="Просмотр" aria-label="Просмотр">👁</button><button class="icon-btn" onclick="editBuiltinTemplate('${t.id}')" title="Редактировать" aria-label="Редактировать">✏️</button><button class="icon-btn delete" onclick="hideBuiltinTemplate('${t.id}')" title="Удалить" aria-label="Удалить">🗑</button></div></div></div>`).join('');
        } else {
            builtinList.innerHTML = '';
        }
    } else {
        builtinTitle.style.display = 'none';
        if (toggleBtn) toggleBtn.style.display = 'none';
        if (builtinTitleRow) builtinTitleRow.style.display = 'none';
        builtinList.style.display = 'none';
        builtinList.innerHTML = '';
    }
    emptyEl.style.display = (DB.templates.length === 0 && visible.length === 0) ? 'block' : 'none';
    const existingBar = document.getElementById('templates-bulk-bar');
    if (existingBar) existingBar.remove();
    if (templatesSelectionMode && templatesSelectedIds.size > 0) {
        const bar = document.createElement('div');
        bar.className = 'bulk-action-bar';
        bar.id = 'templates-bulk-bar';
        bar.innerHTML = `<button class="btn danger small" onclick="deleteSelectedTemplates()" style="width:100%;">Удалить ${templatesSelectedIds.size}</button>`;
        document.body.appendChild(bar);
    }
}
function createFromTemplate(id, isBuiltin) {
    const t = isBuiltin ? BUILTIN_TEMPLATES.find(x => x.id === id) : DB.templates.find(x => x.id === id);
    if (!t) return;
    const nw = JSON.parse(JSON.stringify(t));
    delete nw.builtin;
    nw.id = Date.now();
    DB.workouts.push(nw); saveDB('workouts');
    showToast('Добавлено в тренировки');
    showScreen('screen-workouts');
}
async function deleteTemplate(id) {
    if (!await customConfirm('Удалить шаблон?', { danger: true, okText: '🗑 Удалить' })) return;
    const idx = DB.templates.findIndex(t => t.id === id);
    if (idx < 0) return;
    const removed = DB.templates[idx];
    DB.templates.splice(idx, 1);
    saveDB('templates'); renderTemplates();
    showUndoToast('Шаблон удалён', () => { if (!DB.templates.some(x => x.id === removed.id)) DB.templates.splice(idx, 0, removed); saveDB('templates'); renderTemplates(); showToast('Восстановлено'); });
}
async function hideBuiltinTemplate(id) {
    if (!await customConfirm('Скрыть шаблон?', { danger: true, okText: '👁‍🗨 Скрыть' })) return;
    if (!DB.settings.hiddenBuiltins.includes(id)) DB.settings.hiddenBuiltins.push(id);
    saveDB('settings'); renderTemplates();
    showUndoToast('Шаблон скрыт', () => { DB.settings.hiddenBuiltins = DB.settings.hiddenBuiltins.filter(x => x !== id); saveDB('settings'); renderTemplates(); showToast('Восстановлено'); });
}
function editBuiltinTemplate(id) {
    const t = BUILTIN_TEMPLATES.find(x => x.id === id);
    if (!t) return;
    const c = JSON.parse(JSON.stringify(t));
    delete c.builtin;
    c.id = Date.now(); c.name = t.name + ' (моя версия)';
    DB.templates.push(c); saveDB('templates'); openEditor(c.id, true);
}
async function restoreBuiltins() {
    if (DB.settings.hiddenBuiltins.length === 0) { showToast('Все шаблоны на месте'); return; }
    if (!await customConfirm(`Восстановить ${DB.settings.hiddenBuiltins.length} шаблонов?`, { danger: false, okText: '🔄 Восстановить' })) return;
    const backup = [...DB.settings.hiddenBuiltins];
    DB.settings.hiddenBuiltins = []; saveDB('settings');
    renderTemplates();
    renderSettings();
    showUndoToast('Шаблоны восстановлены', () => { DB.settings.hiddenBuiltins = backup; saveDB('settings'); renderTemplates(); renderSettings(); showToast('Отменено'); });
}
function showTemplatePreview(id, isBuiltin) {
    const t = isBuiltin ? BUILTIN_TEMPLATES.find(x => x.id === id) : DB.templates.find(x => x.id === id);
    if (!t) return;
    previewWorkoutId = null;
    document.getElementById('preview-title').innerText = t.name;
    document.getElementById('preview-back-btn').onclick = () => showScreen('screen-templates');
    document.getElementById('preview-content').innerHTML = `<div class="card"><div style="color:var(--muted); font-size:0.9rem;">${getTotalExerciseCount(t.exercises)} упр. · ~${Math.round(getTotalRestTime(t.exercises)/60)} мин отдыха</div></div>${renderPreviewElements(t.exercises)}`;
    document.getElementById('preview-actions').innerHTML = `<button class="btn accent" onclick="createFromTemplate('${id}', ${isBuiltin})">+ В тренировки</button>`;
    showScreen('screen-preview');
}
function renderPreviewElements(exercises) {
    return exercises.map((e, i) => {
        if (!e) return '';
        if (e.kind === 'warmup') { const mode = e.mode === 'free' ? 'free' : 'timer'; const durText = mode === 'timer' ? formatTime(e.duration || 180) : 'свободно'; return `<div class="preview-exercise warmup"><div class="num">🔥</div><div class="info"><div class="name">Разминка${mode === 'free' ? ' (свободно)' : ''}</div><div class="rest-info">${durText}</div></div></div>`; }
        if (e.kind === 'rest') { const isWater = e.restType === 'water'; const num = isWater ? '💧' : '🌊'; const dur = e.duration === null ? 'без таймера' : formatTime(e.duration || 0); const name = isWater ? 'Необходимо попить воды' : 'Отдых'; return `<div class="preview-exercise ${isWater ? 'water' : 'rest'}"><div class="num">${num}</div><div class="info"><div class="name">${escapeHtml(name)}</div><div class="rest-info">${dur}</div></div></div>`; }
        const exNum = getExerciseNumber(exercises, i);
        let info = '';
        if (e.type === 'sets') { const sets = e.setsCount || 3; const perSet = e.setMode === 'reps' ? (FTCore.hasSetGoals(e)?FTCore.setGoals(e).join(' / '):(e.targetReps || 10)) + ' повторений' : formatTime(e.setDuration || 45); info = FTCore.hasSetGoals(e)?perSet:`${sets}×${perSet}`; if (e.restBetweenSets) info += ` · отдых ${formatTime(e.restBetweenSets)}`; }
        else if (e.type === 'reps') info = `${e.targetReps || 10} ${pluralReps(e.targetReps || 10)}`;
        else if (e.type === 'timer') info = `⏳ ${formatTime(e.timerDuration || 60)}`;
        else info = 'по времени';
        const icon = e.type === 'sets' ? ' 🔁' : e.type === 'reps' ? ' 🔢' : e.type === 'timer' ? ' ⏳' : '';
       return `<div class="preview-exercise"><div class="num">${exNum}</div><div class="info" style="flex:1; min-width:0;"><div class="name" style="word-break:break-word;">${escapeHtml(e.circuit?FTCore.circuitWorkoutName(e,exercises):e.name || 'Упражнение')}${icon}</div><div class="rest-info" style="word-break:break-word;">${info}${e.notes ? ' · ' + escapeHtml(e.notes) : ''}</div></div></div>`;
	   }).join('');
}

function updateEditorSettingVisibility() {
    const cdEl = document.getElementById('workout-countdown');
    const cdRow = document.getElementById('workout-countdown-interval-row');
    if (cdEl && cdRow) cdRow.style.display = (cdEl.checked || document.getElementById('workout-reset-countdown').checked) ? 'flex' : 'none';
    const mbEl = document.getElementById('workout-minute-beep');
    const mbRow = document.getElementById('workout-minute-beep-interval-row');
    if (mbEl && mbRow) mbRow.style.display = mbEl.checked ? 'flex' : 'none';
    const fwEl = document.getElementById('workout-final-warn');
    const fwRow = document.getElementById('workout-final-warn-row');
    if (fwEl && fwRow) fwRow.style.display = fwEl.checked ? 'flex' : 'none';
    ftRefreshScopeUI();
}
function bindEditorSettingToggles() {
    document.getElementById('workout-reset-countdown').onchange = updateEditorSettingVisibility;
    const cdEl = document.getElementById('workout-countdown');
    if (cdEl && !cdEl._bound) { cdEl._bound = true; cdEl.addEventListener('change', updateEditorSettingVisibility); }
    const mbEl = document.getElementById('workout-minute-beep');
    if (mbEl && !mbEl._bound) { mbEl._bound = true; mbEl.addEventListener('change', updateEditorSettingVisibility); }
    const fwEl = document.getElementById('workout-final-warn');
    if (fwEl && !fwEl._bound) { fwEl._bound = true; fwEl.addEventListener('change', updateEditorSettingVisibility); }
}
function updateEditorWorkoutSettingsMode() {
    const locked = !editorUsesPersonalSettings;
    document.getElementById("editor-personal-fields").hidden = locked;
    document.getElementById("editor-settings-group").open = true;
    const autoStartEl = document.getElementById('auto-start');
    if (autoStartEl) {
        autoStartEl.disabled = locked;
        if (locked) autoStartEl.checked = !!DB.settings.defaultAutoStart;
    }
    const ids = ['workout-progress-mode','workout-countdown','workout-reset-countdown','workout-smart-progression','workout-countdown-duration','workout-minute-beep','workout-minute-beep-interval',
        'workout-sound-mode',
        'workout-announce-numbers','workout-announce-workout-name','workout-announce-exercise-name','workout-announce-exercise-goal','workout-announce-rest-name','workout-continuous-beep',
        'workout-overtime-stopwatch','workout-final-warn','workout-final-warn-seconds',
        'workout-ask-reps','workout-ask-weight','workout-show-last-exercise','workout-auto-fill-weight','workout-auto-fill-reps','workout-track-prs',
        'workout-show-volume-stats','workout-large-run-controls','workout-confirm-skip',
        'workout-skip-warmup','workout-show-start-time'];
    ids.forEach(id => { const el = document.getElementById(id); if (el) el.disabled = locked; });
    try { updateWorkoutAnnounceHint(); ftRefreshScopeUI(); } catch(e) {}
    const note = document.getElementById('workout-settings-global-note');
    if (note) note.style.display = locked ? 'block' : 'none';
    const pnote = document.getElementById('workout-settings-personal-note');
    if (pnote) { pnote.style.display = locked ? 'none' : 'block'; pnote.textContent = ftQuickCircuitDraft ? 'Параметры этой быстрой тренировки. Общие настройки и сохранённый профиль быстрого старта не изменяются.' : 'Параметры только для этой тренировки. Остальные используют общие настройки.'; }
    const resetBtn = document.getElementById('editor-reset-to-global-btn');
    if (resetBtn) resetBtn.style.display = locked || ftQuickCircuitDraft ? 'none' : '';
    document.querySelectorAll('#editor-settings-group .editor-settings-card').forEach(card => {
        card.classList.toggle('workout-settings-global-mode', locked);
    });
}
function initWorkoutSettingsFields(w) {
    const ws = (w && workoutUsesPersonalSettings(w) && w.settings) ? w.settings : {};
    document.getElementById('workout-progress-mode').value = ws.progressMode && ws.progressMode!=='inherit'?ws.progressMode:DB.settings.progressMode;
    document.getElementById('workout-smart-progression').checked = ws.smartProgression ?? DB.settings.smartProgression ?? true;
    document.getElementById('workout-reset-countdown').checked = !!(ws.resetCountdown ?? DB.settings.resetCountdown);
    const countdown = ws.countdown !== undefined ? ws.countdown : DB.settings.countdown;
    const countdownDur = ws.countdownDuration !== undefined ? ws.countdownDuration : DB.settings.countdownDuration;
    const minuteBeep = ws.minuteBeep !== undefined ? ws.minuteBeep : DB.settings.minuteBeep;
    const minuteBeepInt = ws.minuteBeepInterval !== undefined ? ws.minuteBeepInterval : DB.settings.minuteBeepInterval;
    const soundMode = ['voice','beep','off'].includes(ws.soundMode)?ws.soundMode:DB.settings.soundMode;
    const announceNumbers = ws.announceNumbers !== undefined ? ws.announceNumbers : DB.settings.announceNumbers;
    const announceWorkoutName = ws.announceWorkoutName !== undefined ? ws.announceWorkoutName : DB.settings.announceWorkoutName;
    const announceExerciseName = ws.announceExerciseName !== undefined ? ws.announceExerciseName : DB.settings.announceExerciseName;
    const announceExerciseGoal = ws.announceExerciseGoal !== undefined ? ws.announceExerciseGoal : DB.settings.announceExerciseGoal;
    const announceRestName = ws.announceRestName !== undefined ? ws.announceRestName : DB.settings.announceRestName;
    const continuousBeep = ws.continuousBeep !== undefined ? ws.continuousBeep : DB.settings.continuousBeep;
    const overtimeStopwatch = ws.overtimeStopwatch !== undefined ? ws.overtimeStopwatch : DB.settings.overtimeStopwatch;
    const finalWarnSeconds = ws.finalWarnSeconds !== undefined ? ws.finalWarnSeconds : DB.settings.finalWarnSeconds;
    const askReps = ws.askReps !== undefined ? ws.askReps : DB.settings.askReps;
    const askWeight = ws.askWeight !== undefined ? ws.askWeight : DB.settings.askWeight;
    const skipWarmup = ws.skipWarmup !== undefined ? ws.skipWarmup : !!DB.settings.skipWarmup;
    const showStartTime = ws.showStartTime !== undefined ? ws.showStartTime : DB.settings.showStartTime;
    const cdEl = document.getElementById('workout-countdown'); const cdDurEl = document.getElementById('workout-countdown-duration');
    const mbEl = document.getElementById('workout-minute-beep'); const mbIntEl = document.getElementById('workout-minute-beep-interval');
    const smEl = document.getElementById('workout-sound-mode');
    const anEl = document.getElementById('workout-announce-numbers'); const awnEl = document.getElementById('workout-announce-workout-name');
    const aenEl = document.getElementById('workout-announce-exercise-name'); const aegEl = document.getElementById('workout-announce-exercise-goal'); const arnEl = document.getElementById('workout-announce-rest-name');
    const cbEl = document.getElementById('workout-continuous-beep'); const otsEl = document.getElementById('workout-overtime-stopwatch'); const arEl = document.getElementById('workout-ask-reps'); const awEl = document.getElementById('workout-ask-weight'); const swEl = document.getElementById('workout-skip-warmup');
    const sstEl = document.getElementById('workout-show-start-time');
    if (cdEl) cdEl.checked = !!countdown; if (cdDurEl) cdDurEl.value = String(countdownDur || 3);
    if (mbEl) mbEl.checked = !!minuteBeep; if (mbIntEl) mbIntEl.value = String(minuteBeepInt || 60);
    if (smEl) {
        smEl.value = soundMode;
        if (!smEl._boundAnnounceHint) {
            smEl._boundAnnounceHint = true;
            smEl.addEventListener('change', () => { try { updateWorkoutAnnounceHint(); ftRefreshScopeUI(); } catch(e) {} });
        }
    }
    if (anEl) anEl.checked = !!announceNumbers; if (awnEl) awnEl.checked = announceWorkoutName !== false;
    if (aenEl) aenEl.checked = announceExerciseName !== false; if (aegEl) aegEl.checked = announceExerciseGoal !== false; if (arnEl) arnEl.checked = announceRestName !== false;
    if (cbEl) cbEl.checked = !!continuousBeep; if (otsEl) otsEl.checked = !!overtimeStopwatch; if (arEl) arEl.checked = askReps !== false; if (awEl) awEl.checked = !!askWeight; if (swEl) swEl.checked = !!skipWarmup;
    if (sstEl) sstEl.checked = !!showStartTime;
    const fwEl = document.getElementById('workout-final-warn');
    const fwsEl = document.getElementById('workout-final-warn-seconds');
    const fwsVal = [5,10,15,20,30].includes(Number(finalWarnSeconds)) ? Number(finalWarnSeconds) : (Number(finalWarnSeconds) === 0 ? 5 : 5);
    if (fwEl) fwEl.checked = Number(finalWarnSeconds) > 0;
    if (fwsEl) fwsEl.value = String(fwsVal);
    try { updateEditorSettingVisibility(); } catch(e) {}
    const sleEl = document.getElementById('workout-show-last-exercise');
    const afwEl = document.getElementById('workout-auto-fill-weight');
    const afrEl = document.getElementById('workout-auto-fill-reps');
    const tprEl = document.getElementById('workout-track-prs');
    const svsEl = document.getElementById('workout-show-volume-stats');
    const lrcEl = document.getElementById('workout-large-run-controls');
    const cskEl = document.getElementById('workout-confirm-skip');
    const showLastExercise = ws.showLastExercise !== undefined ? ws.showLastExercise : DB.settings.showLastExercise;
    const autoFillWeight = ws.autoFillWeight !== undefined ? ws.autoFillWeight : DB.settings.autoFillWeight;
    const autoFillReps = ws.autoFillReps !== undefined ? ws.autoFillReps : DB.settings.autoFillReps;
    const trackPRs = ws.trackPRs !== undefined ? ws.trackPRs : DB.settings.trackPRs;
    const showVolumeStats = ws.showVolumeStats !== undefined ? ws.showVolumeStats : DB.settings.showVolumeStats;
    const largeRunControls = ws.largeRunControls !== undefined ? ws.largeRunControls : DB.settings.largeRunControls;
    const confirmSkipExercise = ws.confirmSkipExercise !== undefined ? ws.confirmSkipExercise : DB.settings.confirmSkipExercise;
    if (sleEl) sleEl.checked = showLastExercise !== false;
    if (afwEl) afwEl.checked = autoFillWeight !== false;
    if (afrEl) afrEl.checked = autoFillReps !== false;
    if (tprEl) tprEl.checked = trackPRs !== false;
    if (svsEl) svsEl.checked = showVolumeStats !== false;
    if (lrcEl) lrcEl.checked = !!largeRunControls;
    if (cskEl) cskEl.checked = !!confirmSkipExercise;
    try { updateWorkoutAnnounceHint(); } catch(e) {}
    bindEditorSettingToggles();
    ftRenderEditorExtras(w && workoutUsesPersonalSettings(w)?w:null);
    updateEditorSettingVisibility();
    updateEditorWorkoutSettingsMode();
}
function initEditorSettingsAccordion() {
    const group = document.getElementById('editor-settings-group');
    if (!group) return;
    if (DB.settings.accordions && DB.settings.accordions.editorSettings !== undefined) group.open = DB.settings.accordions.editorSettings;
    if (group.dataset.accBound !== '1') { group.dataset.accBound = '1'; group.addEventListener('toggle', () => { DB.settings.accordions = DB.settings.accordions || {}; DB.settings.accordions.editorSettings = group.open; saveDB('settings'); }); }
}
async function resetWorkoutSettingsToGlobal() {
    const ok = await customConfirm('Убрать персональные параметры этой тренировки и снова использовать общие настройки приложения?', {
        title: 'Общие параметры',
        okText: 'Использовать общие',
        cancelText: 'Отмена',
        danger: false
    });
    if (!ok) return;
    editorUsesPersonalSettings = false;
    initWorkoutSettingsFields(null);
    updateEditorWorkoutSettingsMode();
    showToast('✓ Общие параметры');
}
function openEditor(id, isTemplate, liveWorkout = null) {
    ftQuickCircuitDraft=false;ftCircuitOpenDetails.clear();ftCircuitSelection.clear();ftCircuitCustomRest.clear();const saveBtn=document.getElementById('editor-save-btn');if(saveBtn)saveBtn.textContent='💾 Сохранить';
    if (!liveWorkout) liveEditor = null;
    document.getElementById("live-editor-note").style.display = liveWorkout ? "block" : "none";
    editingId = id; editingIsTemplate = isTemplate;
    allEditorCollapsed = false; collapsedEditorElements = {};
    updateCollapseAllBtn(); initEditorSettingsAccordion();
    if (id === null && !liveWorkout) {
        editorExercises = [];
        document.getElementById('workout-name').value = '';
        editorUsesPersonalSettings = false;
        document.getElementById('auto-start').checked = DB.settings.defaultAutoStart;
        document.getElementById('editor-title').innerText = isTemplate ? 'Новый шаблон' : 'Новая тренировка';
        document.getElementById('delete-btn').style.display = 'none';
        document.getElementById('export-btn').style.display = 'none';
    } else {
        const src = isTemplate ? DB.templates : DB.workouts;
        const w = liveWorkout || src.find(x => x.id === id);
        if (!w) return;
        if (!Array.isArray(w.exercises)) { showToast('⚠️ Тренировка повреждена'); return; }
        editorExercises = JSON.parse(JSON.stringify(w.exercises));
        editorExercises.forEach(ex => {
            if (ex.kind === 'rest' && ex.duration !== null && ex.duration !== undefined && !REST_PRESETS.some(p => p.v === ex.duration)) ex.customDuration = true;
            if (ex.kind === 'warmup' && ex.mode !== 'free' && ex.duration !== null && ex.duration !== undefined && !REST_PRESETS.some(p => p.v === ex.duration)) ex.customDuration = true;
            if (ex.kind === 'exercise' && ex.type === 'timer' && ex.timerDuration !== null && ex.timerDuration !== undefined && !REST_PRESETS.some(p => p.v === ex.timerDuration)) ex.customTimerDuration = true;
        });
        document.getElementById('workout-name').value = w.name;
        editorUsesPersonalSettings = workoutUsesPersonalSettings(w);
        document.getElementById('auto-start').checked = editorUsesPersonalSettings
            ? (w.autoStart !== undefined ? !!w.autoStart : !!DB.settings.defaultAutoStart)
            : !!DB.settings.defaultAutoStart;
        document.getElementById('editor-title').innerText = isTemplate ? 'Редактирование шаблона' : 'Редактирование';
        document.getElementById('delete-btn').style.display = 'block';
        document.getElementById('export-btn').style.display = 'block';
    }
    initWorkoutSettingsFields(liveWorkout || (id === null ? null : (editingIsTemplate ? DB.templates.find(x => x.id === id) : DB.workouts.find(x => x.id === id))));
    renderEditorExercises();
    updateEditorWorkoutSettingsMode();
    ftRefreshScopeUI();
    showScreen('screen-editor');
}
function openLiveEditor() {
    if (!runState || runState.phase === 'finish' || liveEditor || runState.setFinishing) return;
    if(runState.workout.exercises.some(e=>FTCore.circuitMeta(e))){showToast('Структуру кругов можно изменить до запуска');return;}
    pauseRunForSettings();
    const session = runState;
    liveEditor = { session, original: JSON.parse(JSON.stringify(session.workout.exercises)), refs: null };
    const draft = JSON.parse(JSON.stringify(session.workout));
    if (session.isTemp && draft.usePersonalSettings === undefined) draft.usePersonalSettings = true;
    openEditor(draft.id, false, draft);
    liveEditor.refs = editorExercises.slice();
    document.getElementById('editor-title').innerText = 'Редактирование тренировки';
    document.getElementById('delete-btn').style.display = 'none';
    document.getElementById('export-btn').style.display = 'none';
    document.getElementById('live-editor-note').textContent = 'Тренировка на паузе. Выполненные элементы и порядок до текущего защищены. Тип начатого упражнения менять нельзя. ' + (session.isDeload || session.isTemp ? 'Изменения только в текущем занятии.' : 'Изменения сохраняются также в списке тренировок.');
}
function closeLiveEditor() {
    const ctx = liveEditor;
    liveEditor = null;
    if (!ctx || runState !== ctx.session) { showScreen('screen-workouts'); return; }
    showScreen('screen-run');
    resumeRunAfterSettings();
    if (runState.phase === 'ready' && autoStartCurrent()) beginCurrentElementFlow(true);
}
function applyLiveEditor(data) {
    const ctx = liveEditor;
    if (!ctx || runState !== ctx.session) { showToast('Тренировка уже недоступна'); return; }
    const r = runState, i = r.index, old = ctx.original[i], next = data.exercises[i];
    for (let k = 0; k <= i; k++) {
        if (editorExercises[k] !== ctx.refs[k]) { showToast('Нельзя удалять или перемещать текущие и выполненные элементы'); return; }
        if (k < i) data.exercises[k] = JSON.parse(JSON.stringify(ctx.original[k]));
    }
    if (r.phase !== 'ready' && (old.kind !== next.kind || old.type !== next.type || old.setMode !== next.setMode || old.mode !== next.mode || (old.kind === "rest" && !old.duration !== !next.duration))) { showToast('Нельзя менять тип или режим уже начатого элемента'); return; }
    if (next.type === 'sets' && (next.setsCount || 3) < r.currentSet) { showToast('Количество подходов не может быть меньше текущего'); return; }
    const clean = JSON.parse(JSON.stringify(data));
    Object.assign(r.workout, clean);
    if (r.phase === 'work' && next.type === 'timer' && old.timerDuration !== next.timerDuration) { r.workDuration = next.timerDuration; r.timerFinished = false; r.timerBeepPlayed = false; stopExerciseAlarm(); }
    if (r.phase === 'warmup' && !r.warmupFinished && next.mode !== 'free') r.warmupDuration = next.duration;
    if (r.phase === 'rest' && !r.restBannerMode) {
        const duration = r.restPhase === 'between-sets' ? (next.restBetweenSets ?? 60) : next.duration;
        if (duration !== r.restDuration) { r.restDuration = duration; r.restFinished = false; r.restBeepPlayed = false; stopRestAlarm(); }
    }
    r.lastBeepTargetTime = undefined;
    if (!r.isTemp && !r.isDeload) {
        const stored = DB.workouts.find(w => w.id === r.workout.id);
        if (stored) { Object.assign(stored, JSON.parse(JSON.stringify(clean))); saveDB('workouts'); }
    }
    document.getElementById('run-title').innerText = r.workout.name + (r.isDeload ? ' 🏷' : '');
    saveRunState(); closeLiveEditor(); notifySaved('✅ Тренировка обновлена');
}

function cancelEditor() { if(ftQuickCircuitDraft){ftQuickCircuitDraft=false;showScreen('screen-home');notifyCancelled();return;} if (liveEditor) { closeLiveEditor(); notifyCancelled(); return; } showScreen(editingIsTemplate ? 'screen-templates' : 'screen-workouts'); notifyCancelled(); }
function updateCollapseAllBtn() {
    const btn = document.getElementById('collapse-all-btn');
    if (!btn) return;
    btn.innerHTML = allEditorCollapsed ? '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>';
    btn.setAttribute('aria-label', allEditorCollapsed ? 'Развернуть все' : 'Свернуть все');
}
function toggleAllExercisesCollapsed() {
    allEditorCollapsed = !allEditorCollapsed;
    if (!allEditorCollapsed) collapsedEditorElements = {};
    else { editorExercises.forEach((_, i) => { collapsedEditorElements[i] = true; }); }
    updateCollapseAllBtn();
    renderEditorExercises();
}
function duplicateEditorElement(i) {
    if (!editorExercises[i]||editorExercises[i].circuit) return;
    const copy = JSON.parse(JSON.stringify(editorExercises[i]));
    editorExercises.splice(i + 1, 0, copy);
    renderEditorExercises();
    showToast('📋 Элемент скопирован');
}
/* @ft-end b055 */

/* @ft-start b056 */
function onExerciseBlockClick(e, i) {
    if (_editorDragJustEnded) return;
    const header = e.target.closest('.exercise-header');
    if (!header) return;
    if (e.target.closest('button, input, select, textarea, .exercise-controls')) return;
    collapsedEditorElements[i] = !collapsedEditorElements[i];
    if (!collapsedEditorElements[i]) delete collapsedEditorElements[i];
    allEditorCollapsed = editorExercises.length > 0 && editorExercises.every((_, idx) => !!collapsedEditorElements[idx]);
    try { updateCollapseAllBtn(); } catch (err) {}
    renderEditorExercises();
}
function renderDurationRow(i, el, presets, label, allowNone = true) {
    const isPreset = !el.customDuration && presets.some(p => p.v === el.duration);
    let html = `<div class="rest-row"><label>${label}</label><select class="select" onchange="handleDurationSelect(${i}, this.value)" style="flex:1; margin:0;">`;
    presets.forEach(p => { html += `<option value="${p.v}" ${isPreset && p.v === el.duration ? 'selected' : ''}>${p.t}</option>`; });
    html += `<option value="custom" ${(!isPreset && el.duration !== null) ? 'selected' : ''}>Другое...</option>`;
    if (allowNone) html += `<option value="none" ${el.duration === null ? 'selected' : ''}>Без таймера</option>`;
    html += `</select>`;
    if (!isPreset && el.duration !== null) { html += `<input type="number" value="${el.duration}" min="0" step="5" onchange="updateElement(${i}, 'duration', parseInt(this.value)||0); renderEditorExercises();" style="width:70px; margin:0; padding:8px;"><span style="color:var(--muted); font-size:0.85rem;">сек</span>`; }
    html += `</div>`;
    return html;
}
function handleDurationSelect(i, value) {
    const el = editorExercises[i];
    if (!el) return;
    if (value === 'custom') { el.customDuration = true; if (el.duration === null || el.duration === undefined) el.duration = 20; }
    else if (value === 'none') { el.customDuration = false; el.duration = null; }
    else { el.customDuration = false; el.duration = parseInt(value); }
    renderEditorExercises();
}

function renderTimerDurationRow(i, el) {
    const presets = REST_PRESETS;
    const cur = (typeof el.timerDuration === 'number' && el.timerDuration > 0) ? el.timerDuration : 60;
    const isPreset = !el.customTimerDuration && presets.some(p => p.v === cur);
    let html = `<div class="rest-row"><label>Длительность:</label><select class="select" onchange="handleTimerDurationSelect(${i}, this.value)" style="flex:1; margin:0;">`;
    presets.forEach(p => { html += `<option value="${p.v}" ${isPreset && p.v === cur ? 'selected' : ''}>${p.t}</option>`; });
    html += `<option value="custom" ${!isPreset ? 'selected' : ''}>Другое...</option>`;
    html += `</select>`;
    if (!isPreset) { html += `<input type="number" value="${cur}" min="5" step="5" onchange="updateElement(${i}, 'timerDuration', Math.max(5, parseInt(this.value)||60)); renderEditorExercises();" style="width:70px; margin:0; padding:8px;"><span style="color:var(--muted); font-size:0.85rem;">сек</span>`; }
    html += `</div>`;
    return html;
}
function handleTimerDurationSelect(i, value) {
    const el = editorExercises[i];
    if (!el) return;
    for(const j of ftCircuitIndices(i)){
        const stage=editorExercises[j];
        if(value==='custom'){stage.customTimerDuration=true;if(typeof stage.timerDuration!=='number'||stage.timerDuration<5)stage.timerDuration=60;}
        else{stage.customTimerDuration=false;stage.timerDuration=parseInt(value);}
    }
    renderEditorExercises();
}

function updateIndividualSetting(i,key,value) {
    const el=editorExercises[i]; if(!el) return;
    el.individualSettings ||= {};
    if(value==='inherit') delete el.individualSettings[key];
    else { const v=JSON.parse(value); if(FTCore.validElementSetting(key,v)) el.individualSettings[key]=v; }
    if(!Object.keys(el.individualSettings).length) delete el.individualSettings;
}
// Shared scoped fields. All values are checked by the same domain catalog.
function ftScopeGlobals() {
    return {...DB.settings, ...FTCore.flatEnergy(DB.settings.energyDisplay), ...(typeof FTWatch!=='undefined'?FTWatch.sessionSettings():FTCore.flatPush())};
}
let ftEditorExtra={};
function ftScopeOptions(key,value) {
    const bool=[[true,'Вкл.'],[false,'Выкл.']], nums=(a,unit='')=>a.map(v=>[v,String(v)+unit]);
    if(typeof FTCore.scopeDefaults[key]==='boolean')return bool;
    if(key==='voiceURI'){
        const vals=[[null,'Системный голос']];
        for(const v of (typeof availableVoices!=='undefined'?availableVoices:[])) vals.push([v.voiceURI,v.name+' ('+v.lang+')']);
        if(typeof FTLocalVoice!=='undefined')for(const v of FTLocalVoice.options())vals.push([v.voiceURI,v.name]);
        if(typeof value==='string'&&!vals.some(v=>v[0]===value))vals.push([value,'Сохранённый голос']);
        return vals;
    }
    if(key==='progressMode')return [['sets','По подходам'],['exercises','По упражнениям']];
    if(key==='voiceRate')return nums([.8,1,1.3],'×');
    if(key==='alarmSound')return Object.entries(ALARM_SOUNDS).map(([v,o])=>[v,o.name]);
    if(key==='soundMode')return [['beep','Пикать'],['voice','Говорить'],['off','Без звука']];
    if(key==='countdownDuration')return nums([3,5,10,15,20],' сек');
    if(key==='minuteBeepInterval')return nums([15,30,60,120,300,600],' сек');
    if(key==='finalWarnSeconds')return [[0,'Выключено'],...nums([5,10,15,20,30],' сек')];
    if(key==='energy_brightness')return nums(Array.from({length:19},(_,i)=>10+i*5),'%');
    if(key==='energy_delay')return nums([5,10,15,30,60,120],' сек');
    if(key==='push_periodic_mode')return [['fixed','Свой интервал'],['sound','Как звук']];
    if(key==='push_periodic_display')return [['elapsed','Прошло'],['remaining','Осталось'],['both','Оба']];
    if(key==='push_overtime_interval')return nums([...new Set([30,60,120,180,300,600,value].filter(v=>FTCore.scopeValueValid(key,v)))].sort((a,b)=>a-b),' сек');
    if(key.startsWith('push_periodic_interval'))return [...(key==='push_periodic_interval'?[]:[[0,'Общий интервал']]),...nums([...new Set([15,30,60,120,300,600,900,1800,3600,value].filter(v=>v>0&&FTCore.scopeValueValid(key,v)))].sort((a,b)=>a-b),' сек')];
    if(key.startsWith('push_seconds_'))return nums([...new Set([0,5,10,15,20,30,45,60,value].filter(v=>FTCore.scopeValueValid(key,v)))].sort((a,b)=>a-b),key==='push_seconds_pause'?' мин':' сек');
    return [];
}
function ftScopeTitle(key) {
    const names={progressMode:'Расчёт прогресса',announceWorkoutName:'Озвучивать название тренировки',skipWarmup:'Пропускать разминку при автозапуске',trackPRs:'Личные рекорды',showVolumeStats:'Объём нагрузки',voiceURI:'Голос',voiceRate:'Скорость речи',alarmSound:'Звук сигнала',soundMode:'Режим звука',announceButtons:'Озвучивать кнопки',confirmFinish:'Подтверждать завершение',wakeLock:'Не гасить экран',roundWeight:'Округлять вес',smartPlateau:'Анализ застоя',smartDecline:'Анализ снижения результата',smartRest:'Рекомендации по отдыху',countdown:'Обратный отсчёт',countdownDuration:'Длительность отсчёта',resetCountdown:'Отсчёт при сбросе',autoStart:'Автоматический запуск',minuteBeep:'Оповещать по интервалам',minuteBeepInterval:'Интервал звука',finalWarnSeconds:'Предупреждение до конца',continuousBeep:'Повторять сигнал окончания',overtimeStopwatch:'Секундомер после окончания',announceExerciseName:'Озвучивать название',announceExerciseGoal:'Озвучивать цель',announceRestName:'Озвучивать название отдыха',announceNumbers:'Озвучивать номера',confirmSkipExercise:'Подтверждать пропуск',smartProgression:'Умная прогрессия',askReps:'Спрашивать повторы',askWeight:'Спрашивать вес',showLastExercise:'Прошлый результат',autoFillReps:'Подставлять прошлые повторы',autoFillWeight:'Подставлять прошлый вес',showStartTime:'Время старта',largeRunControls:'Крупные кнопки',energy_enabled:'Энергосбережение',energy_brightness:'Яркость интерфейса',energy_delay:'Затемнять через',energy_black:'Чёрный фон',energy_motionOff:'Отключать анимацию',energy_wakeTouch:'Восстановление при касании',energy_wakeEnd:'Восстановление по окончании',energy_work:'Упражнение',energy_rest:'Отдых',energy_warmup:'Разминка',energy_water:'Вода',push_enabled:'Отправлять push-уведомления',push_work:'Окончание упражнения',push_rest:'Окончание отдыха',push_warmup:'Окончание разминки',push_water:'Окончание воды',push_warning:'Предупреждение до конца отдыха',push_next:'Следующий подход',push_start:'Начало упражнения',push_pause:'Долгая пауза',push_finish:'Завершение тренировки',push_summary:'Итоги',push_pr:'Рекорд',push_periodic_enabled:'Периодические push',push_periodic_mode:'Режим интервала',push_periodic_interval:'Общий интервал',push_periodic_display:'Показывать',push_overtime_enabled:'Push сверх таймера',push_overtime_interval:'Интервал сверх времени'};
    if(names[key])return names[key];
    if(key.startsWith('push_seconds_')){
        const event=key.slice('push_seconds_'.length);
        return ({work:'До окончания упражнения',rest:'До окончания отдыха',warmup:'До окончания разминки',water:'До окончания времени на воду',warning:'За сколько предупредить',next:'До следующего подхода',start:'До начала упражнения',pause:'После паузы, мин',finish:'Задержка после завершения',summary:'Задержка итогов',pr:'Задержка уведомления о рекорде'})[event]||'Время уведомления';
    }
    const phase={work:'Упражнение',rest:'Отдых',warmup:'Разминка',water:'Вода'}[key.split('_').at(-1)];
    return key.startsWith('push_periodic_interval_')?'Интервал: '+phase:phase||key;
}
// One catalog renders all scopes; optional groups inherit until explicitly enabled.
function ftScopeGroup(title,body,id=''){
    const key=id||title;
    let open=false;try{open=localStorage.getItem('ftScopeOpen:'+key)==='1';}catch(e){}
    return '<details class="individual-group ft-scope-group" data-ft-accordion="'+escapeHtml(key)+'" '+(open?'open':'')+' ontoggle="ftRememberScopeGroup(this)"><summary><span class="ft-scope-heading">'+title+'</span></summary><div class="ft-scope-group-body">'+body+'</div></details>';
}
function ftRememberScopeGroup(el){try{localStorage.setItem('ftScopeOpen:'+el.dataset.ftAccordion,el.open?'1':'0');}catch(e){}}
function ftScopeOwn(scope,index=-1){
    if(scope==='element')return editorExercises[index]?.individualSettings||{};
    if(scope==='between')return editorExercises[index]?.restIndividualSettings||{};
    if(scope.startsWith('phase-')){
        const [,parent,phase]=scope.split('-'),prefix='phase_'+phase+'_',obj=parent==='quick'?getQuickStartSettings():ftEditorExtra;
        return Object.fromEntries(Object.entries(obj).filter(([k])=>k.startsWith(prefix)).map(([k,v])=>[k.slice(prefix.length),v]));
    }
    return scope==='quick'?getQuickStartSettings():ftEditorExtra;
}
function ftScopeSelect(scope,key,values,index=-1) {
    const value=Object.hasOwn(values,key)?values[key]:ftScopeValue(scope,key,index),opts=ftScopeOptions(key,value);
    if(!opts.length)return '';
    const action="ftSetScopeValue('"+scope+"',"+index+",'"+key+"',";
    const title=escapeHtml(ftScopeTitle(key)),attr=' data-ft-scope-key="'+key+'"';
    if(key==='finalWarnSeconds'){
        const id='ft-scope-'+scope+'-'+index+'-'+key;
        return '<div class="ft-scoped-row"'+attr+'><div class="checkbox-row"><input type="checkbox" id="'+id+'" '+(value>0?'checked':'')+' onchange="'+action+'JSON.stringify(this.checked?5:0))"><label for="'+id+'">'+title+'</label></div><label class="individual-setting" '+(value>0?'':'hidden')+'><span>За сколько секунд</span><select class="select" onchange="'+action+'this.value)">'+opts.filter(([v])=>v>0).map(([v,t])=>'<option value="'+v+'" '+(v===(value||5)?'selected':'')+'>'+t+'</option>').join('')+'</select></label></div>';
    }
    if(typeof FTCore.scopeDefaults[key]==='boolean'){
        const id='ft-scope-'+scope+'-'+index+'-'+key;
        return '<div class="checkbox-row ft-scoped-row"'+attr+'><input type="checkbox" id="'+id+'" '+(value?'checked':'')+' onchange="'+action+'JSON.stringify(this.checked))"><label for="'+id+'">'+title+'</label></div>';
    }
    const option=(v,t)=>'<option value="'+escapeHtml(JSON.stringify(v))+'" '+(value===v?'selected':'')+'>'+escapeHtml(String(t))+'</option>';
    return '<label class="individual-setting ft-scoped-row"'+attr+'><span>'+title+'</span><select class="select" onchange="'+action+'this.value)">'+opts.map(([v,t])=>option(v,t)).join('')+'</select></label>';
}
function ftScopeValue(scope,key,index=-1) {
    const g=ftScopeGlobals(),fallback=key==='autoStart'?!!g.defaultAutoStart:(Object.hasOwn(g,key)&&FTCore.scopeValueValid(key,g[key])?g[key]:FTCore.scopeDefaults[key]);
    if(scope.startsWith('phase-')){
        const [,parent,phase]=scope.split('-'),prefs=parent==='quick'?getQuickStartSettings():(editorUsesPersonalSettings?ftEditorExtra:{}),pk='phase_'+phase+'_'+key;
        return Object.hasOwn(prefs,pk)?prefs[pk]:ftScopeValue(parent,key);
    }
    if(scope==='between'){const el=editorExercises[index],base=ftScopeValue('phase-workout-rest',key);return FTCore.elementSetting({individualSettings:el?.restIndividualSettings},key,FTCore.elementSetting(el,key,base));}
    if(scope==='quick'){const q=getQuickStartSettings();return Object.hasOwn(q,key)?q[key]:fallback;}
    if(scope==='element'){
        const el=editorExercises[index],phase=el?.kind==='warmup'?'warmup':el?.kind==='rest'?(el.restType==='water'?'water':'rest'):'work';
        return FTCore.elementSetting(el,key,ftScopeValue('phase-workout-'+phase,key));
    }
    return editorUsesPersonalSettings&&Object.hasOwn(ftEditorExtra,key)?ftEditorExtra[key]:fallback;
}
function ftScopeCategories(scope,stage){
    const base=scope==='workout'||scope==='quick',phase=scope.startsWith('phase-')?scope.split('-')[2]:null,exercise=scope==='element'&&stage?.kind==='exercise';
    const work=base||exercise||phase==='work',rest=base||exercise||scope==='between'||phase==='rest'||(stage?.kind==='rest'&&stage.restType!=='water');
    const phases=base?['work','rest','warmup','water']:scope==='between'?['rest']:exercise?['work','rest']:[phase||(stage?.kind==='warmup'?'warmup':stage?.restType==='water'?'water':'rest')];
    const types=[...phases,...(rest?['warning','next']:[]),...(work?['start']:[]),'pause',...(base?['finish','summary','pr']:[])];
    const groups=[
      ['management','🏋️ Управление тренировкой',['wakeLock','largeRunControls','showStartTime',...(base||exercise?['confirmSkipExercise','confirmFinish']:[]),...(base?['progressMode']:[])]],
      ['timers','⏱ Таймеры и автозапуск',['autoStart',...(work?['countdown','countdownDuration','resetCountdown']:[]),...(base?['skipWarmup']:[]),'overtimeStopwatch','finalWarnSeconds']],
      ['sound','🔊 Звук и голос',['soundMode','voiceURI','voiceRate','alarmSound','announceButtons',...(base?['announceWorkoutName']:[]),...(work?['announceExerciseName','announceExerciseGoal','announceNumbers']:[]),...(base||rest||!work?['announceRestName']:[]),'minuteBeep','minuteBeepInterval','continuousBeep']],
      ['reps','⚖️ Повторы и вес',base||exercise?['askReps','askWeight','showLastExercise','autoFillReps','autoFillWeight','roundWeight']:[]],
      ['progress','📈 Прогрессия и анализ',base||exercise?['smartProgression','smartPlateau','smartDecline','smartRest']:[]],
      ['stats','📊 Статистика и результаты',base?['trackPRs','showVolumeStats']:[]],
      ['energy','🌙 Энергосбережение',['energy_enabled','energy_brightness','energy_delay','energy_black','energy_motionOff','energy_wakeTouch','energy_wakeEnd',...(base?phases.map(k=>'energy_'+k):[])]],
      ['push','🔔 Push-уведомления',['push_enabled',...types.flatMap(k=>['push_'+k,'push_seconds_'+k]),'push_periodic_enabled','push_periodic_mode','push_periodic_interval','push_periodic_display',...phases.flatMap(k=>['push_periodic_phase_'+k,'push_periodic_interval_'+k]),'push_overtime_enabled','push_overtime_interval',...phases.filter(k=>k!=='warmup').map(k=>'push_overtime_phase_'+k)]]
    ];
    // Phase settings use only the supported stage catalog. Preserve legacy exceptions in the relevant group.
    return groups.map(([id,title,keys])=>[id,title,keys.filter(k=>!phase||FTCore.phaseKeys.includes(k))]).filter(g=>g[2].length);
}
function ftRenderScopeCategory(scope,values,index,id,title,keys){
    const inherited=scope!=='quick'&&scope!=='workout',active=keys.some(k=>Object.hasOwn(values,k));
    const keylist=keys.join(','),row=k=>ftScopeSelect(scope,k,values,index);
    let controls=keys.map(row).join('');
    if(id==='push'){
        const events=keys.filter(k=>!k.startsWith('push_periodic_')&&!k.startsWith('push_overtime_')&&k!=='push_enabled');
        controls=row('push_enabled')+'<div class="ft-push-events" data-ft-push-section>'+ftScopeGroup('События и предупреждения',events.map(row).join(''),scope+':push-events')+ftScopeGroup('Периодические уведомления',keys.filter(k=>k.startsWith('push_periodic_')).map(row).join(''),scope+':push-periodic')+ftScopeGroup('После окончания таймера',keys.filter(k=>k.startsWith('push_overtime_')).map(row).join(''),scope+':push-overtime')+'</div>';
    }
    const source=scope==='between'?'параметры упражнения и отдыха':scope.startsWith('phase-quick-')?'настройки быстрого старта':'настройки тренировки';
    const toggle=inherited?`<label class="checkbox-row ft-override-toggle"><input type="checkbox" ${active?'checked':''} onchange="ftToggleScopeGroup(this,'${scope}',${index},'${keylist}')"><span>Индивидуальные настройки<span class="hint">Без галочки — ${source}</span></span></label>`:'';
    const status=inherited?'<span class="ft-scope-status">'+(active?'Свои':'Общие')+'</span>':'';
    return ftScopeGroup(title+status,'<div data-ft-scope-category="'+id+'" data-ft-keys="'+keylist+'">'+toggle+'<div class="ft-scope-controls" '+(inherited&&!active?'hidden':'')+'>'+controls+'</div></div>',scope+':'+id);
}
function ftScopeExtraMarkup(scope,values,index=-1,stage=null) {
    const categories=ftScopeCategories(scope,stage);
    // Keep previously saved stage overrides accessible even when normally not relevant.
    if(scope.startsWith('phase-'))for(const k of Object.keys(values)){
        if(!FTCore.phaseKeys.includes(k)||categories.some(g=>g[2].includes(k)))continue;
        const id=k.startsWith('announce')?'sound':'timers',group=categories.find(g=>g[0]===id);if(group)group[2].push(k);
    }
    const html=categories.map(([id,title,keys])=>ftRenderScopeCategory(scope,values,index,id,title,keys)).join('');
    const stageProfiles=scope==='quick'||scope==='workout'?ftScopeGroup('🎛️ Отдельные параметры этапов','<p class="setting-note">Настройте только нужный этап. Без индивидуальных параметров действует профиль выше.</p>'+['work','rest','warmup','water'].map(phase=>{
        const prefix='phase_'+phase+'_',phaseValues=Object.fromEntries(Object.entries(values).filter(([k])=>k.startsWith(prefix)).map(([k,v])=>[k.slice(prefix.length),v]));
        const label={work:'💪 Упражнение',rest:'🌊 Отдых',warmup:'🔥 Разминка',water:'💧 Вода'}[phase];
        return ftScopeGroup(label,ftScopeExtraMarkup('phase-'+scope+'-'+phase,phaseValues),scope+':stage:'+phase);
    }).join(''),scope+':stages'):'';
    return '<div class="ft-scope-fields" data-ft-scope="'+scope+'" data-ft-scope-index="'+index+'">'+html+'</div>'+stageProfiles;
}
function ftScopeGroupWrite(scope,index,keys,enabled){
    if(['element','between'].includes(scope)&&typeof liveEditor!=='undefined'&&liveEditor&&index<liveEditor.session.index)return;
    const values=enabled?Object.fromEntries(keys.map(k=>[k,ftScopeValue(scope,k,index)])):{};
    let obj, prefix='',el,field;
    if(scope==='element'||scope==='between'){
        el=editorExercises[index];if(!el)return;field=scope==='element'?'individualSettings':'restIndividualSettings';obj=el[field]||{};
    }else if(scope.startsWith('phase-')){
        const [,parent,phase]=scope.split('-');prefix='phase_'+phase+'_';obj=parent==='quick'?getQuickStartSettings():ftEditorExtra;
    }else return;
    for(const k of keys){
        if(!enabled)delete obj[prefix+k];
        else if((el?FTCore.validElementSetting(k,values[k]):FTCore.scopeValueValid(prefix+k,values[k])))obj[prefix+k]=values[k];
    }
    if(el){
        if(Object.keys(obj).length)el[field]=obj;else delete el[field];
        if(typeof ftCircuitIndices==='function')for(const j of ftCircuitIndices(index)){
            if(j===index)continue;
            const target=editorExercises[j],own={...(target[field]||{})};
            for(const k of keys){if(Object.hasOwn(obj,k))own[k]=obj[k];else delete own[k];}
            if(Object.keys(own).length)target[field]=own;else delete target[field];
        }
    }
    if(scope.startsWith('phase-quick-')){obj.profile='custom';saveQuickStartSettings();ftQuickProfileChanged();}
    ftRefreshScopeUI();
}
function ftToggleScopeGroup(input,scope,index,keylist){
    ftScopeGroupWrite(scope,index,keylist.split(','),input.checked);
}
function ftSetScopeValue(scope,index,key,raw){
    if(['element','between'].includes(scope)&&typeof liveEditor!=='undefined'&&liveEditor&&index<liveEditor.session.index)return;
    if(scope==='element'){for(const j of (typeof ftCircuitIndices==='function'?ftCircuitIndices(index):[index]))updateIndividualSetting(j,key,raw);}
    else if(scope==='between'){
        for(const j of (typeof ftCircuitIndices==='function'?ftCircuitIndices(index):[index])){const el=editorExercises[j];if(!el)continue;el.restIndividualSettings ||= {};
        if(raw==='inherit')delete el.restIndividualSettings[key];else {let v;try{v=JSON.parse(raw);}catch{return;}if(FTCore.validElementSetting(key,v))el.restIndividualSettings[key]=v;}
        if(!Object.keys(el.restIndividualSettings).length)delete el.restIndividualSettings;}
    }else if(scope.startsWith('phase-')){
        const [,parent,phase]=scope.split('-'),pk='phase_'+phase+'_'+key;
        if(raw==='inherit'){if(parent==='quick'){const q=getQuickStartSettings();delete q[pk];q.profile='custom';saveQuickStartSettings();}else delete ftEditorExtra[pk];}
        else {let v;try{v=JSON.parse(raw);}catch{return;}if(!FTCore.scopeValueValid(pk,v))return;if(parent==='quick')updateQuickStartSetting(pk,v);else ftEditorExtra[pk]=v;}
    }else {let v;try{v=JSON.parse(raw);}catch{return;}if(!FTCore.scopeValueValid(key,v))return;
        if(scope==='quick')updateQuickStartSetting(key,v);else {ftEditorExtra[key]=v;if(key==='smartProgression'){const ctrl=document.getElementById('workout-smart-progression');if(ctrl)ctrl.checked=v;}}}
    ftRefreshScopeUI();
}
function ftRefreshScopeUI(){
    document.querySelectorAll('[data-ft-weight-goal-index]').forEach(box=>{
        const i=Number(box.dataset.ftWeightGoalIndex);
        box.hidden=!ftScopeValue('element','askWeight',i);
        const step=ftScopeValue('element','roundWeight',i)?'0.1':'0.001';
        box.querySelectorAll('input').forEach(input=>input.step=step);
    });
    document.querySelectorAll('.ft-scope-fields,.ft-element-scope').forEach(box=>{
        const scope=box.dataset.ftScope,idx=Number(box.dataset.ftScopeIndex),get=k=>ftScopeValue(scope,k,idx);
        const mode=get('soundMode'),own=ftScopeOwn(scope,idx),locked=['element','between'].includes(scope)&&typeof liveEditor!=='undefined'&&liveEditor&&idx<liveEditor.session.index;
        box.querySelectorAll('[data-ft-scope-category]').forEach(cat=>{
            if(cat.closest('.ft-scope-fields')!==box)return;
            const toggle=cat.querySelector('.ft-override-toggle input'),controls=cat.querySelector('.ft-scope-controls');
            if(toggle){const active=cat.dataset.ftKeys.split(',').some(k=>Object.hasOwn(own,k));toggle.checked=active;toggle.disabled=locked;controls.hidden=!active;const status=cat.closest('details').querySelector('.ft-scope-status');if(status)status.textContent=active?'Свои':'Общие';}
        });
        box.querySelectorAll('[data-ft-push-section]').forEach(section=>{section.hidden=!get('push_enabled');});
        box.querySelectorAll(':scope > details .ft-scoped-row').forEach(row=>{
            if(row.closest('.ft-scope-fields,.ft-element-scope')!==box)return;
            const key=row.dataset.ftScopeKey;
            let visible=true;
            if(['voiceURI','voiceRate','announceButtons','announceWorkoutName','announceExerciseName','announceExerciseGoal','announceRestName','announceNumbers'].includes(key))visible=mode==='voice';
            if(key==='alarmSound')visible=mode==='beep';
            if(key==='countdownDuration')visible=!!(get('countdown')||get('resetCountdown'));
            if(key==='minuteBeepInterval')visible=!!get('minuteBeep');
            if(['minuteBeep','minuteBeepInterval','continuousBeep'].includes(key)&&mode==='off')visible=false;
            if(key.startsWith('energy_')&&key!=='energy_enabled')visible=!!get('energy_enabled');
            if(key.startsWith('push_seconds_'))visible=!!get('push_'+key.slice('push_seconds_'.length));
            if(key.startsWith('push_periodic_')&&key!=='push_periodic_enabled')visible=!!get('push_periodic_enabled')&&(key!=='push_periodic_interval'||get('push_periodic_mode')!=='sound')&&(!key.startsWith('push_periodic_interval_')||!!get('push_periodic_phase_'+key.slice('push_periodic_interval_'.length)));
            if(key.startsWith('push_overtime_')&&key!=='push_overtime_enabled')visible=!!get('push_overtime_enabled');
            if(key.startsWith('push_')&&key!=='push_enabled'&&!get('push_enabled'))visible=false;
            row.hidden=!visible;
            if(key==='finalWarnSeconds'){
                const value=get(key),check=row.querySelector('input'),select=row.querySelector('select'),disabled=!visible||locked||!!row.closest('.ft-scope-controls[hidden]');
                check.checked=value>0;check.disabled=disabled;select.value=String(value||5);select.disabled=disabled||!value;select.parentElement.hidden=!value;
                return;
            }
            const ctrl=row.querySelector('select,input');if(ctrl){
                const value=get(key);ctrl.disabled=!visible||locked||!!row.closest('.ft-scope-controls[hidden]');
                if(ctrl.type==='checkbox')ctrl.checked=!!value;else {const val=JSON.stringify(value);if(!Array.from(ctrl.options).some(o=>o.value===val)){const opt=ftScopeOptions(key,value).find(([v])=>v===value);if(opt)ctrl.add(new Option(opt[1],val));}ctrl.value=val;}
            }
        });
    });
}
function ftRenderEditorExtras(w){
    try{refreshVoices();}catch(e){}
    ftEditorExtra=FTCore.scopeSnapshot(ftScopeGlobals(),{...(w?.settings||{}),autoStart:w?.autoStart??!!DB.settings.defaultAutoStart});
    const root=document.getElementById('workout-scope-extra');if(root)root.innerHTML=ftScopeExtraMarkup('workout',ftEditorExtra);
    ftRefreshScopeUI();
}
function renderIndividualSettings(i,el) {
    return '<details class="individual-settings"><summary>Дополнительные настройки</summary><p class="setting-note">Включайте только нужные группы. Остальные наследуют параметры тренировки.</p>'+ftScopeExtraMarkup('element',el.individualSettings||{},i,el)+(el.kind==='exercise'&&el.type==='sets'?ftScopeGroup('🌊 Отдых между подходами','<p class="setting-note">Только отдых между подходами этого упражнения.</p>'+ftScopeExtraMarkup('between',el.restIndividualSettings||{},i,el),'element:between'):'')+'</details>';
}
function ftOpenIndividualSettings(panel,i) {
    if(!panel.open||panel.dataset.loaded==='1'||!editorExercises[i])return;
    const template=document.createElement('template');template.innerHTML=renderIndividualSettings(i,editorExercises[i]);
    panel.dataset.loaded='1';
    const restIndices=panel.dataset.ftCircuitRest==='1'?ftCircuitIndices(i,true):null;
    panel.innerHTML=template.content.firstElementChild.innerHTML;
    if(restIndices)panel.querySelector('summary').insertAdjacentHTML('afterend',ftCircuitScopeRow(i,restIndices,true));
    ftRefreshScopeUI();
    if(liveEditor&&i<liveEditor.session.index)panel.querySelectorAll('input,select,button,textarea').forEach(el=>el.disabled=true);
}
function ftIndividualSettingsShell(i,key='',rest=false){
    return '<details class="individual-settings" '+(rest?'data-ft-circuit-rest="1" ':'')+(key?'data-ft-circuit-detail="'+escapeHtml(key)+'" '+(ftCircuitOpenDetails.has(key)?'open':''):'')+' ontoggle="ftOpenIndividualSettings(this,'+i+')"><summary>Дополнительные настройки</summary></details>';
}
let ftQuickCircuitDraft=false;
let ftCircuitOpenDetails=new Set();
let ftCircuitSelection=new Map(),ftCircuitCustomRest=new Set();
function ftCircuitNewExercise(){return {kind:'exercise',name:'',type:'reps',targetReps:10,timerDuration:30,notes:'',setsCount:3,setMode:'reps',setDuration:45,restBetweenSets:60};}
function ftAddCircuit(){
    if(liveEditor){showToast('Круговые блоки добавляются до начала тренировки');return;}
    editorExercises.push(...FTCore.buildCircuit(newExerciseId(),[ftCircuitNewExercise(),ftCircuitNewExercise()],{rounds:3,between:0,after:120,auto:!!ftScopeValue('workout','autoStart')},[],newExerciseId));
    renderEditorExercises();
}
function ftOpenQuickCircuit(){
    if(isWorkoutActive()||startWorkoutInProgress||importInProgress){showToast('Сначала завершите текущую тренировку');return;}
    openEditor(null,false);ftQuickCircuitDraft=true;
    document.getElementById('editor-title').textContent='Быстрая круговая';
    document.getElementById('workout-name').value='Круговая тренировка';
    const b=document.getElementById('editor-save-btn');if(b)b.textContent='▶ Начать тренировку';
    const note=document.getElementById('live-editor-note');if(note){note.style.display='block';note.textContent='Используются настройки быстрого старта. Дополнительные параметры каждого этапа можно переопределить.';}
    const quick=getQuickStartSettings();
    editorUsesPersonalSettings=true;
    ftEditorExtra=FTCore.scopeSnapshot(ftScopeGlobals(),quick);
    // Quick settings remain independent; this draft uses the existing per-stage settings.
    const options=document.getElementById('workout-scope-extra');if(options)options.innerHTML=ftScopeExtraMarkup('workout',ftEditorExtra);
    updateEditorWorkoutSettingsMode();ftAddCircuit();
}
function ftCircuitReplace(index,slots,config){
    const g=FTCore.circuitGroupAt(editorExercises,index);
    if(!g||liveEditor)return;
    const next=FTCore.buildCircuit(g.id,slots,config,g.stages,newExerciseId);
    editorExercises.splice(index,g.end-index,...next);
    collapsedEditorElements={};allEditorCollapsed=false;updateCollapseAllBtn();renderEditorExercises();
}
function ftCircuitConfig(index,key,value){
    const g=FTCore.circuitGroupAt(editorExercises,index);if(!g||!Object.hasOwn(g.config,key))return;
    if(key!=='auto'&&(!Number.isFinite(Number(value))||String(value).trim()==='')) {renderEditorExercises();return;}
    ftCircuitReplace(index,g.slots,{...g.config,[key]:key==='auto'?!!value:Math.round(Number(value))});
}
function ftCircuitAddSlot(index){
    const g=FTCore.circuitGroupAt(editorExercises,index);if(!g)return;
    if(g.slots.length>=12){showToast('В блоке не более 12 упражнений');return;}
    ftCircuitReplace(index,[...g.slots,ftCircuitNewExercise()],g.config);
}
function ftCircuitRemoveSlot(index,slot){
    const g=FTCore.circuitGroupAt(editorExercises,index);if(!g)return;
    if(g.slots.length<=2){showToast('В круговом блоке минимум два упражнения');return;}
    const removed=g.slots[slot];if(!removed)return;
    const old=g.stages.slice(),arr=editorExercises;
    ftCircuitReplace(index,g.slots.filter((_,i)=>i!==slot),g.config);
    const current=FTCore.circuitGroupAt(editorExercises,index);if(!current)return;
    const snapshot=current.stages.slice();
    showUndoToast('Упражнение удалено',()=>{
        const now=FTCore.circuitGroupAt(editorExercises,index);
        if(editorExercises!==arr||!now||now.stages.length!==snapshot.length||now.stages.some((e,i)=>e!==snapshot[i]))return;
        editorExercises.splice(index,now.end-index,...old);renderEditorExercises();
    });
}
function ftCircuitSetSlot(index,slot,key,value){
    const g=FTCore.circuitGroupAt(editorExercises,index);if(!g||!g.slots[slot]||liveEditor)return;
    if(!['name','type','targetReps','timerDuration'].includes(key))return;
    if(key==='type'&&!['reps','timer','time','sets'].includes(value))return;
    if(key==='targetReps'||key==='timerDuration')value=Math.max(key==='targetReps'?1:5,Math.min(key==='targetReps'?999:86400,Math.round(Number(value)||10)));
    const slotId=g.slots[slot].circuit.slotId;
    for(let i=index;i<g.end;i++)if(editorExercises[i].kind==='exercise'&&editorExercises[i].circuit.slotId===slotId)updateElement(i,key,value);
    renderEditorExercises();
}
function ftCircuitMoveSlot(index,slot,delta){
    const g=FTCore.circuitGroupAt(editorExercises,index);if(!g)return;
    const to=slot+delta;if(to<0||to>=g.slots.length)return;
    const next=g.slots.slice();[next[slot],next[to]]=[next[to],next[slot]];ftCircuitReplace(index,next,g.config);
}
function ftCircuitReorderSlots(index,order){
    const g=FTCore.circuitGroupAt(editorExercises,index);
    if(!g||order.length!==g.slots.length||new Set(order).size!==order.length||order.some(n=>!Number.isInteger(n)||n<0||n>=g.slots.length))return;
    ftCircuitReplace(index,order.map(n=>g.slots[n]),g.config);
}
function ftCircuitDelete(index){
    const g=FTCore.circuitGroupAt(editorExercises,index);if(!g||liveEditor)return;
    const arr=editorExercises,removed=arr.splice(index,g.end-index);collapsedEditorElements={};renderEditorExercises();
    showUndoToast('Круговой блок удалён',()=>{if(editorExercises!==arr||!document.getElementById('screen-editor')?.classList.contains('active'))return;arr.splice(Math.min(index,arr.length),0,...removed);renderEditorExercises();});
}
function ftEditorUnits(list){
    const units=[];
    for(let i=0;i<list.length;){const g=FTCore.circuitGroupAt(list,i);const end=g?g.end:i+1;units.push({start:i,end,g});i=end;}
    return units;
}
function ftEditorMoveUnit(index,delta){
    const units=ftEditorUnits(editorExercises),at=units.findIndex(u=>u.start===index);
    if(at<0||at+delta<0||at+delta>=units.length)return;
    [units[at],units[at+delta]]=[units[at+delta],units[at]];
    const next=units.flatMap(u=>editorExercises.slice(u.start,u.end));
    if(liveEditor&&next.slice(0,liveEditor.session.index+1).some((el,i)=>el!==editorExercises[i]))return;
    editorExercises=next;collapsedEditorElements={};renderEditorExercises();
}
// A single editor card per exercise; only the selected round is rendered.
function ftCircuitKey(e){const c=e?.circuit;return c?JSON.stringify([c.id,c.role,c.role==='work'?c.slotId:'']):'';}
function ftCircuitIndices(i,all=false){
    const e=editorExercises[i],c=e?.circuit;
    if(!c||(!all&&ftCircuitSelection.get(ftCircuitKey(e))))return [i];
    return editorExercises.flatMap((x,j)=>x.circuit?.id===c.id&&x.circuit.role===c.role&&(c.role!=='work'||x.circuit.slotId===c.slotId)?[j]:[]);
}
function ftCircuitPick(i,value){
    const e=editorExercises[i];if(!e?.circuit)return;
    const options=ftCircuitIndices(i,true),n=Number(value);
    if(n!==0&&!options.some(j=>j+1===n))return;
    ftCircuitSelection.set(ftCircuitKey(e),n===0?0:editorExercises[n-1].circuit.round+':'+editorExercises[n-1].circuit.slotId);
    renderEditorExercises();
}
function ftCircuitSelected(indices){
    const e=editorExercises[indices[0]],raw=ftCircuitSelection.get(ftCircuitKey(e));
    const selected=indices.find(j=>editorExercises[j].circuit.round+':'+editorExercises[j].circuit.slotId===raw);
    if(selected===undefined){ftCircuitSelection.delete(ftCircuitKey(e));return indices[0];}
    return selected;
}
function ftCircuitScopeRow(i,indices,isRest=false){
    if(indices.length===1)return '';
    const e=editorExercises[i],all=!ftCircuitSelection.get(ftCircuitKey(e));
    const signature=x=>JSON.stringify(Object.fromEntries(Object.entries(x).filter(([k])=>!['exerciseId','circuit','previousNames'].includes(k)).sort(([a],[b])=>a.localeCompare(b))));
    const differs=indices.some(j=>signature(editorExercises[j])!==signature(editorExercises[indices[0]]));
    const options=indices.map(j=>{
        const x=editorExercises[j],c=x.circuit;
        const previous=editorExercises[j-1]?.name||'Упражнение '+c.slot;
        const label=isRest?(c.role==='between'?'Круг '+c.round+' · после '+previous:'После круга '+c.round):'Круг '+c.round;
        return '<option value="'+(j+1)+'" '+(!all&&j===i?'selected':'')+'>'+escapeHtml(label)+'</option>';
    }).join('');
    return '<div class="ft-circuit-scope"><label>Настройки для</label><select aria-label="Настройки для" class="select" onchange="ftCircuitPick('+i+',this.value)"><option value="0" '+(all?'selected':'')+'>'+(isRest?'Все такие паузы':'Все круги')+'</option>'+options+'</select><div class="ft-circuit-hint">'+(all?(differs?'Есть различия. Показаны значения '+(isRest?'первой паузы':'первого круга')+'. Изменённое поле применится ко всем.':'Любое изменение применяется ко всем '+(isRest?'таким паузам.':'кругам.')):'Изменения только для выбранного '+(isRest?'отдыха.':'круга. Название общее.'))+'</div></div>';
}
function ftCircuitIconButton(label,action,path,disabled=false,extra=''){
    return '<button type="button" class="icon-btn '+extra+'" aria-label="'+label+'" title="'+label+'" '+(disabled?'disabled':'')+' onclick="event.stopPropagation();'+action+'"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg></button>';
}
function ftCircuitControls(up,down,del,first,last){
    return '<div class="exercise-controls">'+ftCircuitIconButton('Вверх',up,'M18 15l-6-6-6 6',first)+ftCircuitIconButton('Вниз',down,'M6 9l6 6 6-6',last)+ftCircuitIconButton('Удалить',del,'M18 6L6 18M6 6l12 12',false,'delete-btn')+'</div>';
}
function ftCircuitRestSelect(index,key,value){
    const g=FTCore.circuitGroupAt(editorExercises,index);if(!g)return;
    const id=g.id+':'+key;
    if(value==='custom'){ftCircuitCustomRest.add(id);renderEditorExercises();return;}
    ftCircuitCustomRest.delete(id);ftCircuitConfig(index,key,Number(value));
}
function ftCircuitRestRow(g,key,label){
    const i=g.start,cur=g.config[key],custom=ftCircuitCustomRest.has(g.id+':'+key)||!(cur===0||REST_PRESETS.some(p=>p.v===cur));
    const opts=[{v:0,t:'Без отдыха'},...REST_PRESETS.filter(p=>p.v>0)].map(p=>'<option value="'+p.v+'" '+(!custom&&cur===p.v?'selected':'')+'>'+escapeHtml(p.t)+'</option>').join('');
    const stages=g.stages.flatMap((e,j)=>e.circuit.role===(key==='between'?'between':'round')?[i+j]:[]);
    let advanced='';
    if(stages.length){
        const idx=ftCircuitSelected(stages);
        advanced=ftIndividualSettingsShell(idx,ftCircuitKey(editorExercises[idx])+':rest',true);
    }
    return '<div class="exercise-block rest-block ft-circuit-rest"><div class="exercise-header ft-circuit-rest-title"><div class="exercise-number" aria-hidden="true">🌊</div><span>'+label+'</span></div><div class="rest-row"><label>Длительность:</label><select class="select" aria-label="'+label+'" onchange="ftCircuitRestSelect('+i+',\''+key+'\',this.value)">'+opts+'<option value="custom" '+(custom?'selected':'')+'>Другое…</option></select></div>'+(custom?'<div class="type-row"><label>Секунды:</label><input type="number" min="0" max="3600" value="'+cur+'" onchange="ftCircuitConfig('+i+',\''+key+'\',this.value)"><span>'+formatTime(cur)+'</span></div>':'')+advanced+'</div>';
}
function ftCircuitRender(g,renderSlot,unitIndex=0,unitCount=1){
    const i=g.start,cfg=g.config;
    const slots=g.slots.map((e,j)=>{
        const ids=g.stages.flatMap((x,k)=>x.circuit.role==='work'&&x.circuit.slotId===e.circuit.slotId?[i+k]:[]);
        const idx=ftCircuitSelected(ids);
        return renderSlot(editorExercises[idx],idx,{g,j,ids});
    }).join('');
    const controls=ftCircuitControls('ftEditorMoveUnit('+i+',-1)','ftEditorMoveUnit('+i+',1)','ftCircuitDelete('+i+')',unitIndex===0,unitIndex===unitCount-1);
    return '<div class="ft-editor-unit ft-circuit-block exercise-block" data-editor-index="'+i+'" data-editor-count="'+(g.end-i)+'"><div class="exercise-header ft-circuit-header"><strong>🔁 Круговой блок</strong>'+controls+'</div><details class="ft-circuit-details" '+(collapsedEditorElements[i]?'':'open')+' ontoggle="collapsedEditorElements['+i+']=!this.open"><summary>'+cfg.rounds+' '+(cfg.rounds===1?'круг':cfg.rounds>=2&&cfg.rounds<=4?'круга':'кругов')+' · '+g.slots.length+' '+(g.slots.length<=4?'упражнения':'упражнений')+'</summary><div class="ft-circuit-content"><div class="type-row ft-circuit-count"><label>Количество кругов:</label><select class="select" aria-label="Количество кругов" onchange="ftCircuitConfig('+i+',\'rounds\',this.value)">'+Array.from({length:20},(_,j)=>'<option value="'+(j+1)+'" '+(cfg.rounds===j+1?'selected':'')+'>'+(j+1)+'</option>').join('')+'</select></div><div class="ft-circuit-slots" id="ft-circuit-slots-'+i+'">'+slots+'</div><button class="btn ghost ft-circuit-add" type="button" onclick="ftCircuitAddSlot('+i+')">+ Добавить упражнение</button>'+ftCircuitRestRow(g,'between','Отдых между упражнениями')+(cfg.rounds>1?ftCircuitRestRow(g,'after','Отдых между кругами'):'')+'<div class="checkbox-row"><input type="checkbox" id="ft-circuit-auto-'+i+'" '+(cfg.auto?'checked':'')+' onchange="ftCircuitConfig('+i+',\'auto\',this.checked)"><label for="ft-circuit-auto-'+i+'">Автоматический переход<span class="hint">Общий для кругового блока</span></label></div></div></details></div>';
}
function ftEditorExerciseNumber(i){
    const unique=new Set();let n=0;for(let j=0;j<=i;j++){const e=editorExercises[j];if(e.kind!=='exercise')continue;const key=e.circuit?ftCircuitKey(e):null;if(key&&unique.has(key))continue;if(key)unique.add(key);n++;}
    return n;
}
function ftEditorElementMarkup(el,i,slot=null){
        const isCollapsed = slot?false:!!collapsedEditorElements[i];
        const dupBtn = `<button class="icon-btn dup-btn" onclick="event.stopPropagation(); duplicateEditorElement(${i})" aria-label="Дублировать">📋</button>`;
        let header = '', body = '', extraClass = '';
        if (el.kind === 'warmup') {
            extraClass = 'warmup-block';
            const mode = el.mode === 'free' ? 'free' : 'timer';
            header = `<div class="exercise-header"><div class="exercise-number">🔥</div><input type="text" class="exercise-name-input" value="Разминка" disabled><div class="exercise-controls"><button class="icon-btn" onclick="moveElement(${i},-1)" ${i===0?'disabled':''} aria-label="Вверх"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg></button><button class="icon-btn" onclick="moveElement(${i},1)" ${i===editorExercises.length-1?'disabled':''} aria-label="Вниз"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>${dupBtn}<button class="icon-btn delete-btn" onclick="removeElement(${i})" aria-label="Удалить"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button></div></div>`;
            body = `<div class="exercise-body"><div class="type-row"><label>Режим:</label><select class="select" onchange="updateElement(${i}, 'mode', this.value); renderEditorExercises();" style="flex:1;"><option value="timer" ${mode === 'timer' ? 'selected' : ''}>⏱ По таймеру</option><option value="free" ${mode === 'free' ? 'selected' : ''}>🕐 Свободно</option></select></div>${mode === 'timer' ? renderDurationRow(i, el, REST_PRESETS, 'Длительность:', false) : ''}</div>`;
        } else if (el.kind === 'rest') {
            const isWater = el.restType === 'water';
            extraClass = 'rest-block' + (isWater ? ' water-type' : '');
            header = `<div class="exercise-header"><div class="exercise-number">${isWater ? '💧' : '🌊'}</div><input type="text" class="exercise-name-input" value="${escapeHtml(isWater ? 'Необходимо попить воды' : 'Отдых')}" onchange="updateElement(${i}, 'name', this.value)" placeholder="Название"><div class="exercise-controls"><button class="icon-btn" onclick="moveElement(${i},-1)" ${i===0?'disabled':''} aria-label="Вверх"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg></button><button class="icon-btn" onclick="moveElement(${i},1)" ${i===editorExercises.length-1?'disabled':''} aria-label="Вниз"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>${dupBtn}<button class="icon-btn delete-btn" onclick="removeElement(${i})" aria-label="Удалить"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button></div></div>`;
            body = `<div class="exercise-body"><div class="type-row"><label>Тип:</label><select class="select" onchange="updateElement(${i}, 'restType', this.value); renderEditorExercises();"><option value="rest" ${!isWater ? 'selected' : ''}>🌊 Обычный отдых</option><option value="water" ${isWater ? 'selected' : ''}>💧 Необходимо попить воды</option></select></div>${renderDurationRow(i, el, REST_PRESETS, 'Длительность:')}</div>`;
        } else {
            const num = slot?slot.j+1:ftEditorExerciseNumber(i);
            const exType = el.type || 'time';
            header = `<div class="exercise-header"><div class="exercise-number">${num}</div><input type="text" class="exercise-name-input" value="${escapeHtml(el.name)}" onchange="updateElement(${i}, 'name', this.value)" placeholder="Название"><div class="exercise-controls"><button class="icon-btn" onclick="moveElement(${i},-1)" ${i===0?'disabled':''} aria-label="Вверх"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 15l-6-6-6 6"/></svg></button><button class="icon-btn" onclick="moveElement(${i},1)" ${i===editorExercises.length-1?'disabled':''} aria-label="Вниз"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 9l6 6 6-6"/></svg></button>${dupBtn}<button class="icon-btn delete-btn" onclick="removeElement(${i})" aria-label="Удалить"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6L6 18M6 6l12 12"/></svg></button></div></div>`;
            if(slot){
                const {g,j}=slot;
                header=`<div class="exercise-header ft-circuit-exercise-header"><div class="exercise-number">${num}</div><input type="text" class="exercise-name-input" aria-label="Название упражнения для всех кругов" value="${escapeHtml(el.name||'')}" onchange="ftCircuitRename(${i},this.value)" placeholder="Название">${ftCircuitControls('ftCircuitMoveSlot('+g.start+','+j+',-1)','ftCircuitMoveSlot('+g.start+','+j+',1)','ftCircuitRemoveSlot('+g.start+','+j+')',j===0,j===g.slots.length-1)}</div>`;
            }
            body = `<div class="type-row"><label>Тип:</label><select class="select" onchange="updateElement(${i}, 'type', this.value); renderEditorExercises();"><option value="time" ${exType === 'time' ? 'selected' : ''}>⏱ Секундомер</option><option value="timer" ${exType === 'timer' ? 'selected' : ''}>⏳ Таймер</option><option value="reps" ${exType === 'reps' ? 'selected' : ''}>🔢 Повторы</option><option value="sets" ${exType === 'sets' ? 'selected' : ''}>🔁 Подходы</option></select>${exType === 'reps' ? `<input type="number" value="${el.targetReps || 10}" min="1" step="1" onchange="updateElement(${i}, 'targetReps', parseInt(this.value)||10);"><span style="color:var(--muted); font-size:0.85rem;">повт.</span>` : ''}${exType === 'sets' ? `<label style="margin-left:6px;">Подходов:</label><input type="number" value="${el.setsCount || 3}" min="1" step="1" onchange="updateElement(${i}, 'setsCount', Math.max(1,Math.min(999,parseInt(this.value)||3))); renderEditorExercises();">` : ''}</div>`;
            if (exType === 'timer') { body += renderTimerDurationRow(i, el); }
            if (['time','timer'].includes(exType)) body += `<div class="checkbox-row timed-reps-row"><input type="checkbox" id="timed-reps-${i}" ${el.trackReps ? 'checked' : ''} onchange="updateElement(${i}, 'trackReps', this.checked); renderEditorExercises();"><label for="timed-reps-${i}">🔢 Повторы</label></div>${el.trackReps ? `<div class="type-row"><label>Цель:</label><input class="input" type="number" min="1" max="999" step="1" value="${el.targetReps || 10}" onchange="updateElement(${i}, 'targetReps', Math.max(1, Math.min(999, parseInt(this.value)||10))); this.value=editorExercises[${i}].targetReps;"><span>повт.</span></div>` : ''}`;
            if (exType === 'sets') {
                body += `<div class="type-row"><label>В подходе:</label><select class="select" onchange="updateElement(${i}, 'setMode', this.value); renderEditorExercises();" style="flex:1;"><option value="reps" ${(el.setMode||'reps') === 'reps' ? 'selected' : ''}>🔢 Повторы</option><option value="time" ${el.setMode === 'time' ? 'selected' : ''}>⏱ Время</option></select>${(el.setMode||'reps') === 'reps' ? (FTCore.hasSetGoals(el)?'':`<input type="number" value="${el.targetReps || 10}" min="1" step="1" onchange="updateElement(${i}, 'targetReps', parseInt(this.value)||10);"><span style="color:var(--muted); font-size:0.85rem;">повт.</span>`) : `<input type="number" value="${el.setDuration || 45}" min="5" step="5" onchange="updateElement(${i}, 'setDuration', Math.max(5, parseInt(this.value)||45));"><span style="color:var(--muted); font-size:0.85rem;">сек</span>`}</div><div class="rest-row ft-set-rest-row"><label>Отдых между подходами:</label><input type="number" value="${el.restBetweenSets ?? 60}" min="0" step="5" onchange="updateElement(${i}, 'restBetweenSets', parseInt(this.value)||0);" style="width:70px; margin:0; padding:8px;"><span style="color:var(--muted); font-size:0.85rem;">сек</span></div>`;
            }
            if(exType==='reps') body+=`<div class="checkbox-row"><input id="multi-reps-${i}" type="checkbox" onchange="if(this.checked){updateElement(${i},'type','sets');updateElement(${i},'setMode','reps');updateElement(${i},'setsCount',2);renderEditorExercises()}"><label for="multi-reps-${i}">Несколько подходов</label></div>`;
            if(exType==='sets'&&el.setMode!=='time'){
                body+=`<div class="checkbox-row ft-set-goal-toggle"><input id="set-goals-${i}" type="checkbox" ${FTCore.hasSetGoals(el)?'checked':''} onchange="toggleSetGoals(${i},this.checked)"><label for="set-goals-${i}">Отдельная цель для каждого подхода</label></div>`;
                if(FTCore.hasSetGoals(el))body+=`<div class="ft-set-goal-list">${FTCore.setGoals(el).map((n,j)=>`<label class="type-row"><span>Подход ${j+1}</span><input type="number" min="1" max="999" step="1" value="${n}" onchange="setIndividualGoal(${i},${j},this)"><span>повт.</span></label>`).join('')}</div>`;
            }
            if (FTCore.supportsWeightGoal(el)) body+=renderEditorWeightGoals(el,i);
            if (ftScopeValue('element','smartProgression',i) && (exType==='reps'||timedReps(el)||(exType==='sets'&&el.setMode!=='time'))) {
                if(FTCore.hasSetGoals(el)){FTCore.setGoals(el).forEach((_,j)=>{const h=progressionHint(el,editingId,false,j+1);if(h)body+=`<button type="button" class="btn ghost" onclick="event.stopPropagation();applySuggestedReps(${i},${j+1})">📈 Подход ${j+1}: ${h.next} повт.</button>`;});}
                else {const n=suggestExerciseReps(el); if(n!=null) body+=`<button type="button" class="btn ghost" onclick="event.stopPropagation();applySuggestedReps(${i})">📈 Предложение: ${n} повт.</button>`;}
            }
            body += `<div class="notes-row"><label>📝</label><textarea class="input" placeholder="Постоянная заметка" onchange="updateElement(${i}, 'notes', this.value)" style="margin:0;">${escapeHtml(el.notes || '')}</textarea></div>`;
        }
        return `<div class="exercise-block ${slot?'ft-circuit-slot':'ft-editor-unit'} ${extraClass} ${isCollapsed?'collapsed':''}" ${slot?'data-circuit-slot="'+slot.j+'"':'onclick="onExerciseBlockClick(event, '+i+')"'} data-editor-index="${i}">${header}<div class="exercise-body">${slot?ftCircuitScopeRow(i,slot.ids):''}${body}${ftIndividualSettingsShell(i,slot?ftCircuitKey(el)+':'+(ftCircuitSelection.get(ftCircuitKey(el))||'all'):'')}</div></div>`;
}

function renderEditorExercises() {
    const c = document.getElementById('exercises-list');
    if(c.querySelectorAll)for(const d of c.querySelectorAll('[data-ft-circuit-detail]')){const k=d.dataset.ftCircuitDetail;if(d.open)ftCircuitOpenDetails.add(k);else ftCircuitOpenDetails.delete(k);}
    if (editorExercises.length === 0) { c.innerHTML = '<div class="empty-state">Добавьте упражнения или отдых</div>'; return; }
    const units=ftEditorUnits(editorExercises),hasCircuits=units.some(u=>u.g);
    c.innerHTML=units.map((u,j)=>u.g?ftCircuitRender(u.g,ftEditorElementMarkup,j,units.length):ftEditorElementMarkup(editorExercises[u.start],u.start)).join('');
    if (liveEditor) {
        c.querySelectorAll(".exercise-block").forEach((item, i) => {
            if (i < liveEditor.session.index) item.querySelectorAll("input,select,textarea,button").forEach(el => el.disabled = true);
        });
    }
    // Перетаскивание карточек (упражнения / отдых / разминка), в т.ч. свёрнутых
    try {
        c.querySelectorAll(hasCircuits?'.ft-editor-unit:not(.ft-circuit-block)':'.exercise-block').forEach(item => {
            initDragAndDrop(item, {
                containerSelector: '#exercises-list',
                itemSelector: hasCircuits?'.ft-editor-unit':'.exercise-block',
                dbKey: 'editorExercises'
            });
        });
        if(hasCircuits)c.querySelectorAll('.ft-circuit-slot').forEach(item=>initDragAndDrop(item,{containerSelector:'#'+item.parentElement.id,itemSelector:'.ft-circuit-slot',dbKey:'circuitSlots'}));
    } catch (e) { console.warn('[editor drag init]', e); }
    c.querySelectorAll('details.individual-settings[open][data-ft-circuit-detail]').forEach(panel=>{
        const match=panel.getAttribute('ontoggle')?.match(/this,(\d+)/);
        if(match)ftOpenIndividualSettings(panel,Number(match[1]));
    });
    ftRefreshScopeUI();
}
function addExercise() { editorExercises.push({ kind: 'exercise', name: '', type: 'time', notes: '', targetReps: 10, setsCount: 3, setMode: 'reps', setDuration: 45, restBetweenSets: 60, timerDuration: 60 }); renderEditorExercises(); }
function addWarmup() { editorExercises.push({ kind: 'warmup', name: 'Разминка', duration: 180, mode: 'timer' }); renderEditorExercises(); }
function addRest() { editorExercises.push({ kind: 'rest', restType: 'rest', duration: 60, notes: '' }); renderEditorExercises(); }
function ftCircuitRename(i,v){for(const j of ftCircuitIndices(i,true))ftUpdateElementSingle(j,'name',v);}
function updateElement(i,f,v){
    for(const j of ftCircuitIndices(i,f==='name'))ftUpdateElementSingle(j,f,v);
}
function ftUpdateElementSingle(i, f, v) {
    if (!editorExercises[i]) return;
    if (f === 'name' && editorExercises[i].kind === 'exercise') {
        const e = editorExercises[i];
        if (e.name && normalizeExerciseName(e.name) !== normalizeExerciseName(v)) e.previousNames = [...new Set([...(e.previousNames || []), e.name])];
    }
    editorExercises[i][f] = v;
    const goalEx=editorExercises[i];if(f==='setsCount'&&Array.isArray(goalEx.setTargets)){goalEx.setTargets=FTCore.setGoals(goalEx);if(Array.isArray(goalEx.deloadSetTargets))goalEx.deloadSetTargets=goalEx.setTargets.map((n,j)=>goalEx.deloadSetTargets[j]??Math.max(1,Math.round(n*.65)));}if((f==='type'&&v!=='sets')||(f==='setMode'&&v==='time')){delete goalEx.setTargets;delete goalEx.deloadSetTargets;}
    if(f==='setsCount'&&Array.isArray(goalEx.setWeightTargets))goalEx.setWeightTargets=goalEx.setWeightTargets.slice(0,Math.max(1,Math.min(999,Number(v)||3)));
    if (f === 'type') {
        const ex = editorExercises[i];
        if (v === 'sets') {
            if (ex.setsCount === undefined || ex.setsCount === null) ex.setsCount = 3;
            if (ex.setMode === undefined) ex.setMode = 'reps';
            if (ex.targetReps === undefined || ex.targetReps === null) ex.targetReps = 10;
            if (ex.setDuration === undefined || ex.setDuration === null) ex.setDuration = 45;
            if (ex.restBetweenSets === undefined || ex.restBetweenSets === null) ex.restBetweenSets = 60;
        } else if (v === 'reps') { if (ex.targetReps === undefined || ex.targetReps === null) ex.targetReps = 10; }
        else if (v === 'timer') { if (typeof ex.timerDuration !== 'number' || ex.timerDuration < 5) ex.timerDuration = 60; }
    }
    if (f === 'mode' && editorExercises[i].kind === 'warmup') {
        if (v === 'free') editorExercises[i].duration = null;
        else if (typeof editorExercises[i].duration !== 'number' || editorExercises[i].duration < 5) editorExercises[i].duration = 180;
    }
}
function removeElement(i) { if(editorExercises[i]?.circuit)return; if (liveEditor && i <= liveEditor.session.index) { showToast("Нельзя удалить текущий или выполненный элемент"); return; } const arr = editorExercises; const removed = arr.splice(i, 1)[0]; if (!removed) return; showUndoToast('Элемент удалён', () => { if (editorExercises !== arr || !document.getElementById('screen-editor')?.classList.contains('active')) return; arr.splice(Math.min(i, arr.length), 0, removed); renderEditorExercises(); }); collapsedEditorElements = {}; allEditorCollapsed = false; updateCollapseAllBtn(); renderEditorExercises(); }
function moveElement(i, d) {
    if(editorExercises[i]?.circuit)return;
    if(editorExercises.some(e=>e.circuit)){ftEditorMoveUnit(i,d);return;}
    const j = i + d;
    if (j < 0 || j >= editorExercises.length) return;
    if (liveEditor && Math.min(i,j) <= liveEditor.session.index) { showToast("Нельзя перемещать текущие и выполненные элементы"); return; }
    [editorExercises[i], editorExercises[j]] = [editorExercises[j], editorExercises[i]];
    collapsedEditorElements = {}; allEditorCollapsed = false; updateCollapseAllBtn();
    renderEditorExercises();
}
/* @ft-end b056 */

/* @ft-start b057 */
async function saveWorkout() {
    if (saveWorkoutInProgress) return;
    saveWorkoutInProgress = true;
    try {
        const name = document.getElementById('workout-name').value.trim();
        if (!name) { showToast('Введи название'); return; }
        if (editorExercises.length === 0) { showToast('Добавь элементы'); return; }
        const hasExercise = editorExercises.some(e => e.kind === 'exercise');
        if (!hasExercise) { showToast('Добавь хотя бы одно упражнение'); return; }
        if(typeof FTCore.circuitGroupsValid==='function'&&!FTCore.circuitGroupsValid(editorExercises)){showToast('Проверьте структуру кругового блока');return;}
        const emptyNames = editorExercises.filter(e => e.kind === 'exercise' && (!e.circuit||e.circuit.round===1) && !String(e.name || "").trim());
        if (emptyNames.length > 0) {
            const ok = await customConfirm(`У ${emptyNames.length} упражнений не указано название. Установить «Упражнение»?`, { danger: false, okText: 'Продолжить' });
            if (!ok) return;
            editorExercises.forEach(e => { if (e.kind === 'exercise' && !String(e.name || '').trim()) e.name = 'Упражнение'; });
        }
        editorExercises.forEach(ex => {
            if (ex.kind === 'exercise' && ex.type === 'sets') {
                if (ex.setsCount === undefined || ex.setsCount === null) ex.setsCount = 3;
                if (ex.setMode === undefined) ex.setMode = 'reps';
                if (ex.setMode === 'reps' && (ex.targetReps === undefined || ex.targetReps === null)) ex.targetReps = 10;
                if(FTCore.hasSetGoals(ex))ex.setTargets=FTCore.setGoals(ex);
                if (ex.setMode === 'time' && (ex.setDuration === undefined || ex.setDuration === null)) ex.setDuration = 45;
                if (ex.restBetweenSets === undefined || ex.restBetweenSets === null) ex.restBetweenSets = 60;
            }
            if (ex.kind === 'exercise' && ex.type === 'reps') { if (ex.targetReps === undefined || ex.targetReps === null) ex.targetReps = 10; }
            if (ex.kind === 'exercise' && ex.type === 'timer') { if (typeof ex.timerDuration !== 'number' || ex.timerDuration < 5) ex.timerDuration = 60; }
            if (ex.kind === 'warmup') {
                ex.name = 'Разминка';
                if (ex.mode === 'free') ex.duration = null;
                else { ex.mode = 'timer'; if (typeof ex.duration !== 'number' || ex.duration <= 0) ex.duration = 180; if (ex.duration < 5) ex.duration = 5; }
            }
            if (ex.customDuration !== undefined) delete ex.customDuration;
            if (ex.customTimerDuration !== undefined) delete ex.customTimerDuration;
        });
        const existingForAutoStart = editingId !== null
            ? (editingIsTemplate ? DB.templates : DB.workouts).find(x => x.id === editingId)
            : null;
        let autoStart = !!DB.settings.defaultAutoStart;
        let settings = {};
        if (editorUsesPersonalSettings) {
            autoStart = !!ftEditorExtra.autoStart;
            settings = {...ftEditorExtra,autoStart};
        }
        FTCore.ensureExerciseIds(editorExercises, newExerciseId);
        const data = { name, autoStart, exercises: editorExercises, usePersonalSettings: !!editorUsesPersonalSettings, settings };
        if (liveEditor) { applyLiveEditor(data); return; }
        if(typeof ftQuickCircuitDraft!=='undefined'&&ftQuickCircuitDraft){
            const quick={id:Date.now(),name,exercises:JSON.parse(JSON.stringify(editorExercises)),autoStart:!!ftEditorExtra.autoStart,settings:{...ftEditorExtra},usePersonalSettings:true,quickStart:true};
            await quickStartPreset('circuit',quick);return;
        }
        const wasNew = editingId === null;
        const key=editingIsTemplate?'templates':'workouts';
        const list=DB[key], existing=wasNew?null:list.find(x=>x.id===editingId);
        if(!wasNew&&!existing){showToast('Запись не найдена');return;}
        const draft=JSON.parse(JSON.stringify(data));
        const saved=wasNew?{id:Date.now(),...draft}:{...existing,...draft};
        const pos=wasNew?list.length:list.indexOf(existing);
        list.splice(pos,wasNew?0:1,saved);
        if(!await saveDB(key)){
            const at=list.indexOf(saved);
            if(at>=0)list.splice(at,1,...(wasNew?[]:[existing]));
            return;
        }
        showScreen(editingIsTemplate?'screen-templates':'screen-workouts');
        notifySaved(editingIsTemplate?(wasNew?'✅ Шаблон создан':'✅ Шаблон сохранён'):(wasNew?'✅ Тренировка создана':'✅ Тренировка сохранена'));
    } finally { saveWorkoutInProgress = false; }
}
async function deleteWorkout() {
    if (!await customConfirm('Удалить?', { danger: true, okText: '🗑 Удалить' })) return;
    if (editingIsTemplate) {
        const idx = DB.templates.findIndex(w => w.id === editingId); if (idx < 0) return;
        const removed = DB.templates[idx];
        DB.templates.splice(idx, 1); saveDB('templates');
        showScreen('screen-templates');
        showUndoToast('Шаблон удалён', () => { if (!DB.templates.some(x => x.id === removed.id)) DB.templates.splice(idx, 0, removed); saveDB('templates'); renderTemplates(); showToast('Восстановлено'); });
    } else {
        const idx = DB.workouts.findIndex(w => w.id === editingId); if (idx < 0) return;
        const removed = DB.workouts[idx];
        DB.workouts.splice(idx, 1); saveDB('workouts');
        showScreen('screen-workouts');
        showUndoToast('Тренировка удалена', () => { if (!DB.workouts.some(x => x.id === removed.id)) DB.workouts.splice(idx, 0, removed); saveDB('workouts'); renderWorkoutsList(); showToast('Восстановлено'); });
    }
}
function exportCurrentWorkout() {
    if (editingId === null) { showToast('Сначала сохрани'); return; }
    const src = editingIsTemplate ? DB.templates : DB.workouts;
    const w = src.find(x => x.id === editingId); if (!w) return;
    const data = { type: 'fit-trainer-workout', version: 3, exportedAt: new Date().toISOString(), workout: { name: w.name, autoStart: w.autoStart, exercises: w.exercises, usePersonalSettings: workoutUsesPersonalSettings(w), settings: w.settings || {} } };
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a'); a.href = url;
    a.download = `fit-trainer-${w.name.replace(/[^a-zа-яё0-9]/gi, '_')}.json`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
    notifySaved('✅ Файл экспортирован');
}
function importWorkout(event) {
    const file = event.target.files[0]; if (!file) return;
    const reader = new FileReader();
    reader.onload = e => {
        try {
            const data = JSON.parse(e.target.result);
            if (data.type !== 'fit-trainer-workout' || !data.workout) { showToast('Не файл тренировки'); return; }
            const w = data.workout;
            if (!FTCore.workoutValid(w)) { showToast('Неверный формат'); return; }
            const nw = { id: Date.now(), name: w.name + ' (импорт)', autoStart: w.autoStart || false, exercises: w.exercises, settings: w.settings || null, ...(typeof w.usePersonalSettings === "boolean" ? {usePersonalSettings:w.usePersonalSettings} : {}) };
            DB.workouts.push(nw); saveDB('workouts');
            showToast(`Импортировано: ${nw.name}`);
            showScreen('screen-workouts');
        } catch(err) { showToast('Ошибка: ' + err.message); }
    };
    reader.readAsText(file);
    event.target.value = '';
}
function showPreview(id) {
    const w = DB.workouts.find(x => x.id === id); if (!w) return;
    previewWorkoutId = id;
    document.getElementById('preview-title').innerText = w.name;
    document.getElementById('preview-back-btn').onclick = () => showScreen('screen-workouts');
    document.getElementById('preview-content').innerHTML = `<div class="card"><div style="color:var(--muted); font-size:0.9rem;">${getTotalExerciseCount(w.exercises)} упражнений · ~${Math.round(estimateWorkoutDuration(w)/60)} мин всего</div></div>${renderPreviewElements(w.exercises)}`;
    document.getElementById('preview-actions').innerHTML = `<button class="btn accent" onclick="startFromPreview()">▶ Начать</button><button class="btn ghost" onclick="saveAsTemplate(${id})" style="margin-top:8px;">💾 Сохранить как шаблон</button>`;
    showScreen('screen-preview');
}
function startFromPreview() { if (previewWorkoutId) startWorkout(previewWorkoutId, false); }
function saveAsTemplate(id) {
    const w = DB.workouts.find(x => x.id === id); if (!w) return;
    const copy = JSON.parse(JSON.stringify(w));
    copy.id = Date.now(); copy.name = w.name + ' (шаблон)';
    DB.templates.push(copy); saveDB('templates'); showToast('💾 Сохранено в шаблоны');
}
function saveCurrentRunAsTemplate() {
    if (!runState || !runState.workout) return;
    const w = runState.workout;
    const copy = JSON.parse(JSON.stringify(w));
    copy.id = Date.now(); copy.name = w.name + ' (шаблон)';
    DB.templates.push(copy); saveDB('templates'); showToast('💾 Сохранено в шаблоны');
}
/* @ft-end b057 */

/* @ft-start b087 */
function renderEditorWeightGoals(el,i){
    const show=ftScopeValue('element','askWeight',i);
    const step=ftScopeValue('element','roundWeight',i)?'0.1':'0.001';
    const count=el.type==='sets'?Math.max(1,Math.min(999,el.setsCount||3)):1;
    const common=FTCore.validWeightGoal(el.targetWeight)?el.targetWeight:'';
    const individual=el.type==='sets'&&el.setWeightTargets?.some(FTCore.validWeightGoal);
    const field=(set,val,label)=>`<label class="ft-weight-goal-row"><span>${label}</span><input type="number" inputmode="decimal" min="0" max="9999" step="${step}" value="${val}" placeholder="${set&&common?common:'—'}" aria-label="${label}, кг" onchange="setEditorWeightGoal(${i},${set},this)"><span>кг</span></label>`;
    return `<div class="ft-weight-goals" data-ft-weight-goal-index="${i}" ${show?'':'hidden'}>${field(0,common,'Цель веса')}${count>1?`<details class="ft-weight-goal-details" ${individual?'open':''}><summary>Вес по подходам</summary><span class="ft-weight-goal-hint">Пустое поле — общая цель</span>${Array.from({length:count},(_,j)=>field(j+1,FTCore.validWeightGoal(el.setWeightTargets?.[j])?el.setWeightTargets[j]:'','Подход '+(j+1))).join('')}</details>`:''}</div>`;
}
function setEditorWeightGoal(i,set,input){
    if(liveEditor&&i<liveEditor.session.index)return;
    const raw=input.valueAsNumber,rounded=ftScopeValue('element','roundWeight',i);
    const factor=rounded?10:1000;
    const value=FTCore.validWeightGoal(raw)?Math.round(raw*factor)/factor:null;
    const valid=FTCore.validWeightGoal(value)?value:null;
    for(const j of ftCircuitIndices(i)){const e=editorExercises[j];if(!FTCore.supportsWeightGoal(e))continue;
        if(set&&e.type==='sets'&&set<=(e.setsCount||3)){
            const a=Array.from({length:e.setsCount||3},(_,k)=>FTCore.validWeightGoal(e.setWeightTargets?.[k])?e.setWeightTargets[k]:null);
            a[set-1]=valid;if(a.some(FTCore.validWeightGoal))e.setWeightTargets=a;else delete e.setWeightTargets;
        }else if(!set){if(valid!=null)e.targetWeight=valid;else delete e.targetWeight;}
    }
    input.value=valid??'';
    if(!set)input.closest('.ft-weight-goals')?.querySelectorAll('.ft-weight-goal-details input').forEach(el=>el.placeholder=valid??'—');
}
function persistExerciseWeightGoal(session,el,value,set=0){
    if(session.isTemp||session.isDeload||!FTCore.validWeightGoal(value)||!el.exerciseId)return;
    const saved=DB.workouts.find(w=>String(w.id)===String(session.workout.id))?.exercises.find(e=>e.exerciseId===el.exerciseId);
    if(!saved||!FTCore.supportsWeightGoal(saved))return;
    if(set&&saved.type==='sets'&&set<=(saved.setsCount||3)){
        const a=Array.from({length:saved.setsCount||3},(_,k)=>FTCore.validWeightGoal(saved.setWeightTargets?.[k])?saved.setWeightTargets[k]:null);
        a[set-1]=value;saved.setWeightTargets=a;
    }else if(!set)saved.targetWeight=value;else return;
    saveDB('workouts').then(ok=>{if(ok)showToast('Цель веса сохранена: '+FTCore.weightGoalText(value));});
}
function toggleSetGoals(i,enabled){for(const j of (typeof ftCircuitIndices==='function'?ftCircuitIndices(i):[i])){const e=editorExercises[j];if(!e||e.type!=='sets'||e.setMode==='time')continue;if(enabled)e.setTargets=FTCore.setGoals(e);else{delete e.setTargets;delete e.deloadSetTargets;}}renderEditorExercises();}
function setIndividualGoal(i,j,input){const n=Math.max(1,Math.min(999,parseInt(input.value)||10));for(const idx of (typeof ftCircuitIndices==='function'?ftCircuitIndices(i):[i])){const e=editorExercises[idx];if(!FTCore.hasSetGoals(e))continue;const a=FTCore.setGoals(e);if(j<0||j>=a.length)continue;a[j]=n;e.setTargets=a;}input.value=n;}
function applySuggestedReps(i,set=0){const e=editorExercises[i];if(!e)return;const n=set?progressionHint(e,editingId,false,set)?.next:suggestExerciseReps(e);if(n!=null){for(const j of (typeof ftCircuitIndices==='function'?ftCircuitIndices(i):[i])){const target=editorExercises[j];if(set&&FTCore.hasSetGoals(target)){target.setTargets=FTCore.setGoals(target);if(set<=target.setTargets.length)target.setTargets[set-1]=n;}else if(!set)target.targetReps=n;}renderEditorExercises();}}
function progressionHint(e, workoutId, isDeload = false, set = 0) {
    if (!e || !(e.type==='reps'||timedReps(e)||(e.type==='sets'&&e.setMode!=='time'))) return null;
    const target=set?FTCore.repGoal(e,set):e.targetReps||10, count=e.type==='sets'?(e.setsCount||3):1;
    const records=DB.history.filter(r=>String(r.workoutId)===String(workoutId) && !!r.isDeload === !!isDeload).sort((a,b)=>new Date(b.startTime)-new Date(a.startTime)).slice(0,2);
    const results=[];
    if(records.length===2&&records[0].startTime===records[1].startTime)return null;
    let previousWeights = null;
    for(const r of records){
        const names=r.exerciseNames||[], matches=names.map((n,i)=>({n,i})).filter(({n,i})=>e.exerciseId&&r.exerciseIds?.[i]?e.exerciseId===r.exerciseIds[i]:[e.name,...(e.previousNames||[])].some(x=>normalizeExerciseName(x)===normalizeExerciseName(n)));
        if(matches.length!==1) return null;
        const i=matches[0].i, orig=getExerciseOriginalIndices(r)[i]??i;
        if(ensureExerciseTypesForRecord(r)?.[i]!=='reps'||r.exerciseMeasured?.[i]===false) return null;
        const recordedGoal=set?(r.exerciseSetTargets?.[i]?.[set-1]??r.exerciseTargets?.[i]):r.exerciseTargets?.[i];
        if(recordedGoal!=null&&recordedGoal!==target)return null;
        if(r.exerciseModes?.[i]&&typeof smartExerciseMode==='function'&&r.exerciseModes[i]!==smartExerciseMode(e))return null;
        const raw=pickKeyedArray(r.setResults,orig), reps=Array.isArray(raw)?raw:[raw], weights=pickKeyedArray(r.setWeights,orig)||[];
        if(reps.length!==count||reps.some(n=>!Number.isFinite(n)) || (set ? !(reps[set-1]>target) : reps.some(n=>n<=target)) ) return null;
        const load = Array.from({length:count}, (_,i)=>Number(weights[i] || 0));
        if (previousWeights && (set?load[set-1]!==previousWeights[set-1]:load.some((w,i)=>w!==previousWeights[i]))) return null;
        previousWeights = load;
        results.push(set?reps[set-1]:Math.min(...reps));
    }
    return results.length===2&&target<999?{target,results:results.reverse(),next:Math.min(999,...results)}:null;
}
function suggestExerciseReps(e){return progressionHint(e,editingId)?.next??null;}
function persistExerciseGoal(session,el,value,updateActive=false,set=0){
    const w = !session.isTemp && el.exerciseId ? DB.workouts.find(w=>String(w.id)===String(session.workout.id)) : null;
    const saved = w?.exercises.find(e=>e.exerciseId===el.exerciseId);
    if(set&&FTCore.hasSetGoals(el)){
        if(!FTCore.validRepGoal(value)||set<1||set>FTCore.setGoals(el).length||(!saved&&!updateActive))return;
        const field=session.isDeload?'deloadSetTargets':'setTargets',before=saved?.[field]?.slice(),activeBefore=el.setTargets.slice(),old=FTCore.repGoal(el,set);
        if(updateActive){el.setTargets=FTCore.setGoals(el);el.setTargets[set-1]=value;}
        if(saved&&FTCore.hasSetGoals(saved)){const list=session.isDeload?(saved.deloadSetTargets?.slice()||FTCore.setGoals(saved).map(n=>Math.max(1,Math.round(n*.65)))):FTCore.setGoals(saved);list[set-1]=value;saved[field]=list;saveDB('workouts');}
        showUndoToast(`Подход ${set}: цель ${old} → ${value}`,()=>{
            if(saved?.[field]?.[set-1]===value){const restored=before?.[set-1]??(session.isDeload?Math.max(1,Math.round(FTCore.repGoal(saved,set)*.65)):old);saved[field]=saved[field].slice();saved[field][set-1]=restored;saveDB('workouts');}
            if(updateActive&&el.setTargets[set-1]===value){el.setTargets=el.setTargets.slice();el.setTargets[set-1]=activeBefore[set-1]??old;if(runState===session){saveRunState();renderRun();}}
            showToast('Прежняя цель восстановлена');
        },3000);return;
    }
    const field = session.isDeload ? 'deloadTargetReps' : 'targetReps';
    const old = saved?.[field], oldActive = el.targetReps;
    if (!saved && !updateActive) return;
    if (updateActive) el.targetReps = value;
    if (saved) { saved[field] = value; saveDB('workouts'); }
    if (oldActive === value && (!saved || old === value)) return;
    showUndoToast(`Цель изменена: ${oldActive || 10} → ${value}`, () => {
        let restored=false;
        const current = DB.workouts.find(w=>String(w.id)===String(session.workout.id))?.exercises.find(e=>e.exerciseId===el.exerciseId);
        if (saved && current === saved && saved[field] === value) {
            if (old === undefined) delete saved[field]; else saved[field] = old;
            saveDB('workouts'); restored=true;
        }
        if (updateActive && el.targetReps === value) {
            el.targetReps = oldActive; restored=true;
            if (runState === session) { saveRunState(); renderRun(); }
        }
        showToast(restored?'Прежняя цель восстановлена':'Цель уже изменилась');
    }, 3000);
}
/* @ft-end b087 */
