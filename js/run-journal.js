/* Versioned active-session journal. A tombstone prevents resurrecting a cleared session. */
const FTRunJournal = (() => {
    function normalize(value) {
        if (!value || typeof value !== 'object') return null;
        if (value.journalVersion === 1) return Number.isSafeInteger(value.revision) && value.revision >= 0 && (value.snapshot === null || value.snapshot && typeof value.snapshot === 'object' && !Array.isArray(value.snapshot)) ? value : null;
        return value.workoutId ? {journalVersion:1, revision:Number.isSafeInteger(value.savedAt) && value.savedAt >= 0 ? value.savedAt : 0, snapshot:value} : null;
    }
    function latest(a,b) { a=normalize(a); b=normalize(b); return !a ? b : !b ? a : a.revision === b.revision ? (b.snapshot === null ? b : a) : a.revision > b.revision ? a : b; }
    function next(previous,snapshot,now=Date.now()) { return {journalVersion:1,revision:Math.max(now,(normalize(previous)?.revision||0)+1),snapshot}; }
    function elapsed(state,type,now) {
        const raw = Number(state[type+'ElapsedBeforePause']);
        const base = Number.isFinite(raw) ? Math.max(0, raw) : 0;
        const start = state[type+'StartTime'];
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
    function countdownRemaining(state, now) {
        if (Number.isFinite(state.countdownRemainingMs)) return Math.max(0,state.countdownRemainingMs);
        if (Number.isFinite(state.countdownEndsAt)) return Math.max(0,state.countdownEndsAt-now);
        return (Number.isFinite(state.countdownValue) ? Math.max(0,state.countdownValue) : 0)*1000;
    }
    function validSnapshot(saved, workout) {
        const nonnegative = n => Number.isFinite(n) && n >= 0;
        const map = (v, check) => v == null || (typeof v === 'object' && !Array.isArray(v) && Object.entries(v).every(([k,x]) => /^(0|[1-9]\d*)$/.test(k) && check(x)));
        const numbers = v => Array.isArray(v) && v.every(nonnegative);
        const numeric = ['workElapsedBeforePause','restElapsedBeforePause','warmupElapsedBeforePause','workDuration','restDuration','warmupDuration','countdownRemainingMs','totalWorkTime','currentExerciseWorkTime','lastSetElapsed','lastFinishedWorkElapsed','warmupSeconds','countdownValue'];
        return !!saved && (saved.resetCountdownPhase == null || (saved.phase === 'countdown' && ['work','rest','warmup'].includes(saved.resetCountdownPhase))) &&
            (saved.warmupMode == null || ['timer','free'].includes(saved.warmupMode)) &&
            (saved.restPhase == null || ['normal','between-sets'].includes(saved.restPhase)) &&
            (saved.returnOrigin == null || (typeof saved.returnOrigin === 'object' && !Array.isArray(saved.returnOrigin) && typeof saved.returnOrigin.screen === 'string' && (saved.returnOrigin.calendar == null || Array.isArray(saved.returnOrigin.calendar) && saved.returnOrigin.calendar.length === 3 && saved.returnOrigin.calendar.every(Number.isInteger)))) &&
            (saved.progressionSeen == null || Array.isArray(saved.progressionSeen) && saved.progressionSeen.every(v => typeof v === 'string')) &&
            (saved.removedExercises == null || Array.isArray(saved.removedExercises) && saved.removedExercises.every(v => v && typeof v === 'object' && !Array.isArray(v))) &&
            (saved.workoutNoteDraft == null || typeof saved.workoutNoteDraft === 'string') && numeric.every(k => saved[k] == null || Number.isFinite(saved[k]) && saved[k] >= 0) &&
            ['exerciseTimes','progressionSeen','removedExercises'].every(k => saved[k] == null || Array.isArray(saved[k])) &&
            map(saved.setResults, v => v === 'skipped' || numbers(v)) && map(saved.setWeights, numbers) && map(saved.exerciseNotes, v => typeof v === 'string') &&
            (saved.exerciseTimes == null || saved.exerciseTimes.every(v => v === -1 || nonnegative(v))) &&
            (saved.startTime == null || Number.isFinite(new Date(saved.startTime).getTime())) && ['ready','work','rest','countdown','warmup'].includes(saved.phase) &&
            Array.isArray(workout?.exercises) && workout.exercises.length > 0 &&
            Number.isInteger(saved.index ?? 0) && (saved.index ?? 0) >= 0 && (saved.index ?? 0) < workout.exercises.length &&
            Number.isInteger(saved.currentSet ?? 1) && (saved.currentSet ?? 1) >= 1;
    }
    return {finishedTargetMatches,normalize,latest,next,elapsed,duration,countdownRemaining,validSnapshot,countdownTokenMatches,readyTargetMatches};
})();
if(typeof module !== 'undefined') module.exports=FTRunJournal;
