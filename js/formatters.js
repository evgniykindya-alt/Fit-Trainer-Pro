/* Date, display and exercise helpers. */
function getTodayKey() { const d = new Date().getDay(); return ['sun','mon','tue','wed','thu','fri','sat'][d]; }
function formatDateKey(d) { 
    try {
        if (!(d instanceof Date) || isNaN(d.getTime())) return '1970-01-01';
        const y = d.getFullYear(); const m = String(d.getMonth() + 1).padStart(2, '0'); const dd = String(d.getDate()).padStart(2, '0'); return `${y}-${m}-${dd}`;
    } catch(e) { return '1970-01-01'; }
}
function parseDateKey(key) {
    if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return new Date();
    const [y, m, d] = key.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    return isNaN(date.getTime()) ? new Date() : date;
}
function addDays(date, n) { const d = new Date(date); d.setDate(d.getDate() + n); return d; }
function startOfWeekMonday(date) { const d = new Date(date); d.setHours(0,0,0,0); const day = d.getDay(); const diff = (day === 0 ? -6 : 1 - day); d.setDate(d.getDate() + diff); return d; }
function formatWeekRange(startKey) {
    const start = parseDateKey(startKey); const end = addDays(start, 6);
    const months = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек'];
    if (start.getMonth() === end.getMonth()) return `${start.getDate()}–${end.getDate()} ${months[end.getMonth()]}`;
    return `${start.getDate()} ${months[start.getMonth()]} – ${end.getDate()} ${months[end.getMonth()]}`;
}
function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function formatTime(s) {
    s = Math.max(0, Math.floor(s || 0));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    if (h > 0) return `${h}:${m.toString().padStart(2,'0')}:${sec.toString().padStart(2,'0')}`;
    return `${m.toString().padStart(2,'0')}:${sec.toString().padStart(2,'0')}`;
}
function formatClock(d) { return d.getHours().toString().padStart(2,'0') + ':' + d.getMinutes().toString().padStart(2,'0'); }
function formatDate(d) { const months = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек']; return `${d.getDate()} ${months[d.getMonth()]}, ${formatClock(d)}`; }
function formatShortDate(d) { const months = ['янв','фев','мар','апр','май','июн','июл','авг','сен','окт','ноя','дек']; return `${d.getDate()} ${months[d.getMonth()]}`; }
function pluralDays(n) { const m10 = n % 10, m100 = n % 100; if (m10 === 1 && m100 !== 11) return 'день'; if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'дня'; return 'дней'; }
function pluralWeeks(n) { const m10 = n % 10, m100 = n % 100; if (m10 === 1 && m100 !== 11) return 'неделя'; if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'недели'; return 'недель'; }
function pluralApproaches(n) { const m10 = n % 10, m100 = n % 100; if (m10 === 1 && m100 !== 11) return 'подход'; if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'подхода'; return 'подходов'; }
function pluralReps(n) { const m10 = n % 10, m100 = n % 100; if (m10 === 1 && m100 !== 11) return 'повторение'; if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'повторения'; return 'повторений'; }
function pluralMinutes(n) { const m10 = n % 10, m100 = n % 100; if (m10 === 1 && m100 !== 11) return 'минута'; if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'минуты'; return 'минут'; }
function pluralWorkouts(n) { const m10 = n % 10, m100 = n % 100; if (m10 === 1 && m100 !== 11) return 'тренировка'; if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'тренировки'; return 'тренировок'; }
function pluralMeasurements(n) { const m10 = n % 10, m100 = n % 100; if (m10 === 1 && m100 !== 11) return 'замер'; if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return 'замера'; return 'замеров'; }
function getExerciseNumber(exercises, i) { let n = 0; for (let j = 0; j <= i; j++) if (exercises[j] && exercises[j].kind === 'exercise') n++; return n; }
function getTotalExerciseCount(exercises) { return exercises.filter(e => e && e.kind === 'exercise').length; }
function getTotalRestTime(exercises) { return exercises.filter(e => e && e.kind === 'rest' && e.duration).reduce((s, e) => s + (e.duration || 0), 0); }
function findPrevExerciseIndex(exercises, fromIndex) { for (let i = fromIndex - 1; i >= 0; i--) if (exercises[i] && exercises[i].kind === 'exercise') return i; return -1; }
function findNextElement(exercises, fromIndex) { for (let i = fromIndex + 1; i < exercises.length; i++) if (exercises[i]) return { el: exercises[i], idx: i }; return null; }
function getExerciseOriginalIndices(r) {
    const names = Array.isArray(r && r.exerciseNames) ? r.exerciseNames : [];
    if (Array.isArray(r && r.exerciseOriginalIndices) && r.exerciseOriginalIndices.length === names.length) return r.exerciseOriginalIndices;
    const sr = (r && r.setResults && typeof r.setResults === 'object') ? r.setResults : {};
    const keys = Object.keys(sr).filter(k => /^\d+$/.test(k)).map(k => parseInt(k, 10)).sort((a, b) => a - b);
    if (keys.length === names.length) return keys;
    return names.map((_, i) => i);
}
function getExerciseTypes(r) {
    if (Array.isArray(r && r.exerciseTypes) && r.exerciseTypes.length === (r.exerciseNames || []).length) return r.exerciseTypes;
    return null;
}
function estimateWorkoutDuration(w) {
    if (!w || !Array.isArray(w.exercises)) return 0;
    let total = 0;
    const exCount = w.exercises.filter(e => e && e.kind === 'exercise').length;
    const useWorkoutSettings = workoutUsesPersonalSettings(w);
    const cdOn = (useWorkoutSettings && w.settings && w.settings.countdown !== undefined) ? w.settings.countdown : DB.settings.countdown;
    const cdDur = (useWorkoutSettings && w.settings && w.settings.countdownDuration) || DB.settings.countdownDuration || 3;
    if (cdOn) total += exCount * cdDur;
    w.exercises.forEach(el => {
        if (!el) return;
        if (el.kind === 'warmup') { if (el.mode === 'free') return; total += (el.duration || 180); return; }
        if (el.kind === 'rest') { if (el.duration) total += el.duration; }
        else if (el.kind === 'exercise') {
            if (el.type === 'time') total += (el.estimatedDuration || 60);
            else if (el.type === 'timer') total += (el.timerDuration || 60);
            else if (el.type === 'reps') total += (el.targetReps || 10) * 3;
            else if (el.type === 'sets') {
                const sets = el.setsCount || 3;
                const perSet = el.setMode === 'time' ? (el.setDuration || 45) : (el.targetReps || 10) * 3;
                total += (Array.isArray(el.setTargets)&&el.setMode!=='time'?FTCore.setGoals(el).reduce((a,b)=>a+b,0)*3:sets * perSet) + (sets - 1) * (el.restBetweenSets || 60);
            }
        }
    });
    return total;
}


// Full words prevent speech engines from pronouncing abbreviation punctuation.
function formatSpokenElapsed(seconds, countdown = false) {
    const total = Math.max(0, Math.floor(Number(seconds) || 0));
    const minutes = Math.floor(total / 60), secs = total % 60;
    const unit = (n, forms) => {
        const last = n % 10, lastTwo = n % 100;
        const form = last === 1 && lastTwo !== 11 ? 0 : last >= 2 && last <= 4 && (lastTwo < 12 || lastTwo > 14) ? 1 : 2;
        const number = n === 1 ? 'одна' : n === 2 ? 'две' : n;
        return number + ' ' + forms[form];
    };
    const first = minutes || secs;
    const singular = first % 10 === 1 && first % 100 !== 11;
    const parts = [];
    if (minutes) parts.push(unit(minutes, ['минута','минуты','минут']));
    if (secs || !minutes) parts.push(unit(secs, ['секунда','секунды','секунд']));
    return (countdown ? (singular ? 'осталась ' : 'осталось ') : (singular ? 'прошла ' : 'прошло ')) + parts.join(' ');
}
