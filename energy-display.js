/* Presentation only: does not read or modify timer counters, audio or push. */
(function(root,factory){
    const api=factory();
    if(typeof module==='object'&&module.exports)module.exports=api;else root.FTEnergyDisplay=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
    const defaults=Object.freeze({
        enabled:false,brightness:30,delay:15,black:true,motionOff:true,wakeTouch:true,wakeEnd:true,
        work:true,rest:true,warmup:true,water:true
    });
    function normalize(value){
        const src=value&&typeof value==='object'?value:{};
        const result={...defaults};
        for(const key of Object.keys(defaults))if(typeof defaults[key]==='boolean'&&typeof src[key]==='boolean')result[key]=src[key];
        const brightness=Number(src.brightness),delay=Number(src.delay);
        if(Number.isFinite(brightness)&&brightness>=10&&brightness<=100)result.brightness=Math.round(brightness/5)*5;
        if([5,10,15,30,60,120].includes(delay))result.delay=delay;
        return result;
    }
    function phaseInfo(s){
        if(!s||!['work','rest','warmup'].includes(s.phase))return null;
        const p=s.phase,el=s.workout?.exercises?.[s.index];
        const phase=p==='rest'&&s.restPhase!=='between-sets'&&el?.restType==='water'?'water':p;
        return {phase,key:[p,s.index,s.currentSet,s[p+'StartTime'],s.restPhase].join(':'),
            paused:!!(s[p+'Paused']||s._menuOpen||s._queueEditing||s._settingsPaused),
            ended:!!(p==='work'?(s.timerFinished||s.setFinishing):p==='rest'?s.restFinished:s.warmupFinished)};
    }
    function createController({read,apply,now=()=>Date.now(),schedule=setTimeout,cancel=clearTimeout}){
        let timer=null,session=null,key=null,last=0,ended=false,dim=false,signature='';
        const clear=()=>{if(timer!==null){cancel(timer);timer=null;}};
        function paint(next,config){
            const value=next?[config.brightness,config.black,config.motionOff].join(':'):'';
            if(next!==dim||value!==signature){dim=next;signature=value;apply(dim,config);}
        }
        function sync(wake=false){
            clear();
            const ctx=read(),config=normalize(ctx.settings),info=phaseInfo(ctx.session),time=now();
            if(!config.enabled||!info||!config[info.phase]||info.paused||ctx.blocked||!ctx.active){
                session=null;key=null;last=time;ended=false;paint(false,config);return;
            }
            if(session!==ctx.session||key!==info.key||wake||(info.ended&&!ended&&config.wakeEnd)){
                last=time;paint(false,config);
            }
            session=ctx.session;key=info.key;ended=info.ended;
            const remaining=config.delay*1000-(time-last);
            if(remaining<=0){paint(true,config);return;}
            paint(false,config);
            timer=schedule(()=>{timer=null;sync();},remaining);
        }
        return {sync,wake:()=>sync(true),touch:()=>{const cfg=normalize(read().settings);if(cfg.enabled&&(!dim||cfg.wakeTouch))sync(true);},suspend:()=>{clear();session=null;key=null;last=now();ended=false;paint(false,normalize(read().settings));},isDim:()=>dim};
    }
    // Keep the shield visible until click, not pointerdown/touchstart. A press
    // started in dim mode is never forwarded even if the timer restores brightness
    // automatically before the release. A new press clears the old gesture.
    function bindWakeInput(doc,get,hasPointerEvents=true){
        let guardedPress=false;
        const consume=e=>{if(e.cancelable)e.preventDefault();e.stopImmediatePropagation();};
        const start=e=>{
            const ctrl=get();guardedPress=!!ctrl?.isDim();
            if(guardedPress){e.stopImmediatePropagation();return;}
            ctrl?.touch();
        };
        doc.addEventListener(hasPointerEvents?'pointerdown':'touchstart',start,{capture:true,passive:true});
        if(hasPointerEvents)doc.addEventListener('touchstart',e=>{
            if(guardedPress||get()?.isDim()){guardedPress=true;e.stopImmediatePropagation();}
        },{capture:true,passive:true});
        doc.addEventListener('touchmove',e=>{
            const ctrl=get();
            if(guardedPress||ctrl?.isDim()){e.stopImmediatePropagation();return;}
            ctrl?.touch();
        },{capture:true,passive:true});
        doc.addEventListener('click',e=>{
            const ctrl=get(),manual=!!e.target?.closest?.('#ft-energy-wake');
            const dim=!!ctrl?.isDim(),blocked=guardedPress||dim||manual;
            guardedPress=false;
            if(!blocked)return;
            consume(e);
            if(dim){if(manual)ctrl.wake();else ctrl.touch();}
        },true);
        doc.addEventListener('keydown',e=>{
            const ctrl=get();guardedPress=false;
            if(!ctrl?.isDim()){ctrl?.wake();return;}
            consume(e);
            if(e.key==='Tab'){doc.getElementById('ft-energy-wake')?.focus();return;}
            if(e.target?.closest?.('#ft-energy-wake')&&(e.key==='Enter'||e.key===' '))ctrl.wake();
            else ctrl.touch();
        },true);
    }
    return {defaults,normalize,phaseInfo,createController,bindWakeInput};
});
