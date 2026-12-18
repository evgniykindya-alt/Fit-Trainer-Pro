/* Fit Trainer Pro — Замеры и цели.
 * Classic script: declarations only. Shared state and startup remain in app.js.
 * Keep inline-handler compatibility until the next modularization stage. */

/* @ft-start b048 */
function getMeasureMetric(key) {
    return MEASURE_METRICS.find(m => m.key === key) || MEASURE_METRICS[0];
}
function setMeasurementsMetric(key) {
    if (!MEASURE_METRICS.some(m => m.key === key)) return;
    measurementsActiveMetric = key;
    renderMeasurements();
    // Прокрутить активную вкладку в видимую область
    try {
        const tab = document.querySelector('#measure-metric-tabs .tab.active');
        if (tab) tab.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' });
    } catch (e) {}
}
function shiftMeasurementsMetric(dir) {
    const idx = MEASURE_METRICS.findIndex(m => m.key === measurementsActiveMetric);
    const base = idx < 0 ? 0 : idx;
    const next = (base + (dir < 0 ? -1 : 1) + MEASURE_METRICS.length) % MEASURE_METRICS.length;
    setMeasurementsMetric(MEASURE_METRICS[next].key);
}
function metricSeries(sortedAsc, key) {
    return sortedAsc.filter(m => typeof m[key] === 'number' && m[key] > 0);
}
function latestMetricValue(sortedDesc, key) {
    for (const m of sortedDesc) {
        if (typeof m[key] === 'number' && m[key] > 0) return { value: m[key], date: m.date, id: m.id };
    }
    return null;
}
function firstMetricValue(sortedAsc, key) {
    for (const m of sortedAsc) {
        if (typeof m[key] === 'number' && m[key] > 0) return { value: m[key], date: m.date, id: m.id };
    }
    return null;
}
function formatMetricNum(v, key) {
    const n = Number(v) || 0;
    if (key === 'weight') {
        // Без суффикса «кг» — тот же формат, что formatWeightVal
        return formatWeightVal(n).replace(/\s*кг\s*$/i, '');
    }
    return Number.isInteger(n) ? String(n) : n.toFixed(1);
}
function formatMetricDelta(v, key) {
    const n = Number(v);
    if (!Number.isFinite(n)) return '0';
    if (key === 'weight') {
        const abs = Math.abs(n);
        const formatted = isWeightRounded()
            ? (Math.abs(abs - Math.round(abs)) < 1e-9 ? String(Math.round(abs)) : abs.toFixed(1))
            : abs.toFixed(3);
        return (n > 0 ? '+' : n < 0 ? '−' : '') + formatted;
    }
    const abs = Math.abs(n);
    return (n > 0 ? '+' : n < 0 ? '−' : '') + (Number.isInteger(abs) ? String(abs) : abs.toFixed(1));
}
function measurementRangeStart(range, now = new Date()) {
    const d = new Date(now); d.setHours(0, 0, 0, 0);
    if (range === 'week') return startOfWeekMonday(d);
    if (range === 'month') return new Date(d.getFullYear(), d.getMonth(), 1);
    if (range === '3m') return new Date(d.getFullYear(), d.getMonth() - 2, 1);
    if (range === '6m') return new Date(d.getFullYear(), d.getMonth() - 5, 1);
    if (range === 'year') return new Date(d.getFullYear(), 0, 1);
    return null;
}
function setMeasurementsRange(range) {
    if (!['week', 'month', '3m', '6m', 'year', 'all'].includes(range)) return;
    measurementsRange = range;
    renderMeasurements();
}
function setMeasurementHistoryGroupMode(mode) {
    if (!['day', 'week', 'month'].includes(mode)) return;
    measurementHistoryGroupMode = mode;
    renderMeasurements();
}
function toggleMeasurementHistoryGroup(groupKey) {
    if (!DB.settings.measurementHistoryCollapsed || typeof DB.settings.measurementHistoryCollapsed !== 'object') DB.settings.measurementHistoryCollapsed = {};
    DB.settings.measurementHistoryCollapsed[groupKey] = !DB.settings.measurementHistoryCollapsed[groupKey];
    saveDB('settings');
    renderMeasurements();
}
function toggleMeasurementsHistory() {
    DB.settings.measurementsHistoryCollapsed = !DB.settings.measurementsHistoryCollapsed;
    saveDB('settings');
    renderMeasurements();
}
function buildMetricChartSvg(data, key, goalValue) {
    if (!data || data.length < 2) return '';
    const meta = getMeasureMetric(key);
    const w = 340, h = 168, pad = 22;
    const vals = data.map(m => m[key]);
    let minV = Math.min(...vals);
    let maxV = Math.max(...vals);
    if (typeof goalValue === 'number' && Number.isFinite(goalValue)) {
        minV = Math.min(minV, goalValue);
        maxV = Math.max(maxV, goalValue);
    }
    const span = (maxV - minV) || 1;
    // Extra headroom so goal line never sits flush on data when values are close
    const padExtra = key === 'weight'
        ? Math.max(1.2, span * 0.22)
        : Math.max(0.8, span * 0.22);
    minV -= padExtra;
    maxV += padExtra;
    const range = maxV - minV || 1;
    const stepX = (w - pad * 2) / (data.length - 1);
    const points = data.map((m, i) => {
        const x = pad + i * stepX;
        const y = pad + (1 - (m[key] - minV) / range) * (h - pad * 2);
        return { x, y, m };
    });
    const pathD = points.map((p, i) => (i === 0 ? 'M' : 'L') + p.x.toFixed(1) + ',' + p.y.toFixed(1)).join(' ');
    const areaD = pathD + ` L${points[points.length - 1].x.toFixed(1)},${(h - pad).toFixed(1)} L${points[0].x.toFixed(1)},${(h - pad).toFixed(1)} Z`;
    const gridLines = [0, 0.5, 1].map(frac => {
        const y = pad + frac * (h - pad * 2);
        return `<line class="grid-line" x1="${pad}" y1="${y}" x2="${w - pad}" y2="${y}"/>`;
    }).join('');
    let goalLine = '';
    if (typeof goalValue === 'number' && Number.isFinite(goalValue) && goalValue >= minV && goalValue <= maxV) {
        const goalY = pad + (1 - (goalValue - minV) / range) * (h - pad * 2);
        // Prefer label above the line; if too close to top, put below
        const labelAbove = goalY > pad + 14;
        const labelY = labelAbove ? (goalY - 6) : (goalY + 12);
        goalLine = `<line class="goal-line" x1="${pad}" y1="${goalY.toFixed(1)}" x2="${w - pad}" y2="${goalY.toFixed(1)}"/>`
            + `<text class="goal-label" x="${w - pad - 2}" y="${labelY.toFixed(1)}" text-anchor="end">Цель ${formatMetricNum(goalValue, key)}</text>`;
    }
    const dots = points.map(p => `<circle class="dot" tabindex="0" role="button" aria-label="${formatMetricNum(p.m[key], key)} ${meta.unit}, ${formatShortDate(parseDateKey(p.m.date))}" data-measure-value="${p.m[key]}" data-measure-date="${p.m.date}" cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="6"><title>${formatMetricNum(p.m[key], key)} ${meta.unit} · ${formatShortDate(parseDateKey(p.m.date))}</title></circle>`).join('');
    const labels = points.map((p, i) => {
        if (i !== 0 && i !== points.length - 1 && i !== Math.floor(points.length / 2)) return '';
        return `<text class="label" x="${p.x.toFixed(1)}" y="${h - 4}" text-anchor="middle">${formatShortDate(parseDateKey(p.m.date))}</text>`;
    }).join('');
    // Order: grid → area → line → goal (on top) → dots → labels
    return `<svg class="weight-chart-svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${gridLines}<path class="area" d="${areaD}"/><path class="line" d="${pathD}"/>${goalLine}${dots}${labels}</svg>`;
}

function renderMeasurements() {
    const c = document.getElementById('measurements-content');
    if (!c) return;
    try {
        const sorted = [...(Array.isArray(DB.measurements) ? DB.measurements : [])].filter(m => m && m.date)
            .sort((a, b) => {
                const da = parseDateKey(a.date).getTime(), db = parseDateKey(b.date).getTime();
                return db !== da ? db - da : (Number(b.id) || 0) - (Number(a.id) || 0);
            });
        const sortedAsc = [...sorted].reverse();
        const active = getMeasureMetric(measurementsActiveMetric);
        const key = active.key;
        const rangeStart = measurementRangeStart(measurementsRange);
        const periodRecords = rangeStart ? sorted.filter(m => parseDateKey(m.date) >= rangeStart) : sorted;
        const periodAsc = [...periodRecords].reverse();
        const rangeLabels = { week: 'Неделя', month: 'Месяц', '3m': '3 месяца', '6m': '6 месяцев', year: 'Год', all: 'Всё время' };
        const rangeControls = `<div class="measure-range-control" aria-label="Период динамики">${[['week','Неделя'],['month','Месяц'],['3m','3 мес.'],['6m','6 мес.'],['year','Год'],['all','Всё']].map(([v,l]) => `<button type="button" class="measure-range-btn ${measurementsRange === v ? 'active' : ''}" onclick="setMeasurementsRange('${v}')">${l}</button>`).join('')}</div>`;
        const tabsHtml = `<div class="tabs measure-metric-tabs" id="measure-metric-tabs">${MEASURE_METRICS.map(m => `<div class="tab ${m.key === key ? 'active' : ''}" onclick="setMeasurementsMetric('${m.key}')">${m.label}</div>`).join('')}</div>`;
        const chevron = collapsed => collapsed
            ? '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"/></svg>'
            : '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"/></svg>';

        const latest = latestMetricValue(periodRecords, key);
        const first = firstMetricValue(periodAsc, key);
        let currentMain = '';
        if (latest) {
            let deltaHtml = '<div class="measure-delta same">Нет изменений</div>';
            if (first) {
                const delta = latest.value - first.value;
                const cls = delta < 0 ? 'down' : delta > 0 ? 'up' : 'same';
                const trend = delta < 0 ? 'Снижение' : delta > 0 ? 'Рост' : 'Без изменений';
                deltaHtml = `<div class="measure-delta ${cls}">${trend}: ${formatMetricDelta(delta, key)} ${active.unit} <span>за ${rangeLabels[measurementsRange].toLowerCase()}</span></div>`;
            }
            currentMain = `<div class="measure-current-card" style="margin:0;"><div class="measure-current-label">${key === 'weight' ? 'Текущий вес' : 'Текущее значение · ' + active.label}</div><div class="measure-current-value">${formatMetricNum(latest.value, key)}</div><div class="measure-current-unit">${active.unit} · ${formatShortDate(parseDateKey(latest.date))}</div>${deltaHtml}<div class="measure-period-caption">${rangeLabels[measurementsRange]} · ${periodRecords.length} ${pluralMeasurements(periodRecords.length)}</div></div>`;
        } else {
            currentMain = `<div class="measure-current-card measure-current-empty" style="margin:0;"><div class="measure-current-label">${active.label} · ${rangeLabels[measurementsRange].toLowerCase()}</div><div class="measure-current-value" style="font-size:1.4rem;">нет данных</div><div class="measure-current-unit">В выбранном периоде пока нет замеров</div></div>`;
        }
        const series = metricSeries(periodAsc, key);
        const goals = (DB.settings && DB.settings.measurementGoals && typeof DB.settings.measurementGoals === 'object') ? DB.settings.measurementGoals : {};
        const goalValue = typeof goals[key] === 'number' ? goals[key] : null;
        const goalLatest = latestMetricValue(sorted, key);
        const goalFirst = firstMetricValue(sortedAsc, key);
        const goalCollapsed = !!(DB.settings && DB.settings.measurementGoalCollapsed);
        let goalPanel = '';
        if (goalLatest && key) {
            if (goalValue !== null) {
                const remaining = goalValue - goalLatest.value;
                const goalReached = Math.abs(remaining) < 0.0005;
                const startValue = goalFirst ? goalFirst.value : goalLatest.value;
                const denominator = goalValue - startValue;
                const achieved = Math.abs(denominator) < 0.000001 ? (goalReached ? 100 : 0)
                    : Math.max(0, Math.min(100, ((goalLatest.value-startValue)/denominator)*100));
                const direction = goalReached ? 'Цель достигнута' : (key === 'weight' ? (remaining < 0 ? 'Нужно снизить' : 'Нужно набрать') : (remaining < 0 ? 'Нужно уменьшить' : 'Нужно увеличить'));
                const distance = Math.abs(remaining);
                goalPanel = `<section class="measure-goal-card ${goalCollapsed ? 'collapsed' : ''}">
                    <button type="button" class="measure-goal-heading" onclick="toggleMeasurementGoalPanel()"><span><span class="measure-goal-kicker">Ваша цель</span><strong>${formatMetricNum(goalValue,key)} ${active.unit}</strong></span><span class="measure-goal-chevron">${goalCollapsed ? '＋' : '−'}</span></button>
                    <div class="measure-goal-body" style="${goalCollapsed ? 'display:none;' : ''}">
                        <div class="measure-goal-summary"><span>${formatMetricNum(goalLatest.value,key)} ${active.unit} сейчас</span><strong>${goalReached ? '100%' : Math.round(achieved)+'%'}</strong></div>
                        <div class="measure-goal-track"><span style="width:${goalReached ? 100 : Math.round(achieved)}%"></span></div>
                        <div class="measure-goal-foot"><span>${direction}</span><strong>${goalReached ? 'Отличный результат!' : formatMetricNum(distance,key)+' '+active.unit+' до цели'}</strong></div>
                        <div class="measure-goal-actions"><button type="button" class="btn small secondary" onclick="openMeasurementGoalEditor('${key}')">Изменить цель</button><button type="button" class="btn small ghost" onclick="removeMeasurementGoal('${key}')">Убрать</button></div>
                    </div></section>`;
            } else {
                goalPanel = `<section class="measure-goal-card measure-goal-empty"><div><strong>Цель ${active.label.toLowerCase()}</strong><span>Отслеживайте путь к желаемому результату</span></div><button type="button" class="btn small accent" onclick="openMeasurementGoalEditor('${key}')">＋ Задать</button></section>`;
            }
        }
        const chartInner = series.length >= 2 ? buildMetricChartSvg(series, key, goalValue)
            : `<div class="measure-chart-empty">${series.length === 1 ? 'Для графика нужно минимум 2 замера за выбранный период.' : 'Нет данных по выбранному периоду.'}</div>`;
        const currentBody = `${rangeControls}${currentMain}${goalPanel}<div class="measure-chart-under-current"><div class="measure-chart-title">Динамика · ${active.label}</div>${chartInner}</div>`;

        const bodyChips = MEASURE_METRICS.map(m => {
            const lv = latestMetricValue(periodRecords, m.key), fv = firstMetricValue(periodAsc, m.key);
            let delta = '<div class="delta same">—</div>';
            if (lv && fv) {
                const d = lv.value - fv.value, cls = d < 0 ? 'down' : d > 0 ? 'up' : 'same';
                delta = `<div class="delta ${cls}">${formatMetricDelta(d, m.key)} ${m.unit}</div>`;
            }
            return `<div class="measure-body-chip ${m.key === key ? 'active' : ''}" onclick="setMeasurementsMetric('${m.key}')"><div class="lbl">${m.label}</div><div class="val">${lv ? formatMetricNum(lv.value, m.key) + ' ' + m.unit : '—'}</div>${delta}</div>`;
        }).join('');
        const bodyBody = `<div class="measure-body-grid">${bodyChips}</div>`;
        const sectionDefs = {
            current: { title: '📈 Динамика · ' + active.label, collapsedKey: 'measurementsCurrentCollapsed', body: currentBody },
            body: { title: '📈 Общие показатели', collapsedKey: 'measurementsBodyCollapsed', body: bodyBody }
        };
        let order = (DB.settings.accordions && Array.isArray(DB.settings.accordions.measurementsOrder))
            ? DB.settings.accordions.measurementsOrder.filter(k => sectionDefs[k]) : ['current', 'body'];
        order = order.filter(k => k !== 'chart');
        ['current', 'body'].forEach(k => { if (!order.includes(k)) order.push(k); });
        const sectionsHtml = order.map(secKey => {
            const def = sectionDefs[secKey], collapsed = !!DB.settings[def.collapsedKey];
            return `<div class="card activity-card measure-section-card${collapsed ? ' collapsed' : ''}" data-measure-section="${secKey}"><div class="activity-card-header" onclick="toggleMeasureSection('${secKey}')"><div class="activity-card-title">${def.title}</div><button type="button" class="icon-toggle-btn" aria-label="${collapsed ? 'Развернуть' : 'Свернуть'}" onclick="event.stopPropagation(); toggleMeasureSection('${secKey}')">${chevron(collapsed)}</button></div><div class="activity-card-body" style="${collapsed ? 'display:none;' : ''}">${def.body}</div></div>`;
        }).join('');

        let listHtml = '';
        if (!sorted.length) {
            listHtml = `<div class="empty-state"><span class="icon">📏</span><div class="title">Пока нет замеров</div><div style="margin-bottom:14px;">Добавьте вес или обхваты — появится динамика.</div><button class="btn accent" onclick="openMeasurementForm()" style="max-width:280px;margin:0 auto;">+ Добавить замер</button></div>`;
        } else {
            const groupsMap = new Map();
            sorted.forEach(m => {
                const d = parseDateKey(m.date);
                let groupKey, label;
                if (measurementHistoryGroupMode === 'day') {
                    const dayKey = formatDateKey(d);
                    groupKey = 'day:' + dayKey;
                    label = d.toLocaleDateString('ru-RU', { weekday: 'long', day: 'numeric', month: 'long' });
                    label = label.charAt(0).toUpperCase() + label.slice(1);
                } else if (measurementHistoryGroupMode === 'month') {
                    groupKey = 'month:' + m.date.slice(0, 7);
                    label = d.toLocaleDateString('ru-RU', { month: 'long', year: 'numeric' });
                    label = label.charAt(0).toUpperCase() + label.slice(1);
                } else {
                    const mondayKey = formatDateKey(startOfWeekMonday(d));
                    groupKey = 'week:' + mondayKey;
                    label = 'Неделя · ' + formatWeekRange(mondayKey);
                }
                if (!groupsMap.has(groupKey)) groupsMap.set(groupKey, { key: groupKey, label, records: [] });
                groupsMap.get(groupKey).records.push(m);
            });
            const collapsedMap = DB.settings.measurementHistoryCollapsed && typeof DB.settings.measurementHistoryCollapsed === 'object' ? DB.settings.measurementHistoryCollapsed : {};
            const historyCollapsed = !!DB.settings.measurementsHistoryCollapsed;
            const groupModeLabel = measurementHistoryGroupMode === 'day' ? 'дням' : (measurementHistoryGroupMode === 'week' ? 'неделям' : 'месяцам');
            listHtml = `<section class="measure-history-section"><div class="measure-history-toolbar"><div class="measure-history-title-wrap"><div class="measure-history-heading">История <span>${sorted.length}</span></div><div class="measure-history-subtitle">Группировка по ${groupModeLabel}</div></div><div class="measure-history-controls"><div class="measure-history-switch" role="group" aria-label="Группировка истории"><button type="button" class="${measurementHistoryGroupMode === 'day' ? 'active' : ''}" aria-pressed="${measurementHistoryGroupMode === 'day'}" onclick="setMeasurementHistoryGroupMode('day')">Дни</button><button type="button" class="${measurementHistoryGroupMode === 'week' ? 'active' : ''}" aria-pressed="${measurementHistoryGroupMode === 'week'}" onclick="setMeasurementHistoryGroupMode('week')">Недели</button><button type="button" class="${measurementHistoryGroupMode === 'month' ? 'active' : ''}" aria-pressed="${measurementHistoryGroupMode === 'month'}" onclick="setMeasurementHistoryGroupMode('month')">Месяцы</button></div></div></div><div class="measure-history-content" style="${historyCollapsed ? 'display:none;' : ''}">`;
            listHtml += [...groupsMap.values()].map(g => {
                // Newest first within group (by date desc, then id desc) — same order as overall list and as history
                g.records.sort((a, b) => {
                    const da = parseDateKey(a.date).getTime(), db = parseDateKey(b.date).getTime();
                    return db !== da ? db - da : (Number(b.id) || 0) - (Number(a.id) || 0);
                });
                const collapsed = !!collapsedMap[g.key];
                const rows = g.records.map((m, idx) => {
                    const extras = [];
                    MEASURE_METRICS.forEach(meta => { if (meta.key !== 'weight' && typeof m[meta.key] === 'number' && m[meta.key] > 0) extras.push(`${meta.label}: ${formatMetricNum(m[meta.key], meta.key)}`); });
                    const activeVal = typeof m[key] === 'number' && m[key] > 0 ? m[key] : null;
                    const prefix = g.records.length > 1 ? `<span class="measure-item-index">${idx + 1}.</span>` : '';
                    const valueText = activeVal !== null
                        ? `${formatMetricNum(activeVal, key)} ${active.unit}${key !== 'weight' && typeof m.weight === 'number' ? ` · ${formatMetricNum(m.weight, 'weight')} кг` : ''}`
                        : (typeof m.weight === 'number' ? `${formatMetricNum(m.weight, 'weight')} кг` : (extras.length ? extras[0] : 'замер'));
                    const mainHtml = `<div class="measure-item-main">${prefix}${valueText}</div>`;
                    const extraLine = extras.filter((_, i) => !(activeVal !== null && key !== 'weight' && i === 0 && extras[0].startsWith(active.label))).join(' · ');
                    const isChecked = measurementsSelectedIds.has(m.id);
                    if (measurementsSelectionMode) return `<div class="measure-item" onclick="toggleMeasurementSelection(${m.id})" style="cursor:pointer;"><div class="bulk-checkbox ${isChecked ? 'checked' : ''}" style="margin-right:8px;"></div><div class="measure-item-info">${mainHtml}${extraLine || m.notes ? `<div class="measure-item-extra">${extraLine}${extraLine && m.notes ? ' · ' : ''}${m.notes ? escapeHtml(m.notes) : ''}</div>` : ''}</div></div>`;
                    return `<div class="measure-item"><div class="measure-item-info" style="cursor:pointer;" onclick="openMeasurementForm(${m.id})">${mainHtml}<div class="measure-item-date">${parseDateKey(m.date).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short', year: 'numeric' })}</div>${extraLine || m.notes ? `<div class="measure-item-extra">${extraLine}${extraLine && m.notes ? ' · ' : ''}${m.notes ? escapeHtml(m.notes) : ''}</div>` : ''}</div><div class="measure-item-actions"><button class="icon-btn" onclick="event.stopPropagation(); openMeasurementForm(${m.id})" aria-label="Изменить">✏️</button><button class="icon-btn" onclick="event.stopPropagation(); deleteMeasurement(${m.id})" aria-label="Удалить">🗑</button></div></div>`;
                }).join('');
                return `<section class="measure-history-group ${collapsed ? 'collapsed' : ''}"><button type="button" class="measure-history-group-header" onclick="toggleMeasurementHistoryGroup('${g.key}')"><span class="measure-history-group-title">${g.label}</span><span class="measure-history-group-meta">${g.records.length} ${pluralMeasurements(g.records.length)}</span></button><div class="measure-history-group-body" style="${collapsed ? 'display:none;' : ''}">${rows}</div></section>`;
            }).join('') + '</div></section>';
        }
        c.innerHTML = `${measurementsSelectionMode || !sorted.length ? '' : '<button class="btn accent" onclick="openMeasurementForm()" style="margin-top:0;margin-bottom:12px;">+ Добавить замер</button>'}${tabsHtml}<div id="measurements-sections">${sectionsHtml}</div>${listHtml}`;
        try {
            c.querySelectorAll('#measurements-sections .measure-section-card').forEach(el => initDragAndDrop(el, { containerSelector: '#measurements-sections', itemSelector: '.measure-section-card', dbKey: 'measurementsOrder' }));
        } catch (e) { console.warn('[measure drag]', e); }
        c.querySelectorAll('.weight-chart-svg .dot').forEach(dot => {
            const showPoint = () => {
                const svg = dot.closest('.weight-chart-svg');
                if (!svg) return;
                let tip = svg.parentElement.querySelector('.measure-chart-point-tip');
                if (!tip) { tip = document.createElement('div'); tip.className = 'measure-chart-point-tip'; svg.parentElement.appendChild(tip); }
                const meta = getMeasureMetric(key);
                tip.textContent = `${formatMetricNum(Number(dot.dataset.measureValue), key)} ${meta.unit} · ${parseDateKey(dot.dataset.measureDate).toLocaleDateString('ru-RU', {day:'numeric', month:'long', year:'numeric'})}`;
            };
            dot.addEventListener('click', showPoint);
            dot.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showPoint(); } });
        });
        const existingBar = document.getElementById('measurements-bulk-bar');
        if (existingBar) existingBar.remove();
        if (measurementsSelectionMode && measurementsSelectedIds.size > 0) {
            const bar = document.createElement('div'); bar.className = 'bulk-action-bar'; bar.id = 'measurements-bulk-bar';
            bar.innerHTML = `<button class="btn danger small" onclick="deleteSelectedMeasurements()" style="width:100%;">Удалить ${measurementsSelectedIds.size}</button>`;
            document.body.appendChild(bar);
        }
    } catch(e) {
        console.error('[renderMeasurements]', e);
        c.innerHTML = '<div class="empty-state"><span class="icon">⚠️</span><div class="title">Ошибка</div>' + escapeHtml(String(e.message || e)) + '</div>';
    }
}
/* @ft-end b048 */

/* @ft-start b049 */
function openMeasurementGoalEditor(metricKey) {
    const meta = getMeasureMetric(metricKey);
    if (!meta) return;
    const goals = (DB.settings.measurementGoals && typeof DB.settings.measurementGoals === 'object') ? DB.settings.measurementGoals : {};
    const current = typeof goals[metricKey] === 'number' ? goals[metricKey] : '';
    document.getElementById('measurement-goal-editor-overlay')?.remove();
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay';
    ov.id = 'measurement-goal-editor-overlay';
    ov.innerHTML = `<div class="notif-side-sheet" role="dialog" aria-modal="true" aria-labelledby="measure-goal-editor-title">
        <div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div>
        <h2 class="sheet-title" id="measure-goal-editor-title">Цель: ${meta.label.toLowerCase()}</h2>
        <div class="measure-goal-editor-hint">Укажите желаемое значение в ${meta.unit}</div>
        <input type="number" id="measurement-goal-input" class="input" inputmode="decimal" step="${meta.step}" min="0" max="${meta.max}" placeholder="Например, ${metricKey === 'weight' ? '72' : '90'}" value="${current}">
        <div class="measure-goal-editor-actions"><button type="button" class="btn secondary" id="measure-goal-cancel">Отмена</button><button type="button" class="btn accent" id="measure-goal-save">Сохранить</button></div>
        ${current !== '' ? `<button type="button" class="measure-goal-remove" id="measure-goal-remove">Убрать цель</button>` : ''}
    </div>`;
    document.body.appendChild(ov);
    const finish = () => {
        const s = ov.querySelector('.notif-side-sheet');
        if (s) s.style.transform = 'translateX(100%)';
        ov.style.opacity = '0';
        setTimeout(() => { try { ov.remove(); } catch(e) {} }, 200);
    };
    ov._ftCloseGoal = finish;
    const cancelBtn = ov.querySelector('#measure-goal-cancel');
    const saveBtn = ov.querySelector('#measure-goal-save');
    const removeBtn = ov.querySelector('#measure-goal-remove');
    if (cancelBtn) cancelBtn.onclick = (e) => { e.preventDefault(); finish(); };
    if (saveBtn) saveBtn.onclick = (e) => { e.preventDefault(); saveMeasurementGoalValue(metricKey); };
    if (removeBtn) removeBtn.onclick = (e) => { e.preventDefault(); removeMeasurementGoal(metricKey); finish(); };
    ov.addEventListener('click', e => { if (e.target === ov) finish(); });
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov, finish);
    setTimeout(() => { const input = document.getElementById('measurement-goal-input'); if (input) input.focus(); }, 80);
}
function closeMeasurementGoalEditor() {
    const ov = document.getElementById('measurement-goal-editor-overlay');
    if (!ov) return;
    if (typeof ov._ftCloseGoal === 'function') {
        ov._ftCloseGoal();
    } else {
        ov.remove();
    }
}
function saveMeasurementGoalValue(metricKey) {
    const meta = getMeasureMetric(metricKey);
    const input = document.getElementById('measurement-goal-input');
    const value = Number(String(input ? input.value : '').replace(',', '.'));
    if (!Number.isFinite(value) || value <= 0 || value > meta.max) { showToast('Введите корректное значение цели'); return; }
    DB.settings.measurementGoals = { ...(DB.settings.measurementGoals || {}), [metricKey]: value };
    saveDB('settings');
    closeMeasurementGoalEditor();
    renderMeasurements();
    showToast('Цель сохранена');
}
function removeMeasurementGoal(metricKey) {
    if (!DB.settings.measurementGoals) return;
    const old = DB.settings.measurementGoals[metricKey];
    delete DB.settings.measurementGoals[metricKey];
    saveDB('settings');
    renderMeasurements();
    showUndoToast('Цель убрана', () => { if (old !== undefined && DB.settings.measurementGoals[metricKey] === undefined) { DB.settings.measurementGoals[metricKey] = old; saveDB('settings'); renderMeasurements(); } });
}
function toggleMeasurementGoalPanel() {
    DB.settings.measurementGoalCollapsed = !DB.settings.measurementGoalCollapsed;
    saveDB('settings');
    renderMeasurements();
}

function openMeasurementForm(editId) {
    editingMeasurementId = (editId !== undefined && editId !== null) ? editId : null;
    const existing = editingMeasurementId ? DB.measurements.find(m => m.id === editingMeasurementId) : null;
    const today = new Date();
    const dateStr = existing ? (existing.date || formatDateKey(today)) : formatDateKey(today);
    const nVal = existing && existing.notes ? escapeHtml(existing.notes) : '';

    const wMeta = getMeasureMetric('weight');
    const wVal = existing && typeof existing.weight === 'number' ? existing.weight : '';
    const body = MEASURE_METRICS.filter(m => m.key !== 'weight');
    let filledBody = 0;
    body.forEach(m => {
        if (existing && typeof existing[m.key] === 'number' && existing[m.key] > 0) filledBody++;
    });
    // Размеры тела: раскрыты, если уже есть значения или выбран не вес
    const openBody = filledBody > 0 || (measurementsActiveMetric && measurementsActiveMetric !== 'weight');

    let bodyRows = '';
    for (let i = 0; i < body.length; i += 2) {
        const a = body[i];
        const b = body[i + 1];
        const aVal = existing && typeof existing[a.key] === 'number' ? existing[a.key] : '';
        const aHtml = `<div class="form-col"><label>${a.label} (${a.unit})</label><input type="number" id="m-${a.key}" class="input" inputmode="decimal" step="${a.step}" min="0" max="${a.max}" placeholder="—" value="${aVal}"></div>`;
        let bHtml = '';
        if (b) {
            const bVal = existing && typeof existing[b.key] === 'number' ? existing[b.key] : '';
            bHtml = `<div class="form-col"><label>${b.label} (${b.unit})</label><input type="number" id="m-${b.key}" class="input" inputmode="decimal" step="${b.step}" min="0" max="${b.max}" placeholder="—" value="${bVal}"></div>`;
        }
        bodyRows += `<div class="form-row">${aHtml}${bHtml}</div>`;
    }

    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay';
    ov.id = 'measurement-form-overlay';
    ov.innerHTML = `
    <div class="notif-side-sheet measure-form-sheet">
        <div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div>
        <h2 class="sheet-title">${existing ? 'Редактировать замер' : 'Новый замер'}</h2>
        <div class="measure-form-scroll">
            <label class="measure-form-label">Дата</label>
            <input type="date" id="m-date" class="input" value="${dateStr}">

            <label class="measure-form-label">Вес (${wMeta.unit})</label>
            <input type="number" id="m-weight" class="input" inputmode="decimal" step="${(DB.settings && DB.settings.roundWeight) ? '0.1' : '0.001'}" min="0" max="${wMeta.max}" placeholder="Например: 72.150" value="${wVal}">
            ${(Array.isArray(DB.measurements) && DB.measurements.length) ? '<div class="measure-repeat-row"><span class="measure-repeat-hint">Быстрый ввод</span><button type="button" class="measure-repeat-btn" id="m-fill-prev-btn" onclick="fillPreviousMeasurements()"><span class="measure-repeat-icon">↶</span><span>Подставить предыдущие значения</span></button></div>' : ''}

            <details class="measure-body-details" id="m-body-details" ${openBody ? 'open' : ''}>
                <summary class="measure-body-summary">
                    <span>📏 Размеры тела</span>
                    <span class="measure-body-summary-meta" id="m-body-count">${filledBody > 0 ? filledBody + ' заполнено' : 'по желанию'}</span>
                </summary>
                <div class="measure-body-fields">
                    ${bodyRows}
                </div>
            </details>

            <label class="measure-form-label">Заметка</label>
            <textarea id="m-notes" class="input" placeholder="Как самочувствие?" style="min-height:56px;">${nVal}</textarea>
        </div>
        <div class="measure-form-actions">
            <button class="btn accent" onclick="saveMeasurement()" style="margin-top:0;">💾 Сохранить</button>
            <button class="btn ghost" onclick="closeMeasurementForm(); notifyCancelled();" style="margin-top:0;">Отмена</button>
        </div>
    </div>`;
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) closeMeasurementForm(); });

    // Обновление счётчика заполненных размеров
    const updateBodyCount = () => {
        let n = 0;
        body.forEach(m => {
            const el = document.getElementById('m-' + m.key);
            const v = el ? parseFloat(el.value) : NaN;
            if (!isNaN(v) && v > 0) n++;
        });
        const meta = document.getElementById('m-body-count');
        if (meta) meta.textContent = n > 0 ? (n + ' заполнено') : 'по желанию';
    };
    body.forEach(m => {
        const el = document.getElementById('m-' + m.key);
        if (el) el.addEventListener('input', updateBodyCount);
    });

    // Фокус: вес или раскрытый размер
    try {
        const wantBody = measurementsActiveMetric && measurementsActiveMetric !== 'weight';
        if (wantBody) {
            const details = document.getElementById('m-body-details');
            if (details) details.open = true;
        }
        const focusId = wantBody ? ('m-' + measurementsActiveMetric) : 'm-weight';
        const el = document.getElementById(focusId);
        if (el) setTimeout(() => {
            try {
                el.focus();
                // Прокрутить к полю внутри scroll-области
                el.scrollIntoView({ block: 'center', behavior: 'smooth' });
            } catch(e) {}
        }, 250);
    } catch(e) {}
}
function closeMeasurementForm() { editingMeasurementId = null; const ov = document.getElementById('measurement-form-overlay'); if (ov) ov.remove(); }
/** Подставить последние известные вес и обхваты в форму замера. */
function fillPreviousMeasurements() {
    if (!Array.isArray(DB.measurements) || !DB.measurements.length) {
        showToast('Пока нет прошлых замеров');
        return;
    }
    const sorted = [...DB.measurements].sort((a, b) => {
        const da = parseDateKey(a.date).getTime();
        const db = parseDateKey(b.date).getTime();
        if (da !== db) return db - da;
        return (b.id || 0) - (a.id || 0);
    });
    // Для каждого поля — последнее ненулевое значение (можно из разных дней)
    let filled = 0;
    MEASURE_METRICS.forEach(meta => {
        const el = document.getElementById('m-' + meta.key);
        if (!el) return;
        if (el.value && parseFloat(el.value) > 0) return; // не затираем уже введённое
        for (const m of sorted) {
            if (typeof m[meta.key] === 'number' && m[meta.key] > 0) {
                el.value = String(m[meta.key]);
                filled++;
                break;
            }
        }
    });
    // Открыть блок размеров, если что-то подставили
    const details = document.getElementById('m-body-details');
    if (details && filled > 0) details.open = true;
    // Обновить счётчик
    try {
        let n = 0;
        MEASURE_METRICS.filter(m => m.key !== 'weight').forEach(meta => {
            const el = document.getElementById('m-' + meta.key);
            const v = el ? parseFloat(el.value) : NaN;
            if (!isNaN(v) && v > 0) n++;
        });
        const metaEl = document.getElementById('m-body-count');
        if (metaEl) metaEl.textContent = n > 0 ? (n + ' заполнено') : 'по желанию';
    } catch (e) {}
    showToast(filled > 0 ? (`↩ Подставлено полей: ${filled}`) : 'Нечего подставлять — поля уже заполнены');
}
function saveMeasurement() {
    const dateVal = document.getElementById('m-date').value;
    const notesVal = (document.getElementById('m-notes') && document.getElementById('m-notes').value.trim()) || '';
    if (!dateVal) { showToast('Укажите дату'); return; }
    const fields = { date: dateVal };
    let anyValue = !!notesVal;
    MEASURE_METRICS.forEach(meta => {
        const el = document.getElementById('m-' + meta.key);
        const raw = el ? parseFloat(el.value) : NaN;
        if (!isNaN(raw) && raw > 0) {
            fields[meta.key] = raw;
            anyValue = true;
        } else {
            fields[meta.key] = undefined;
        }
    });
    if (!anyValue) { showToast('Укажите хотя бы одно значение'); return; }
    if (notesVal) fields.notes = notesVal; else fields.notes = undefined;
    if (editingMeasurementId) {
        const rec = DB.measurements.find(m => m.id === editingMeasurementId);
        if (!rec) { showToast('Запись не найдена'); closeMeasurementForm(); return; }
        Object.keys(fields).forEach(k => {
            if (fields[k] === undefined) delete rec[k];
            else rec[k] = fields[k];
        });
        // Удалить устаревшие числовые поля метрик, если очищены
        MEASURE_METRICS.forEach(meta => {
            if (fields[meta.key] === undefined) delete rec[meta.key];
        });
        saveDB('measurements');
        closeMeasurementForm();
        renderMeasurements();
        updateNotifGrabber(); showToast('✅ Замер обновлён');
    } else {
        const rec = { id: Date.now(), date: dateVal };
        MEASURE_METRICS.forEach(meta => {
            if (typeof fields[meta.key] === 'number' && fields[meta.key] > 0) rec[meta.key] = fields[meta.key];
        });
        if (notesVal) rec.notes = notesVal;
        DB.measurements.push(rec);
        saveDB('measurements');
        closeMeasurementForm();
        renderMeasurements();
        updateNotifGrabber(); showToast('✅ Замер сохранён');
    }
}
async function deleteMeasurement(id) {
    if (!await customConfirm('Удалить этот замер?', { danger: true, okText: '🗑 Удалить' })) return;
    const idx = DB.measurements.findIndex(m => m.id === id);
    if (idx < 0) return;
    const removed = DB.measurements[idx];
    DB.measurements.splice(idx, 1);
    saveDB('measurements');
    renderMeasurements();
    showUndoToast('Замер удалён', () => { if (!DB.measurements.some(x => x.id === removed.id)) DB.measurements.splice(idx, 0, removed); saveDB('measurements'); renderMeasurements(); showToast('Восстановлено'); });
}
/* @ft-end b049 */

/* @ft-start b051 */
function toggleMeasureSection(secKey) {
    const map = {
        current: 'measurementsCurrentCollapsed',
        body: 'measurementsBodyCollapsed',
        chart: 'measurementsChartCollapsed'
    };
    const sk = map[secKey];
    if (!sk) return;
    DB.settings[sk] = !DB.settings[sk];
    saveDB('settings');
    renderMeasurements();
}
function getMeasurementsCardsOnScreen() {
    return Array.from(document.querySelectorAll('#measurements-sections .measure-section-card'));
}
function getMeasurementsBulkToggleLabel() {
    const anyOpen = !DB.settings.measurementsCurrentCollapsed || !DB.settings.measurementsBodyCollapsed || !DB.settings.measurementsHistoryCollapsed;
    return anyOpen ? 'Свернуть все разделы' : 'Развернуть все разделы';
}
function toggleAllMeasurementsCards() {
    const anyOpen = !DB.settings.measurementsCurrentCollapsed || !DB.settings.measurementsBodyCollapsed || !DB.settings.measurementsHistoryCollapsed;
    const collapse = anyOpen;
    DB.settings.measurementsCurrentCollapsed = collapse;
    DB.settings.measurementsBodyCollapsed = collapse;
    DB.settings.measurementsHistoryCollapsed = collapse;
    saveDB('settings');
    renderMeasurements();
    showToast(collapse ? 'Все разделы свёрнуты' : 'Все разделы развёрнуты');
}
function openMeasurementsActions() {
    const ov = document.createElement('div');
    ov.className = 'notif-side-overlay action-menu-overlay';
    const metricKey = measurementsActiveMetric || 'weight';
    const goals = (DB.settings && DB.settings.measurementGoals && typeof DB.settings.measurementGoals === 'object') ? DB.settings.measurementGoals : {};
    const hasGoal = typeof goals[metricKey] === 'number';
    const goalBtnLabel = hasGoal ? '🎯 Изменить цель' : '🎯 Задать цель';
    ov.innerHTML = `<div class="notif-side-sheet"><div class="notif-side-grabber"><div class="notif-side-grabber-bar"></div></div><h2 class="sheet-title">Действия</h2>
        <button class="btn accent" onclick="closeTopSheet(); if(measurementsSelectionMode) exitMeasurementsBulkMode(); openMeasurementForm();">+ Добавить замер</button>
        <button class="btn ghost" onclick="closeTopSheet(); openMeasurementGoalEditor('${metricKey}');">${goalBtnLabel}</button>
        <button class="btn ghost" onclick="closeTopSheet(); toggleAllMeasurementsCards();">${getMeasurementsBulkToggleLabel()}</button>
        <button class="btn ghost" onclick="closeTopSheet(); ${measurementsSelectionMode ? 'exitMeasurementsBulkMode()' : 'enterMeasurementsBulkMode()'};">${measurementsSelectionMode ? 'Отменить выбор' : 'Выбрать'}</button>
        <button class="btn ghost" onclick="closeTopSheet(); renderMeasurements(); showToast('Обновлено');">Обновить</button>
        <button class="btn ghost" onclick="openGlobalSettingsFrom('screen-measurements')">⚙️ Общие настройки</button>
        ${DB.measurements.length > 0 ? `<button class="btn danger" onclick="closeTopSheet(); deleteAllMeasurements();">Удалить все (${DB.measurements.length})</button>` : ''}
        <button class="btn sheet-btn-cancel" onclick="closeTopSheetCancel()">Отмена</button></div>`;
    decorateActionMenu(ov, 'Замеры');
    document.body.appendChild(ov);
    setupSideSwipe(ov.querySelector('.notif-side-sheet'), ov);
    ov.addEventListener('click', (e) => { if (e.target === ov) ov.remove(); });
}
function enterMeasurementsBulkMode() { measurementsSelectionMode = true; measurementsSelectedIds = new Set(); renderMeasurements(); }
function exitMeasurementsBulkMode() { measurementsSelectionMode = false; measurementsSelectedIds = new Set(); const bar = document.getElementById('measurements-bulk-bar'); if (bar) bar.remove(); renderMeasurements(); }
function toggleMeasurementSelection(id) { if (measurementsSelectedIds.has(id)) measurementsSelectedIds.delete(id); else measurementsSelectedIds.add(id); renderMeasurements(); }
async function deleteSelectedMeasurements() {
    const ids = [...measurementsSelectedIds];
    if (ids.length === 0) return;
    if (!await customConfirm(`Удалить ${ids.length} замеров?`, { danger: true, okText: 'Удалить' })) return;
    const originalOrder = DB.measurements.slice();
    const removed = [];
    DB.measurements = DB.measurements.filter(m => { if (measurementsSelectedIds.has(m.id)) { removed.push(m); return false; } return true; });
    saveDB('measurements');
    measurementsSelectionMode = false; measurementsSelectedIds = new Set();
    renderMeasurements();
    showUndoToast(`Удалено ${removed.length} замеров`, () => { restoreDeletedRows("measurements", originalOrder, removed); saveDB('measurements'); renderMeasurements(); showToast('Восстановлено'); });
}
async function deleteAllMeasurements() {
    if (DB.measurements.length === 0) return;
    if (!await customConfirm(`Удалить все ${DB.measurements.length} замеров?`, { danger: true, okText: 'Удалить всё' })) return;
    const backup = [...DB.measurements];
    DB.measurements = [];
    saveDB('measurements'); renderMeasurements();
    showUndoToast(`Удалено ${backup.length} замеров`, () => { restoreDeletedRows("measurements", backup, backup); saveDB('measurements'); renderMeasurements(); showToast('Восстановлено'); });
}
/* @ft-end b051 */
