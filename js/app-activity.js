/* Fit Trainer Pro — Активность, графики и аналитика.
 * Classic script: declarations only. Shared state and startup remain in app.js.
 * Keep inline-handler compatibility until the next modularization stage. */

/* @ft-start b008 */
function invalidateActivityCache() { activityCache.key = null; activityCache.value = null; }
function getActivityCacheKey() {
    const h = Array.isArray(DB.history) ? DB.history : [];
    const lastId = h.length ? (h[h.length - 1].id || 0) : 0;
    return `${h.length}|${lastId}|${DB.settings.weekMetric}|${DB.settings.weekRange}`;
}
/* @ft-end b008 */

/* @ft-start b023 */
function getActivityOrder() {
    if (!DB.settings.accordions) DB.settings.accordions = {};
    if (!Array.isArray(DB.settings.accordions.activityOrder)) DB.settings.accordions.activityOrder = [...ACTIVITY_CARDS_DEFAULT];
    return DB.settings.accordions.activityOrder;
}
function getActivityCollapsed() {
    if (!DB.settings.accordions) DB.settings.accordions = {};
    if (!DB.settings.accordions.activityCollapsed || typeof DB.settings.accordions.activityCollapsed !== 'object') DB.settings.accordions.activityCollapsed = {};
    return DB.settings.accordions.activityCollapsed;
}
function ensureActivityOrderSanity() {
    const order = getActivityOrder().filter(k => ACTIVITY_CARDS_DEFAULT.includes(k));
    const missing = ACTIVITY_CARDS_DEFAULT.filter(k => !order.includes(k));
    if (missing.length) {
        DB.settings.accordions.activityOrder = [...order, ...missing];
        saveDB('settings');
    }
}
function toggleActivityCard(key) {
    const c = getActivityCollapsed();
    c[key] = !c[key];
    saveDB('settings');
    const el = document.querySelector(`.activity-card[data-card-key="${key}"]`);
    if (!el) { renderActivity(); return; }
    const collapsed = !!c[key];
    el.classList.toggle('collapsed', collapsed);
    const body = el.querySelector('.activity-card-body');
    if (body) body.style.display = collapsed ? 'none' : '';
    const header = el.querySelector('.act-collapse-header');
    if (header) header.setAttribute('aria-expanded', String(!collapsed));
    const btn = el.querySelector('.activity-card-header .icon-toggle-btn');
    if (btn) {
        btn.innerHTML = collapsed
            ? '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>'
            : '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>';
        btn.setAttribute('aria-label', collapsed ? 'Развернуть' : 'Свернуть');
        btn.setAttribute('aria-expanded', String(!collapsed));
    }
}
function wrapActivityCard(key, bodyHtml) {
    const collapsed = !!getActivityCollapsed()[key];
    const title = ACTIVITY_CARDS_LABELS[key] || '';
    const icon = collapsed
        ? '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>'
        : '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>';
    return `<div class="card activity-card${collapsed ? ' collapsed' : ''}" data-card-key="${key}">
        <div class="activity-card-header" onclick="toggleActivityCard('${key}')">
            <div class="activity-card-title">${title}</div>
            <button class="icon-toggle-btn" aria-label="${collapsed ? 'Развернуть' : 'Свернуть'}">${icon}</button>
        </div>
        <div class="activity-card-body" style="${collapsed ? 'display:none;' : ''}">${bodyHtml}</div>
    </div>`;
}
/* @ft-end b023 */

/* @ft-start b024 */
function ensureExerciseNamesForRecord(r) {
    if (!r || typeof r !== 'object') return [];
    if (Array.isArray(r.exerciseNames) && r.exerciseNames.length > 0) return r.exerciseNames;
    const w = r.workoutId ? DB.workouts.find(x => x.id === r.workoutId) : null;
    if (!w || !Array.isArray(w.exercises)) return [];
    const exEls = w.exercises.filter(e => e && e.kind === 'exercise');
    if (exEls.length === 0) return [];
    let names = [];
    if (Array.isArray(r.exerciseOriginalIndices) && r.exerciseOriginalIndices.length) {
        r.exerciseOriginalIndices.forEach(i => {
            const el = w.exercises[i];
            names.push(el && el.kind === 'exercise' ? (el.name || '') : '');
        });
    }
    if (names.filter(Boolean).length === 0) names = exEls.map(e => e.name || '');
    if (Array.isArray(r.exerciseTimes) && r.exerciseTimes.length > 0) {
        if (names.length > r.exerciseTimes.length) names = names.slice(0, r.exerciseTimes.length);
        while (names.length < r.exerciseTimes.length) names.push('');
    }
    r.exerciseNames = names;
    return names;
}

function ensureExerciseTypesForRecord(r) {
    if (!r || typeof r !== 'object') return null;
    const names = r.exerciseNames || [];
    if (Array.isArray(r.exerciseTypes) && r.exerciseTypes.length === names.length) return r.exerciseTypes;
    const w = r.workoutId ? DB.workouts.find(x => x.id === r.workoutId) : null;
    if (!w || !Array.isArray(w.exercises)) return null;
    const origIdxs = getExerciseOriginalIndices(r);
    const types = [];
    let ok = true;
    for (let i = 0; i < names.length; i++) {
        const origIdx = origIdxs[i] !== undefined ? origIdxs[i] : i;
        const el = w.exercises[origIdx];
        if (el && el.kind === 'exercise') {
            types.push((['time','timer'].includes(el.type) && !timedReps(el)) ? 'time' : (el.type === 'sets' && el.setMode === 'time' ? 'time' : 'reps'));
        } else {
            types.push(null); ok = false;
        }
    }
    if (ok) { r.exerciseTypes = types; return types; }
    return null;
}

function getExerciseUniqueNames(workoutFilter) {
    const seen = new Set();
    const targetNorm = workoutFilter && workoutFilter !== 'all' ? String(workoutFilter) : null;
    (DB.history || []).forEach(r => {
        if (targetNorm && String(r.workoutId) !== targetNorm && r.workoutName !== targetNorm) return;
        const names = ensureExerciseNamesForRecord(r);
        names.forEach((n,i) => {
            const name = (r.exerciseCircuits?.[i]?FTCore.circuitExerciseName(n,r.exerciseCircuits[i]):n || '').trim();
            if (name) seen.add(name);
        });
    });
    return [...seen].sort((a, b) => a.localeCompare(b, 'ru'));
}

function getWorkoutUniqueNames() {
    const seen = new Set();
    (DB.history || []).forEach(r => {
        if (r.workoutName) seen.add(r.workoutName);
    });
    return [...seen].sort((a, b) => a.localeCompare(b, 'ru'));
}

function newExerciseId() { return globalThis.crypto?.randomUUID?.() || 'ex-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2); }
function normalizeExerciseName(s) { return String(s || '').trim().replace(/\s+/g, ' ').toLowerCase(); }

function renderExerciseChart(records) {
    if (!records || records.length < 2) {
        return `<div style="text-align:center; color:var(--muted); padding:20px; font-size:0.85rem;">Недостаточно данных для графика</div>`;
    }
    const w = 340, h = 140, pad = 24;
    const vals = records.map(r => r.value);
    const maxV = Math.max(...vals);
    const minV = Math.min(...vals);
    const range = (maxV - minV) || 1;
    const stepX = (w - pad * 2) / (records.length - 1);
    const points = records.map((r, i) => {
        const x = pad + i * stepX;
        const y = pad + (1 - (r.value - minV) / range) * (h - pad * 2);
        return { x, y, r };
    });
    const maxVal = Math.max(...vals);
    const pathD = points.map((p, i) => (i === 0 ? 'M' : 'L') + p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');
    const gridLines = [0, 0.5, 1].map(frac => {
        const y = pad + frac * (h - pad * 2);
        return `<line class="grid-line" x1="${pad}" y1="${y}" x2="${w - pad}" y2="${y}"/>`;
    }).join('');
    let trendD = '';
    try {
        const n = points.length;
        let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
        points.forEach(p => { sumX += p.x; sumY += p.y; sumXY += p.x * p.y; sumXX += p.x * p.x; });
        const denom = n * sumXX - sumX * sumX;
        if (denom !== 0) {
            const slope = (n * sumXY - sumX * sumY) / denom;
            const intercept = (sumY - slope * sumX) / n;
            const x1 = pad, y1 = slope * x1 + intercept;
            const x2 = w - pad, y2 = slope * x2 + intercept;
            trendD = `<path class="trend-line" d="M${x1.toFixed(1)},${y1.toFixed(1)} L${x2.toFixed(1)},${y2.toFixed(1)}"/>`;
        }
    } catch(e) {}
    const dots = points.map((p,i) => {
        const isRecord = p.r.value === maxVal;
        const dateIso = p.r.date instanceof Date ? p.r.date.toISOString() : String(p.r.date);
        const type = p.r.type || 'reps';
        return `${typeof activityTab!=='undefined'&&activityTab==='analysis'&&(points.length<=8||i===0||i===points.length-1)?'<text class="ft-chart-number" x="'+p.x.toFixed(1)+'" y="'+(p.y-9).toFixed(1)+'" text-anchor="middle">'+(Math.round(p.r.value*10)/10)+'</text>':''}<circle class="dot${isRecord ? ' record' : ''}" tabindex="0" role="button" aria-label="${p.r.value} · ${formatShortDate(p.r.date)}" data-ex-value="${p.r.value}" data-ex-date="${dateIso}" data-ex-type="${type}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="${isRecord ? 6 : 5}"><title>${p.r.value} · ${formatShortDate(p.r.date)}</title></circle>`;
    }).join('');
    const labels = points.map((p, i) => {
        if (i !== 0 && i !== points.length - 1 && i !== Math.floor(points.length / 2)) return '';
        return `<text class="label" x="${p.x.toFixed(1)}" y="${h - 4}" text-anchor="middle">${formatShortDate(p.r.date)}</text>`;
    }).join('');
    return `<div class="exercise-chart-wrap"><svg class="weight-chart-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${gridLines}${trendD}<path class="line" d="${pathD}"/>${dots}${labels}</svg></div>`;
}

function renderExerciseTable(records, sortBy) {
    if (!records || records.length === 0) {
        return `<div style="text-align:center; color:var(--muted); padding:16px; font-size:0.85rem;">Нет записей</div>`;
    }
    const maxVal = Math.max(...records.map(r => r.value));
    const sorted = [...records];
    if (sortBy === 'date-asc') sorted.sort((a, b) => a.date - b.date);
    else if (sortBy === 'val-desc') sorted.sort((a, b) => b.value - a.value);
    else if (sortBy === 'val-asc') sorted.sort((a, b) => a.value - b.value);
    else sorted.sort((a, b) => b.date - a.date);
    const fmtKg = (w) => {
        const n = Number(w) || 0;
        return (Math.round(n * 10) / 10).toString().replace(/\.0$/, '');
    };
    const rows = sorted.map(r => {
        let unit = 'сек';
        let mainVal = formatTime(r.value);
        if (r.type === 'reps') { unit = 'повт.'; mainVal = r.value; }
        else if (r.type === 'weight' || r.type === 'volume') { unit = 'кг'; mainVal = fmtKg(r.value); }
        else if (r.type === 'pace') { unit = 'повт./мин'; mainVal = fmtKg(r.value); }
        const isRecord = r.value === maxVal;
        let setsHtml = '';
        if (Array.isArray(r.sets) && r.sets.length > 1) {
            setsHtml = `<div class="sets-row">Подходы: ${r.sets.join(' / ')}</div>`;
        }
        if (Array.isArray(r.weights) && r.weights.some(w => w > 0)) {
            const wStr = r.weights.map(w => fmtKg(w) + ' кг').join(' · ');
            setsHtml += `<div class="sets-row" style="color:var(--warn); margin-top:2px;">📏 ${wStr}</div>`;
        }
        return `<tr>
            <td>${formatShortDate(r.date)} <span style="color:var(--muted); font-size:0.75rem;">${r.time}</span></td>
            <td class="val-cell">${isRecord ? '🏅 ' : ''}${mainVal} <span style="color:var(--muted); font-size:0.75rem; font-weight:400;">${unit}</span>${setsHtml}</td>
        </tr>`;
    }).join('');
    return `<div class="exercise-table-wrap"><table class="exercise-table"><thead><tr><th>Дата</th><th>Результат</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function renderActivityExerciseSummary(rows){
    if(!rows.length)return '';
    const last=rows.at(-1),prev=rows.at(-2),fmt=v=>last.type==='time'?formatTime(v):Math.round(v*100)/100;
    const unit=last.type==='reps'?' повт.':last.type==='weight'||last.type==='volume'?' кг':last.type==='pace'?' повт./мин':'';
    const comparable=prev&&last.type==='reps'&&last.sets?.length===prev.sets?.length&&JSON.stringify(last.weights||[])===JSON.stringify(prev.weights||[]);
    return `<div class="activity-kpis">${activityTile('Последний результат',fmt(last.value)+unit)}${activityTile('Лучший за период',fmt(Math.max(...rows.map(r=>r.value)))+unit)}${activityTile('Записей за период',rows.length)}${activityTile('Предыдущий результат',prev?fmt(prev.value)+unit:'—')}</div>${comparable&&last.sets?.length?`<h3>Сравнение подходов</h3><div class="act-compare"><small>Подход</small><small>Прошлый</small><small>Последний</small>${last.sets.map((v,i)=>`<span>${i+1}</span><span>${prev.sets[i]}</span><b>${v}</b>`).join('')}</div>`:''}`;
}
function renderActivityExerciseChart() {
    const allWorkoutNames = getWorkoutUniqueNames();
    if (allWorkoutNames.length === 0) {
        return `<div style="text-align:center; color:var(--muted); padding:16px; font-size:0.85rem;">Пока нет данных по тренировкам.<br>Сделайте тренировку — здесь появится график прогресса.</div>`;
    }
    let names = getExerciseUniqueNames(activityExerciseWorkoutFilter);
    if (names.length === 0 && activityExerciseWorkoutFilter !== 'all') {
        names = getExerciseUniqueNames('all');
    }
    if (names.length === 0) {
        return `<div style="text-align:center; color:var(--muted); padding:16px; font-size:0.85rem;">Пока нет данных по упражнениям.<br>Сделайте тренировку — здесь появится график прогресса.</div>`;
    }
    if (!activityExerciseSelected || !names.includes(activityExerciseSelected)) {
        activityExerciseSelected = names[0];
    }
    const periodOpts = [
        { v: 7, t: '7 дней' }, { v: 30, t: '30 дней' }, { v: 90, t: '90 дней' }, { v: 365, t: 'Год' }
    ];
    const metricOpts = [
        { v: 'max', t: 'Макс. повторы' }, { v: 'sum', t: 'Сумма повторов' }, { v: 'first', t: 'Первый подход' },
        { v: 'weight-max', t: 'Макс. вес' }, { v: 'weight-sum', t: 'Сумма весов' }, { v: 'weight-first', t: 'Первый вес' }, { v: 'pace', t: 'Повторы / мин' }, { v: 'volume', t: 'Тоннаж' }, { v: 'duration', t: 'Время' }
    ];
    if(activityTab==='analysis'){
        metricOpts.push({v:'sets',t:'По подходам'});
        const count=Math.max(0,...(DB.workouts||[]).filter(w=>activityExerciseWorkoutFilter==='all'||String(w.id)===activityExerciseWorkoutFilter||w.name===activityExerciseWorkoutFilter).flatMap(w=>w.exercises.filter(e=>e.kind==='exercise'&&normalizeExerciseName(e.circuit?FTCore.circuitWorkoutName(e,w.exercises):e.name)===normalizeExerciseName(activityExerciseSelected)).map(e=>e.type==='sets'?Math.min(999,e.setsCount||3):1)));
        for(let i=1;i<=count;i++)metricOpts.push({v:'set-'+i,t:'Подход '+i});
        metricOpts.push({v:'rest',t:'Средний отдых'});
    }
    if(!metricOpts.some(o=>o.v===activityExerciseMetric))activityExerciseMetric='max';
    const sortOpts = [
        { v: 'date-desc', t: 'Новые' }, { v: 'date-asc', t: 'Старые' },
        { v: 'val-desc', t: 'Больше' }, { v: 'val-asc', t: 'Меньше' }
    ];

    const recordsProbe = getExerciseProgressData(activityExerciseSelected, activityExercisePeriod, activityExerciseMetric, activityExerciseWorkoutFilter);
    let isTimeType = false;
    if (recordsProbe.length > 0) {
        isTimeType = recordsProbe.every(r => r.type === 'time');
    }
    const metricDisabled = false;

    const workoutSelectHtml = `<select class="select" style="margin:0;" onchange="activityExerciseWorkoutFilter=this.value; activityExerciseSelected=null; renderActivity();">
        <option value="all" ${activityExerciseWorkoutFilter === 'all' ? 'selected' : ''}>🏋️ Все тренировки</option>
        ${allWorkoutNames.map(n => `<option value="${escapeHtml(n)}" ${n === activityExerciseWorkoutFilter ? 'selected' : ''}>${escapeHtml(n)}</option>`).join('')}
    </select>`;
    const exSelectHtml = `<select class="select" style="margin:0;" onchange="activityExerciseSelected=this.value; renderActivity();">
        ${names.map(n => `<option value="${escapeHtml(n)}" ${n === activityExerciseSelected ? 'selected' : ''}>${escapeHtml(n)}</option>`).join('')}
    </select>`;
    const periodSelectHtml = `<select class="select" style="margin:0;" onchange="activityExercisePeriod=parseInt(this.value)||30; renderActivity();">
        ${periodOpts.map(o => `<option value="${o.v}" ${o.v === activityExercisePeriod ? 'selected' : ''}>${o.t}</option>`).join('')}
    </select>`;
    const metricSelectHtml = `<select class="select" style="margin:0;" ${metricDisabled ? 'disabled' : ''} onchange="activityExerciseMetric=this.value; renderActivity();">
        ${metricOpts.map(o => `<option value="${o.v}" ${o.v === activityExerciseMetric ? 'selected' : ''}>${o.t}</option>`).join('')}
    </select>`;
    const sortSelectHtml = `<select class="select" style="margin:0;" onchange="activityTableSort=this.value; renderActivity();">
        ${sortOpts.map(o => `<option value="${o.v}" ${o.v === activityTableSort ? 'selected' : ''}>${o.t}</option>`).join('')}
    </select>`;

    const chartHtml = activityTab==='analysis'&&activityExerciseMetric==='sets'?renderSmartSetsChart(recordsProbe):renderExerciseChart(recordsProbe);
    const tableHtml = renderExerciseTable(recordsProbe, activityTableSort);
    let compareHtml = '';
    try {
        if (recordsProbe.length > 0) {
            const prev = getExerciseProgressData(activityExerciseSelected, activityExercisePeriod * 2, activityExerciseMetric, activityExerciseWorkoutFilter)
                .filter(r => r.type === recordsProbe[0].type && r.date.getTime() < (Date.now() - activityExercisePeriod * 24 * 60 * 60 * 1000));
            if (prev.length > 0) {
                const avgCur = recordsProbe.reduce((s, r) => s + r.value, 0) / recordsProbe.length;
                const avgPrev = prev.reduce((s, r) => s + r.value, 0) / prev.length;
                const delta = avgCur - avgPrev;
                const pct = avgPrev > 0 ? Math.round(delta / avgPrev * 100) : 0;
                const cls = delta > 0 ? 'down' : (delta < 0 ? 'up' : 'same');
                const sign = delta > 0 ? '+' : '';
                compareHtml = `<div style="margin-top:6px; font-size:0.78rem; color:var(--muted); text-align:center;">Среднее vs прошлый период: <span class="measure-delta ${cls}" style="margin:0; padding:2px 8px; font-size:0.75rem;">${sign}${pct}%</span></div>`;
            }
        }
    } catch(e) {}

    const analysisGraph=`<details class="ft-smart-details" open><summary>График прогресса</summary>${chartHtml}${compareHtml}<details class="activity-detail"><summary>История результатов</summary>${tableHtml}</details></details>`;
    return `
        <div style="display:flex; gap:6px; margin-bottom:8px; flex-wrap:wrap;">
            <div style="flex:1 1 100%;">${workoutSelectHtml}</div>
        </div>
        <div style="display:flex; gap:6px; margin-bottom:8px; flex-wrap:wrap;">
            <div style="flex:1 1 100%;">${exSelectHtml}</div>
            <div style="flex:1 1 100px;">${periodSelectHtml}</div>
            <div style="flex:1 1 120px;">${metricSelectHtml}</div>
        </div>
        ${metricDisabled ? `<div style="color:var(--muted); font-size:0.75rem; margin-bottom:8px;">Упражнение на время — метрика не применима</div>` : ''}
        ${activityTab==='analysis' ? (renderSmartActivity(analysisGraph) || '<p class="activity-empty">Пока недостаточно сопоставимых результатов для анализа.</p>'+analysisGraph) : `${activitySection('exercise-summary','Результаты и подходы',renderActivityExerciseSummary(recordsProbe),recordsProbe.length+' зап.')}${activitySection('exercise-chart','График прогресса',chartHtml+compareHtml)}`}
        ${activityTab==='analysis' ? '' : `<details class="activity-detail"><summary>История результатов</summary>
        <div style="display:flex; justify-content:space-between; align-items:center; margin:12px 0 6px; gap:8px;">
            <div style="font-weight:600; font-size:0.85rem; color:var(--muted);">Таблица</div>
            <div style="flex:0 0 auto; width:130px;">${sortSelectHtml}</div>
        </div>
        ${tableHtml}</details>`}
    `;
}

function setWeekMetric(v) { if (!['work','duration','count','plan'].includes(v)) return; DB.settings.weekMetric = v; saveDB('settings'); invalidateActivityCache(); renderActivity(); }
function setWeekRange(v) { v = parseInt(v) || 8; if (![4,8,12].includes(v)) v = 8; DB.settings.weekRange = v; saveDB('settings'); invalidateActivityCache(); renderActivity(); }

function getWeekRecords(startKey) {
    const s = parseDateKey(startKey); s.setHours(0,0,0,0);
    const e = addDays(s, 7);
    return DB.history.filter(r => { try { const d = new Date(r.startTime); return d >= s && d < e; } catch(err) { return false; } });
}
function getWeekPlanStats(startKey, opts) {
    const s = parseDateKey(startKey); s.setHours(0,0,0,0);
    const today = new Date(); today.setHours(0,0,0,0);
    const todayKey = formatDateKey(today);
    const partialOnlyPast = !!(opts && opts.partialOnlyPast);
    let planned = 0, done = 0;
    DB.programs.forEach(p => {
        (p.weeks || []).forEach(w => {
            if (!w || !w.days || !w.startDate) return;
            DAY_KEYS.forEach((dk, dayIdx) => {
                const date = addDays(parseDateKey(w.startDate), dayIdx);
                const dateKey = formatDateKey(date);
                if (date < s || date >= addDays(s, 7)) return;
                if (partialOnlyPast && dateKey >= todayKey) return;
                const ids = w.days[dk] || [];
                if (ids.length === 0) return;
                const occMap = {};
                ids.forEach(wid => {
                    const occIdx = occMap[wid] || 0;
                    occMap[wid] = occIdx + 1;
                    const st = getPlanStatus(wid, date, occIdx, p.id);
                    if(st.status==='cancelled') return;
                    planned++;
                    if (st.status === 'done') done++;
                });
            });
        });
    });
    return { planned, done, pct: planned > 0 ? Math.round(done / planned * 100) : 0 };
}
function getWeekValue(startKey, metric) {
    const records = getWeekRecords(startKey);
    if (metric === 'duration') return Math.round(records.reduce((s, r) => s + (r.totalDuration || 0), 0) / 60);
    if (metric === 'count') return records.length;
    if (metric === 'plan') {
        const today = new Date(); today.setHours(0,0,0,0);
        const s = parseDateKey(startKey); s.setHours(0,0,0,0);
        const isCurrent = formatDateKey(s) === formatDateKey(startOfWeekMonday(today));
        const st = isCurrent ? getWeekPlanStats(startKey, { partialOnlyPast: true }) : getWeekPlanStats(startKey);
        return st.planned > 0 ? st.pct : null;
    }
    return Math.round(records.reduce((s, r) => s + (r.workTime || 0), 0) / 60);
}
function getWeekMetricUnit(metric) {
    if (metric === 'count') return 'трен.';
    if (metric === 'plan') return '%';
    return 'мин';
}

function buildWeekWorkChart() {
    try {
        const metric = DB.settings.weekMetric || 'work';
        const range = [4,8,12].includes(DB.settings.weekRange) ? DB.settings.weekRange : 8;
        const unit = getWeekMetricUnit(metric);
        const today = new Date(); today.setHours(0,0,0,0);
        const mondayThis = startOfWeekMonday(today);
        const weeks = [];
        for (let i = range - 1; i >= 0; i--) {
            const start = addDays(mondayThis, -7 * i);
            const startKey = formatDateKey(start);
            const value = getWeekValue(startKey, metric);
            weeks.push({ start, startKey, value, isCurrent: i === 0 });
        }
        const validForAvg = weeks.filter(w => w.value !== null && w.value !== undefined);
        const avg = validForAvg.length > 0 ? validForAvg.reduce((s, w) => s + (w.value || 0), 0) / validForAvg.length : 0;
        const maxValRaw = Math.max(...validForAvg.map(w => Math.abs(w.value || 0)), 0);
        const maxVal = Math.max(1, maxValRaw);
        const avgPct = Math.min(100, Math.max(0, (avg / maxVal) * 100));
        const isLowAvg = avgPct < 12 && avgPct > 0;

        const barsHtml = weeks.map(w => {
            const hasValue = w.value !== null && w.value !== undefined;
            const v = hasValue ? w.value : 0;
            const pct = Math.max(v > 0 ? 4 : 0, Math.min(100, Math.round((v / maxVal) * 100)));
            const belowAvg = hasValue && v < avg;
            const isNoPlan = metric === 'plan' && !hasValue;
            const fillCls = 'durations-bar-fill'
                + (isNoPlan ? ' no-plan' : '')
                + (w.isCurrent ? ' current-week' : '')
                + (belowAvg ? ' below-avg' : '')
                + (v <= 0 && !isNoPlan ? ' empty' : '');
            const labelText = formatShortDate(w.start);
            const ariaLabel = `${formatWeekRange(w.startKey)}: ${isNoPlan ? 'нет плана' : v + ' ' + unit}`;
            return `<div class="durations-bar${w.isCurrent ? ' current-week' : ''}${isNoPlan ? ' no-plan' : ''}" role="button" tabindex="0" aria-label="${ariaLabel}" data-week-start="${w.startKey}" onclick="showWeekActivityDetail('${w.startKey}')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();showWeekActivityDetail('${w.startKey}');}">
                <div class="durations-bar-value">${isNoPlan ? '—' : (v > 0 ? v : '')}</div>
                <div class="${fillCls}" style="height:${isNoPlan ? Math.max(2, Math.round(100 / Math.max(1, range))) : pct}%;"></div>
                <div class="durations-bar-label">${labelText}</div>
            </div>`;
        }).join('');

        return `<div class="week-metric-row">
            <select class="select" onchange="setWeekMetric(this.value)" aria-label="Метрика">
                <option value="work" ${metric === 'work' ? 'selected' : ''}>💪 Работа</option>
                <option value="duration" ${metric === 'duration' ? 'selected' : ''}>⏱ Длительность</option>
                <option value="count" ${metric === 'count' ? 'selected' : ''}>🏋️ Тренировки</option>
                <option value="plan" ${metric === 'plan' ? 'selected' : ''}>📋 План</option>
            </select>
            <select class="select" onchange="setWeekRange(this.value)" aria-label="Диапазон">
                <option value="4" ${range === 4 ? 'selected' : ''}>4 нед.</option>
                <option value="8" ${range === 8 ? 'selected' : ''}>8 нед.</option>
                <option value="12" ${range === 12 ? 'selected' : ''}>12 нед.</option>
            </select>
        </div>
        <div class="durations-chart" style="position:relative;">
            ${avgPct > 0 ? `<div class="durations-avg-line${isLowAvg ? ' low' : ''}" style="bottom:${avgPct}%;"><div class="durations-avg-label">сред. ${avg > 0 ? avg.toFixed(0) : 0} ${unit}</div></div>` : ''}
            ${barsHtml}
        </div>
        <div style="display:flex; justify-content:space-between; font-size:0.7rem; color:var(--muted); margin-top:6px;">
            <span>Нажмите на столбик, чтобы увидеть детали недели</span>
            <span>${range} нед.</span>
        </div>`;
    } catch(e) { console.error('[buildWeekWorkChart]', e); return '<div style="color:var(--muted); font-size:0.85rem;">Не удалось построить график</div>'; }
}

function showWeekActivityDetail(startKey, snapshot) {
    try {
        const workoutIds = new Set(DB.workouts.map(w => w.id));
        const start = parseDateKey(startKey); start.setHours(0,0,0,0);
        const end = addDays(start, 6);
        const records = getWeekRecords(startKey).sort((a, b) => new Date(a.startTime) - new Date(b.startTime));
        const today = new Date(); today.setHours(0,0,0,0);
        const isCurrent = formatDateKey(start) === formatDateKey(startOfWeekMonday(today));
        const planStats = isCurrent ? getWeekPlanStats(startKey, { partialOnlyPast: true }) : getWeekPlanStats(startKey);
        const totalDuration = records.reduce((s, r) => s + (r.totalDuration || 0), 0);
        const totalWork = records.reduce((s, r) => s + (r.workTime || 0), 0);
        const totalWarmup = records.reduce((s, r) => s + (r.warmupSeconds || 0), 0);
        const title = formatWeekRange(startKey) + ' ' + start.getFullYear();
        let rowsHtml = '';
        if (records.length === 0) {
            rowsHtml = `<div style="text-align:center; color:var(--muted); padding:24px; font-size:0.9rem;">Тренировок на этой неделе нет</div>`;
        } else {
            rowsHtml = records.map(r => {
                const startT = new Date(r.startTime);
                const wExists = r.workoutId && workoutIds.has(r.workoutId);
                return `<div class="history-card" style="margin:0; cursor:pointer;" onclick="openHistoryItemDetail(${r.id})">
                    <div class="history-top"><div class="history-info"><div class="name">${escapeHtml(r.workoutName || 'Тренировка')}${r.isDeload ? ' 🏷' : ''}</div><div class="stats">📅 ${formatShortDate(startT)} · 🕐 ${formatClock(startT)} · ⏱ ${formatTime(r.totalDuration)} · 💪 ${formatTime(r.workTime)}</div></div><div class="history-actions">${wExists ? `<button class="icon-btn" onclick="event.stopPropagation(); closeTopSheet(); repeatLastWorkout(${r.workoutId})" title="Повторить" aria-label="Повторить">▶</button>` : ''}<button class="icon-btn" onclick="event.stopPropagation(); shareResult(${r.id})" title="Поделиться" aria-label="Поделиться">📤</button></div></div>
                    ${r.workoutNote ? `<div style="background:var(--primary-soft); border-left:3px solid var(--primary); border-radius:10px; padding:8px 10px; font-size:0.82rem;">📝 ${escapeHtml(r.workoutNote)}</div>` : ''}
                </div>`;
            }).join('');
        }
        let planHtml = '';
        if (planStats.planned > 0) {
            const planLabel = isCurrent ? 'Выполнение плана (прошедшие дни)' : 'Выполнение плана';
            planHtml = `<div class="history-summary-card" style="margin-bottom:0; padding:14px;">
                <div class="history-summary-title">${planLabel}</div>
                ${ftPlanSummary(planStats.done,planStats.planned - planStats.done,planStats.pct)}
            </div>`;
        }
        const summaryHtml = `<div class="history-summary-card" style="margin-bottom:0; padding:14px;">
            <div class="history-summary-title">Итоги недели</div>
            <div class="history-summary-row" style="margin-top:0; padding-top:0; border-top:none;">
                <div class="history-summary-item"><div class="val">${records.length}</div><div class="lbl">🏋️ тренировок</div></div>
                <div class="history-summary-item"><div class="val">${formatTime(Math.floor(totalDuration))}</div><div class="lbl">⏱ общее</div></div>
                <div class="history-summary-item"><div class="val">${formatTime(Math.floor(totalWork))}</div><div class="lbl">💪 работа</div></div>
                ${totalWarmup > 0 ? `<div class="history-summary-item"><div class="val" style="color:var(--warn)">${formatTime(Math.floor(totalWarmup))}</div><div class="lbl result-warm-label">🔥 разминка</div></div>` : ''}
            </div>
        </div>`;
        const ov = document.createElement('div');
        ov.className = 'notif-side-overlay';
        ov.innerHTML = `<div class="notif-side-sheet" style="max-height: 85vh;">
            <div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div>
            <h2 class="sheet-title">${title}</h2>
            <div style="color:var(--muted); font-size:0.82rem; text-align:center; flex-shrink:0;">${formatShortDate(start)} – ${formatShortDate(end)}</div>
            <div class="sheet-scroll-area" style="flex:1; overflow-y:auto; display:flex; flex-direction:column; gap:8px; padding-right: 4px;">
                ${snapshot ? `<div class="history-summary-card">На момент уведомления: ${snapshot.count} тренировок · ${formatTime(snapshot.duration)} общее время · ${formatTime(snapshot.work)} работа</div>` : ''}
                ${summaryHtml}
                ${planHtml}
                <div style="font-size:0.72rem; color:var(--muted); text-transform:uppercase; letter-spacing:1.5px; margin-top:4px;">Тренировки</div>
                ${rowsHtml}
            </div>
            <div class="sheet-fixed-bottom" style="flex-shrink: 0; display: flex; flex-direction: column; gap: 8px; padding-top: 4px;">
                <button class="btn sheet-btn-cancel" onclick="closeTopSheet()">Закрыть</button>
            </div>
        </div>`;
        document.body.appendChild(ov);
        setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
        ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
    } catch(e) { console.error('[showWeekActivityDetail]', e); showToast('Не удалось открыть отчёт недели'); }
}
/* @ft-end b024 */

/* @ft-start b044 */
function toggleHomeStreak() {
    DB.settings.homeStreakCollapsed = !DB.settings.homeStreakCollapsed;
    saveDB('settings');
    renderStreakBanner();
}
function toggleHomePlan() {
    DB.settings.homePlanCollapsed = !DB.settings.homePlanCollapsed;
    saveDB('settings');
    renderHomeTodayBanner();
}

// A saved unfinished session is assigned to the first outstanding occurrence only.
function homePlanActiveRow(rows, session) {
    if (!session || !['ready','work','rest','countdown','warmup'].includes(session.phase)) return null;
    return rows.find(t=>t.status==='pending' && String(t.wid)===String(session.workoutId ?? session.workout?.id)) || null;
}
function homePlanSession() { return isWorkoutActive() ? runState : loadSavedRunState(); }
function resumeHomePlan(id) {
    if (isWorkoutActive() && String(runState.workout.id)===String(id)) { showScreen('screen-run'); renderRun(); return; }
    const saved=loadSavedRunState();
    if (saved && String(saved.workoutId)===String(id) && homePlanActiveRow([{wid:id,status:'pending'}],saved)) restoreRunState(saved);
    else renderHomeTodayBanner();
}
function openHomePlanPreview(id, deload, recordId, active) {
    const w=DB.workouts.find(x=>x.id===id); if(!w)return;
    if(recordId!=null){openHistoryItemDetail(recordId);return;}
    const exercises=w.exercises.filter(e=>e?.kind==='exercise');
    const sets=exercises.reduce((n,e)=>n+(e.type==='sets'?(Number(e.setsCount)||3):1),0);
    const last=DB.history.filter(r=>r.workoutId===id).sort((a,b)=>new Date(b.startTime)-new Date(a.startTime))[0];
    const ov=document.createElement('div');ov.className='notif-side-overlay home-plan-preview-overlay';
    const stats=[['Упражнения',exercises.length],['Подходы',sets],['Длительность','≈ '+Math.round(estimateWorkoutDuration(w)/60)+' мин'],['Последний раз',last?new Date(last.startTime).toLocaleDateString('ru-RU',{day:'numeric',month:'short'}):'—']];
    ov.innerHTML=`<div class="notif-side-sheet home-plan-preview" role="dialog" aria-modal="true" aria-label="Информация о тренировке"><h2 class="sheet-title">${escapeHtml(w.name)}</h2><div class="sheet-scroll-area"><div class="home-preview-grid">${stats.map(([label,value])=>`<div><strong>${escapeHtml(String(value))}</strong><small>${label}</small></div>`).join('')}</div>${deload?'<p class="home-plan-muted">Разгрузочный день · показатели до снижения нагрузки</p>':''}<div class="home-preview-list">${renderPreviewElements(w.exercises)}</div></div><button class="btn accent" data-start>${active?'▶ Продолжить':'▶ Начать тренировку'}</button><button class="btn ghost" data-close>Закрыть</button></div>`;
    document.body.appendChild(ov);const close=()=>ov.remove();
    ov.querySelector('[data-close]').onclick=close;ov.querySelector('[data-start]').onclick=()=>{close();if(active)resumeHomePlan(id);else startWorkout(id,deload);};
    ov.addEventListener('click',e=>{if(e.target===ov)close();});
}
function renderHomeTodayBanner() {
    const banner = document.getElementById('home-today-banner');
    if (!banner) return;
    try {
        const date = new Date();
        const rows = planSlots(date).filter(t=>t.workout&&!t.cancelled).map(t=>({...t,...getPlanStatus(t.wid,date,t.index,t.program.id)}));
        const rest = !rows.length && isRestDate(date);
        banner.style.display = rows.length || rest ? 'block' : 'none';
        if (!rows.length && !rest) { banner.innerHTML=''; return; }
        const done = rows.filter(t=>t.status==='done').length;
        const pending = rows.filter(t=>t.status==='pending');
        const activeRow = homePlanActiveRow(rows,homePlanSession());
        const pct = rows.length ? Math.round(done/rows.length*100) : 0;
        const collapsed = !!DB.settings.homePlanCollapsed;
        banner.innerHTML = `<section class="card home-plan-modern">
          <div class="home-plan-head"><div><div class="home-section-title">📅 Программа на сегодня</div><div class="home-plan-muted">${DAY_NAMES_FULL[getTodayKey()]}${rows.length?' · '+done+' из '+rows.length:''}</div></div><button class="icon-toggle-btn home-collapse" onclick="toggleHomePlan()" aria-label="${collapsed?'Развернуть':'Свернуть'}" aria-expanded="${!collapsed}">${_quickStartToggleIcon(collapsed)}</button></div>
          ${collapsed?'':rest?'<div class="home-plan-muted">🌿 Сегодня день отдыха</div>':`<div class="home-plan-progress"><div><div class="home-plan-muted">Выполнение плана</div><strong>${pct}%</strong><div class="home-plan-muted">${pending.length?'Осталось: '+pending.length:'Все тренировки выполнены'}</div></div><svg viewBox="0 0 80 80" class="home-plan-ring" aria-hidden="true"><circle cx="40" cy="40" r="32" fill="none" stroke="var(--border-soft)" stroke-width="7"/><circle cx="40" cy="40" r="32" fill="none" stroke="var(--accent)" stroke-width="7" pathLength="100" stroke-dasharray="${pct} 100" transform="rotate(-90 40 40)"/><text x="40" y="45" text-anchor="middle" fill="var(--accent)" font-size="16" font-weight="700">${done}/${rows.length}</text></svg></div><div class="home-plan-list">${rows.map(t=>`<div class="home-plan-row ${t===activeRow?'home-plan-next':''}"><span class="home-plan-status ${t.status==='done'?'done':''}">${t.status==='done'?'✓':t===activeRow?'▶':'○'}</span><button type="button" class="home-plan-name" onclick="openHomePlanPreview(${t.workout.id},${!!t.isDeload},${t.recordId??'null'},${t===activeRow})"><b>${escapeHtml(t.workout.name)}</b><small>${t.status==='done'?'Выполнено · '+t.time:t===activeRow?'Тренировка начата · продолжить':'Ожидает'}${t.isDeload?' · Разгрузка':''}</small></button>${t.status==='pending'?`<button class="home-plan-play" aria-label="${t===activeRow?'Продолжить':'Начать тренировку'}" onclick="${t===activeRow?`resumeHomePlan(${t.workout.id})`:`startWorkout(${t.workout.id},${!!t.isDeload})`}">▶</button>`:''}</div>`).join('')}</div>`}
        </section>`;
    } catch(e) { console.error('[home plan]',e); banner.style.display='none'; }
}
function cycleHomeExercise(dir) {
    try {
        const todayKey = getTodayKey(), todayDate = new Date(), todayDateKey = formatDateKey(todayDate);
        const todays=planSlots(todayDate).filter(t=>t.workout&&!t.cancelled);
        const pending=todays.filter(t=>getPlanStatus(t.wid,todayDate,t.occurrence).status==='pending');
        if (pending.length <= 1) return;
        homeSelectedExerciseIndex = (homeSelectedExerciseIndex + dir + pending.length) % pending.length;
        renderHomeTodayBanner();
    } catch(e) {}
}
function getTrainingDates() { const s = new Set(); DB.history.forEach(r => { try { s.add(formatDateKey(new Date(r.startTime))); } catch(e) {} }); return s; }
function calculateStreak(dates) {
    if (!dates.size) return 0;
    let cur=new Date(), count=0; const earliest=[...dates].sort()[0];
    if(!dates.has(formatDateKey(cur)) && !isRestDate(cur)) cur=addDays(cur,-1);
    while(formatDateKey(cur)>=earliest && (dates.has(formatDateKey(cur)) || isRestDate(cur))) {if(dates.has(formatDateKey(cur)))count++;cur=addDays(cur,-1);}
    return count;
}
function calculateRecordStreak(dates) {
    const sorted=[...dates].sort();let best=0,count=0,prev=null;
    for(const k of sorted){let continuous=!!prev;if(prev){for(let d=addDays(parseDateKey(prev),1);formatDateKey(d)<k;d=addDays(d,1)){if(!isRestDate(d)){continuous=false;break;}}}count=continuous?count+1:1;best=Math.max(best,count);prev=k;}
    return best;
}
function getDayWorkMinutes(dateKey) { return DB.history.filter(r => formatDateKey(new Date(r.startTime)) === dateKey).reduce((s, r) => s + (r.workTime || 0), 0) / 60; }
function dayLevel(dateKey) { const m = getDayWorkMinutes(dateKey); if (m <= 0) return 0; if (m < 10) return 1; if (m < 30) return 2; return 3; }
function buildLast30DaysGrid() {
    let html = '';
    const today = new Date(); today.setHours(0,0,0,0);
    for (let i = 29; i >= 0; i--) {
        const d = addDays(today, -i); const k = formatDateKey(d);
        const lv = dayLevel(k);
        const cls = `streak-cell${lv ? ' lv' + lv : ''}${k === formatDateKey(today) ? ' today' : ''}`;
        html += `<div class="${cls}"></div>`;
    }
    return html;
}

function renderStreakBanner() {
    const el = document.getElementById('streak-banner-home');
    if (!el) return;
    if (!DB.settings.showActivityCalendar) { el.innerHTML = ''; return; }
    try {
        const dates = getTrainingDates();
        if (dates.size === 0) { el.innerHTML = ''; return; }
        const s = calculateStreak(dates), r = calculateRecordStreak(dates);
        const isCollapsed = !!DB.settings.homeStreakCollapsed;
        const icon = isCollapsed
            ? '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" style="stroke:var(--text);"><polyline points="6 9 12 15 18 9"/></svg>'
            : '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" width="18" height="18" style="stroke:var(--text);"><polyline points="18 15 12 9 6 15"/></svg>';
        
        el.innerHTML = `<div class="streak-banner" onclick="showScreen('screen-activity')">
            <div class="streak-banner-top" style="margin-bottom:0;">
                <div class="streak-banner-title"><span class="fire">🔥</span> ${s} ${pluralDays(s)} подряд</div>
                <div style="display:flex; align-items:center; gap:8px;">
                    <div class="streak-banner-record">Рекорд: ${r}</div>
                    <button class="icon-toggle-btn" onclick="event.stopPropagation(); toggleHomeStreak();" style="border:none; background:transparent; padding:0; width:auto; height:auto;" aria-label="${isCollapsed ? 'Развернуть' : 'Свернуть'}">${icon}</button>
                </div>
            </div>
            <div class="streak-banner-grid" style="display: ${isCollapsed ? 'none' : 'grid'};">${buildLast30DaysGrid()}</div>
        </div>`;
    } catch(e) { el.innerHTML = ''; }
}
function buildHeatmap30() {
    try {
        let html = '';
        const today = new Date(); today.setHours(0,0,0,0);
        const todayKey = formatDateKey(today);
        for (let i = 29; i >= 0; i--) {
            const d = addDays(today, -i); const k = formatDateKey(d);
            const lv = dayLevel(k);
            const isToday = k === todayKey;
            const cls = `heatmap-cell${lv ? ' lv' + lv : ''}${isToday ? ' today' : ''}`;
            html += `<div class="${cls}" onclick="showDayActivityDetail('${k}')" role="button" aria-label="${k}"></div>`;
        }
        return html;
    } catch(e) { console.error('[buildHeatmap30]', e); return ''; }
}
function buildWeekGraph() {
    try {
        let html = '';
        const today = new Date(); today.setHours(0,0,0,0);
        const monday = startOfWeekMonday(today);
        const todayKey = formatDateKey(today);
        const days = [];
        for (let i = 0; i < 7; i++) { const d = addDays(monday, i); const k = formatDateKey(d); const m = getDayWorkMinutes(k); days.push({ d, k, m: isFinite(m) ? m : 0 }); }
        const maxM = Math.max(1, ...days.map(x => x.m).filter(x => isFinite(x)));
        days.forEach(({ d, k, m }, i) => {
            const pct = Math.min(100, Math.round((m / maxM) * 100));
            const isToday = k === todayKey;
            html += `<div class="week-graph-day ${isToday ? 'today' : ''}" onclick="showDayActivityDetail('${k}')" role="button" aria-label="${k}" tabindex="0" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();showDayActivityDetail('${k}');}">
                <div class="week-graph-bar"><div class="week-graph-fill${m <= 0 ? ' empty' : ''}" style="height: ${m > 0 ? Math.max(10, pct) : 0}%;"></div></div>
                <div class="week-graph-label">${DAY_NAMES_SHORT[['mon','tue','wed','thu','fri','sat','sun'][i]]}</div>
            </div>`;
        });
        return html;
    } catch(e) { console.error('[buildWeekGraph]', e); return ''; }
}
function buildTimeOfDayHeatmap() {
    try {
        const buckets = {morning: 0, afternoon: 0, evening: 0, night: 0};
        DB.history.forEach(r => {
            try {
                const h = new Date(r.startTime).getHours();
                if (isNaN(h)) return;
                if (h >= 6 && h < 12) buckets.morning++;
                else if (h >= 12 && h < 18) buckets.afternoon++;
                else if (h >= 18 && h < 24) buckets.evening++;
                else buckets.night++;
            } catch(e) {}
        });
        return `<div class="time-map-grid">
            <div class="time-map-block"><div class="tm-icon">🌅</div><div class="tm-count">${buckets.morning}</div><div class="tm-label">Утро</div></div>
            <div class="time-map-block"><div class="tm-icon">☀️</div><div class="tm-count">${buckets.afternoon}</div><div class="tm-label">День</div></div>
            <div class="time-map-block"><div class="tm-icon">🌆</div><div class="tm-count">${buckets.evening}</div><div class="tm-label">Вечер</div></div>
            <div class="time-map-block"><div class="tm-icon">🌙</div><div class="tm-count">${buckets.night}</div><div class="tm-label">Ночь</div></div>
        </div>`;
    } catch(e) { console.error('[buildTimeOfDayHeatmap]', e); return ''; }
}
function getBestHours() {
    try {
        const hourBuckets = new Array(24).fill(0);
        DB.history.forEach(r => { try { const h = new Date(r.startTime).getHours(); if (isNaN(h)) return; hourBuckets[h] += r.workTime || 0; } catch(e) {} });
        let maxH = -1, maxV = 0;
        hourBuckets.forEach((v, h) => { if (v > maxV) { maxV = v; maxH = h; } });
        return maxH;
    } catch(e) { return -1; }
}
/* @ft-end b044 */

/* @ft-start b045 */
function setActivityTab(tab) { if (['overview','exercises','programs','analysis'].includes(tab)) { activityTab=tab; renderActivity(); } }
function activityShiftMonth(n) { activityMonth=new Date(activityMonth.getFullYear(),activityMonth.getMonth()+n,1); renderActivity(); }
function ftPlanStatusMark(status,label='') {
    const marks={done:['Выполнено','M4 8l3 3 5-6'],missed:['Пропущено','M5 5l6 6m0-6l-6 6'],cancelled:['Отменено','M5 11l6-6'],planned:['В плане','M8 3v5l3 2']};
    const mark=marks[status]||marks.planned;
    return `<span class="ft-plan-status-mark ft-plan-status-${status}" role="img" aria-label="${escapeHtml(label||mark[0])}"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${mark[1]}"/></svg></span>`;
}
function ftPlanSummary(done,missed,pct) {
    return `<div class="history-summary-row ft-plan-summary"><div class="history-summary-item ft-plan-kpi-done"><div class="val">${done}</div><div class="lbl">${ftPlanStatusMark('done')}<span>Выполнено</span></div></div><div class="history-summary-item ft-plan-kpi-missed"><div class="val">${missed}</div><div class="lbl">${ftPlanStatusMark('missed')}<span>Пропущено</span></div></div>${pct===null?'':`<div class="history-summary-item ft-plan-kpi-pct"><div class="val">${pct}%</div><div class="lbl">Процент</div></div>`}</div>`;
}
function activityTile(label,value) { return `<div><small>${label}</small><b>${value}</b></div>`; }
function activityTotals(rows) {
    let reps=0,sets=0,rest=0,knownRest=0;
    for(const r of rows){
        const names=ensureExerciseNamesForRecord(r), indices=getExerciseOriginalIndices(r), types=ensureExerciseTypesForRecord(r);
        names.forEach((_,i)=>{const a=r.setResults?.[indices[i]??i]; if(a==null||a==='skipped')return; const v=(Array.isArray(a)?a:[a]).filter(x=>x!==null&&x!==''&&Number.isFinite(Number(x))&&Number(x)>=0); if(types?.[i]==='reps') reps+=v.reduce((s,x)=>s+Number(x),0); sets+=v.length;});
        if(Array.isArray(r.restLog)&&!r.restLogPartial){knownRest++;rest+=restSummary(r.restLog).total;}
    }
    return {reps,sets,rest,knownRest,work:rows.reduce((s,r)=>s+(Number(r.workTime)||0),0),duration:rows.reduce((s,r)=>s+(Number(r.totalDuration)||0),0)};
}
function activityCalendar(dates){
    const y=activityMonth.getFullYear(),m=activityMonth.getMonth(),first=new Date(y,m,1),offset=(first.getDay()+6)%7;
    const todayKey=formatDateKey(new Date());
    const counts=new Map();
    for(const record of DB.history){
        try {
            const k=formatDateKey(new Date(record.startTime));
            if(dates.has(k)) counts.set(k,(counts.get(k)||0)+1);
        } catch(e) {}
    }
    let cells=['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(x=>`<small>${x}</small>`).join('')+'<span></span>'.repeat(offset);
    for(let i=1;i<=new Date(y,m+1,0).getDate();i++){
        const k=formatDateKey(new Date(y,m,i)), count=counts.get(k)||0, today=k===todayKey;
        const suffix=count%100>=11&&count%100<=14?'тренировок':count%10===1?'тренировка':count%10>=2&&count%10<=4?'тренировки':'тренировок';
        cells+=`<button type="button" class="${count?'trained':''} ${today?'today':''}" onclick="showDayActivityDetail('${k}')" aria-label="${k} · ${count?count+' '+suffix:'нет тренировок'}"${today?' aria-current="date"':''}><span class="act-calendar-date">${i}</span>${count?`<span class="act-calendar-count${count>=100?' compact':''}">${count} трен.</span>`:''}</button>`;
    }
    return `<div class="act-month"><button onclick="activityShiftMonth(-1)" aria-label="Предыдущий месяц"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button><b>${first.toLocaleDateString('ru-RU',{month:'long',year:'numeric'}).replace(/\s*г\.$/,'')}</b><button onclick="activityShiftMonth(1)" aria-label="Следующий месяц"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button></div><div class="act-calendar">${cells}</div><small class="act-muted">Количество выполненных тренировок за день. Точка в углу — сегодня. Нажмите на дату для подробностей.</small>`;
}
function activityProgramRows(program){
    const result=[], seen=new Set(), today=formatDateKey(new Date()); let done=0,missed=0;
    for(const w of program.weeks||[]){if(!w.startDate)continue; DAY_KEYS.forEach((dk,i)=>{const d=addDays(parseDateKey(w.startDate),i), key=formatDateKey(d);if(key>today)return; planSlots(d).filter(s=>s.program.id===program.id).forEach(slot=>{if(seen.has(slot.key))return;seen.add(slot.key);const status=getPlanStatus(slot.wid,d,slot.index,program.id);if(status.status==='done'){done++;const r=DB.history.find(r=>r.id===status.recordId);if(r&&!result.includes(r))result.push(r);}else if(status.status==='missed')missed++;});});}
    return {rows:result.sort((a,b)=>Date.parse(a.startTime)-Date.parse(b.startTime)),done,missed};
}
function renderActivityPrograms(){
    const programs=DB.programs||[];if(!programs.length)return '<p class="activity-empty">Создайте программу тренировок, чтобы увидеть её прогресс.</p>';
    const p=programs.find(p=>String(p.id)===activityProgram)||programs[0];activityProgram=String(p.id);
    const {rows,done,missed}=activityProgramRows(p), t=activityTotals(rows), pct=done+missed?Math.round(done/(done+missed)*100):null;
    const latest=rows.at(-1), previous=latest&&rows.slice(0,-1).reverse().find(r=>r.workoutId===latest.workoutId&&!!r.isDeload===!!latest.isDeload);
    const a=previous?activityTotals([previous]):null,b=latest?activityTotals([latest]):null;
    return `<select class="select" onchange="activityProgram=this.value;renderActivity()">${programs.map(x=>`<option value="${escapeHtml(String(x.id))}" ${x===p?'selected':''}>${escapeHtml(x.name)}</option>`).join('')}</select><div class="act-hero"><div class="act-ring ${pct===null?'':'ft-plan-ring-active'}" style="--pct:${pct??0}%"><b>${pct===null?'—':pct+'%'}</b></div><div><b>Выполнение плана</b><small>${done} выполнено · ${missed} пропущено</small></div></div>${ftPlanSummary(done,missed,pct)}<div class="activity-kpis ft-program-time">${activityTile('Общее время',formatTime(t.duration))}</div>${latest?`<h3>Сравнение одинаковых тренировок</h3><small class="act-muted">${escapeHtml(latest.workoutName||'Тренировка')}</small>${a?`<div class="act-compare"><span></span><small>Прошлая</small><small>Последняя</small>${[['Повторения',a.reps,b.reps],['Активное время',formatTime(a.work),formatTime(b.work)],['Отдых',a.knownRest?formatTime(a.rest):'—',b.knownRest?formatTime(b.rest):'—'],['Подходы',a.sets,b.sets]].map(x=>x.map(v=>`<span>${v}</span>`).join('')).join('')}</div>`:'<p class="activity-empty">Нет предыдущей сопоставимой тренировки.</p>'}<details class="activity-detail"><summary>История программы</summary>${rows.slice().reverse().map(r=>`<div class="stat-row"><span>${escapeHtml(r.workoutName||'Тренировка')} · ${formatShortDate(new Date(r.startTime))}</span><b>${formatTime(r.totalDuration||0)}</b></div>`).join('')}</details>`:''}<small class="act-muted">По назначенным дням программы; внеплановые тренировки не включены.</small>`;
}
function activitySection(key,title,body,summary='') {
    const collapsed=!!getActivityCollapsed()[key];
    const icon = collapsed ? '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>' : '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>';
    return `<section class="card activity-card activity-modern-section${collapsed?' collapsed':''}" data-card-key="${escapeHtml(key)}"><div class="activity-card-header act-collapse-header" onclick="toggleActivityCard(this.closest('[data-card-key]').dataset.cardKey)"><span class="activity-card-title"><span class="ft-section-glyph" aria-hidden="true">${({'Серия тренировок':'🔥','Всего тренировок':'💪','Календарь тренировок':'📅','Сводка активности':'📊','Самочувствие':'♥','Динамика тренировок':'📈','Выполнение плана':'🎯','Ритм тренировок':'🕐','Прогресс программ':'📅','Умный анализ':'📈','Результаты и подходы':'📋','График прогресса':'📈'})[title]||'📊'}</span><span>${escapeHtml(title)}</span></span><span class="act-collapse-summary">${escapeHtml(String(summary))}</span><button type="button" class="icon-toggle-btn" aria-expanded="${!collapsed}" aria-label="${collapsed?'Развернуть':'Свернуть'}" onclick="event.stopPropagation();toggleActivityCard(this.closest('[data-card-key]').dataset.cardKey)">${icon}</button></div><div class="activity-card-body" ${collapsed?'style="display:none"':''}>${body}</div></section>`;
}
function renderActivity() {
    const c = document.getElementById('activity-content');
    if (!c) return;
    try {
        const dates = getTrainingDates();
        const streak = calculateStreak(dates), record = calculateRecordStreak(dates);
        const totalTime = DB.history.reduce((s, r) => s + (r.totalDuration || 0), 0);
        const planStats = computePlanStats(30);
        const bestHour = getBestHours();

        const weekGraphBody = `<div class="week-graph">${buildWeekGraph()}</div><div style="color:var(--muted); font-size:0.75rem; text-align:center; margin-top:8px;">минут работы по дням</div>`;
        const heatmapBody = `<div class="heatmap-grid">${buildHeatmap30()}</div><div class="heatmap-legend"><span>меньше</span><div class="heatmap-legend-box" style="background:var(--card-2);"></div><div class="heatmap-legend-box" style="background:rgba(167,139,250,0.25);"></div><div class="heatmap-legend-box" style="background:rgba(167,139,250,0.5);"></div><div class="heatmap-legend-box" style="background:var(--primary);"></div><span>больше</span></div>`;
        const timeOfDayBody = buildTimeOfDayHeatmap();
        const weeksBody = buildWeekWorkChart();

        let bestHourBody = '';
        if (bestHour >= 0) {
            const period = bestHour < 6 ? 'ночь' : bestHour < 12 ? 'утро' : bestHour < 18 ? 'день' : 'вечер';
            bestHourBody = `<div style="color:var(--muted); font-size:0.85rem;">Вы продуктивнее всего в ${period} около ${String(bestHour).padStart(2,'0')}:00</div>`;
        }

        let planBody = '';
        if (planStats.total > 0) {
            const missedList = planStats.missedDays.map(d => `<div class="ft-plan-missed-row">${ftPlanStatusMark('missed')}<span class="ft-plan-missed-main"><small>${escapeHtml(d.dateStr)}</small><span>${escapeHtml((d.names || []).join(', '))}</span></span></div>`).join('');
            planBody = `<div class="plan-ring" style="--plan-pct:${planStats.pct}%"><b>${planStats.pct}%</b></div>${ftPlanSummary(planStats.doneCount,planStats.missedCount,planStats.total>0?planStats.pct:null)}<div class="ft-plan-missed-list"><div class="ft-plan-missed-heading">Пропущено</div>${missedList||'<p class="activity-empty">Пропущенных тренировок нет.</p>'}</div>`;
        }

        const totalBody = `<div class="stat-row"><div class="stat-label">🏆 Всего тренировок</div><div class="stat-value highlight">${DB.history.length}</div></div><div class="stat-row"><div class="stat-label">⏱ Общее время</div><div class="stat-value">${formatTime(Math.floor(totalTime))}</div></div>`;

        const tabs = [['overview','Обзор'],['exercises','Упражнения'],['programs','Программы'],['analysis','Анализ']];
        const nav = `<div class="activity-tabs" role="group" aria-label="Раздел активности">${tabs.map(([id,label])=>`<button type="button" aria-pressed="${activityTab===id}" class="${activityTab===id?'active':''}" onclick="setActivityTab('${id}')">${label}</button>`).join('')}</div>`;
        const section = (title,body,summary='') => activitySection(activityTab+'-'+title,title,body,summary);
        let content = '';
        if(activityTab==='overview') {
            const today=new Date(), cutoff=activityRange==='all'?null:activityRange==='year'?new Date(today.getFullYear(),0,1):activityRange==='month'?new Date(today.getFullYear(),today.getMonth(),1):addDays(new Date(today.getFullYear(),today.getMonth(),today.getDate()),-6);
            const rows=DB.history.filter(r=>!cutoff||new Date(r.startTime)>=cutoff), t=activityTotals(rows);
            const days=Array.from({length:7},(_,i)=>addDays(today,i-6));
            content=section('Серия тренировок',`<div class="activity-kpis">${activityTile('Текущая серия',streak+' дн.')}${activityTile('Лучшая серия',record+' дн.')}</div><div class="act-week">${days.map(d=>`<div><small>${d.toLocaleDateString('ru-RU',{weekday:'short'})}</small><b class="${dates.has(formatDateKey(d))?'trained':''}">${dates.has(formatDateKey(d))?'✓':isRestDate(d)?'○':'–'}</b></div>`).join('')}</div>`);
            content+=section('Всего тренировок',`<div class="activity-kpis">${activityTile('Всего тренировок',DB.history.length)}${activityTile('Тренировочных дней',dates.size)}</div>`,DB.history.length);
            content+=section('Календарь тренировок',activityCalendar(dates),dates.size+' дн.');
            content+=section('Сводка активности',`<div class="act-period">${[['week','7 дней'],['month','Месяц'],['year','Год'],['all','Всё']].map(([k,n])=>`<button class="${activityRange===k?'active':''}" onclick="activityRange='${k}';renderActivity()">${n}</button>`).join('')}</div><div class="activity-kpis">${activityTile('Тренировки',rows.length)}${activityTile('Активное время',formatTime(t.work))}${activityTile('Повторения',t.reps)}${activityTile('Подходы с результатом',t.sets)}${activityTile('Общий отдых',t.knownRest?formatTime(t.rest):'—')}${activityTile('Общее время',formatTime(t.duration))}</div>${t.knownRest<rows.length?'<small class="act-muted">Отдых: только записи с полными данными.</small>':''}`);
            content+=section('Самочувствие',workoutFeelingActivity(rows),rows.filter(r=>validWorkoutFeeling(r.feeling)).length+' оценок');
            content+=section('Динамика тренировок',weeksBody+`<details class="activity-detail"><summary>Последние 7 дней</summary>${weekGraphBody}</details>`);
            content+=section('Выполнение плана',planBody||`<div class="activity-kpis">${activityTile('Выполнено',planStats.doneCount)}${activityTile('Пропущено',planStats.missedCount)}</div>`);
            content+=section('Ритм тренировок',timeOfDayBody+bestHourBody);
        } else if(activityTab==='programs') {
            content=section('Прогресс программ',renderActivityPrograms());
        } else {
            content = activityTab==='analysis'?section('Умный анализ',renderActivityExerciseChart()):renderActivityExerciseChart();
        }
        c.innerHTML = nav + `<div class="act-order-container">${content}</div>`;
        setupActivityCardOrder(c);
        // Interactive points on exercise progress chart (same UX as measurements)
        c.querySelectorAll('.weight-chart-svg .dot[data-ex-value]').forEach(dot => {
            const showPoint = () => {
                const svg = dot.closest('.weight-chart-svg');
                if (!svg) return;
                const wrap = svg.parentElement;
                if (!wrap) return;
                let tip = wrap.querySelector('.measure-chart-point-tip');
                if (!tip) {
                    tip = document.createElement('div');
                    tip.className = 'measure-chart-point-tip';
                    wrap.appendChild(tip);
                }
                const rawVal = Number(dot.dataset.exValue);
                const type = dot.dataset.exType || 'reps';
                let unit = 'повт.';
                let mainVal = rawVal;
                if (type === 'pace') { unit = 'повт./мин'; } else if (type === 'weight' || type === 'volume') {
                    unit = 'кг';
                    mainVal = (Math.round(rawVal * 10) / 10).toString().replace(/\.0$/, '');
                } else if (type === 'time') {
                    unit = '';
                    mainVal = (typeof formatTime === 'function') ? formatTime(rawVal) : rawVal + ' сек';
                }
                let dateLabel = '';
                try {
                    const d = new Date(dot.dataset.exDate);
                    if (!isNaN(d.getTime())) {
                        dateLabel = d.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
                    }
                } catch (err) {}
                tip.textContent = (dot.dataset.exSet?'Подход '+dot.dataset.exSet+' · ':'')+(unit
                    ? `${mainVal} ${unit} · ${dateLabel}`
                    : `${mainVal} · ${dateLabel}`);
            };
            dot.addEventListener('click', showPoint);
            dot.addEventListener('keydown', e => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    showPoint();
                }
            });
        });
    } catch(e) {
        console.error('[renderActivity error]', e);
        c.innerHTML = '<div class="empty-state"><span class="icon">⚠️</span><div class="title">Ошибка загрузки</div>' + escapeHtml(String(e.message || e)) + '</div>';
    }
}
function setupActivityCardOrder(root) {
    const cards = [...root.querySelectorAll('.activity-card[data-card-key]')].filter(c=>!c.parentElement.closest('.activity-card'));
    if (!cards.length) return;
    const tab = activityTab;
    const orders = DB.settings.accordions.activityOrderByTab ||= {};
    const parent = cards[0].parentElement;
    const siblings = cards.filter(c=>c.parentElement===parent);
    const marker = document.createComment('activity-order');
    parent.insertBefore(marker,siblings[0]);
    const order = Array.isArray(orders[tab]) ? orders[tab] : [];
    const rank = c=>{const i=order.indexOf(c.dataset.cardKey);return i<0?Infinity:i;};
    siblings.sort((a,b)=>rank(a)-rank(b)).forEach(c=>parent.insertBefore(c,marker));
    marker.remove();
    if(siblings.length<2)return;
    parent.id='activity-reorder-list';
    siblings.forEach(card=>initDragAndDrop(card,{containerSelector:'#activity-reorder-list',itemSelector:'.activity-card[data-card-key]',dbKey:'activityModernOrder'}));
}
function getActivityCardsOnScreen() {
    return Array.from(document.querySelectorAll('#activity-content .activity-card'));
}
function getActivityBulkToggleLabel() {
    const cards = getActivityCardsOnScreen();
    return cards.some(card => !card.classList.contains('collapsed')) ? 'Свернуть всё' : 'Развернуть всё';
}
function toggleAllActivityCards(force) {
    const cards = getActivityCardsOnScreen();
    if (!cards.length) { showToast('Нет карточек для изменения'); return; }
    const collapse = typeof force === 'boolean' ? force : cards.some(card => !card.classList.contains('collapsed'));
    const state = getActivityCollapsed();
    cards.forEach(card => {
        const key = card.dataset.cardKey;
        if (!key) return;
        state[key] = collapse;
    });
    saveDB('settings');
    renderActivity();
    showToast(collapse ? 'Все карточки свёрнуты' : 'Все карточки развёрнуты');
}
async function resetActivityOrder() {
    const ok = await customConfirm('Вернуть стандартный порядок карточек активности?\n\nВаши тренировки и статистика не изменятся.', {
        title: 'Вернуть исходный порядок', okText: 'Вернуть порядок', cancelText: 'Отмена', danger: false
    });
    if (!ok) return;
    DB.settings.accordions = DB.settings.accordions || {};
    delete DB.settings.accordions.activityOrderByTab?.[activityTab];
    saveDB('settings');
    renderActivity();
    showToast('↩ Исходный порядок восстановлен');
}
function refreshActivity() {
    invalidateActivityCache();
    renderActivity();
    showToast('Активность обновлена');
}
/* @ft-end b045 */

/* @ft-start b089 */
function renderSmartSetsChart(records){
    const rows=records.filter(r=>r.type==='reps'&&Array.isArray(r.sets)&&r.sets.length);
    if(!rows.length)return '<p class="activity-empty">Нет данных для графика подходов.</p>';
    const count=Math.max(...rows.map(r=>r.sets.length)),shown=Math.min(count,6),w=340,h=156,pad=25,maximum=Math.max(1,...rows.flatMap(r=>r.sets.slice(0,shown)));
    const colors=['var(--accent)','var(--blue)','var(--warn)','var(--purple,#b89aff)','var(--green,#68c7a8)','var(--red)'];
    const x=i=>rows.length===1?w/2:pad+i*(w-2*pad)/(rows.length-1),y=v=>h-pad-v/maximum*(h-2*pad);
    let html=[0,.5,1].map(f=>`<line class="grid-line" x1="${pad}" y1="${y(maximum*f)}" x2="${w-pad}" y2="${y(maximum*f)}"/><text class="label" x="18" y="${y(maximum*f)+3}" text-anchor="end">${Math.round(maximum*f)}</text>`).join('');
    for(let j=0;j<shown;j++){
        let path='',started=false;
        rows.forEach((r,i)=>{const v=r.sets[j];if(!Number.isFinite(v)){started=false;return;}path+=(started?'L':'M')+x(i).toFixed(1)+','+y(v).toFixed(1)+' ';started=true;});
        html+=`<path d="${path}" fill="none" stroke="${colors[j]}" stroke-width="2.4" stroke-linejoin="round"/>`;
        rows.forEach((r,i)=>{const v=r.sets[j];if(!Number.isFinite(v))return;const date=r.date instanceof Date?r.date.toISOString():String(r.date);html+=`<circle class="dot ft-smart-series-dot" style="fill:${colors[j]};stroke:${colors[j]}" role="button" tabindex="0" aria-label="Подход ${j+1}: ${v}" data-ex-value="${v}" data-ex-date="${date}" data-ex-type="reps" data-ex-set="${j+1}" cx="${x(i)}" cy="${y(v)}" r="4"><title>Подход ${j+1}: ${v} · ${formatShortDate(r.date)}</title></circle>`;});
    }
    rows.forEach((r,i)=>{if(i===0||i===rows.length-1||i===Math.floor(rows.length/2))html+=`<text class="label" x="${x(i)}" y="${h-4}" text-anchor="middle">${formatShortDate(r.date)}</text>`;});
    const legend=Array.from({length:shown},(_,j)=>`<span><i style="background:${colors[j]}"></i>Подход ${j+1}</span>`).join('');
    return `<div class="exercise-chart-wrap"><svg class="weight-chart-svg" viewBox="0 0 ${w} ${h}">${html}</svg></div><div class="ft-smart-legend">${legend}</div>${count>shown?'<small>Показаны первые 6 подходов. Остальные доступны в списке метрик.</small>':''}`;
}
function renderSmartActivity(graph='') {
    const candidates=(DB.workouts||[]).filter(w=>activityExerciseWorkoutFilter==='all'||w.name===activityExerciseWorkoutFilter||String(w.id)===activityExerciseWorkoutFilter).flatMap(w=>w.exercises.filter(e=>e.kind==='exercise'&&normalizeExerciseName(e.circuit?FTCore.circuitWorkoutName(e,w.exercises):e.name)===normalizeExerciseName(activityExerciseSelected)).map(e=>({w,e,rows:smartAnalysisRows(e,w.id)}))).filter(x=>x.rows.length).sort((a,b)=>Date.parse(b.rows[0].date)-Date.parse(a.rows[0].date));
    const item=candidates[0]; if(!item) return '';
    const {w,e,rows}=item,last=rows[0],prev=rows[1],metric=activityExerciseMetric==='sets'?'sum':activityExerciseMetric,set=/^set-\d+$/.test(metric)?Number(metric.slice(4)):0;
    const repMetric=['max','sum','first'].includes(metric)||set>0;
    const mean=a=>a.length?a.reduce((x,y)=>x+y,0)/a.length:null;
    const metricName=({max:'Макс. повторы',sum:'Сумма повторов',first:'Первый подход','weight-max':'Максимальный вес','weight-sum':'Сумма весов','weight-first':'Вес первого подхода',volume:'Объём нагрузки',pace:'Повторы / мин',duration:'Время работы',rest:'Средний отдых'})[metric]||(set?'Подход '+set:'Сумма повторов');
    const value=r=>!r?null:set?r.reps[set-1]??null:metric==='max'?Math.max(...r.reps):metric==='first'?r.reps[0]:metric==='weight-max'?Math.max(...r.weights):metric==='weight-sum'?r.weights.reduce((a,b)=>a+b,0):metric==='weight-first'?r.weights[0]:metric==='volume'?r.reps.reduce((a,v,i)=>a+v*r.weights[i],0):metric==='pace'?r.duration>0?r.total*60/r.duration:null:metric==='duration'?r.duration:metric==='rest'?mean(r.rest):r.total;
    const format=n=>n==null?'—':metric==='rest'||metric==='duration'?formatTime(Math.round(n)):String(Math.round(n*10)/10);
    const unit=repMetric?'повт.':metric.startsWith('weight')||metric==='volume'?'кг':metric==='pace'?'повт./мин':'';
    const current=value(last),previous=value(prev),delta=current!=null&&previous!=null?current-previous:null,percent=previous>0&&delta!==null?Math.round(delta/previous*1000)/10:null;
    const color=delta===null||delta===0||!repMetric?'':delta>0?'ft-smart-up':'ft-smart-down';
    const deltaText=delta===null?'Нет предыдущего результата':`${delta>0?'+':''}${Math.round(delta*10)/10} ${metric==='duration'||metric==='rest'?'сек':unit}${percent!==null?' · '+(percent>0?'+':'')+percent+'%':''}`;
    const rest=rows.flatMap(r=>r.rest),trend=repMetric?smartTrend(rows,metric,set):null,allTrend=smartTrend(rows);
    const cfg=k=>FTCore.elementSetting(e,k,FTCore.effective(w,DB.settings,k));
    const advice=hint=>hint?.kind==='decline'&&cfg('smartDecline')!==false?'Снижение на '+hint.percent+'% в двух тренировках подряд.' : hint?.kind==='plateau'&&cfg('smartPlateau')!==false?'Пять тренировок без роста.':null;
    const status=advice(trend)||(delta>0&&repMetric?'Положительная динамика':delta===0&&repMetric?'Результат сохранён':delta<0&&repMetric?(percent!==null&&percent>-15?'Небольшое снижение — устойчивой тенденции пока нет.':'Снижение результата — устойчивой тенденции пока нет.'):'Недостаточно оснований для рекомендации.');
    const remaining=Math.max(0,5-rows.length);
    const best=Math.max(...rows.flatMap(r=>r.reps));
    const tiles=`<div class="ft-smart-tiles"><div class="ft-smart-tile"><small>${metricName} · последний</small><b class="ft-smart-big">${format(current)}</b><small>${unit}</small><span class="${color}">${deltaText}</span></div><div class="ft-smart-tile"><small>Прошлый результат</small><b class="ft-smart-big">${format(previous)}</b><small>${unit}</small></div><div class="ft-smart-tile"><small>Лучший подход</small><b class="ft-smart-big">${best}</b><small>повт. · сопоставимые записи</small></div><div class="ft-smart-tile"><small>Средний отдых</small><b class="ft-smart-big ft-smart-blue">${rest.length?formatTime(Math.round(mean(rest))):'—'}</b><small>между подходами</small></div></div>`;
    const sets=last.reps.map((n,i)=>{
        const target=last.targets?.[i]??null,currentGoal=FTCore.repGoal(e,i+1),before=prev?.reps[i],d=before==null?null:n-before,cls=d>0?'ft-smart-up':d<0?'ft-smart-down':'';
        const setTrend=smartTrend(rows,'sum',i+1),hint=advice(setTrend);
        const load=last.weights[i];
        return `<div class="ft-smart-set"><div class="ft-smart-set-head"><strong>Подход ${i+1}</strong>${target!=null?`<span class="${n>=target?'ft-smart-up':'ft-smart-muted'}">${n>=target?'✓ Цель выполнена':'Цель не достигнута'}</span>`:''}</div><div class="ft-smart-set-values"><div><small>Цель тогда</small><b>${target??'—'}</b></div><div><small>Прошлый</small><b>${before??'—'}</b></div><div><small>Текущий</small><b class="ft-smart-up">${n}</b></div></div>${target!=null?`<div class="ft-smart-progress"><i style="width:${Math.min(100,n/target*100)}%"></i></div>`:''}<div class="${cls}">${d!==null?(d>0?'+':'')+d+' повт. к прошлому':'Первая запись'}${load>0?' · '+load+' кг':''}</div>${target!==currentGoal?`<small>Текущая цель в плане: ${currentGoal}</small>`:''}${hint?`<small>${hint}</small>`:''}</div>`;
    }).join('');
    return `<div class="smart-analysis ft-smart-dashboard"><small>${escapeHtml(w.name)} · ${rows.length} сопоставимых тренировок (последние, независимо от периода графика)</small>${tiles}${graph}<details class="ft-smart-details" open><summary>Анализ по подходам</summary>${sets}</details><details class="ft-smart-details" open><summary>Рекомендации</summary><div class="ft-smart-advice"><strong class="${trend?.kind==='decline'?'ft-smart-down':delta>0&&repMetric?'ft-smart-up':'ft-smart-warn'}">${status}</strong><small>${!repMetric?'Рекомендации по повторам смотрите в соответствующих метриках.':remaining?'Для анализа застоя нужно ещё '+remaining+' сопоставимых трен.':'Данных достаточно для проверки застоя.'}</small><small>${rows.length<3?'Для устойчивого снижения нужно минимум 3 сопоставимые тренировки.':'Снижение фиксируется при двух результатах на 15% ниже исходного.'}</small>${advice(allTrend)&&metric!=='sum'?'<small>По сумме повторений: '+advice(allTrend)+'</small>':''}${cfg('smartRest')!==false&&allTrend?.kind==='decline'&&cfg('smartDecline')!==false?'<small>Можно рассмотреть увеличение отдыха между подходами. Изменения только по подтверждению.</small>':''}</div></details></div>`;
}
/* @ft-end b089 */
