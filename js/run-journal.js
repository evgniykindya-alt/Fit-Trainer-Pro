/* Versioned active-session journal. A tombstone prevents resurrecting a cleared session. */
const FTRunJournal = (() => {
    function normalize(value) {
        if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
        if (value.journalVersion === 1) return Number.isSafeInteger(value.revision) && value.revision >= 0 && (value.snapshot === null || value.snapshot && typeof value.snapshot === 'object' && !Array.isArray(value.snapshot)) ? value : null;
        return value.workoutId ? {journalVersion:1, revision:Number.isSafeInteger(value.savedAt) && value.savedAt >= 0 ? value.savedAt : 0, snapshot:value} : null;
    }
    function latest(a,b) { a=normalize(a); b=normalize(b); return !a ? b : !b ? a : a.revision === b.revision ? (b.snapshot === null ? b : a) : a.revision > b.revision ? a : b; }
    function next(previous,snapshot,now=Date.now()) { return {journalVersion:1,revision:Math.max(now,(normalize(previous)?.revision||0)+1),snapshot}; }
    // A page-local duration clock. Wall time is only a sleep fallback while hidden.
    function createClock(wall, mono, hidden = false) {
        let lastWall = wall, lastMono = mono, value = 1, wasHidden = hidden;
        return { sample(w, m, nextHidden = wasHidden) {
            const md = Number.isFinite(m) && Number.isFinite(lastMono) ? Math.max(0, m-lastMono) : 0;
            const wd = Number.isFinite(w) && Number.isFinite(lastWall) ? Math.max(0, w-lastWall) : 0;
            value += Math.max(md, wasHidden ? wd : 0);
            if (Number.isFinite(w)) lastWall = w;
            if (Number.isFinite(m)) lastMono = m;
            wasHidden = nextHidden;
            return value;
        }};
    }
    function elapsed(state,type,now) {
        const raw = Number(state[type+'ElapsedBeforePause']);
        const base = Number.isFinite(raw) ? Math.max(0, raw) : 0;
        const start = state[type+'StartTime'];
        if (!Number.isFinite(now)) return base;
        return base + (!state[type+'Paused'] && Number.isFinite(start) && start > 0 ? Math.max(0,now-start)/1000 : 0);
    }
    function countdownTokenMatches(session, token) { return !!session && session.phase === "countdown" && session.countdownToken === token && !session.countdownRestored && !session._menuOpen && !session._queueEditing; }
    function readyTargetMatches(current, session, index, element) {
        return !!current && current === session && current.phase === 'ready' && current.index === index && current.workout?.exercises?.[index] === element && !current._menuOpen && !current._queueEditing;
    }
    function finishedTargetMatches(current, session, index, set, start) {
        return !!current && current === session && current.phase === 'work' && current.index === index && current.currentSet === set && current.workStartTime === start && current.timerFinished && !current.workPaused && !current._menuOpen && !current._queueEditing;
    }
    function duration(saved,fallback) { return Number.isFinite(saved) && saved >= 0 ? saved : fallback; }
    function countdownRemaining(state, now, monotonicNow, allowSleep = true) {
        if (Number.isFinite(state.countdownRemainingMs)) return Math.max(0,state.countdownRemainingMs);
        if (Number.isFinite(state.countdownLastRemainingMs) && Number.isFinite(state.countdownLastMono) && Number.isFinite(monotonicNow) && monotonicNow >= state.countdownLastMono) {
            const monoDelta = monotonicNow - state.countdownLastMono;
            const wallDelta = Number.isFinite(now) && Number.isFinite(state.countdownLastWall) ? now - state.countdownLastWall : 0;
            // Wall time covers device sleep on platforms where performance.now stops.
            const remaining = Math.max(0, state.countdownLastRemainingMs - Math.max(monoDelta, allowSleep ? wallDelta : 0));
            state.countdownLastRemainingMs = remaining;
            state.countdownLastMono = monotonicNow;
            if (Number.isFinite(now)) state.countdownLastWall = now;
            return remaining;
        }
        if (Number.isFinite(state.countdownEndsAt) && Number.isFinite(now)) return Math.max(0, Math.min(state.countdownEndsAt-now, Number.isFinite(state.countdownTotalMs) ? state.countdownTotalMs : Infinity, Number.isFinite(state.countdownLastRemainingMs) ? state.countdownLastRemainingMs : Infinity));
        return (Number.isFinite(state.countdownValue) ? Math.max(0,state.countdownValue) : 0)*1000;
    }
    // A history write can finish before the active-session tombstone reaches disk.
    // Reconcile only exact workout/session identities, never name or date alone.
    function completedRecord(snapshot, history) {
        if (!snapshot || snapshot.startTime == null || snapshot.workoutId == null || !Array.isArray(history)) return null;
        const start = +new Date(snapshot.startTime);
        return Number.isFinite(start) ? history.find(r => r && r.startTime != null && r.workoutId != null && String(r.workoutId) === String(snapshot.workoutId) && +new Date(r.startTime) === start) || null : null;
    }
    function validSnapshot(saved, workout) {
        const nonnegative = n => Number.isFinite(n) && n >= 0;
        const map = (v, check) => v == null || (typeof v === 'object' && !Array.isArray(v) && Object.entries(v).every(([k,x]) => /^(0|[1-9]\d*)$/.test(k) && check(x)));
        const numbers = v => Array.isArray(v) && v.every(nonnegative);
        const numeric = ['workElapsedBeforePause','restElapsedBeforePause','warmupElapsedBeforePause','workDuration','restDuration','warmupDuration','countdownRemainingMs','totalWorkTime','currentExerciseWorkTime','lastSetElapsed','lastFinishedWorkElapsed','warmupSeconds','countdownValue'];
        return !!saved && (saved.restLog == null || ((v)=>Array.isArray(v) && v.every(e=>e && Number.isSafeInteger(e.index) && e.index>=0 && Number.isSafeInteger(e.set) && e.set>=1 && ['rest','water'].includes(e.kind) && typeof e.name==='string' && Number.isFinite(e.seconds) && e.seconds>=0))(saved.restLog)) && (saved.restResetSeconds == null || nonnegative(saved.restResetSeconds)) && (saved.deloadPercent == null || (nonnegative(saved.deloadPercent) && saved.deloadPercent <= 100)) && (saved.resetCountdownPhase == null || (saved.phase === 'countdown' && ['work','rest','warmup'].includes(saved.resetCountdownPhase))) &&
            (saved.warmupMode == null || ['timer','free'].includes(saved.warmupMode)) &&
            (saved.restPhase == null || ['normal','between-sets'].includes(saved.restPhase)) &&
            (saved.returnOrigin == null || (typeof saved.returnOrigin === 'object' && !Array.isArray(saved.returnOrigin) && typeof saved.returnOrigin.screen === 'string' && (saved.returnOrigin.calendar == null || Array.isArray(saved.returnOrigin.calendar) && saved.returnOrigin.calendar.length === 3 && saved.returnOrigin.calendar.every(Number.isInteger)))) &&
            (saved.smartSeen == null || Array.isArray(saved.smartSeen) && saved.smartSeen.every(v=>typeof v==='string')) &&
            map(saved.smartMeasured, v=>typeof v==='boolean') &&
            (saved.smartRestOffer == null || (typeof saved.smartRestOffer==='object' && !Array.isArray(saved.smartRestOffer) && Number.isSafeInteger(saved.smartRestOffer.index) && saved.smartRestOffer.index>=0 && Number.isSafeInteger(saved.smartRestOffer.set) && saved.smartRestOffer.set>=2 && nonnegative(saved.smartRestOffer.previous) && nonnegative(saved.smartRestOffer.actual) && nonnegative(saved.smartRestOffer.percent) && saved.smartRestOffer.percent<=100)) &&
            (saved.progressionSeen == null || Array.isArray(saved.progressionSeen) && saved.progressionSeen.every(v => typeof v === 'string')) &&
            (saved.removedExercises == null || Array.isArray(saved.removedExercises) && saved.removedExercises.every(v => v && typeof v === 'object' && !Array.isArray(v))) &&
            (saved.workoutNoteDraft == null || typeof saved.workoutNoteDraft === 'string') && numeric.every(k => saved[k] == null || Number.isFinite(saved[k]) && saved[k] >= 0) &&
            ['exerciseTimes','progressionSeen','removedExercises'].every(k => saved[k] == null || Array.isArray(saved[k])) &&
            map(saved.setResults, v => v === 'skipped' || numbers(v)) && map(saved.setGoalResults,v=>Array.isArray(v)&&v.every(n=>Number.isInteger(n)&&n>=1&&n<=999)) && map(saved.setWeights, numbers) && map(saved.exerciseNotes, v => typeof v === 'string') &&
            (saved.exerciseTimes == null || saved.exerciseTimes.every(v => v === -1 || nonnegative(v))) &&
            (saved.startTime == null || Number.isFinite(new Date(saved.startTime).getTime())) && ['ready','work','rest','countdown','warmup'].includes(saved.phase) &&
            Array.isArray(workout?.exercises) && workout.exercises.length > 0 &&
            Number.isInteger(saved.index ?? 0) && (saved.index ?? 0) >= 0 && ((saved.index ?? 0) < workout.exercises.length || (saved.phase === 'ready' && saved.index === workout.exercises.length)) &&
            Number.isSafeInteger(saved.currentSet ?? 1) && (saved.currentSet ?? 1) >= 1 &&
            (workout.exercises[saved.index ?? 0]?.type !== 'sets' || (saved.currentSet ?? 1) <= (workout.exercises[saved.index ?? 0].setsCount || 3)) &&
            ['isMuted','isDeload','isTemp','timerFinished','restFinished','warmupFinished','timerBeepPlayed','restBeepPlayed','warmupBeepPlayed','restBannerMode'].every(k => saved[k] == null || typeof saved[k] === 'boolean');
    }
    return {completedRecord,createClock,finishedTargetMatches,normalize,latest,next,elapsed,duration,countdownRemaining,validSnapshot,countdownTokenMatches,readyTargetMatches};
})();
if(typeof module !== 'undefined') module.exports=FTRunJournal;
