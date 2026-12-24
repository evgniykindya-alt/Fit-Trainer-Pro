/* Fit Trainer Pro — Напоминания и локальные уведомления.
 * Classic script: declarations only. Shared state and startup remain in app.js.
 * Keep inline-handler compatibility until the next modularization stage. */

/* @ft-start b013 */
function isQuietHours() {
    if (!DB.settings.quietHours) return false;
    const now = new Date().getHours();
    const start = DB.settings.quietHoursStart ?? 22;
    const end = DB.settings.quietHoursEnd ?? 8;
    if (start === end) return false;
    if (start < end) return now >= start && now < end;
    return now >= start || now < end;
}
/* @ft-end b013 */

/* @ft-start b032 */
function cleanupDismissedNotifications() {
    if (!DB.settings.dismissedUntil) return;
    const now = Date.now();
    let changed = false;
    Object.keys(DB.settings.dismissedUntil).forEach(k => {
        const v = DB.settings.dismissedUntil[k];
        if (typeof v !== 'number' || v <= now - 2*86400000) { delete DB.settings.dismissedUntil[k]; changed = true; }
    });
    if (changed) saveDB('settings');
}
function getActiveNotifications() {
    const list = [];
    const now = Date.now();
    const todayKey = formatDateKey(new Date());
    const dayKey = getTodayKey();
    const dismissed = DB.settings.dismissedUntil || {};
    if (DB.settings.streakGuard && !isQuietHours()) {
        const dates = getTrainingDates();
        const streak = calculateStreak(dates);
        if (streak >= 3 && !dates.has(todayKey) && !isRestDate(new Date())) {
            if (+new Date() >= +ftReminderDate(new Date(),ftReminderPreferences().times.streak)) {
                const key = `streak-guard-${todayKey}`;
                const isDismissed = !!(dismissed[key] && dismissed[key] > now);
                list.push({ type: 'streak', key, title: `Сохраните серию тренировок! ${streak} ${pluralDays(streak)} подряд`, dismissed: isDismissed, icon: '🔥' });
            }
        }
    }
    if (DB.settings.weeklyDigest && !isQuietHours()) {
        const nowD = new Date();
        const prefs=ftReminderPreferences(),day=nowD.getDay(),distance=(day-prefs.digestDay+7)%7;
        const scheduledDay=addDays(nowD,-distance);
        const showDigest=(distance===0&&+nowD>=+ftReminderDate(scheduledDay,prefs.times.digest))||distance===1;
        if (showDigest) {
            const weekStart = ftDigestWeek(scheduledDay,prefs.digestDay);
            const weekStartKey = formatDateKey(weekStart);
            const key = `digest-${weekStartKey}`;
            const weekEnd = addDays(weekStart, 7);
            const weekRecords = DB.history.filter(r => {
                try { const d = new Date(r.startTime); return d >= weekStart && d < weekEnd; } catch(e) { return false; }
            });
            if (weekRecords.length > 0) {
                const isDismissed = !!(dismissed[key] && dismissed[key] > now);
                list.push({ type: 'digest', key, weekStartKey, title: `Итоги недели: ${weekRecords.length} ${pluralWorkouts(weekRecords.length)}`, dismissed: isDismissed, icon: '📈' });
            }
        }
    }
    const saved = loadSavedRunState();
    if (saved && saved.workoutId && saved.phase && saved.phase !== 'finish') {
        const w = DB.workouts.find(x => x.id === saved.workoutId);
        const hasTemp = !!(saved.isTemp || saved.workoutSnapshot);
        if (w || hasTemp) {
            const resumeKey = 'resume-' + String(saved.startTime || saved.workoutId);
            const isDismissed = !!(dismissed[resumeKey] && dismissed[resumeKey] > now);
            const title = saved.workoutName || (w && w.name) || (saved.workoutSnapshot && saved.workoutSnapshot.name) || 'Тренировка';
            list.push({ type: 'resume', key: resumeKey, title: title, dismissed: isDismissed, isTemp: hasTemp });
        }
    }
    if (DB.settings.notifyScheduledWorkouts) {
        for (const t of planSlots(new Date())) {
            if (!t.workout || getPlanStatus(t.wid,new Date(),t.occurrence).status !== 'pending') continue;
            if (saved && formatDateKey(new Date(saved.startTime))===todayKey && saved.workoutId === t.wid && !list.some(n=>n.type==='plan' && n.workout.id===t.wid) && !list.some(n=>n.type==='resume' && n.planMatched)) { const resume=list.find(n=>n.type==='resume'); if(resume){resume.planMatched=true;continue;} }
            const reminderClock=ftPlanReminderClock(t.reminder,ftReminderPreferences().times.plan);if(!reminderClock)continue;
            list.push({...t,reminderClock,type:'plan',dismissed:!!(dismissed[t.key] && dismissed[t.key]>now)});
        }
    }
    if (DB.settings.measureReminder && !isQuietHours() && measurementReminderDue(new Date(), DB.settings.measureReminderTime, DB.measurements)) {
        const key = 'measure-'+todayKey;
        list.push({type:'measure',key,title:'Сегодня ещё не было замера веса',icon:'📏',dismissed:!!(dismissed[key] && dismissed[key]>now)});
    }
    return list;
}
function measurementReminderDue(now,time,records) {
    const clock = /^([01]\d|2[0-3]):[0-5]\d$/.test(time||'') ? time : '12:00';
    return formatClock(now).slice(0,5) >= clock && !(records||[]).some(m=>m.date===formatDateKey(now)&&Number(m.weight)>0);
}
function getVisibleNotifications() { return getActiveNotifications().filter(n => !n.dismissed && !notifHidden(n)); }
function updateNotifGrabber() {
    ftSyncPushReminders();
    const grabber = document.getElementById('notif-grabber');
    if (!grabber) return;
    // Hide only while an overlay is open or on run/editor screens
    if (document.querySelector('.notif-side-overlay') || document.querySelector('.bottom-sheet-overlay') || document.querySelector('.multi-tab-warning')) {
        grabber.style.display = 'none';
        return;
    }
    const active = document.querySelector('.screen.active');
    const activeId = active ? active.id : '';
    if (typeof NO_NAV_SCREENS !== 'undefined' && NO_NAV_SCREENS.includes(activeId)) {
        grabber.style.display = 'none';
        return;
    }
    // Always show grabber on main screens (even if no notifications)
    grabber.style.display = 'flex';
    try { cleanupDismissedNotifications(); } catch(e) {}
    const activeNotifs = getActiveNotifications(); notifRemember(activeNotifs);
    const visible = activeNotifs.filter(n => !n.dismissed && !notifHidden(n));
    const badge = grabber.querySelector('.notif-grabber-badge');
    if (badge) {
        if (visible.length > 0) {
            badge.textContent = String(visible.length);
            badge.style.display = 'flex';
        } else {
            badge.style.display = 'none';
        }
    }
}
function initNotifGrabber() {
    if (notifGrabberBound) return;
    const grabberEl = document.getElementById('notif-grabber');
    if (!grabberEl) return;
    notifGrabberBound = true;
    let startX = 0, moved = false, active = false;
    grabberEl.addEventListener('pointerdown', (e) => { startX = e.clientX; moved = false; active = true; try { grabberEl.setPointerCapture(e.pointerId); } catch(err) {} });
    grabberEl.addEventListener('pointermove', (e) => {
        if (!active) return;
        const dx = startX - e.clientX;
        if (dx > 15) moved = true;
        if (dx > 60) { active = false; try { grabberEl.releasePointerCapture(e.pointerId); } catch(err) {} openNotifCenter(); }
    });
    const finish = (e) => { if (!active) return; active = false; try { grabberEl.releasePointerCapture(e.pointerId); } catch(err) {} if (!moved) openNotifCenter(); };
    grabberEl.addEventListener('pointerup', finish);
    grabberEl.addEventListener('pointercancel', () => { active = false; });
}
function notifArchive() {
    const map = new Map();
    for (const h of readStoredArray('ft_notif_history').slice().reverse()) {
        if (!h || !h.key || !Number.isFinite(Number(h.ts))) continue;
        const prev = map.get(h.key) || {};
        map.set(h.key, { ...prev, ...h, title: h.type === 'dismiss' && prev.title ? prev.title : h.title, ts: prev.ts || h.ts });
    }
    return [...map.values()].sort((a,b) => b.ts-a.ts);
}
function notifSave(entries) {
    return writeAuxLog('ft_notif_history', entries.slice(0,500));
}
function notifRemember(list) {
    const hist = notifArchive();
    let changed = false;
    for (const n of list) {
        if (hist.some(h => h.key === n.key) || DB.settings.notifClearedKeys?.[n.key]) continue;
        const h = { key:n.key, title:n.title || n.workout?.name || 'Тренировка', kind:n.type, ts:Date.now(), type:'show', weekStartKey:n.weekStartKey, program:n.program?.name };
        if (n.type === 'digest') {
            const records = getWeekRecords(n.weekStartKey);
            h.summary = { count:records.length, duration:records.reduce((v,r)=>v+(Number(r.totalDuration)||0),0), work:records.reduce((v,r)=>v+(Number(r.workTime)||0),0) };
        }
        hist.unshift(h); changed = true;
    }
    if (changed) notifSave(hist);
    return hist;
}
function logNotifHistory(entry) {
    if (DB.settings.notifClearedKeys?.[entry.key]) return;
    const hist = notifArchive();
    const h = hist.find(h=>h.key===entry.key);
    if (h) { h.type=entry.type; } else hist.unshift({...entry,ts:Date.now()});
    notifSave(hist);
}
function notifHidden(n) {
    return !!(DB.settings.notifHidden || {})[n.key];
}
function notifOpenEntry(key) {
    const h = notifArchive().find(h=>h.key===key);
    if (!h) { showToast('Уведомление недоступно'); return; }
    logNotifHistory({key,type:'read'});
    const kind = h.kind || (key.startsWith('digest-')?'digest':key.startsWith('streak-')?'streak':'other');
    if (kind === 'digest') {
        const week = h.weekStartKey || key.slice(7);
        if (/^\d{4}-\d{2}-\d{2}$/.test(week)) { showWeekActivityDetail(week, h.summary); return; }
    }
    const msg = kind === 'streak' ? `${h.title}\n\nНа момент напоминания серия тренировок была под угрозой. Это сохранённое уведомление.` : `${h.title || 'Тренировка'}${h.program ? '\nПрограмма: '+h.program : ''}\n\nУведомление от ${new Date(h.ts).toLocaleString('ru-RU')}`;
    customConfirm(msg,{title:kind==='streak'?'🔥 Сохранить серию тренировок':'Уведомление',okText:'Понятно',cancelText:'Закрыть',danger:false});
}
async function notifHide(key,btn) {
    if (btn.disabled) return;
    const n = getActiveNotifications().find(x=>x.key===key);
    if (n?.type==='resume') { await notifCancelResume(btn,key); return; }
    if (!n) return;
    if (n.type !== 'plan') { openNotifManagement(n,btn); return; }
    if (n?.type==='plan') {
        btn.disabled=true;
        const ok=await customConfirm('Вы хотите отменить плановую тренировку «'+n.workout.name+'»? Она не будет учитываться в статистике.',{title:'Отмена тренировки',okText:'Отменить тренировку',cancelText:'Оставить'});
        btn.disabled=false;
        if(!ok || !getActiveNotifications().some(x=>x.key===key)) return;
        (DB.settings.cancelledPlans ||= {})[key]=Date.now();
        saveDB('settings');
        renderHomeTodayBanner(); renderPrograms();
    }
    notifRemember(getActiveNotifications());
    DB.settings.notifHidden = DB.settings.notifHidden || {};
    DB.settings.notifHidden[key] = Date.now();
    if (n.type === 'plan') showUndoToast('Плановая тренировка отменена', () => { delete DB.settings.cancelledPlans[key]; delete DB.settings.notifHidden[key]; saveDB('settings'); renderHomeTodayBanner(); renderPrograms(); refreshNotifCenter(); });
    saveDB('settings'); logNotifHistory({key,type:n?.type==='plan'?'cancel':'dismiss'});
    btn.closest('.notif-side-overlay')?.remove(); updateNotifGrabber(); openNotifCenter();
}
/* @ft-end b032 */

/* @ft-start b033 */
function individualNotifDeadline(hours, now = Date.now()) {
    return INDIVIDUAL_NOTIF_DELAYS.includes(hours) ? now + hours * 3600000 : null;
}
function refreshNotifCenter() {
    const ov=document.querySelector('.notif-center-sheet')?.closest('.notif-side-overlay');
    if (!ov) { updateNotifGrabber(); return; }
    const scroll=ov.querySelector('.notif-center-list')?.scrollTop || 0;
    ov.remove(); updateNotifGrabber(); openNotifCenter();
    const list=document.querySelector('.notif-center-list'); if(list) list.scrollTop=scroll;
}
function applyIndividualNotif(key, action, hours) {
    const n=getActiveNotifications().find(x=>x.key===key && !notifHidden(x));
    if (!n || ['plan','resume'].includes(n.type)) return false;
    const until=individualNotifDeadline(hours);
    if (!['hide','snooze','restore'].includes(action) || (action==='snooze' && until===null)) return false;
    notifRemember([n]);
    const dismissed=DB.settings.dismissedUntil ||= {};
    if(action==='hide') { (DB.settings.notifHidden ||= {})[key]=Date.now(); delete dismissed[key]; logNotifHistory({key,type:'dismiss'}); }
    else if(action==='restore') { delete dismissed[key]; logNotifHistory({key,type:'read'}); }
    else { dismissed[key]=until; const hist=notifArchive(); const h=hist.find(x=>x.key===key); if(h){h.type='show';delete h.autoAt;notifSave(hist);} }
    saveDB('settings'); return true;
}
function openNotifManagement(n,btn) {
    if(document.querySelector('.notif-management-overlay')) return;
    const ov=document.createElement('div'); ov.className='notif-side-overlay notif-management-overlay';
    const title=escapeHtml(n.title || 'Уведомление');
    ov.innerHTML=`<div class="notif-management-dialog" role="dialog" aria-modal="true" aria-labelledby="notif-management-title"><h2 class="sheet-title" id="notif-management-title">Управление уведомлением</h2><div class="notif-management-caption">${title}</div><button class="btn ghost" data-action="hide">Скрыть уведомление</button><div class="notif-management-caption">Переместить в историю</div><div class="notif-management-heading">Напомнить позже</div><div class="notif-management-options">${INDIVIDUAL_NOTIF_DELAYS.map((h,i)=>`<label><input type="radio" name="individual-notif-delay" value="${h}" ${h===2?'checked':''}>${['Через 30 минут','Через 1 час','Через 2 часа','Через 4 часа','Через 24 часа'][i]}</label>`).join('')}</div><button class="btn accent" data-action="snooze">Отложить уведомление</button><button class="btn ghost" data-action="cancel">Отмена</button></div>`;
    const close=()=>{ov.remove();btn.focus();}; ov._ftOnDismiss=close;
    ov.addEventListener('click',e=>{if(e.target===ov){close();return;} const action=e.target.closest('[data-action]')?.dataset.action;if(!action)return;if(action==='cancel'){close();return;}const hours=Number(ov.querySelector('input:checked')?.value);const ok=applyIndividualNotif(n.key,action,hours);close();refreshNotifCenter();if(ok)showToast(action==='hide'?'Уведомление скрыто':hours===0.5?'Уведомление отложено на 30 минут':`Уведомление отложено на ${hours} ч`);});
    ov.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close();}});
    document.body.appendChild(ov); ov.querySelector('[data-action="cancel"]').focus();
}
function restoreIndividualNotif(btn) {
    if(applyIndividualNotif(btn.dataset.key,'restore')) {refreshNotifCenter();showToast('Уведомление включено');}
}
function restoreSnoozedNotifications(btn) {
    getActiveNotifications().filter(n=>n.dismissed).forEach(n=>delete DB.settings.dismissedUntil[n.key]);
    saveDB('settings'); btn.closest('.notif-side-overlay').remove(); updateNotifGrabber(); openNotifCenter();
}
function notifDetails(n) {
    if(n.type==='digest') return `<div class="notif-details"><button class="btn accent small" onclick="showWeekActivityDetail('${escapeHtml(n.weekStartKey)}')">Посмотреть отчёт</button></div>`;
    if(n.type==='streak') return `<div class="notif-details">Сегодня ещё нет завершённой тренировки. Запланированный день отдыха сохраняет серию.</div>`;
    if(n.type==='measure') return `<div class="notif-details"><button class="btn accent small" onclick="this.closest('.notif-side-overlay').remove(); showScreen('screen-measurements'); measurementsActiveMetric='weight'; openMeasurementForm()">Добавить замер</button></div>`;
    const saved=n.type==='resume'?loadSavedRunState():null;
    const w=saved?.workoutSnapshot || n.workout || DB.workouts.find(x=>x.id===saved?.workoutId);
    const exercises=w?.exercises || [];
    const current=exercises[saved?.index || 0];
    return `<div class="notif-details"><div>${exercises.length} элементов тренировки</div>${saved?`<div>Начата: ${escapeHtml(new Date(saved.startTime).toLocaleString('ru-RU'))}</div><div>Текущий этап: ${escapeHtml(current?.name || 'Подготовка')} · ${Math.min((saved.index||0)+1,exercises.length)} / ${exercises.length}</div>`:`<div>${escapeHtml(exercises.slice(0,5).map(e=>e.name||e.type).join(' · '))}${exercises.length>5?' …':''}</div>`}<button class="btn accent small" onclick="${saved?'notifOpenResume(this)':`notifStartPlan(${n.workout.id},this,${!!n.isDeload})`}">${saved?'Продолжить тренировку':'Начать тренировку'}</button><button class="btn danger small notif-cancel-action" data-key="${escapeHtml(n.key)}" onclick="notifHide(this.dataset.key,this)">Отмена тренировки</button></div>`;
}
// Use first-seen notification history, not the fixed order of reminder categories.
function orderedCenterNotifications(all) {
    const hist=notifRemember(all);
    const order=new Map(hist.map((h,i)=>[h.key,i]));
    return all.filter(n=>!notifHidden(n)).sort((a,b)=>
        (order.get(a.key)??Infinity)-(order.get(b.key)??Infinity));
}
function openNotifCenter() {
    if (hasOpenOverlay()) return;
    cleanupDismissedNotifications();
    const visible = orderedCenterNotifications(getActiveNotifications());
    let html = visible.map(n=>{
        const title = escapeHtml(n.title || n.workout?.name || 'Тренировка');
        const key = escapeHtml(n.key);
        const sub = n.dismissed?'Отложено до '+new Date(DB.settings.dismissedUntil[n.key]).toLocaleTimeString('ru-RU',{hour:'2-digit',minute:'2-digit'}):n.type==='measure'?'':n.type==='streak'?'Вечернее напоминание':n.type==='digest'?'Посмотреть отчёт':n.type==='resume'?'Незавершённая тренировка':escapeHtml((n.program?.name || 'План на сегодня')+(n.reminderClock?' · '+n.reminderClock:''));
        const expandable=['plan','resume','measure','digest','streak'].includes(n.type);
        const training=['plan','resume'].includes(n.type);
        const body=`<span class="notif-status">${n.type==='resume'?(normalizeAppearanceStyle(DB.settings.appearanceStyle)==='original'?'💪':'<svg class="notif-resume-art" viewBox="0 0 40 40" aria-hidden="true"><g class="notif-resume-lift" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M5 20H35 M9 13V27 M14 9V31 M26 9V31 M31 13V27"/></g></svg>'):n.type==='plan'&&normalizeAppearanceStyle(DB.settings.appearanceStyle)!=='original'?'<svg class="notif-plan-art" viewBox="0 0 40 40" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="7" width="28" height="27" rx="5"/><path d="M11 4V11 M25 4V11 M4 15H32 M10 21H14 M10 27H14"/><circle cx="28" cy="28" r="9" class="notif-plan-clock"/><path d="M28 28V22" class="notif-plan-hand"/><path d="M28 28H32"/></svg>':(n.icon || '📅')}</span><span class="notif-body"><span class="notif-name">${title}</span>${sub?`<span class="notif-sub">${sub}</span>`:''}</span>`;
        const entry=expandable?`<button class="notif-entry" aria-expanded="false" onclick="const d=this.closest('.notif-card').querySelector('.notif-details'); d.hidden=!d.hidden; this.closest('.notif-card').classList.toggle('notif-open',!d.hidden); this.setAttribute('aria-expanded',String(!d.hidden)); const b=this.nextElementSibling; if(b?.classList.contains('notif-expand')){b.classList.toggle('is-expanded',!d.hidden);b.setAttribute('aria-expanded',String(!d.hidden))}">${body}</button>`:n.type==='digest'?`<button class="notif-entry" data-key="${key}" onclick="showWeekActivityDetail('${n.weekStartKey}')">${body}<span>›</span></button>`:`<div class="notif-entry" style="cursor:default">${body}</div>`;
        return `<div class="notif-card ${training?'notif-training':''} ${n.type==='resume'?'notif-unfinished':''} ${n.dismissed?'notif-snoozed':''}"><div class="notif-item">${entry}${expandable?`<button class="icon-toggle-btn notif-control notif-expand" aria-expanded="false" aria-label="Подробности" onclick="this.previousElementSibling.click()"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg></button>`:''}${training?`<button class="icon-toggle-btn notif-control notif-play" aria-label="${n.type==='resume'?'Продолжить тренировку':'Начать тренировку'}" onclick="${n.type==='resume'?'notifOpenResume(this)':`notifStartPlan(${n.workout.id},this,${!!n.isDeload})`}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5l12 7-12 7z" fill="currentColor" stroke="none"/></svg></button>`:''}<button class="icon-toggle-btn notif-control ${training?'notif-cancel':''}" data-key="${key}" onclick="notifHide(this.dataset.key,this)" aria-label="${['plan','resume'].includes(n.type)?'Отменить тренировку':'Управление уведомлением'}"><svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>${expandable?notifDetails(n).replace('class="notif-details"','class="notif-details" hidden'):''}${n.dismissed&&!['plan','resume'].includes(n.type)?`<button class="btn ghost small notif-restore-one" data-key="${key}" onclick="restoreIndividualNotif(this)">Включить уведомление</button>`:''}</div>`;
    }).join('');
    if (!html) html='<div style="text-align:center;color:var(--muted);padding:32px 16px;">Нет новых уведомлений. Старые доступны в истории.</div>';
    const hours=DB.settings.snoozeDuration||2;
    const restore=visible.some(n=>n.dismissed);
    const actionBtns=`<button class="notif-toolbar-btn" ${visible.length?'':'disabled'} onclick="${restore?'restoreSnoozedNotifications':'snoozeAllNotifications'}(this)"><svg viewBox="0 0 24 24" aria-hidden="true">${restore?'<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>':'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'}</svg><span>${restore?'Включить':`Позже (${hours} ч)`}</span></button>`;
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay';
    ov.dataset.notifSignature=visible.map(n=>n.key+':'+n.dismissed+':'+(n.reminderClock||'')).join('|');
    ov.innerHTML = `<div class="notif-side-sheet notif-center-sheet">
        <div class="notif-side-grabber" id="active-notif-grabber"><div class="notif-side-grabber-bar"></div></div>
        <div style="display: flex; justify-content: space-between; align-items: center; padding-bottom: 8px; flex-shrink: 0;">
            <div style="width: 36px;"></div>
            <h2 style="margin:0; font-size:1.2rem; font-weight:700; text-align:center; flex:1;">Уведомления</h2>
            <button class="icon-btn" style="background:var(--card-2); border:none; color:var(--text); width:36px; height:36px; border-radius:10px; font-size:1.2rem; cursor:pointer;" onclick="this.closest('.notif-side-overlay').remove(); updateNotifGrabber();">✕</button>
        </div>
        <div class="sheet-scroll-area notif-center-list" style="flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:8px; padding-right: 4px;">${html}</div>
        <div class="sheet-fixed-bottom notif-toolbar">
            ${actionBtns}
            <button class="notif-toolbar-btn" onclick="showNotifHistory()"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8m0-5v5h5M12 7v5l4 2"/></svg><span>История</span></button>
            <button class="notif-toolbar-btn" onclick="openNotifSettings(this)"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3h4l.6 2.5 2 .9 2.3-1.3 2 3.5-1.8 1.8v2.4l1.8 1.8-2 3.5-2.3-1.3-2 .9L14 21h-4l-.6-2.5-2-.9-2.3 1.3-2-3.5 1.8-1.8v-2.4L3.1 8.6l2-3.5 2.3 1.3 2-.9z"/><circle cx="12" cy="12" r="3"/></svg><span>Настройки</span></button>
        </div>
    </div>`;
    document.body.appendChild(ov);
    const grabber = document.getElementById('notif-grabber');
    if (grabber) grabber.style.display = 'none';
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) { ov.remove(); updateNotifGrabber(); } });
}
function notifStartPlan(workoutId, btn, isDeload) {
    const ov = btn.closest('.notif-side-overlay');
    if (ov) { ov.remove(); updateNotifGrabber(); }
    const w = DB.workouts.find(x => x.id === workoutId);
    if (!w) { showToast('⚠️ Тренировка удалена'); return; }
    startWorkout(workoutId, !!isDeload);
}
function notifOpenResume(btn) {
    if (pendingRunDiscard) return;
    const ov = btn.closest('.notif-side-overlay');
    if (ov) { ov.remove(); updateNotifGrabber(); }
    const saved = loadSavedRunState();
    if (!saved) return;
    if (!['ready','work','rest','countdown','warmup'].includes(saved.phase)) { showToast('Некорректное состояние'); clearSavedRunState(); return; }
    const w = DB.workouts.find(x => x.id === saved.workoutId);
    const hasTemp = !!(saved.isTemp || saved.workoutSnapshot);
    if (!w && !hasTemp) { showToast('Тренировка удалена'); clearSavedRunState(); return; }
    restoreRunState(saved);
}
async function notifCancelResume(btn,key) {
    if (btn.disabled || pendingRunDiscard) return;
    const saved = loadSavedRunState();
    if (!saved) return;
    const identity = 'resume-' + String(saved.startTime || saved.workoutId);
    if (key && key !== identity) return;
    btn.disabled = true;
    let ok;
    try { ok = await customConfirm('Отменить тренировку?\n\nДанные НЕ сохранятся в историю.', {title:'Отменить тренировку',okText:'✕ Отменить',cancelText:'Продолжить',danger:true}); }
    finally { btn.disabled = false; }
    if (!ok) return;
    const current = loadSavedRunState();
    if (!current || 'resume-' + String(current.startTime || current.workoutId) !== identity) return;
    if (!await confirmRunDiscardWindow(current)) return;
    notifRemember(getActiveNotifications());
    logNotifHistory({key:identity,type:'cancel'});
    if (DB.settings.dismissedUntil) delete DB.settings.dismissedUntil[identity];
    if (DB.settings.notifHidden) delete DB.settings.notifHidden[identity];
    saveDB('settings');
    if (runState?.countdownInterval) clearInterval(runState.countdownInterval);
    forceClearRunState();
    btn.closest('.notif-side-overlay')?.remove();
    if (document.querySelector('.screen.active')?.id === 'screen-run') showScreen('screen-home');
    updateNotifGrabber(); openNotifCenter();
    showToast('❌ Тренировка отменена');
}

function snoozeAllNotifications(btn) {
    const list = getVisibleNotifications();
    DB.settings.dismissedUntil = DB.settings.dismissedUntil || {};
    const hours = DB.settings.snoozeDuration || 2;
    const until = Date.now() + hours * 60 * 60 * 1000;
    list.forEach(n => { DB.settings.dismissedUntil[n.key] = until; });
    const hist=notifArchive(); hist.forEach(h=>{if(list.some(n=>n.key===h.key)){delete h.autoAt; h.type='show';}}); notifSave(hist);
    DB.settings.lastNotifAutoShow = '';
    saveDB('settings');
    const ov = btn.closest('.notif-side-overlay');
    if (ov) { ov.remove(); updateNotifGrabber(); openNotifCenter(); }
    showToast(hours === 24 ? 'Напомним завтра' : `Напомним через ${hours} ${hours === 1 ? 'час' : 'ч'}`);
}
function openNotifSettings(btn) {
    const ov = btn.closest('.notif-side-overlay');
    if (ov) { ov.remove(); updateNotifGrabber(); }
    showScreen('screen-settings');
    setTimeout(() => {
        const notifyGroup = document.querySelector('#screen-settings details[data-group="notify"]');
        if (notifyGroup) { notifyGroup.open = true; notifyGroup.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    }, 100);
}
function showNotifHistory() {
    if(document.getElementById("notif-history-overlay")) return;
    const planCache=new Map();
    const completed=h=>{
        const dateKey=h.kind==='plan'&&String(h.key).match(/^plan-(\d{4}-\d{2}-\d{2})-/)?.[1];
        if(!dateKey)return false;
        if(!planCache.has(dateKey)){
            const date=parseDateKey(dateKey);
            planCache.set(dateKey,new Set(planSlots(date).filter(t=>getPlanStatus(t.wid,date,t.occurrence).status==='done').map(t=>t.key)));
        }
        return planCache.get(dateKey).has(h.key);
    };
    const hist = notifArchive().map(h=>({...h,completed:completed(h)})).filter(h=>DB.settings.notifyShowCompleted!==false||!h.completed);
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay';
    ov.id='notif-history-overlay';
    let listHtml = '';
    if (hist.length === 0) {
        listHtml = '<div style="text-align:center; color:var(--muted); padding:32px 16px;">История пуста</div>';
    } else {
        listHtml = hist.map(h => {
            const d = new Date(h.ts);
            const dateStr = d.toLocaleString('ru-RU', { day:'numeric', month:'short', hour:'2-digit', minute:'2-digit' });
            const icon = h.key && h.key.startsWith('streak') ? '🔥' : (h.key && h.key.startsWith('digest') ? '📈' : '🔔');
            const action = h.completed ? 'Выполнено' : h.type === 'cancel' ? 'Отменено' : h.type === 'dismiss' ? 'Скрыто' : h.type === 'read' ? 'Прочитано' : 'Получено';
            return `<${h.kind==='digest'?'button':'div'} class="notif-item notif-entry" ${h.kind==='digest'?`data-key="${escapeHtml(h.key)}" onclick="notifOpenEntry(this.dataset.key)"`:'style="cursor:default"'}><span class="notif-status">${icon}</span><span class="notif-body"><span class="notif-name">${escapeHtml(h.title || 'Уведомление')}</span><span class="notif-sub">${action} · ${dateStr}</span></span>${h.kind==='digest'?'<span>›</span>':''}</${h.kind==='digest'?'button':'div'}>`;
        }).join('');
    }
    ov.innerHTML = `<div class="notif-side-sheet" style="max-height:80vh;"><div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div><h2 class="sheet-title">📋 История уведомлений</h2><div style="color:var(--muted); font-size:0.8rem; text-align:center; margin-bottom:8px;">До 500 уведомлений</div><div class="sheet-scroll-area" style="flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:4px;">${listHtml}</div><button class="btn danger" onclick="clearNotifHistory(this)" ${notifArchive().length?'':'disabled'}>🗑 Очистить историю</button><button class="btn sheet-btn-cancel" onclick="closeTopSheet()">Закрыть</button></div>`;
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
}
async function clearNotifHistory(btn) {
    if(btn.disabled) return; btn.disabled=true;
    const ok=await customConfirm('Удалить всю историю уведомлений?',{title:'Очистить историю',okText:'Очистить',danger:true});
    if(!ok){btn.disabled=false;return;}
    const oldHistory = notifArchive().slice();
    const oldKeys = {...DB.settings.notifClearedKeys};
    const keys=DB.settings.notifClearedKeys ||= {};
    [...notifArchive(),...getActiveNotifications()].forEach(n=>keys[n.key]=Date.now());
    saveDB('settings');
    if (!await writeAuxLog('ft_notif_history', [])) {btn.disabled=false;showToast('Не удалось очистить историю');return;}
    document.getElementById('notif-history-overlay')?.remove();
    showNotifHistory(); showUndoToast('История уведомлений очищена', async () => { DB.settings.notifClearedKeys = oldKeys; saveDB('settings'); const current = notifArchive(); await writeAuxLog('ft_notif_history', [...oldHistory.filter(x=>!current.some(y=>y.key===x.key)), ...current]); document.getElementById('notif-history-overlay')?.remove(); showNotifHistory(); });
}
/* @ft-end b033 */

/* @ft-start b082 */
function checkAutoBackupReminder() {
    if (!DB.settings.autoBackupReminder) return;
    if (!DB.history.length) return;
    if (loadSavedRunState()) return;
    if (runState) return;
    if (isQuietHours()) return;
    const lastAt = DB.settings.lastBackupAt || 0;
    const lastCount = DB.settings.lastBackupRecordCount || 0;
    const sinceCount = DB.history.length - lastCount;
    const sinceDays = lastAt > 0 ? (Date.now() - lastAt) / (1000 * 60 * 60 * 24) : 0;
    let reason = '', due = false;
    if (lastAt === 0) { if (DB.history.length >= 5) { due = true; reason = `${DB.history.length} тренировок, ни одного бэкапа`; } }
    else { if (sinceCount >= 20) { due = true; reason = `${sinceCount} новых тренировок`; } else if (sinceDays >= 7) { due = true; reason = `${Math.floor(sinceDays)} дней`; } }
    if (!due||Date.now()<+ftReminderDate(new Date(),ftReminderPreferences().times.backup)||ftBackupShownDay===formatDateKey(new Date())||hasOpenOverlay()) return;
    ftBackupShownDay=formatDateKey(new Date());
    setTimeout(() => {if(!runState&&!loadSavedRunState()&&!isQuietHours())showBackupReminder(reason);}, 2500);
}
function showBackupReminder(reason) {
    if (!DB.settings.autoBackupReminder) return;
    if (document.getElementById('backup-reminder-overlay')) return;
    if (hasOpenOverlay()) return;
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay';
    ov.id = 'backup-reminder-overlay';
    ov.innerHTML = `<div class="notif-side-sheet"><div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div><div class="sheet-icon">💾</div><h2 class="sheet-title">Пора сделать бэкап</h2><div class="sheet-info"><div class="sheet-info-name">Прошло: ${escapeHtml(reason)}</div><div class="sheet-info-details">Сохраните данные, чтобы не потерять прогресс.</div></div><button class="btn accent" onclick="doBackupAndClose(this)">💾 Сделать бэкап</button><button class="btn ghost" onclick="snoozeBackup(this)">Позже</button><button class="btn notif-dismiss" style="background:transparent;color:var(--muted);font-size:0.85rem;" onclick="disableBackupReminder(this)">Отключить напоминания</button></div>`;
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
}
function doBackupAndClose(btn) { try { exportData(); } catch(e) { console.error(e); } const ov = btn.closest('.notif-side-overlay'); if (ov) ov.remove(); updateNotifGrabber(); }
function snoozeBackup(btn) {
    DB.settings.lastBackupAt = Date.now() - (4 * 24 * 60 * 60 * 1000);
    DB.settings.lastBackupRecordCount = DB.history.length - 5;
    saveDB('settings');
    try { updateBackupInfo(); } catch(e) {}
    const ov = btn.closest('.notif-side-overlay');
    if (ov) ov.remove(); updateNotifGrabber();
    showToast('Напомним позже');
}
function disableBackupReminder(btn) {
    DB.settings.autoBackupReminder = false;
    saveDB('settings');
    const ov = btn.closest('.notif-side-overlay');
    if (ov) ov.remove(); updateNotifGrabber();
    try { renderSettings(); } catch(e) {}
    showToast('Напоминания отключены');
}
/* @ft-end b082 */

/* @ft-start b083 */
function checkScheduledNotifications() {
    ftSyncPushReminders();
    if (runState) return;
    if (hasOpenOverlay()) {
        const center=document.querySelector('.notif-center-sheet')?.closest('.notif-side-overlay');
        if(center && document.querySelectorAll('.notif-side-overlay').length===1 && !document.querySelector('.bottom-sheet-overlay')) {
            const current=orderedCenterNotifications(getActiveNotifications());
            const signature=current.map(n=>n.key+':'+n.dismissed+':'+(n.reminderClock||'')).join('|');
            if(center.dataset.notifSignature!==signature) refreshNotifCenter();
        }
        return;
    }
    if (isQuietHours()) return;
    if (typeof NO_NAV_SCREENS !== 'undefined' && NO_NAV_SCREENS.includes(document.querySelector('.screen.active')?.id)) return;
    cleanupDismissedNotifications();
    updateNotifGrabber();
    const visible = getVisibleNotifications();
    const hist = notifRemember(visible);
    const fresh = visible.filter(n=>{
        const h=hist.find(h=>h.key===n.key);
        return h && h.type==='show' && !h.autoAt && (n.type!=='plan'||Date.now()>=+ftReminderDate(new Date(),n.reminderClock||ftReminderPreferences().times.plan));
    });
    if (!fresh.length) return;
    fresh.forEach(n=>{ const h=hist.find(h=>h.key===n.key); h.autoAt=Date.now(); });
    notifSave(hist); openNotifCenter();
}
/* @ft-end b083 */

/* @ft-start b091 */
function ftWatchSyncCurrent(force=false) {
    try { if (typeof FTWatch !== 'undefined' && isPrimaryTab) FTWatch.sync(runState, nowMs(), !!runNavigationUndo, getEffectiveSetting('minuteBeepInterval')||60, !!getEffectiveSetting('continuousBeep'), force===true); } catch(e) { console.warn('[Push] sync',e?.message||e); }
}
/* @ft-end b091 */

/* @ft-start b092 */
function ftSyncPushReminders() {
    clearTimeout(ftReminderDebounce);
    ftReminderDebounce=setTimeout(ftBuildPushReminders,200);
}
function ftReminderDate(d,clock) {
    const a=new Date(d),m=String(clock).match(/^([01]\d|2[0-3]):([0-5]\d)$/);
    a.setHours(m?+m[1]:18,m?+m[2]:0,0,0);return a;
}
function ftPlanReminderValue(value) {
    return value==='off'||(typeof value==='string'&&/^([01]\d|2[0-3]):[0-5]\d$/.test(value))?value:null;
}
function ftPlanReminderList(week,day) {
    const source=week.planReminders?.[day];
    return (week.days?.[day]||[]).map((_,i)=>ftPlanReminderValue(Array.isArray(source)?source[i]:null));
}
function ftPlanReminderMutable(week,day) {
    const values=ftPlanReminderList(week,day);
    if(!week.planReminders||typeof week.planReminders!=='object'||Array.isArray(week.planReminders))week.planReminders={};
    week.planReminders[day]=values;return values;
}
function ftMovePlanSlot(week,day,from,to) {
    const ids=week.days[day];if(!ids||from<0||to<0||from>=ids.length||to>=ids.length)return;
    const times=ftPlanReminderMutable(week,day);
    times.splice(to,0,times.splice(from,1)[0]);ids.splice(to,0,ids.splice(from,1)[0]);
}
function ftPlanReminderClock(value,common) {
    const v=ftPlanReminderValue(value);return v==='off'?null:v||common;
}
function ftGroupPlanJobs(jobs,dateKey) {
    const buckets=new Map();
    for(const job of jobs){if(!buckets.has(job.due))buckets.set(job.due,[]);buckets.get(job.due).push(job);}
    return Array.from(buckets,([due,group])=>{
        const count=group.length;
        let body=String(group[0].body);
        if(count>1){
            body=count+' '+pluralWorkouts(count)+':\n';
            for(let i=0;i<count;i++){
                const name=String(group[i].body).replace(/[\r\n]+/g,' ').trim();
                const rest=count-i-1,tail=rest?'\n… ещё '+rest:'';
                const line=(i?'\n':'')+name;
                if(body.length+line.length+tail.length>200){body+=(i?'\n':'')+'… ещё '+(count-i);break;}
                body+=line;
            }
        }
        return {type:'plan',id:'plan-group-'+dateKey+'-'+due,due,body};
    });
}
function ftDigestWeek(day,weekday) { return startOfWeekMonday(weekday===0?day:addDays(day,-7)); }
function ftReminderPreferences(){
    const s=DB.settings,t=s.reminderTimes||{};
    const valid=(v,d)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(v||'')?v:d;
    return {times:{plan:valid(t.plan,'18:00'),measure:valid(s.measureReminderTime,'12:00'),streak:valid(t.streak,String(s.streakGuardHour??18).padStart(2,'0')+':00'),digest:valid(t.digest,'20:00'),resume:valid(t.resume,'18:00'),backup:valid(t.backup,'18:00')},digestDay:Number.isInteger(s.reminderDigestDay)&&s.reminderDigestDay>=0&&s.reminderDigestDay<=6?s.reminderDigestDay:0,masters:{plan:!!s.notifyScheduledWorkouts,measure:!!s.measureReminder,streak:!!s.streakGuard,digest:!!s.weeklyDigest,backup:!!s.autoBackupReminder,resume:true}};
}
function ftSetReminderPreference(k,v){
    const s=DB.settings;
    if(k==='digestDay'){const n=Number(v);if(Number.isInteger(n)&&n>=0&&n<=6)s.reminderDigestDay=n;}
    else if(/^([01]\d|2[0-3]):[0-5]\d$/.test(v||'')){
        if(k==='measure')s.measureReminderTime=v;
        else if(['plan','streak','digest','resume','backup'].includes(k)){(s.reminderTimes||={})[k]=v;if(k==='streak')s.streakGuardHour=Number(v.slice(0,2));}
    }
    saveDB('settings');ftSyncPushReminders();
    for(const [id,key] of [['set-measure-time','measure'],['set-streak-guard-hour','streak'],['set-plan-time','plan'],['set-digest-time','digest'],['set-digest-day','digestDay'],['set-backup-time','backup']]){const e=document.getElementById(id);if(e&&key===k)e.value=String(v);}
}
function ftBuildPushReminders() {
    try {
        if(typeof FTWatch==='undefined'||!isPrimaryTab||importStaging)return;
        const push=FTWatch.preferences(); if(!push)return;
        const prefs=ftReminderPreferences(),now=new Date(),ms=+now, settings=DB.settings, items=[];
        const enabled=k=>push.types[k]!==false&&prefs.masters[k]!==false;
        const quiet=h=>{const a=settings.quietHoursStart??22,b=settings.quietHoursEnd??8;return settings.quietHours&&a!==b&&(a<b?h>=a&&h<b:h>=a||h<b);};
        const dateAt=(d,clock)=>ftReminderDate(d,clock);
        const add=(type,id,d,body,expires=Infinity,target=items)=>{
            if(!enabled(type)||settings.notifHidden?.[id])return;
            const snooze=Number(settings.dismissedUntil?.[id])||0;
            let due=Math.max(+d,snooze),when=new Date(due);
            if(quiet(when.getHours())){const end=settings.quietHoursEnd??8;if(when.getHours()>=end)when.setDate(when.getDate()+1);when.setHours(end,0,0,0);due=+when;}
            if(due>=ms-10000&&due<expires&&!quiet(when.getHours()))target.push({type,id:snooze>+d?id+':snooze:'+snooze:id,due,body});
        };
        const today=formatDateKey(now), dates=getTrainingDates(), saved=loadSavedRunState();
        for(let i=0;i<7;i++){
            const day=addDays(now,i),key=formatDateKey(day),endDay=+dateAt(addDays(day,1),'00:00');
            if(enabled('plan')){
                const slots=planSlots(day).filter(t=>t.workout&&!t.cancelled&&['pending','future'].includes(getPlanStatus(t.wid,day,t.occurrence).status));
                let matched=false;const planJobs=[];
                for(const t of slots){
                    if(!matched&&i===0&&saved?.workoutId===t.wid&&formatDateKey(new Date(saved.startTime))===today){matched=true;continue;}
                    const clock=ftPlanReminderClock(t.reminder,prefs.times.plan);
                    if(clock)add('plan',t.key,dateAt(day,clock),t.workout.name,endDay,planJobs);
                }
                items.push(...(settings.planReminderGroup===false?planJobs:ftGroupPlanJobs(planJobs,key)));
            }
            if(enabled('measure')&&!DB.measurements.some(m=>m.date===key&&Number(m.weight)>0))
                add('measure','measure-'+key,dateAt(day,prefs.times.measure),'Сегодня ещё не было замера веса',endDay);
            if(enabled('digest')&&day.getDay()===prefs.digestDay){
                const week=ftDigestWeek(day,prefs.digestDay),end=addDays(week,7);
                const records=DB.history.filter(r=>new Date(r.startTime)>=week&&new Date(r.startTime)<end);
                if(records.length)add('digest','digest-'+formatDateKey(week),dateAt(day,prefs.times.digest),records.length+' '+pluralWorkouts(records.length)+' · '+formatTime(records.reduce((n,r)=>n+(Number(r.totalDuration)||0),0)),+dateAt(addDays(day,2),'00:00'));
            }
        }
        // Keep snoozed digest eligible on its following day, as in the local notification centre.
        const prev=addDays(now,-1);
        if(enabled('digest')&&prev.getDay()===prefs.digestDay){
            const week=ftDigestWeek(prev,prefs.digestDay),end=addDays(week,7),records=DB.history.filter(r=>new Date(r.startTime)>=week&&new Date(r.startTime)<end);
            if(records.length)add('digest','digest-'+formatDateKey(week),dateAt(prev,prefs.times.digest),records.length+' '+pluralWorkouts(records.length),+dateAt(addDays(now,1),'00:00'));
        }
        if(enabled('streak')&&!dates.has(today)&&!isRestDate(now)){
            const streak=calculateStreak(dates);
            if(streak>=3)add('streak','streak-guard-'+today,dateAt(now,prefs.times.streak),streak+' '+pluralDays(streak)+' подряд',+dateAt(addDays(now,1),'00:00'));
        }
        if(saved?.phase&&saved.phase!=='finish'&&!runState&&(saved.isTemp||saved.workoutSnapshot||DB.workouts.some(w=>w.id===saved.workoutId)))add('resume','resume-'+String(saved.startTime||saved.workoutId),dateAt(now,prefs.times.resume),saved.workoutName||'Продолжите тренировку',+dateAt(addDays(now,1),'00:00'));
        const last=settings.lastBackupAt||0,count=DB.history.length-(settings.lastBackupRecordCount||0);
        if(enabled('backup')&&DB.history.length&&!saved&&!runState){
            const due=last?count>=20||ms-last>=7*86400000:DB.history.length>=5;
            if(due)add('backup','backup-'+today,dateAt(now,prefs.times.backup),'Сохраните данные, чтобы не потерять прогресс',+dateAt(addDays(now,1),'00:00'));
        }
        FTWatch.reminders(items.sort((a,b)=>a.due-b.due).slice(0,32));
    } catch(e) { console.warn('Push reminders:',e.message); }
}
/* @ft-end b092 */
