/* Versioned active-session journal. A tombstone prevents resurrecting a cleared session. */
const FTRunJournal = (() => {
    function normalize(value) {
        if (!value || typeof value !== 'object') return null;
        if (value.journalVersion === 1) return Number.isFinite(value.revision) && (value.snapshot === null || value.snapshot && typeof value.snapshot === 'object') ? value : null;
        return value.workoutId ? {journalVersion:1, revision:Number(value.savedAt)||0, snapshot:value} : null;
    }
    function latest(a,b) { a=normalize(a); b=normalize(b); return !a ? b : !b || a.revision >= b.revision ? a : b; }
    function next(previous,snapshot,now=Date.now()) { return {journalVersion:1,revision:Math.max(now,(normalize(previous)?.revision||0)+1),snapshot}; }
    return {normalize,latest,next};
})();
if(typeof module !== 'undefined') module.exports=FTRunJournal;
