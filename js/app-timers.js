/* Fit Trainer Pro — Таймеры, отсчёт, голос, звук и события.
 * Classic script: declarations only. Shared state and startup remain in app.js.
 * Keep inline-handler compatibility until the next modularization stage. */

/* @ft-start b025 */
function enableExitProtection() { if (exitProtectionActive) return; exitProtectionActive = true; try { history.pushState({ ftProtected: true, ts: Date.now() }, '', location.href); } catch(e) {} }
function disableExitProtection() { exitProtectionActive = false; }
/* @ft-end b025 */

/* @ft-start b026 */
async function getAudioCtx(gesture = false) {
    if(!gesture && audioRecovery)return audioRecovery;
    if(gesture)audioRecovery=null;
    return openRunAudio(gesture);
}
let audioRecovery=null;
function audioLog(message){
    if(typeof FTLocalVoice!=='undefined')FTLocalVoice.trace?.(message);
}
async function openRunAudio(gesture=false){
    try {
        if(gesture===true && audioCtx && (audioFreshGesture || (audioCtx.state!=='running' && (audioCtx.state==='interrupted'||audioResumeFailed)))){
            if(typeof FTLocalVoice!=='undefined') FTLocalVoice.resetOutput();
            const stale=audioCtx;audioCtx=null;audioResumeFailed=false;audioResumeJob=null;
            try{Promise.resolve(stale.close()).catch(()=>{});}catch(e){}
        }
        if(gesture===true)audioFreshGesture=false;
        if (!audioCtx || audioCtx.state === 'closed') {audioCtx = new (window.AudioContext || window.webkitAudioContext)();audioResumeJob=null;audioResumeFailed=false;}
        const ctx=audioCtx;
        if(ctx.state==='running'){audioResumeFailed=false;return ctx;}
        if(!audioResumeJob||gesture===true){
            const attempt=Promise.race([Promise.resolve(ctx.resume()).catch(()=>{}),new Promise(resolve=>setTimeout(resolve,240))]);
            audioResumeJob=attempt;
            attempt.finally(()=>{if(audioResumeJob===attempt){audioResumeJob=null;audioResumeFailed=ctx.state!=='running';}});
        }
        await audioResumeJob;
        return audioCtx;
    } catch(e) {audioResumeFailed=true;return audioCtx;}
}
let audioGestureJob=null;
function audioUnlockPrompt(){
    return document.getElementById?.('ft-audio-unlock');
}
function hideAudioUnlockPrompt(){
    audioUnlockPrompt()?.remove();
}
function showAudioUnlockPrompt(){
    if(audioUnlockPrompt())return;
    if(!document.createElement){if(typeof showToast==='function')showToast('Коснитесь экрана, чтобы восстановить звук',4500);return;}
    const layer=document.createElement('div');
    layer.id='ft-audio-unlock';
    const button=document.createElement('button');
    button.type='button';button.className='ft-toast ft-audio-unlock-card';
    button.textContent='🔊 Коснитесь экрана, чтобы восстановить звук';
    layer.appendChild(button);document.body.appendChild(layer);
}
function handleAudioGesture(event){
    if(!event?.isTrusted)return;
    const prompt=audioUnlockPrompt();
    // On iOS touchend is a trusted activation; touchstart can be too early.
    // The following synthetic click must not recreate the output again.
    if(event.type==='touchend'&&!prompt)return;
    if(!prompt&&event.target?.closest?.('#timer-mute-btn'))return;
    if(prompt){
        if(event.cancelable)event.preventDefault();
        event.stopImmediatePropagation?.();
    }
    return unlockAudio(event);
}
async function unlockAudio(event) {
    const trusted=event===true||event?.isTrusted===true;
    if(trusted&&audioGestureJob&&event!==true)return audioGestureJob;
    const wasLocked=!!audioUnlockPrompt()||audioFreshGesture;
    // Call resume synchronously inside this very gesture.
    const job=getAudioCtx(trusted);
    try{if(!document.hidden && window.speechSynthesis?.paused)window.speechSynthesis.resume();}catch(e){}
    if(!trusted)return job;
    const finish=async()=>{
        const ctx=await job;
        if(audioGestureJob!==pending)return ctx;
        if(!document.hidden&&ctx&&ctx===audioCtx&&ctx.state==='running'){
            if(wasLocked&&Number.isFinite(ctx.currentTime)){
                const start=ctx.currentTime;
                await new Promise(resolve=>setTimeout(resolve,110));
                if(ctx!==audioCtx||document.hidden||audioGestureJob!==pending)return ctx;
                if(ctx.state!=='running'||ctx.currentTime<=start){
                    audioFreshGesture=true;showAudioUnlockPrompt();return ctx;
                }
            }
            audioFreshGesture=false;
            hideAudioUnlockPrompt();
            if(typeof FTLocalVoice!=='undefined')FTLocalVoice.retryAudio?.();
            if(wasLocked)audioLog('звук разблокирован первым касанием');
        }else if(!document.hidden&&wasLocked){audioFreshGesture=true;showAudioUnlockPrompt();}
        return ctx;
    };
    const pending=finish().finally(()=>{if(audioGestureJob===pending)audioGestureJob=null;});
    audioGestureJob=pending;
    return pending;
}
function wakeRunAudio(hiddenMs=0){
    audioResumeJob=null;
    try{if(window.speechSynthesis?.paused)window.speechSynthesis.resume();}catch{}
    const delay=ms=>new Promise(resolve=>setTimeout(resolve,ms));
    async function moving(ctx){
        if(ctx?.state!=='running')return false;
        const start=ctx.currentTime;
        if(!Number.isFinite(start))return true;
        await delay(110);
        return ctx.state==='running'&&ctx.currentTime>start;
    }
    const recover=async()=>{
        // Rebind the output after a background audio interruption, even if the
        // context still reports running. Do not touch an already playing phrase.
        if(audioRecovery!==job||document.hidden)return audioCtx;
        const before=audioCtx;
        if(before?.state==='running'&&before.suspend&&!(typeof FTLocalVoice!=='undefined'&&FTLocalVoice.hasPending?.())){
            try{await Promise.race([before.suspend(),delay(110)]);}catch{}
            if(audioRecovery!==job||document.hidden||before!==audioCtx)return audioCtx;
            if(before.state==='running')try{await Promise.race([before.resume(),delay(100)]);}catch{}
        }
        let ctx=await openRunAudio();
        const valid=()=>audioRecovery===job&&!document.hidden&&ctx===audioCtx;
        if(await moving(ctx)){if(valid()){audioFreshGesture=false;hideAudioUnlockPrompt();audioLog('аудио работает');}return ctx;}
        if(!valid())return audioCtx;
        audioLog('нет хода аудио '+ctx?.state);
        // Prefer the already unlocked output. Never wait indefinitely for WebKit.
        if(ctx?.suspend&&ctx.state==='running'){
            try{await Promise.race([ctx.suspend(),delay(120)]);}catch{}
            if(!valid())return audioCtx;
            try{await Promise.race([ctx.resume(),delay(180)]);}catch{}
            if(await moving(ctx)){if(valid()){audioFreshGesture=false;hideAudioUnlockPrompt();audioLog('аудио возобновлено');}return ctx;}
        }
        if(!valid())return audioCtx;
        const old=ctx;
        audioCtx=null;audioResumeJob=null;
        try{Promise.resolve(old?.close()).catch(()=>{});}catch{}
        ctx=await openRunAudio();
        const ok=await moving(ctx);
        if(valid()){
            audioFreshGesture=!ok;
            audioLog(ok?'аудиовыход пересоздан':'нужно нажатие для звука');
            if(ok)hideAudioUnlockPrompt();else showAudioUnlockPrompt();
        }
        return ok?ctx:null;
    };
    const job=Promise.resolve().then(recover).catch(()=>null).finally(()=>{if(audioRecovery===job)audioRecovery=null;});
    audioRecovery=job;
    return job;
}
function applyVoiceToUtterance(u) {
    try {
        u.lang = 'ru-RU'; u.rate = getEffectiveSetting('voiceRate') || 1; u.volume = 1;
        const voiceURI = getEffectiveSetting('voiceURI');
        if (voiceURI) {
            const v = (availableVoices.length ? availableVoices : (speechSynthesis.getVoices() || [])).find(x => x.voiceURI === voiceURI);
            if (v) u.voice = v;
        }
    } catch(e) {}
}
/* @ft-end b026 */

/* @ft-start b027 */
function canResetRunTimer(s = runState) {
    if (!s || s._menuOpen) return false;
    if (s.phase === 'work') return !s.timerFinished && !s.setFinishing && !finishExerciseInProgress;
    if (s.phase === 'rest') return !s.restFinished && !s.restBannerMode;
    return s.phase === 'warmup' && !s.warmupFinished;
}
function syncTimerResetButton() {
    const b = document.getElementById('timer-reset-btn');
    if (b) { b.hidden = !canResetRunTimer(); b.disabled = timerResetPending; }
}
async function resetRunTimer() {
    if (timerResetPending || !canResetRunTimer()) return;
    const s = runState, type = s.phase, index = s.index, set = s.currentSet;
    const paused = !!s[`${type}Paused`];
    const el = s.workout.exercises[index];
    const countdown = type === 'rest' || (type === 'warmup' && s.warmupMode !== 'free') || (type === 'work' && (el.type === 'timer' || (el.type === 'sets' && el.setMode === 'time')));
    const duration = type === 'rest' ? (s.restPhase === 'between-sets' ? (el.restBetweenSets ?? 60) : (el.duration || s.restDuration)) : type === 'warmup' ? s.warmupDuration : el.type === 'timer' ? (el.timerDuration || 60) : el.type === 'sets' && el.setMode === 'time' ? (el.setDuration || 45) : 0;
    timerResetPending = true;
    if (!paused) pauseTimer(type);
    saveRunState();
    syncTimerResetButton();
    let ok = false;
    try {
        ok = await customConfirm(countdown ? 'Таймер вернётся к первоначальному времени. Время текущей попытки будет аннулировано. Результаты предыдущих подходов сохранятся.' : 'Секундомер вернётся к 00:00. Время текущей попытки будет аннулировано. Результаты предыдущих подходов сохранятся.', {title: countdown ? 'Сбросить таймер?' : 'Сбросить секундомер?', danger:true, okText:'Сбросить', cancelText:'Отмена'});
    } finally {
        timerResetPending = false;
        if (runState === s && s.phase === type && s.index === index && s.currentSet === set && canResetRunTimer(s)) {
            if (ok) {
                if (type === 'rest') s.restResetSeconds = 0;
                s[`${type}PushAttempt`] = null; // a confirmed reset starts a new push series
                s[`${type}ElapsedBeforePause`] = 0;
                s[`${type}Duration`] = duration || 0;
                s[`${type}BeepPlayed`] = false;
                s.lastBeepTargetTime = undefined;
                if (type === 'work') { s.timerBeepPlayed = false; s.timerFinished = false; }
                if (type === 'rest') s.restFinished = false;
            }
            if (ok && getEffectiveSetting('resetCountdown')) {
                s.resetCountdownPhase = type;
                startCountdown();
                syncTimerResetButton();
                return;
            }
            if (!paused) resumeTimer(type);
            updateTimersUI(); saveRunState(); renderRun();
        }
        syncTimerResetButton();
    }
}
function syncTimerMuteButton() {
    const btn = document.getElementById('timer-mute-btn');
    const icon = document.getElementById('timer-mute-icon');
    if (!btn || !icon || !runState) return;
    const muted = !!runState.isMuted;
    icon.innerText = muted ? '🔇' : '🔊';
    btn.classList.toggle('muted', muted);
    btn.setAttribute('aria-pressed', String(muted));
    btn.setAttribute('aria-label', muted ? 'Включить звук' : 'Выключить звук');
}
function toggleTimerMute() {
    if (!runState) return;
    runState.isMuted = !runState.isMuted;
    syncTimerMuteButton();
    if (runState.isMuted) {
        audioRecovery=null;audioGestureJob=null;
        hideAudioUnlockPrompt();
        stopRestAlarm();
        stopExerciseAlarm();
        if ('speechSynthesis' in window) speechSynthesis.cancel(); if(typeof FTLocalVoice!=='undefined') FTLocalVoice.stop();
        if (navigator.vibrate) navigator.vibrate(0);
    } else {
        if(typeof audioFreshGesture!=='undefined'){
            audioFreshGesture=true;
            unlockAudio(true);
            try{if(typeof FTLocalVoice!=='undefined'&&FTLocalVoice.active())FTLocalVoice.foreground(0);}catch{}
            audioLog('звук включён вручную');
        }
        if (runState.phase === 'rest' && runState.restFinished && !runState.restBannerMode && getEffectiveSetting('continuousBeep')) startRestAlarm();
        if (runState.phase === 'work' && runState.timerFinished && getEffectiveSetting('continuousBeep')) startExerciseAlarm();
        if(!runState[runState.phase==='work'?'timerFinished':runState.phase+'Finished']&&!runState._flowStarting&&runState.phase!=='countdown'){
            if(isVoiceMode())speakCritical('Звук включён',true);
            else if(isBeepMode())playBeep(700,.12);
        }
    }
    saveRunState();
}
let ftEndingUtterance=null;
let ftNativeWarning=null;
let ftIntervalSpeech=null;
function suspendIntervalSpeech(){
    const item=ftIntervalSpeech;
    ftIntervalSpeech=null;
    if(!item||item.session!==runState||item.index!==runState.index||item.phase!==runState.phase||item.set!==runState.currentSet)return;
    if(!item.started)runState.lastBeepTargetTime=item.previous;
    try{speechSynthesis.cancel();}catch{}
}
function nativeWarningActive(){
    const w=ftNativeWarning;
    return !!(w&&w.session===runState&&w.phase===runState?.phase&&w.index===runState.index&&w.set===runState.currentSet&&Date.now()-w.at<4000);
}
function suspendNativeWarning(){
    if(nativeWarningActive()&&!ftNativeWarning.started){
        const phase=runState.phase;
        if(phase==='work')runState.timerBeepPlayed=runState.workBeepPlayed=false;
        else if(phase==='rest'||phase==='warmup')runState[phase+'BeepPlayed']=false;
        try{speechSynthesis.cancel();}catch(e){}
    }
    ftNativeWarning=null;
}
function speak(text,stage=false) {
    if (!isVoiceMode() || (runState && runState.isMuted)) return;
    const fallback=(done)=>{if(!('speechSynthesis' in window)){done?.();return;}try{const u=new SpeechSynthesisUtterance(text);applyVoiceToUtterance(u);u.onend=u.onerror=()=>done?.();if(!nativeWarningActive()&&!(stage&&ftEndingUtterance?.session===runState))speechSynthesis.cancel();speechSynthesis.speak(u);}catch(e){done?.();}};
    if(typeof FTLocalVoice!=='undefined' && FTLocalVoice.announce(text,fallback,1,true,null,false,null,{rescue:stage}))return;
    fallback();
}
function speakCritical(text, immediate = false, duration = null, options={}) {
    if (!isVoiceMode() || (runState && runState.isMuted)) return;
    const fallback=(done)=>{if(!('speechSynthesis' in window)){done?.();return;}try{
        const u=new SpeechSynthesisUtterance(text);applyVoiceToUtterance(u);if(runState?.phase==='countdown' && /^\d+$/.test(String(text).trim()))u.rate=Math.min(u.rate,1);
        const marker={session:runState,u};
        if(immediate){ftNativeWarning=null;speechSynthesis.cancel();}
        if(options.periodic&&runState){
            ftIntervalSpeech=Object.assign(marker,{phase:runState.phase,index:runState.index,set:runState.currentSet,previous:options.previous});
            u.onstart=()=>{marker.started=true;};
        }
        if(options.warning&&runState){
            ftNativeWarning=Object.assign(marker,{phase:runState.phase,index:runState.index,set:runState.currentSet,at:Date.now()});
            u.onstart=()=>{marker.started=true;};
        }
        if(options.terminal)ftEndingUtterance=marker;
        u.onend=u.onerror=()=>{if(ftIntervalSpeech===marker)ftIntervalSpeech=null;if(ftNativeWarning===marker)ftNativeWarning=null;if(ftEndingUtterance===marker)ftEndingUtterance=null;done?.();};
        speechSynthesis.speak(u);
    }catch(e){done?.();}};
    if(typeof FTLocalVoice!=='undefined' && FTLocalVoice.announce(text,fallback,1,false,null,immediate,duration,options))return;
    fallback();
}
function speakAtElementStart(text) { speak(text,true); }
function cleanButtonText(text) {
    if (!text) return '';
    return String(text).replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{2300}-\u{23FF}\u{2190}-\u{21FF}\u{2900}-\u{297F}]/gu, '').replace(/[^\p{L}\p{N}\s.,!?+\-]/gu, '').replace(/\s+/g, ' ').trim();
}
function speakButton(text) {
    if (nativeWarningActive() || runState?._flowStarting || (ftEndingUtterance&&ftEndingUtterance.session===runState) || !getEffectiveSetting('announceButtons') || !isVoiceMode() || (runState && runState.isMuted)) return;
    const clean = cleanButtonText(text).substring(0,50); if (!clean) return;
    const fallback=()=>{if(!('speechSynthesis' in window))return;try{speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(clean);applyVoiceToUtterance(u);speechSynthesis.speak(u);}catch(e){}};
    if(typeof FTLocalVoice!=='undefined' && FTLocalVoice.announce(clean,fallback,1,true,null,false,null,{button:true}))return;
    fallback();
}
/* @ft-end b027 */

/* @ft-start b028 */
async function playBeep(freq = 800, duration = 0.3) {
    if (!isBeepMode() || (runState && runState.isMuted)) return;
    try {
        const ctx = await getAudioCtx(); if (!ctx || ctx.state !== 'running') return;
        const osc = ctx.createOscillator(); const gain = ctx.createGain();
        osc.connect(gain); gain.connect(ctx.destination);
        osc.frequency.value = freq;
        gain.gain.setValueAtTime(0.3, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + duration);
        osc.start(); osc.stop(ctx.currentTime + duration);
    } catch(e) {}
}
async function playEndBeep() {
    if (!isBeepMode() || (runState && runState.isMuted)) return;
    try {
        const ctx = await getAudioCtx(); if (!ctx || ctx.state !== 'running') return;
        const sound = ALARM_SOUNDS[getEffectiveSetting('alarmSound')] || ALARM_SOUNDS.alarm;
        sound.playOnce(ctx);
    } catch(e) {}
}
function announcePause() { if (isBeepMode()) playBeep(400, 0.15); }
function announceResume() { if (isBeepMode()) playBeep(620, 0.15); }
function announceFinalCount(n) { if (runState && runState.isMuted || getEffectiveSetting('soundMode')==='off') return; if (isVoiceMode()) { speakCritical(formatSpokenElapsed(n,true),true,{seconds:n,countdown:true},{warning:true}); } else playBeep(600, 0.1); }
/* @ft-end b028 */

/* @ft-start b029 */
async function requestNotificationPermission() {
    if (!('Notification' in window)) return false;
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true;
    if (!isStandalone) return false;
    if (Notification.permission === 'granted') return true;
    if (Notification.permission === 'denied') return false;
    try { return (await Notification.requestPermission()) === 'granted'; } catch(e) { return false; }
}
/* @ft-end b029 */

/* @ft-start b035 */
async function acquireWakeLock() {
    if (!runState || runState.phase === 'finish' || document.hidden || !getEffectiveSetting('wakeLock')) return;
    if (!('wakeLock' in navigator) || wakeLockSentinel || wakeLockPending) return;
    const generation = wakeLockGeneration, session = runState;
    const pending = (async () => {
        try {
            const lock = await navigator.wakeLock.request('screen');
            if (generation !== wakeLockGeneration || runState !== session || session.phase === 'finish' || document.hidden || !getEffectiveSetting('wakeLock')) { await lock.release(); return; }
            wakeLockSentinel = lock;
            lock.addEventListener('release', () => { if (wakeLockSentinel === lock) wakeLockSentinel = null; });
        } catch(e) {}
    })();
    wakeLockPending = pending;
    await pending;
    if (wakeLockPending === pending) wakeLockPending = null;
}
function releaseWakeLock() {
    wakeLockGeneration++;
    wakeLockPending = null;
    const lock = wakeLockSentinel;
    wakeLockSentinel = null;
    if (lock) { try { Promise.resolve(lock.release()).catch(() => {}); } catch(e) {} }
}

function playPatternStep(ctx, step) {
    if (step.type === 'silence') return;
    if (runState && runState.isMuted) return;
    if (step.type === 'beep') {
        const osc = ctx.createOscillator(); const gain = ctx.createGain();
        osc.type = step.wave || 'sine'; osc.frequency.value = step.freq;
        const dur = step.dur / 1000;
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + dur);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(); osc.stop(ctx.currentTime + dur);
    } else if (step.type === 'siren') {
        const osc = ctx.createOscillator(); const gain = ctx.createGain();
        osc.type = 'sine';
        const dur = step.dur / 1000;
        osc.frequency.setValueAtTime(step.freqStart, ctx.currentTime);
        osc.frequency.linearRampToValueAtTime(step.freqEnd, ctx.currentTime + dur);
        gain.gain.setValueAtTime(0.2, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + dur);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(); osc.stop(ctx.currentTime + dur);
    }
}
async function startRestAlarm() {
    if (!runState || getEffectiveSetting('soundMode')==='off' || runState.isMuted || runState.phase !== 'rest' || !runState.restFinished || runState.restPaused || runState._menuOpen) return;
    stopRestAlarm();
    const session = runState, generation = restAlarmGeneration;
    const active = () => runState === session && restAlarmGeneration === generation && !session.isMuted && session.phase === 'rest' && session.restFinished && !session.restPaused && !session._menuOpen;
    if (isBeepMode()) {
        try {
            const ctx = await getAudioCtx();
            if (active() && ctx && ctx.state === 'running') {
                const sound = ALARM_SOUNDS[getEffectiveSetting('alarmSound')] || ALARM_SOUNDS.alarm;
                let idx = 0;
                const next = () => { if (!active()) return; const s = sound.loopPattern[idx % sound.loopPattern.length]; playPatternStep(ctx, s); restAlarmTimeout = setTimeout(next, s.dur); idx++; };
                next();
            }
        } catch(e) {}
    } else {
        if (!session._restEndSpoken && !(typeof document!=='undefined'&&document.hidden)) { session._restEndSpoken = true; speakCritical('отдых закончен',true); }
        let cnt = 0;
        const vn = () => { if (cnt >= 20) return; if (!active()) return; if((typeof document!=='undefined'&&document.hidden)||(typeof FTLocalVoice!=='undefined'&&FTLocalVoice.active()&&FTLocalVoice.hasPending?.())){restVoiceTimeout=setTimeout(vn,750);return;} speakCritical('время вышло',true); cnt++; restVoiceTimeout = setTimeout(vn, 5000); };
        restVoiceTimeout = setTimeout(vn, 3500);
    }
    if (active() && navigator.vibrate) { const vp = []; for (let i = 0; i < 30; i++) vp.push(150,100,150,600); navigator.vibrate(vp); }
}
function stopRestAlarm() {
    restAlarmGeneration++;
    if (restAlarmTimeout) { clearTimeout(restAlarmTimeout); restAlarmTimeout = null; }
    if (restVoiceTimeout) { clearTimeout(restVoiceTimeout); restVoiceTimeout = null; try { if ('speechSynthesis' in window) speechSynthesis.cancel(); if(typeof FTLocalVoice!=='undefined') FTLocalVoice.stop(); } catch(e) {} }
    if (navigator.vibrate) navigator.vibrate(0);
}

async function startExerciseAlarm() {
    if (!runState || getEffectiveSetting('soundMode')==='off' || runState.isMuted || runState.phase !== 'work' || !runState.timerFinished || runState.workPaused || runState._menuOpen) return;
    stopExerciseAlarm();
    const session = runState, generation = exerciseAlarmGeneration;
    const active = () => runState === session && exerciseAlarmGeneration === generation && !session.isMuted && session.phase === 'work' && session.timerFinished && !session.workPaused && !session._menuOpen;
    if (isBeepMode()) {
        try {
            const ctx = await getAudioCtx();
            if (active() && ctx && ctx.state === 'running') {
                const sound = ALARM_SOUNDS[getEffectiveSetting('alarmSound')] || ALARM_SOUNDS.alarm;
                let idx = 0;
                const next = () => { if (!active()) return; const s = sound.loopPattern[idx % sound.loopPattern.length]; playPatternStep(ctx, s); exerciseAlarmTimeout = setTimeout(next, s.dur); idx++; };
                next();
            }
        } catch(e) {}
    } else {
        if (!session._workEndSpoken && !(typeof document!=='undefined'&&document.hidden)) { session._workEndSpoken = true; speakCritical('упражнение сделано',true); }
        let cnt = 0;
        const vn = () => {
            if (cnt >= 20) return;
            if (!active()) return;
            if((typeof document!=='undefined'&&document.hidden)||(typeof FTLocalVoice!=='undefined'&&FTLocalVoice.active()&&FTLocalVoice.hasPending?.())){exerciseVoiceTimeout=setTimeout(vn,750);return;}
            speakCritical('время вышло',true);
            cnt++;
            exerciseVoiceTimeout = setTimeout(vn, 5000);
        };
        exerciseVoiceTimeout = setTimeout(vn, 3500);
    }
    if (active() && navigator.vibrate) { const vp = []; for (let i = 0; i < 30; i++) vp.push(150,100,150,600); navigator.vibrate(vp); }
}
function stopExerciseAlarm() {
    exerciseAlarmGeneration++;
    if (exerciseAlarmTimeout) { clearTimeout(exerciseAlarmTimeout); exerciseAlarmTimeout = null; }
    if (exerciseVoiceTimeout) { clearTimeout(exerciseVoiceTimeout); exerciseVoiceTimeout = null; try { if ('speechSynthesis' in window) speechSynthesis.cancel(); if(typeof FTLocalVoice!=='undefined') FTLocalVoice.stop(); } catch(e) {} }
    if (navigator.vibrate) navigator.vibrate(0);
}
function previewAlarmSound(key) {
    try {
        if (previewCtx) { try { Promise.resolve(previewCtx.close()).catch(()=>{}); } catch(e) {} }
        const ctx = previewCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (ctx.state === 'suspended') Promise.resolve(ctx.resume()).catch(()=>{});
        const sound = ALARM_SOUNDS[key];
        if (DB.settings.continuousBeep) {
            let idx = 0, cyc = 0;
            const next = () => {
                if (previewCtx !== ctx || ctx.state === 'closed') return;
                if (cyc >= 2) { try { Promise.resolve(ctx.close()).catch(()=>{}); } catch(e) {} return; }
                const s = sound.loopPattern[idx % sound.loopPattern.length];
                playPatternStep(ctx, s);
                setTimeout(() => { idx++; if (idx % sound.loopPattern.length === 0) cyc++; next(); }, s.dur);
            };
            next();
        } else sound.playOnce(ctx);
    } catch(e) {}
}
/* @ft-end b035 */

/* @ft-start b059 */
function nowMs() { return durationClock.sample(Date.now(), performance.now(), document.hidden); }
function ensureTicker() {
    if (!runState) return;
    if (runState.tickInterval) return;
    // 250ms на экране — плавнее; в фоне браузер сам урежет интервал,
    // но elapsed всегда считается от wall-clock, поэтому не «спешит» и не «отстаёт».
    const ms = (typeof document !== 'undefined' && document.visibilityState === 'hidden') ? 1000 : 250;
    runState.tickInterval = setInterval(updateTimersUI, ms);
}
function restartTicker() {
    stopTickInterval();
    ensureTicker();
    try { updateTimersUI(); } catch (e) {}
}
function stopTickInterval() { if (runState && runState.tickInterval) { clearInterval(runState.tickInterval); runState.tickInterval = null; } }
/* @ft-end b059 */

/* @ft-start b060 */
function setRingProgress(ringId, pct, cls) {
    const ring = document.getElementById(ringId); if (!ring) return;
    pct = Math.max(0, Math.min(1, pct));
    ring.style.strokeDasharray = RING_CIRCUMFERENCE;
    ring.style.strokeDashoffset = RING_CIRCUMFERENCE * (1 - pct);
    if (cls !== undefined) { try { ring.setAttribute('class', 'timer-ring-fg ' + cls); } catch(e) {} }
    if (ringId === 'ring-rest') {
        const wrap = document.getElementById('rest-ring-wrap');
        const level = document.getElementById('water-timer-level');
        if (wrap && level && wrap.classList.contains('water-integrated')) {
            const fraction = runState.restFinished ? 0 : Math.max(0, Math.min(1, getRemainingTime('rest') / (runState.restDuration || 1)));
            level.setAttribute('transform', `translate(0 ${108 - 96 * fraction})`);
            wrap.classList.toggle('water-still', !!(runState.restPaused || runState._menuOpen || runState.restFinished));
        }
    }
}
/* @ft-end b060 */

/* @ft-start b061 */
function setRingDot(dotId, ringId, elapsedSec, cls) {
    const dot = document.getElementById(dotId);
    const ring = document.getElementById(ringId);
    if (!dot || !ring) return;
    ring.style.display = 'none';
    dot.style.display = 'block';
    const seconds = Math.max(0, Math.floor(elapsedSec || 0));
    const angle = (seconds * 6) + 90;
    dot.style.transform = `rotate(${angle}deg)`;
    if (cls !== undefined) { try { dot.setAttribute('class', 'timer-ring-dot ' + cls); } catch(e) {} }
    if (!dot._animReady) {
        dot.classList.add('no-anim');
        dot.getBoundingClientRect();
        requestAnimationFrame(() => {
            requestAnimationFrame(() => {
                dot.classList.remove('no-anim');
                dot._animReady = true;
            });
        });
    }
}
function hideRingDot(dotId, ringId) {
    const dot = document.getElementById(dotId);
    const ring = document.getElementById(ringId);
    if (dot) { dot.style.display = 'none'; dot._animReady = false; dot.classList.remove('no-anim'); }
    if (ring) ring.style.display = '';
}
/* @ft-end b061 */

/* @ft-start b063 */
function startTimer(type, duration) {
    if (!runState) return;
    if (type === 'rest' || type === 'work') runState[`_${type}EndSpoken`] = false;
    runState[`${type}StartTime`] = nowMs();
    runState[`${type}PushAttempt`] = [Number(runState.startTime)||0,runState.index,runState.currentSet,type,Date.now(),Math.random().toString(36).slice(2,9)].join(':');
    runState[`${type}ElapsedBeforePause`] = 0;
    runState[`${type}Paused`] = false;
    runState[`${type}Duration`] = duration || 0;
    runState[`${type}BeepPlayed`] = false;
    runState.lastBeepTargetTime = undefined;
    ensureTicker(); updateTimersUI();
}
function pauseTimer(type) {
    if(typeof FTLocalVoice!=='undefined') FTLocalVoice.stop(type==='work'&&!!(runState?.timerFinished||runState?.setFinishing));
    if (!runState || runState[`${type}Paused`]) return;
    const e = FTRunJournal.elapsed(runState, type, nowMs());
    runState[`${type}ElapsedBeforePause`] = e;
    runState[`${type}StartTime`] = null;
    runState[`${type}Paused`] = true;
}
function resumeTimer(type) {
    if (!runState || (!runState[`${type}Paused`] && Number.isFinite(runState[`${type}StartTime`]))) return;
    runState[`${type}StartTime`] = nowMs();
    if(!runState[`${type}PushAttempt`])runState[`${type}PushAttempt`] = [Number(runState.startTime)||0,runState.index,runState.currentSet,type,Date.now()].join(':');
    runState[`${type}Paused`] = false;
    // Manual resume is not a new periodic announcement. Seed the actual frozen timer
    // so the very next real boundary is not skipped before the first display tick.
    const elapsed=Math.max(0,Math.floor(Number(runState[type+'ElapsedBeforePause'])||0));
    const duration=Number(runState[type+'Duration'])||0;
    runState.lastBeepTargetTime = duration>0?Math.max(0,duration-elapsed):elapsed;
    ensureTicker();
}
function stopTimer(type) {
    runState[`${type}StartTime`] = null;
    runState[`${type}ElapsedBeforePause`] = 0;
    runState[`${type}Paused`] = false;
    runState[`${type}Duration`] = 0;
    runState[`${type}BeepPlayed`] = false;
    runState.lastBeepTargetTime = undefined;
    // Stop the remote series as soon as the active stage stops, even while
    // the next set's goal dialog or navigation is still awaiting a response.
    if(runState.phase===type&&typeof ftWatchSyncCurrent==='function')ftWatchSyncCurrent();
}
function getCurrentElapsed(type) {
    return runState ? Math.floor(FTRunJournal.elapsed(runState, type, nowMs())) : 0;
}
function getRemainingTime(type) { return Math.max(0, (runState[`${type}Duration`] || 0) - getCurrentElapsed(type)); }
function getOvertime(type) { return Math.max(0, getCurrentElapsed(type) - (runState[`${type}Duration`] || 0)); }
/** Отображение после «время вышло»: секундомер (счёт вверх) или статически 0:00 */
function formatTimeUpDisplay(type) {
    if (getEffectiveSetting('overtimeStopwatch')) return formatTime(getOvertime(type));
    return formatTime(0);
}
/** За сколько секунд до конца подсвечивать таймер и подавать сигнал (0 = выкл) */
function getFinalWarnSeconds() {
    const v = getEffectiveSetting('finalWarnSeconds');
    const n = Number(v);
    if (n === 0) return 0;
    if ([5, 10, 15, 20, 30].includes(n)) return n;
    return 5;
}
/* @ft-end b063 */
