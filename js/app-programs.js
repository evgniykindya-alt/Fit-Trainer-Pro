/* Fit Trainer Pro — Программы тренировок и календарь.
 * Classic script: declarations only. Shared state and startup remain in app.js.
 * Keep inline-handler compatibility until the next modularization stage. */

/* @ft-start b047 */
function planSlots(date) {
    const slots = [], counts = {};
    const dateKey = formatDateKey(date);
    DB.programs.forEach(program => {
        const week = getActiveWeek(program, date);
        if (!week) return;
        const dk = programWeekDayKey(week,date);
        const local = {};
        (week.days[dk] || []).forEach((wid,position) => {
            const index = local[wid] || 0; local[wid] = index+1;
            const occurrence = counts[wid] || 0; counts[wid] = occurrence+1;
            const key = `plan-${dateKey}-${program.id}-${wid}-${index}`;
            slots.push({key, wid, occurrence, index, program, reminder:ftPlanReminderValue(week.planReminders?.[dk]?.[position]), workout:DB.workouts.find(w=>w.id===wid), isDeload:!!week.deloadDays?.[dk], cancelled:!!DB.settings.cancelledPlans?.[key]});
        });
    });
    return slots;
}
function isRestDate(date) {
    return DB.programs.some(p=>{const w=getActiveWeek(p,date);return w?.restDays?.[programWeekDayKey(w,date)];}) && !planSlots(date).some(x=>!x.cancelled);
}
function getPlanStatus(workoutId, date, occurrenceIndex = 0, programId = null) {
    try {
        const dateKey = formatDateKey(date);
        const todayKey = formatDateKey(new Date());
        const records = DB.history
            .filter(r => r.workoutId === workoutId && formatDateKey(new Date(r.startTime)) === dateKey)
            .sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
        const slots = planSlots(date).filter(x=>x.wid===workoutId);
        const slot = programId == null ? slots[occurrenceIndex] : slots.find(x=>x.program.id===programId && x.index===occurrenceIndex);
        if (slot?.cancelled) return {status:'cancelled'};
        if (slot) occurrenceIndex = slots.filter(x=>!x.cancelled).indexOf(slot);
        if (occurrenceIndex < records.length) return { status: 'done', time: formatClock(new Date(records[occurrenceIndex].startTime)), recordId: records[occurrenceIndex].id };
        if (dateKey < todayKey) return { status: 'missed' };
        if (dateKey === todayKey) return { status: 'pending' };
        return { status: 'future' };
    } catch(e) { return { status: 'future' }; }
}
function computePlanStats(daysCount) {
    const today = new Date(); today.setHours(0,0,0,0);
    const todayKey = formatDateKey(today);
    const cutoff = addDays(today, -daysCount + 1);
    let doneCount = 0, missedCount = 0;
    const missedByDay = new Map();
    const occMapByDay = new Map();
    DB.programs.forEach(p => {
        (p.weeks || []).forEach(w => {
            if (!w || !w.days || !w.startDate) return;
            DAY_KEYS.forEach((dk, dayIdx) => {
                const ids = w.days[dk] || [];
                if (ids.length === 0) return;
                const date = addDays(parseDateKey(w.startDate), dayIdx);
                const dateKey = formatDateKey(date);
                if (dateKey >= todayKey) return;
                if (date < cutoff) return;
                if (!occMapByDay.has(dateKey)) occMapByDay.set(dateKey, {});
                const occMap = occMapByDay.get(dateKey);
                ids.forEach(wid => {
                    const occIdx = occMap[wid] || 0;
                    occMap[wid] = occIdx + 1;
                    const w2 = DB.workouts.find(x => x.id === wid);
                    const name = w2 ? w2.name : '(удалено)';
                    const st = getPlanStatus(wid, date, occIdx);
                    if (st.status === 'done') doneCount++;
                    else if (st.status === 'missed') { missedCount++; if (!missedByDay.has(dateKey)) missedByDay.set(dateKey, { date, names: [] }); missedByDay.get(dateKey).names.push(name); }
                });
            });
        });
    });
    const missedDays = [...missedByDay.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([dateKey, d]) => {
        const date = d.date;
        const dayIdx = (date.getDay() + 6) % 7;
        const dayName = DAY_NAMES_SHORT[DAY_KEYS[dayIdx]];
        const dd = String(date.getDate()).padStart(2, '0');
        const mm = String(date.getMonth() + 1).padStart(2, '0');
        return { dateKey, dateStr: `${dayName} ${dd}.${mm}`, names: d.names };
    });
    const total = doneCount + missedCount;
    const pct = total > 0 ? Math.round(doneCount / total * 100) : 0;
    return { doneCount, missedCount, total, pct, missedDays };
}
/* @ft-end b047 */

/* @ft-start b052 */
function programWeekDayKey(week,date) {
    if(!week)return null;
    return DAY_KEYS.find((k,i)=>formatDateKey(addDays(parseDateKey(week.startDate),i))===formatDateKey(date));
}
function getActiveWeek(program, date) {
    if (!program.weeks || program.weeks.length === 0) return null;
    const d = new Date(date); d.setHours(0,0,0,0);
    let found = null;
    for (const w of program.weeks) {
        if (!w || !w.days || !w.startDate) continue;
        const s = parseDateKey(w.startDate), e = addDays(s, 6);
        if (d >= s && d <= e) found = w;
    }
    return found;
}
function toggleProgramsCalendar() { DB.settings.programsCalendarCollapsed = !DB.settings.programsCalendarCollapsed; saveDB('settings'); renderPrograms(); }
function updateProgramsCalendarBtn() {
    const btn = document.getElementById('toggle-calendar-btn');
    if (!btn) return;
    const collapsed = !!DB.settings.programsCalendarCollapsed;
    btn.innerHTML = collapsed ? '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>';
    btn.setAttribute('aria-label', collapsed ? 'Развернуть календарь' : 'Свернуть календарь');
}
function renderPrograms() {
    const calEl = document.getElementById('programs-calendar');
    const listEl = document.getElementById('programs-list');
    if (calEl) { calEl.style.display = DB.settings.programsCalendarCollapsed ? 'none' : 'block'; }
    updateProgramsCalendarBtn();
    try { if (!DB.settings.programsCalendarCollapsed) renderProgramsCalendar(); } catch(e) { console.error('[renderPrograms calendar]', e); }
    if (!listEl) return;
    // Кнопка «Создать программу» сверху — только если уже есть хотя бы одна программа
    const progActions = document.getElementById('programs-bottom-actions');
    if (progActions) progActions.style.display = DB.programs.length > 0 ? '' : 'none';
    try {
        if (DB.programs.length === 0) {
            listEl.innerHTML = `<div class="empty-state"><span class="icon">📅</span><div class="title">Пока нет программ</div>
                <div style="margin-bottom:14px;">Составьте план по неделям — приложение напомнит о тренировках.</div>
                <button class="btn accent" onclick="openProgramEditor(null)" style="max-width:280px;margin:0 auto;">+ Создать программу</button>
            </div>`;
            const existingBar = document.getElementById('programs-bulk-bar'); if (existingBar) existingBar.remove(); return;
        }
        const today = new Date(), todayKey = getTodayKey();
        listEl.innerHTML = DB.programs.map(p => {
            const week = getActiveWeek(p, today);
            let todayInfo = 'сегодня вне программы';
            if (week) {
                const todayKey=programWeekDayKey(week,today);
                const ids = (week.days && week.days[todayKey]) || [];
                const isDeloadDay = !!(week.deloadDays && week.deloadDays[todayKey]);
                if (ids.length > 0) todayInfo = `Сегодня: ${planSlots(new Date()).filter(x=>x.program.id===p.id).map(x=>(x.workout?.name||'?')+(x.cancelled?' (отменена)':'')).join(' → ')}${isDeloadDay ? ' 🏷' : ''}`;
                else todayInfo = week.restDays?.[todayKey] ? 'Сегодня день отдыха' : 'Сегодня нет плана';
            }
            // Статистика считается из существующего расписания и истории, схема данных не меняется.
            let planned = 0, done = 0, missed = 0, upcoming = 0;
            const occurrenceByDate = {};
            (p.weeks || []).forEach(pw => {
                if (!pw || !pw.days || !pw.startDate) return;
                DAY_KEYS.forEach((dk, di) => {
                    const date = addDays(parseDateKey(pw.startDate), di);
                    const dateKey = formatDateKey(date);
                    (pw.days[dk] || []).forEach(wid => {
                        const occKey = dateKey + ':' + wid;
                        const occIdx = occurrenceByDate[occKey] || 0;
                        occurrenceByDate[occKey] = occIdx + 1;
                        const status = getPlanStatus(wid, date, occIdx, p.id).status;
                        if(status==='cancelled') return;
                        planned++;
                        if (status === 'done') done++;
                        else if (status === 'missed') missed++;
                        else if (status === 'pending' || status === 'future') upcoming++;
                    });
                });
            });
            const progress = planned ? Math.round(done / planned * 100) : 0;
            const isChecked = programsSelectedIds.has(p.id);
            if (programsSelectionMode) {
                return `<div class="card" style="cursor:pointer;" onclick="toggleProgramSelection(${p.id})"><div style="display:flex; align-items:center; gap:10px;"><div class="bulk-checkbox ${isChecked ? 'checked' : ''}"></div><div style="flex:1; min-width:0;"><div style="font-weight:700; font-size:1.05rem;">📅 ${escapeHtml(p.name)}</div><div style="color:var(--muted); font-size:0.82rem; margin-top:4px;">${(p.weeks||[]).length} ${pluralWeeks((p.weeks||[]).length)}</div></div></div></div>`;
            }
            return `<div class="card program-overview-card program-draggable-card" data-id="${p.id}" style="cursor:pointer;" onclick="openProgramEditor(${p.id})"><div class="program-overview-top"><div style="flex:1;min-width:0;"><div style="font-weight:750;font-size:1.05rem;">📅 ${escapeHtml(p.name)}</div><div class="program-overview-sub">${(p.weeks||[]).length} ${pluralWeeks((p.weeks||[]).length)} · ${planned} ${planned === 1 ? 'тренировка' : 'тренировок'} в плане</div></div><button type="button" class="icon-btn delete" onclick="event.preventDefault(); event.stopPropagation(); deleteProgramById(${p.id})" aria-label="Удалить" style="background:var(--card-2); border:none; color:var(--danger); width:36px; height:36px; border-radius:10px; font-size:1rem; cursor:pointer; flex-shrink:0; z-index:2; position:relative;">🗑</button></div><div class="program-overview-progress"><div class="program-overview-progress-head"><span>Выполнение</span><strong>${progress}%</strong></div><div class="program-overview-track"><span style="width:${progress}%"></span></div><div class="program-overview-stats"><span>✅ ${done} выполнено</span><span>❌ ${missed} пропущено</span><span>⏳ ${upcoming} впереди</span></div></div><div class="program-overview-today">${escapeHtml(todayInfo)}</div></div>`;
        }).join('');
        if (!programsSelectionMode) {
            listEl.querySelectorAll('.program-draggable-card').forEach(el => {
                initDragAndDrop(el, { containerSelector: '#programs-list', itemSelector: '.program-draggable-card', dbKey: 'programs' });
            });
        }
        const existingBar = document.getElementById('programs-bulk-bar');
        if (existingBar) existingBar.remove();
        if (programsSelectionMode && programsSelectedIds.size > 0) {
            const bar = document.createElement('div');
            bar.className = 'bulk-action-bar';
            bar.id = 'programs-bulk-bar';
            bar.innerHTML = `<button class="btn danger small" onclick="deleteSelectedPrograms()" style="width:100%;">Удалить ${programsSelectedIds.size}</button>`;
            document.body.appendChild(bar);
        }
    } catch(e) { console.error('[renderPrograms list]', e); }
}
function calendarDaySummary(statuses, rest) {
    const active = statuses.filter(s => s !== 'cancelled');
    if (!active.length) return rest ? 'rest' : statuses.length ? 'cancelled' : 'empty';
    if (active.every(s => s === 'done')) return 'done';
    if (active.some(s => s === 'pending' || s === 'future')) return 'pending';
    return active.some(s => s === 'done') ? 'partial' : 'missed';
}
function renderProgramsCalendar() {
    const c = document.getElementById('programs-calendar');
    if (!c) return;
    try {
        const today = new Date(); today.setHours(0,0,0,0);
        const monthStart = new Date(programsCalendarMonth.getFullYear(), programsCalendarMonth.getMonth(), 1);
        const monthEnd = new Date(programsCalendarMonth.getFullYear(), programsCalendarMonth.getMonth() + 1, 0);
        const firstDow = (monthStart.getDay() + 6) % 7;
        const daysInMonth = monthEnd.getDate();
        const monthNames = ['Январь','Февраль','Март','Апрель','Май','Июнь','Июль','Август','Сентябрь','Октябрь','Ноябрь','Декабрь'];
        const cells = [];
        for (let i = 0; i < firstDow; i++) cells.push({ type: 'empty' });
        for (let d = 1; d <= daysInMonth; d++) {
            const date = new Date(programsCalendarMonth.getFullYear(), programsCalendarMonth.getMonth(), d);
            const dateKey = formatDateKey(date);
            const isToday = date.getTime() === today.getTime();
            const plan = planSlots(date);
            const statuses = plan.map(x => getPlanStatus(x.wid,date,x.index,x.program.id).status);
            const state = calendarDaySummary(statuses,isRestDate(date));
            const icons = {done:'💪',partial:'⚠️',missed:'❌',pending:'⏳',rest:'🌿',cancelled:'⊘',empty:''};
            const labels = {done:'Все тренировки выполнены',partial:'Часть тренировок пропущена',missed:'Тренировки пропущены',pending:'Тренировки предстоят',rest:'День отдыха',cancelled:'Все тренировки отменены',empty:'Нет планов'};
            const dots = statuses.slice(0,4).map(st => `<div class="day-dot ${st}"></div>`).join('');
            const cls = ['prog-calendar-day','calendar-state-'+state];
            if (isToday) cls.push('today');
            cells.push({ type:'day', day:d, date, cls:cls.join(' '), dots, icon:icons[state], label:labels[state] });
        }
        const monthName = monthNames[programsCalendarMonth.getMonth()] || '';
        const year = programsCalendarMonth.getFullYear();
        c.innerHTML = `<div class="prog-calendar"><div class="prog-calendar-header"><div class="prog-calendar-title">${monthName} ${year}</div><div class="prog-calendar-nav"><button onclick="changeCalendarMonth(-1)" aria-label="Назад">‹</button><button onclick="changeCalendarMonth(1)" aria-label="Вперёд">›</button></div></div><div class="prog-calendar-grid">${['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d => `<div class="prog-calendar-dow">${d}</div>`).join('')}${cells.map(cell => { if (cell.type === 'empty') return '<div></div>'; return `<div class="${cell.cls}" aria-label="${cell.day}: ${cell.label}" title="${cell.label}"${cell.cls.split(" ").includes("today")?' aria-current="date"':''} onclick="showCalendarDay(${cell.date.getFullYear()}, ${cell.date.getMonth()}, ${cell.date.getDate()})"><div class="day-num">${cell.day}</div>${cell.dots ? `<div class="day-dots">${cell.dots}</div>` : ''}${cell.icon ? `<span class="day-state-icon" aria-hidden="true">${cell.icon}</span>` : ''}</div>`; }).join('')}</div></div>`;
    } catch(e) { console.error('[renderProgramsCalendar error]', e); c.innerHTML = '<div class="empty-state"><span class="icon">⚠️</span><div class="title">Ошибка календаря</div>' + escapeHtml(String(e.message || e)) + '</div>'; }
}
function changeCalendarMonth(delta) { try { programsCalendarMonth = new Date(programsCalendarMonth.getFullYear(), programsCalendarMonth.getMonth() + delta, 1); renderProgramsCalendar(); } catch(e) { console.error('[changeCalendarMonth]', e); } }
function showCalendarDay(year, month, day) {
    try {
        const date = new Date(year, month, day);
        const dateKey = formatDateKey(date);
        const entries = planSlots(date).map(slot => ({...slot, wName:slot.workout?.name || '(удалено)', status:getPlanStatus(slot.wid,date,slot.occurrence)}));
        const months = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
        const title = `${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
        if (entries.length === 0) { showToast(`${title} · ${isRestDate(date)?'день отдыха':'нет планов'}`); return; }
        const ov = document.createElement('div');
        ov.className = 'notif-side-overlay calendar-day-overlay';
        ov.innerHTML = `<div class="notif-side-sheet"><div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div><h2 class="sheet-title">${title}</h2><div style="flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:8px;">${entries.map((e,idx) => { 
            const rawStatus = e.status.status;
            const status = ['done','missed','cancelled'].includes(rawStatus) ? rawStatus : 'planned';
            const statusLabel = {done:'Выполнено',missed:'Пропущено',cancelled:'Отменено',pending:'Ожидает',future:'В плане'}[rawStatus] || 'В плане';
            const icon = ftPlanStatusMark(status,statusLabel);
            const deloadBadge = e.isDeload ? ` <span style="background:var(--warn); color:#0a0a10; font-size:0.65rem; font-weight:700; padding:2px 6px; border-radius:6px;">РАЗГРУЗКА</span>` : ''; 
            const isDone = e.status.status === 'done';
            const recordId = e.status.recordId;
            let action = '';
            if (isDone && recordId) {
                action = `openHistoryItemDetail(${recordId})`;
            } else if(e.status.status !== 'cancelled') {
                action = `closeTopSheet(); startWorkout(${e.wid}, ${!!e.isDeload}, {screen:'screen-programs',calendar:[${year},${month},${day}]})`;
            }
            const cancelled = e.status.status === 'cancelled';
            const rowLabel = escapeHtml(`${e.wName} · ${statusLabel} · ${e.program.name}${e.isDeload&&!cancelled?' · Разгрузка':''}`);
            return `<div class="notif-item calendar-day-row${cancelled?' calendar-cancelled-card':''}" style="cursor:${action?'pointer':'default'};" ${action?`onclick="${action}" role="button" tabindex="0" aria-label="${rowLabel}" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();this.click();}"`:''}><div class="notif-status">${icon}</div><div class="notif-body"><div class="notif-name">${escapeHtml(e.wName)}${cancelled?'':deloadBadge}</div>${cancelled?'<div class="notif-sub">Отменена</div>':''}<div class="notif-sub calendar-day-program"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v16H4zM8 3v4m8-4v4M4 10h16M8 14h2m4 0h2m-8 3h2"/></svg><span>${escapeHtml(e.program.name)}</span></div></div>${cancelled?`<button type="button" class="btn ghost small calendar-restore-btn" data-restore-index="${idx}">↶ Восстановить</button>`:action?'<div style="font-size:1.2rem; color:var(--muted);" aria-hidden="true">›</div>':''}</div>`; }).join('')}</div><button class="btn sheet-btn-cancel" onclick="closeTopSheet()">Закрыть</button></div>`;
        ov.querySelectorAll('[data-restore-index]').forEach(btn=>btn.addEventListener('click',event=>{
            event.stopPropagation();
            const entry=entries[Number(btn.dataset.restoreIndex)];
            if(!entry || !restorePlanSlot(entry.key,date)) return;
            renderPrograms(); renderHomeTodayBanner(); updateNotifGrabber();
            ov.remove(); showCalendarDay(year,month,day);
            showToast('Тренировка восстановлена');
        }));
        document.body.appendChild(ov);
        setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
        ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
    } catch(e) { console.error('[showCalendarDay]', e); }
}
let ftProgramEditorInitial='';
function ftProgramEditorFingerprint(){
    return JSON.stringify([document.getElementById('program-name')?.value||'',editorProgram?.weeks||[]]);
}
function ftProgramEditorDirty(){return ftProgramEditorInitial!==ftProgramEditorFingerprint();}
function ftWeekWorkoutLabel(name,status){
    const mark={
        done:['Выполнено','M4 8l3 3 5-6'],
        missed:['Пропущено','M5 5l6 6m0-6l-6 6'],
        cancelled:['Отменено','M5 11l6-6']
    }[status];
    const clean=escapeHtml(name);
    const icon=mark?`<span class="ft-week-status-mark" role="img" aria-label="${mark[0]}" title="${mark[0]}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${mark[1]}"/></svg></span>`:'';
    return `<span class="week-workout-label ft-week-status-${mark?status:'planned'}">${icon}<span class="ft-week-status-name">${clean}</span></span>`;
}
function openProgramEditor(id) {
    editingProgramId = id;
    if (id === null) {
        const monday = startOfWeekMonday(new Date());
        editorProgram = { name: '', weeks: [{ startDate: formatDateKey(monday), days: { mon:[], tue:[], wed:[], thu:[], fri:[], sat:[], sun:[] }, deloadDays: { mon:false, tue:false, wed:false, thu:false, fri:false, sat:false, sun:false } }] };
        document.getElementById('program-name').value = '';
        document.getElementById('program-editor-title').innerText = 'Новая программа';
        document.getElementById('program-delete-btn').style.display = 'none';
    } else {
        const p = DB.programs.find(x => x.id === id);
        if (!p) return;
        editorProgram = JSON.parse(JSON.stringify(p));
        if (!editorProgram.weeks || editorProgram.weeks.length === 0) { const monday = startOfWeekMonday(new Date()); editorProgram.weeks = [{ startDate: formatDateKey(monday), days: { mon:[], tue:[], wed:[], thu:[], fri:[], sat:[], sun:[] }, deloadDays: { mon:false, tue:false, wed:false, thu:false, fri:false, sat:false, sun:false } }]; }
        editorProgram.weeks.forEach(w => {
            if (!w.days) w.days = {};
            if (!w.deloadDays || typeof w.deloadDays !== 'object') w.deloadDays = {};
            DAY_KEYS.forEach(k => {
                if (!Array.isArray(w.days[k])) w.days[k] = w.days[k] ? [w.days[k]] : [];
                if (typeof w.deloadDays[k] !== 'boolean') w.deloadDays[k] = false;
            });
        });
        document.getElementById('program-name').value = p.name || '';
        document.getElementById('program-editor-title').innerText = 'Редактирование';
        document.getElementById('program-delete-btn').style.display = 'block';
    }
    ftProgramEditorInitial=ftProgramEditorFingerprint();
    // An existing program opens at today's row; new programs start with their name.
    const todayKey = formatDateKey(new Date());
    const currentWeek = id === null ? null : editorProgram.weeks.find(w =>
        w.startDate <= todayKey && formatDateKey(addDays(parseDateKey(w.startDate), 6)) >= todayKey
    );
    if (currentWeek) delete collapsedWeeks[currentWeek.startDate];
    renderProgramWeeksList();
    showScreen('screen-program-editor');
    if (currentWeek) {
        const owner = editorProgram;
        requestAnimationFrame(() => {
            if (editorProgram !== owner) return;
            const screen = document.getElementById('screen-program-editor');
            if (!screen?.classList.contains('active')) return;
            const week = [...screen.querySelectorAll('#program-weeks-list .week-block')].find(
                el => el.dataset.weekStart === currentWeek.startDate
            );
            const row = week?.querySelector('.week-day-row.today');
            if (row) row.scrollIntoView({block:'center', inline:'nearest', behavior:'auto'});
        });
    }
}
function cancelProgramEditor() { showScreen('screen-programs'); notifyCancelled(); }
function renderProgramWeeksList() {
    const c = document.getElementById('program-weeks-list');
    if (!c) return;
    const todayKey = formatDateKey(new Date());
    c.innerHTML = editorProgram.weeks.map((w, idx) => {
        const isCollapsed = collapsedWeeks[w.startDate];
        const s = parseDateKey(w.startDate), e = addDays(s, 6);
        const t = parseDateKey(todayKey);
        const isCurrent = t >= s && t <= e;
        let daysHtml = '';
        DAY_KEYS.forEach((dk, dayIdx) => {
            const ids = w.days[dk] || [];
            const isDeload = !!(w.deloadDays && w.deloadDays[dk]);
            const dk_date = addDays(parseDateKey(w.startDate), dayIdx);
            const dk_dateKey = formatDateKey(dk_date);
            const isToday = dk_dateKey === todayKey;
            const isPast = dk_dateKey < todayKey;
            const dateLabel = String(dk_date.getDate()).padStart(2,'0') + '.' + String(dk_date.getMonth()+1).padStart(2,'0');
            const dayName = `<span class="day-name">${DAY_NAMES_SHORT[DAY_KEYS[(dk_date.getDay()+6)%7]]}<span class="ft-week-date">${dateLabel}</span></span>`;
            const emptyDay = `<span class="ft-week-empty-dash">—</span><span class="ft-week-empty-text">${isPast?'Нет тренировок':'Свободно'}</span>`;

            if (isPast) {
                let itemsHtml; let doneCount = 0;
                const occMap = {};
                if (ids.length === 0) itemsHtml = w.restDays?.[dk]?'<span class="ft-week-rest-label">🌿 Отдых</span>':emptyDay;
                else {
                    itemsHtml = ids.map(id => {
                        const occIdx = occMap[id] || 0;
                        occMap[id] = occIdx + 1;
                        const wo = DB.workouts.find(x => x.id === id);
                        const name = wo ? wo.name : '(удалено)';
                        const st = getPlanStatus(id, dk_date, occIdx, editingProgramId);
                        if(st.status==='cancelled') return ftWeekWorkoutLabel(name,'cancelled');
                        if (st.status === 'done') { doneCount++; return ftWeekWorkoutLabel(name,'done'); }
                        return ftWeekWorkoutLabel(name,'missed');
                    }).join(' ');
                }
                const eligible=ids.length-planSlots(dk_date).filter(x=>x.program.id===editingProgramId&&x.cancelled).length;
                const counter = eligible > 0 ? `<span class="day-count ${doneCount===eligible?'ft-week-count-done':'ft-week-count-mixed'}">${doneCount} из ${eligible}</span>` : '';
                daysHtml += `<div class="week-day-row ft-week-past ${isToday ? 'today' : ''}${isDeload ? ' deload-day' : ''}" onclick="showToast('Прошедший день нельзя менять')">${dayName}<span class="day-workouts">${itemsHtml}</span>${isDeload ? '<span class="day-deload-badge">🏷</span>' : ''}${counter}</div>`;
            } else {
                const occ={}; let eligible=0;
                const names=ids.map(id=>{const i=occ[id]||0;occ[id]=i+1;const name=DB.workouts.find(x=>x.id===id)?.name||'(удалено)';const st=getPlanStatus(id,dk_date,i,editingProgramId);if(st.status==='cancelled')return ftWeekWorkoutLabel(name,'cancelled');eligible++;return ftWeekWorkoutLabel(name,st.status);});
                daysHtml += `<div class="week-day-row ft-week-editable ${isToday ? 'today' : ''}${isDeload ? ' deload-day' : ''}" onclick="openDayEditor(${idx}, '${dk}')">${dayName}<span class="day-workouts">${names.length ? names.join('') : w.restDays?.[dk]?'<span class="ft-week-rest-label">🌿 Отдых</span>':emptyDay}</span>${isDeload ? '<span class="day-deload-badge">🏷</span>' : ''}${eligible ? `<span class="day-count">${eligible}</span>` : ''}</div>`;
            }
        });
        return `<div class="week-block" data-week-start="${w.startDate}"><div class="week-header" onclick="toggleWeekCollapse('${w.startDate}')"><div><div class="week-title">${isCurrent ? '📅 ' : ''}Неделя ${idx + 1}${isCurrent ? ' (текущая)' : ''}</div><div class="week-subtitle">${formatWeekRange(w.startDate)}</div></div><div style="color:var(--muted); font-size:1.2rem;">${isCollapsed ? '▸' : '▾'}</div></div>${isCollapsed ? '' : `<div class="week-days">${daysHtml}</div><div class="week-actions"><button type="button" class="btn ghost small" onclick="event.preventDefault(); event.stopPropagation(); copyWeek(${idx})" style="flex:1;">📋 Скопировать неделю</button><button type="button" class="btn ghost small" onclick="event.preventDefault(); event.stopPropagation(); deleteWeek(${idx})" style="color:var(--danger); flex:1;" aria-label="Удалить неделю">🗑 Удалить неделю</button></div>`}</div>`;
    }).join('');
}
function toggleWeekCollapse(key) { collapsedWeeks[key] = !collapsedWeeks[key]; renderProgramWeeksList(); }
async function addWeekToEditor() {
    const weeks=editorProgram.weeks;
    const last=[...weeks].sort((a,b)=>a.startDate.localeCompare(b.startDate)).at(-1);
    const today=formatDateKey(new Date());
    const next=last?formatDateKey(addDays(parseDateKey(last.startDate),7)):today;
    // Continue consecutive weeks without an unnecessary choice.
    // Only ask when a whole scheduled week has already passed.
    const nextEnd=formatDateKey(addDays(parseDateKey(next),6));
    if(!last || nextEnd>=today){appendProgramWeek(next);return;}
    if(document.getElementById('add-week-choice'))return;
    const ov=document.createElement('div'); ov.className='notif-side-overlay';ov.id='add-week-choice';
    ov.innerHTML=`<div class="notif-side-sheet"><h2 class="sheet-title">Добавить неделю</h2><p class="ft-week-gap-note">В плане есть пропуск. Продолжить по порядку или начать с сегодняшнего дня?</p><button class="btn accent" data-mode="next">Продолжить по порядку · ${formatWeekRange(next)}</button><button class="btn ghost" data-mode="today">С сегодняшнего дня · ${formatWeekRange(today)}</button><button class="btn ghost" data-mode="cancel">Отмена</button></div>`;
    const owner=editorProgram;
    ov.addEventListener('click',e=>{const mode=e.target.closest('[data-mode]')?.dataset.mode;if(!mode&&e.target!==ov)return;ov.remove();if(editorProgram===owner&&(mode==='today'||mode==='next'))appendProgramWeek(mode==='today'?today:next);}); document.body.appendChild(ov);
}
function appendProgramWeek(start) {
    const weeks=editorProgram.weeks;
    if(weeks.some(w=>w.startDate<=formatDateKey(addDays(parseDateKey(start),6))&&formatDateKey(addDays(parseDateKey(w.startDate),6))>=start)){showToast('На эти даты уже есть неделя');return;}
    weeks.push({startDate:start,days:Object.fromEntries(DAY_KEYS.map(k=>[k,[]])),deloadDays:{},restDays:{}});
    weeks.sort((a,b)=>a.startDate.localeCompare(b.startDate));
    delete collapsedWeeks[start];
    renderProgramWeeksList();
    requestAnimationFrame(()=>{
        const week=[...document.querySelectorAll('#program-weeks-list .week-block')].find(el=>el.dataset.weekStart===start);
        if(week && document.getElementById('screen-program-editor').classList.contains('active'))week.scrollIntoView({block:'start',behavior:'auto'});
    });
}
function isProgramWeekEmpty(w) {
    if (!w || !w.days) return true;
    return DAY_KEYS.every(k => !((w.days[k] || []).length) && !w.restDays?.[k]);
}
function programWeekHasContent(w) {
    if (!w) return false;
    if (!isProgramWeekEmpty(w)) return true;
    // Делоад-метки без тренировок не считаем «данными»
    return false;
}
async function deleteWeek(idx) {
    try {
        if (!editorProgram || !Array.isArray(editorProgram.weeks)) return;
        if (idx < 0 || idx >= editorProgram.weeks.length) return;
        if (editorProgram.weeks.length <= 1) {
            showToast('Должна остаться хотя бы одна неделя');
            return;
        }
        const w = editorProgram.weeks[idx];
        const hasData = programWeekHasContent(w);
        if (hasData) {
            const ok = await customConfirm(
                'В этой неделе есть запланированные тренировки.\n\nДанные недели будут удалены. Отменить удаление можно в течение 3 секунд.',
                { title: 'Удалить неделю?', danger: true, okText: '🗑 Удалить', cancelText: 'Отмена' }
            );
            if (!ok) return;
        }
        try { if (w && w.startDate && collapsedWeeks) delete collapsedWeeks[w.startDate]; } catch(e) {}
        const owner = editorProgram;
        editorProgram.weeks.splice(idx, 1);
        renderProgramWeeksList();
        showUndoToast('Неделя удалена', () => { if (editorProgram !== owner || !document.getElementById('screen-program-editor')?.classList.contains('active')) return; owner.weeks.splice(idx, 0, w); renderProgramWeeksList(); });
    } catch (e) {
        console.error('[deleteWeek]', e);
        showToast('Не удалось удалить неделю');
    }
}
/* @ft-end b052 */

/* @ft-start b053 */
function copyWeek(idx) {
    const src = editorProgram.weeks[idx];
    if (!src) return;
    let newStart = formatDateKey(addDays(parseDateKey(src.startDate), 7));
    while(editorProgram.weeks.some(w=>w.startDate<=formatDateKey(addDays(parseDateKey(newStart),6))&&formatDateKey(addDays(parseDateKey(w.startDate),6))>=newStart)) newStart=formatDateKey(addDays(parseDateKey(newStart),7));
    const newWeek = { startDate: newStart, days: {}, deloadDays: {}, restDays:{...src.restDays}, planReminders:{} };
    DAY_KEYS.forEach(k => {
        newWeek.days[k] = [...(src.days[k] || [])];
        newWeek.planReminders[k] = ftPlanReminderList(src,k);
        newWeek.deloadDays[k] = !!(src.deloadDays && src.deloadDays[k]);
    });
    editorProgram.weeks.push(newWeek); editorProgram.weeks.sort((a,b)=>a.startDate.localeCompare(b.startDate));
    renderProgramWeeksList();
    showToast(`📋 Скопировано на ${formatWeekRange(newStart)}`);
}
function editorDayPlanKey(weekIdx, dayKey, idx) {
    const w=editorProgram.weeks[weekIdx], ids=w?.days[dayKey]||[];
    if(editingProgramId==null || idx<0 || idx>=ids.length) return null;
    const wid=ids[idx], occurrence=ids.slice(0,idx).filter(id=>id===wid).length;
    return `plan-${formatDateKey(addDays(parseDateKey(w.startDate),DAY_KEYS.indexOf(dayKey)))}-${editingProgramId}-${wid}-${occurrence}`;
}
function editorDayCancelled(weekIdx,dayKey,idx) {
    return !!DB.settings.cancelledPlans?.[editorDayPlanKey(weekIdx,dayKey,idx)];
}
function editorDayCount(weekIdx,dayKey) {
    const ids=editorProgram.weeks[weekIdx]?.days[dayKey]||[];
    const n=ids.filter((_,i)=>editorDayCancelled(weekIdx,dayKey,i)).length;
    return `${ids.length} выбрано${n?' · отменено: '+n:''}`;
}
function restorePlanSlot(key,date) {
    if(!key || !DB.settings.cancelledPlans?.[key] || !planSlots(date).some(x=>x.key===key)) return false;
    delete DB.settings.cancelledPlans[key];
    if(DB.settings.notifHidden) delete DB.settings.notifHidden[key];
    if(DB.settings.dismissedUntil) delete DB.settings.dismissedUntil[key];
    saveDB('settings');
    const n=getActiveNotifications().find(x=>x.key===key);
    if(n){notifRemember([n]);logNotifHistory({key,type:'show'});}
    return true;
}
function restoreDayPlan(weekIdx,dayKey,idx) {
    const key=editorDayPlanKey(weekIdx,dayKey,idx);
    const week=editorProgram.weeks[weekIdx];
    if(!week || !restorePlanSlot(key,addDays(parseDateKey(week.startDate),DAY_KEYS.indexOf(dayKey)))) return false;
    refreshDayEditor(weekIdx,dayKey);renderProgramWeeksList();renderHomeTodayBanner();updateNotifGrabber();
    showToast('Тренировка восстановлена');return true;
}
function dayReminderLabel(value,common) {
    return value==='off'?'Без напоминания':value||('Общее · '+common);
}
function toggleDayReminder(button) {
    const row=button.closest('.plan-reminder-row'), panel=row.querySelector('.plan-reminder-panel'), open=panel.hidden;
    row.parentElement.querySelectorAll('.plan-reminder-panel').forEach(p=>{p.hidden=true;p.closest('.plan-reminder-row').querySelector('.plan-reminder-trigger').setAttribute('aria-expanded','false');});
    panel.hidden=!open;button.setAttribute('aria-expanded',String(open));
}
function updateDayReminder(control,weekIdx,dayKey,idx) {
    const row=control.closest('.plan-reminder-row'), mode=row.querySelector('.plan-reminder-mode'), time=row.querySelector('.plan-reminder-time');
    const common=ftReminderPreferences().times.plan;
    const value=mode.value==='off'?'off':mode.value==='custom'?(ftPlanReminderValue(time.value)||common):null;
    const week=editorProgram.weeks[weekIdx];if(!week||idx<0||idx>=week.days[dayKey].length)return;
    ftPlanReminderMutable(week,dayKey)[idx]=value;
    if(mode.value==='custom')time.value=value;
    time.hidden=mode.value!=='custom';
    const trigger=row.querySelector('.plan-reminder-trigger');
    trigger.querySelector('span').textContent=dayReminderLabel(value,common);
    trigger.classList.toggle('is-off',value==='off');
}
function renderDaySelected(weekIdx, dayKey) {
    const w = editorProgram.weeks[weekIdx];
    const ids = (w && w.days[dayKey]) || [];
    if (ids.length === 0) return '<div style="color:var(--muted); font-size:0.85rem; padding:12px; text-align:center;">Ничего не выбрано</div>';
    return ids.map((wid, idx) => {
        const wo = DB.workouts.find(x => x.id === wid);
        const name = wo ? wo.name : '(удалено)';
        if(editorDayCancelled(weekIdx,dayKey,idx)) return `<div class="sound-option plan-cancelled-card" data-day-index="${idx}"><div class="sound-info"><div class="sound-name">${idx+1}. ${escapeHtml(name)}</div><div class="plan-cancelled-label">⊘ Отменена</div></div><button type="button" class="btn ghost small plan-restore-btn" onclick="event.stopPropagation();restoreDayPlan(${weekIdx}, '${dayKey}', ${idx})">↶ Восстановить</button></div>`;
        const value=ftPlanReminderValue(w.planReminders?.[dayKey]?.[idx]), common=ftReminderPreferences().times.plan;
        const mode=value==='off'?'off':value?'custom':'common';
        const trigger=`<button type="button" class="plan-reminder-trigger ${value==='off'?'is-off':''}" aria-label="Настроить напоминание" aria-expanded="false" onclick="toggleDayReminder(this)"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg><span>${dayReminderLabel(value,common)}</span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></button>`;
        const change=`updateDayReminder(this,${weekIdx},'${dayKey}',${idx})`;
        const panel=`<div class="plan-reminder-panel" hidden><label>Напоминание<select class="input plan-reminder-mode" onchange="${change}"><option value="common" ${mode==='common'?'selected':''}>Общее время (${common})</option><option value="custom" ${mode==='custom'?'selected':''}>Своё время</option><option value="off" ${mode==='off'?'selected':''}>Выключено</option></select></label><input type="time" class="input plan-reminder-time" aria-label="Время напоминания" value="${mode==='custom'?value:common}" ${mode==='custom'?'':'hidden'} onchange="${change}"><button type="button" class="btn ghost small" onclick="toggleDayReminder(this.closest('.plan-reminder-row').querySelector('.plan-reminder-trigger'))">Готово</button></div>`;
        const btnStyle = 'width:32px;height:32px;background:var(--card);border:1px solid var(--border-soft);border-radius:8px;color:var(--text);cursor:pointer;display:flex;align-items:center;justify-content:center;flex-shrink:0;';
        return `<div class="sound-option selected plan-reminder-row" data-day-index="${idx}" style="cursor:default; padding:8px 10px; gap:6px;"><div class="sound-info"><div class="sound-name" style="font-size:0.9rem;">${idx + 1}. ${escapeHtml(name)}</div>${trigger}</div><button class="icon-btn" onclick="event.stopPropagation(); moveDayWorkout(${weekIdx}, '${dayKey}', ${idx}, -1)" ${idx === 0 ? 'disabled' : ''} aria-label="Выше" style="${btnStyle}${idx === 0 ? 'opacity:0.4;' : ''}">↑</button><button class="icon-btn" onclick="event.stopPropagation(); moveDayWorkout(${weekIdx}, '${dayKey}', ${idx}, 1)" ${idx === ids.length - 1 ? 'disabled' : ''} aria-label="Ниже" style="${btnStyle}${idx === ids.length - 1 ? 'opacity:0.4;' : ''}">↓</button><button class="icon-btn" onclick="event.stopPropagation(); removeDayWorkout(${weekIdx}, '${dayKey}', ${idx})" aria-label="Убрать" style="${btnStyle}color:var(--danger);">✕</button>${panel}</div>`;
    }).join('');
}
function renderDayAvailable(weekIdx, dayKey) {
    if (DB.workouts.length === 0) return '<div style="color:var(--muted); font-size:0.85rem; padding:12px; text-align:center;">Нет тренировок</div>';
    return DB.workouts.map(wo => `<div class="sound-option" onclick="addDayWorkout(${weekIdx}, '${dayKey}', ${wo.id})" style="cursor:pointer;"><div class="radio"></div><div class="sound-info"><div class="sound-name" style="font-size:0.9rem;">${escapeHtml(wo.name)}</div></div><span style="color:var(--accent); font-size:1.3rem; font-weight:700; flex-shrink:0;">+</span></div>`).join('');
}
function refreshDayEditor(weekIdx, dayKey) {
    const ov = document.getElementById('day-editor-overlay');
    if (!ov) return;
    const selectedEl = ov.querySelector('#day-selected-list');
    const availableEl = ov.querySelector('#day-available-list');
    const countEl = ov.querySelector('#day-count-label');
    const w = editorProgram.weeks[weekIdx];
    const cur = (w && w.days[dayKey]) || [];
    if (selectedEl) selectedEl.innerHTML = renderDaySelected(weekIdx, dayKey);
    if (availableEl) availableEl.innerHTML = renderDayAvailable(weekIdx, dayKey);
    if (countEl) countEl.textContent = editorDayCount(weekIdx,dayKey);
}
function openDayEditor(weekIdx, dayKey) {
    const week = editorProgram.weeks[weekIdx];
    if (!week) return;
    const currentIds = week.days[dayKey] || [];
    const isDeload = !!(week.deloadDays && week.deloadDays[dayKey]);
    const d = addDays(parseDateKey(week.startDate), DAY_KEYS.indexOf(dayKey));
    const months = ['января','февраля','марта','апреля','мая','июня','июля','августа','сентября','октября','ноября','декабря'];
    const title = `${DAY_NAMES_FULL[DAY_KEYS[(d.getDay()+6)%7]]}, ${d.getDate()} ${months[d.getMonth()]}`;
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay';
    ov.id = 'day-editor-overlay';
    ov.innerHTML = `<div class="notif-side-sheet" style="max-height: 85vh;"><div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div><h2 class="sheet-title">${title}</h2><div style="color:var(--muted); font-size:0.85rem; text-align:center; flex-shrink:0;" id="day-count-label">${editorDayCount(weekIdx,dayKey)}</div><div class="sheet-scroll-area" style="flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:8px; padding-right: 4px;"><div class="deload-day-toggle"><input type="checkbox" id="day-rest-checkbox" ${week.restDays?.[dayKey]?'checked':''} onchange="toggleDayRest(${weekIdx}, '${dayKey}', this)"><label for="day-rest-checkbox">🌿 День отдыха</label></div><div class="deload-day-toggle"><input type="checkbox" id="day-deload-checkbox" ${isDeload ? 'checked' : ''} onchange="toggleDayDeload(${weekIdx}, '${dayKey}', this.checked)"><label for="day-deload-checkbox" style="cursor:pointer; flex:1; font-size:0.85rem;">🏷 Разгрузочный день (снизить нагрузку на 35%)</label></div><div style="font-size:0.75rem; color:var(--muted); text-transform:uppercase; letter-spacing:1px;">Выбрано (в порядке выполнения)</div><div style="display:flex; flex-direction:column; gap:6px;" id="day-selected-list">${renderDaySelected(weekIdx, dayKey)}</div><div style="font-size:0.75rem; color:var(--muted); text-transform:uppercase; letter-spacing:1px; margin-top:6px;">Доступные</div><div style="display:flex; flex-direction:column; gap:6px;" id="day-available-list">${renderDayAvailable(weekIdx, dayKey)}</div></div><div class="sheet-fixed-bottom" style="flex-shrink: 0; display: flex; flex-direction: column; gap: 8px; padding-top: 4px;"><button class="btn accent" onclick="closeDayEditor()">Готово</button></div></div>`;
    document.body.appendChild(ov);
    bindFitReorder(ov.querySelector('#day-selected-list'), '[data-day-index]', (from,to)=>{const arr=editorProgram.weeks[weekIdx].days[dayKey];if(arr.some((_,i)=>editorDayCancelled(weekIdx,dayKey,i))){showToast("Сначала восстановите отменённые тренировки для изменения порядка");return;}ftMovePlanSlot(editorProgram.weeks[weekIdx],dayKey,from,to);refreshDayEditor(weekIdx,dayKey);});
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) closeDayEditor(); });
}
async function toggleDayRest(weekIdx,dayKey,box){
    const w=editorProgram.weeks[weekIdx];
    if(box.checked && w.days[dayKey]?.some((_,i)=>editorDayCancelled(weekIdx,dayKey,i))){box.checked=false;showToast("Сначала восстановите отменённые тренировки");return;}
    if(box.checked && w.days[dayKey]?.length){box.disabled=true;const ok=await customConfirm('Заменить тренировки этого дня отдыхом?',{okText:'День отдыха'});box.disabled=false;if(!ok){box.checked=false;return;}}
    (w.restDays ||= {})[dayKey]=box.checked;
    if(box.checked){ftPlanReminderMutable(w,dayKey).length=0;w.days[dayKey]=[];(w.deloadDays ||= {})[dayKey]=false;}
    document.getElementById('day-editor-overlay')?.remove();openDayEditor(weekIdx,dayKey);
}
function toggleDayDeload(weekIdx, dayKey, checked) {
    const w = editorProgram.weeks[weekIdx];
    if (!w) return;
    if (!w.deloadDays) w.deloadDays = {};
    w.deloadDays[dayKey] = !!checked; if(checked && w.restDays){w.restDays[dayKey]=false;const box=document.getElementById("day-rest-checkbox");if(box)box.checked=false;}
}
function addDayWorkout(weekIdx, dayKey, workoutId) { const w = editorProgram.weeks[weekIdx]; if (!w) return; if (!w.days[dayKey]) w.days[dayKey] = []; ftPlanReminderMutable(w,dayKey).push(null); w.days[dayKey].push(workoutId); if(w.restDays)w.restDays[dayKey]=false; const box=document.getElementById("day-rest-checkbox");if(box)box.checked=false; refreshDayEditor(weekIdx, dayKey); }
function removeDayWorkout(weekIdx, dayKey, idx) { const w = editorProgram.weeks[weekIdx]; if (!w || !w.days[dayKey]) return; if(w.days[dayKey].some((_,i)=>editorDayCancelled(weekIdx,dayKey,i))){showToast("Сначала восстановите отменённые тренировки");return;} const arr = w.days[dayKey], oldDeload = w.deloadDays?.[dayKey]; if(idx<0||idx>=arr.length)return; const reminder=ftPlanReminderMutable(w,dayKey).splice(idx,1)[0], removed = arr.splice(idx, 1); showUndoToast('Тренировка удалена из дня', () => { if (!editorProgram?.weeks.includes(w) || w.days[dayKey] !== arr) return; ftPlanReminderMutable(w,dayKey).splice(Math.min(idx,arr.length),0,reminder); arr.splice(Math.min(idx, arr.length), 0, removed[0]); if (w.deloadDays) w.deloadDays[dayKey] = oldDeload; if (document.getElementById('day-editor-overlay')) refreshDayEditor(weekIdx, dayKey); else renderProgramWeeksList(); }); if (w.days[dayKey].length === 0 && w.deloadDays && w.deloadDays[dayKey]) { w.deloadDays[dayKey] = false; } refreshDayEditor(weekIdx, dayKey); }
function moveDayWorkout(weekIdx, dayKey, idx, dir) { const w = editorProgram.weeks[weekIdx]; if (!w || !w.days[dayKey]) return; const arr = w.days[dayKey]; if(arr.some((_,i)=>editorDayCancelled(weekIdx,dayKey,i))){showToast("Сначала восстановите отменённые тренировки для изменения порядка");return;} const j = idx + dir; if (j < 0 || j >= arr.length) return; ftMovePlanSlot(w,dayKey,idx,j); refreshDayEditor(weekIdx, dayKey); }
function closeDayEditor() { const o = document.getElementById('day-editor-overlay'); if (o) o.remove(); renderProgramWeeksList(); }
/* @ft-end b053 */

/* @ft-start b054 */
async function saveProgram() {
    if(saveProgramInProgress)return;
    const name=document.getElementById('program-name').value.trim();
    if(!name){showToast('Введи название');return;}
    saveProgramInProgress=true;
    try{
        const wasNew=editingProgramId===null,list=DB.programs,old=wasNew?null:list.find(x=>x.id===editingProgramId);
        if(!wasNew&&!old){showToast('Программа не найдена');return;}
        const weeks=JSON.parse(JSON.stringify(editorProgram.weeks)).sort((a,b)=>a.startDate.localeCompare(b.startDate));
        const draft={...(old||{id:Date.now()}),name,weeks};
        list.splice(wasNew?list.length:list.indexOf(old),wasNew?0:1,draft);
        if(!await saveDB('programs')){const i=list.indexOf(draft);if(i>=0)list.splice(i,1,...(old?[old]:[]));return;}
        showScreen('screen-programs');notifySaved(wasNew?'✅ Программа создана':'✅ Программа сохранена');return true;
    }finally{saveProgramInProgress=false;}
}
async function deleteProgram() {
    try {
        if (editingProgramId == null) {
            showToast('Сначала сохраните программу');
            return;
        }
        const ok = await customConfirm(
            'Удалить программу?\n\nИстория выполнения по ней тоже пропадёт.',
            { title: 'Удалить программу', danger: true, okText: '🗑 Удалить', cancelText: 'Отмена' }
        );
        if (!ok) return;
        const idx = DB.programs.findIndex(x => x.id === editingProgramId);
        if (idx < 0) {
            showToast('Программа не найдена');
            return;
        }
        const removed = DB.programs[idx];
        DB.programs.splice(idx, 1);
        saveDB('programs');
        showScreen('screen-programs');
        showUndoToast('Программа удалена', () => {
            if (!DB.programs.some(x => x.id === removed.id)) DB.programs.splice(idx, 0, removed);
            saveDB('programs');
            renderPrograms();
            showToast('Восстановлено');
        });
    } catch (e) {
        console.error('[deleteProgram]', e);
        showToast('Не удалось удалить программу');
    }
}
async function deleteProgramById(id) {
    try {
        const pid = Number(id);
        if (!pid) return;
        const ok = await customConfirm(
            'Удалить программу?\n\nИстория выполнения по ней тоже пропадёт.',
            { title: 'Удалить программу', danger: true, okText: '🗑 Удалить', cancelText: 'Отмена' }
        );
        if (!ok) return;
        const idx = DB.programs.findIndex(x => x.id === pid);
        if (idx < 0) {
            showToast('Программа не найдена');
            return;
        }
        const removed = DB.programs[idx];
        DB.programs.splice(idx, 1);
        saveDB('programs');
        renderPrograms();
        showUndoToast('Программа удалена', () => {
            if (!DB.programs.some(x => x.id === removed.id)) DB.programs.splice(idx, 0, removed);
            saveDB('programs');
            renderPrograms();
            showToast('Восстановлено');
        });
    } catch (e) {
        console.error('[deleteProgramById]', e);
        showToast('Не удалось удалить программу');
    }
}
/* @ft-end b054 */
