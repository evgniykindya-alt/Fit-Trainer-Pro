/* Fit Trainer Pro — Silero V5 CIS — local neural synthesis + immediate timer audio. */
const FTLocalVoice = (() => {
    'use strict';
    const prefix='cis:', root='voice/cis-v1/';
    const voices=[
        {id:'ru_alexandr',name:'Александр',desc:'Мужской · Silero CIS',sha:'96da582d77407d40a711e9cd3cc7a17b5cd978d65fc973cafc9de73ab7011cfb',size:14701979},
        {id:'ru_igor',name:'Игорь',desc:'Мужской · Silero CIS',sha:'2d246b9b31cde9974d81d399d058935983d18b33765ca3a0bb80659b19da41e8',size:14546421},
        {id:'ru_ekaterina',name:'Екатерина',desc:'Женский · Silero CIS',sha:'4e28e1c7bf4723b6495b4ff7e0a83b534ff4725e7ce44bc429460739beb3dc18',size:16237318}
    ];
    const packs=new Map(),packJobs=new Map(),installed=new Set();
    let dbPromise,loading,loaded=false,busy='',status='',previewAudio,generation=0,playing,playback=[],playingTask=false,playTimer,deferredAudio,localMedia,localUrl,currentTask=null;
    const voice=uri=>voices.find(v=>prefix+v.id===uri);
    const supported=()=>typeof indexedDB!=='undefined' && !!globalThis.crypto?.subtle && typeof Worker!=='undefined' && typeof DecompressionStream!=='undefined' && typeof caches!=='undefined';
    const normalize=text=>String(text||'').replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200D\uFE0E\uFE0F]/gu,' ').replace(/(^|[,.!?:;]\s*)цель(?=\s+\d)/giu,'$1Цель:').trim().replace(/\s+/g,' ').slice(0,300);
    const clean=text=>normalize(text).toLowerCase().replace(/[.!?]+$/,'').trim();
    const form=n=>n%10===1&&n%100!==11?0:n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?1:2;
    const units={sec:['секунда','секунды','секунд'],min:['минута','минуты','минут'],rep:['повторение','повторения','повторений'],set:['подход','подхода','подходов'],hour:['час','часа','часов']};
    const has=(p,k)=>!!p&&(Object.hasOwn(p.clips,k)||!!p.extra&&Object.hasOwn(p.extra.clips,k));
    const clipPack=(p,k)=>Object.hasOwn(p.clips,k)?p:p.extra;
    function numberParts(n,female=false){
        if(!Number.isSafeInteger(n)||n<0||n>999)return [];
        if(n<100)return [female&&n===1?'одна':female&&n===2?'две':String(n)];
        return [String(Math.floor(n/100)*100),...(n%100?numberParts(n%100,female):[])];
    }
    function unitParts(n,type,pack){
        n=Math.max(0,Math.min(999,Math.floor(n)));
        const noun=units[type][form(n)],key=n+' '+noun;
        if(has(pack,key))return [key];
        // Whole unit phrases for every second/minute (0..59), and composed values above that.
        const rem=n%100;
        if(n>=100&&rem&&has(pack,rem+' '+noun))return [String(n-rem),rem+' '+noun];
        if((type==='min'||type==='sec')&&rem%10>=1&&rem%10<=2&&rem>20&&rem%100!==11&&rem%100!==12){
            return [...numberParts(n-rem),...numberParts(rem-rem%10),rem%10===1?'одна':'две',noun].filter((x,i)=>x!=='0'||i>0);
        }
        return [...numberParts(n,type==='min'||type==='sec'),noun];
    }
    function durationParts(seconds,countdown=false,pack=null){
        if(!Number.isFinite(seconds)||seconds<0)return [];
        const total=Math.floor(seconds),hours=Math.floor(total/3600),m=Math.floor(total/60),s=total%60;
        const useHours=m>999,minutes=useHours?m%60:m,first=useHours?hours:minutes||s;
        const singular=form(first)===0;
        const out=[countdown?(singular?(useHours?'осталось':'осталась'):'осталось'):(singular?(useHours?'прошло':'прошла'):'прошло')];
        if(useHours)out.push(...unitParts(hours,'hour',pack));
        if(minutes)out.push(...unitParts(minutes,'min',pack));
        if(s||!useHours&&!minutes)out.push(...unitParts(s,'sec',pack));
        return out;
    }
    function phraseParts(text,pack,kind='exercise'){
        let t=clean(text);if(!t)return [];
        if(!/^подход \d+$/.test(t)&&has(pack,t))return [t];
        if(!/^подход \d+$/.test(t)&&has(pack,normalize(text).toLowerCase()))return [normalize(text).toLowerCase()];
        if(/^\d{1,3}$/.test(t))return numberParts(+t);
        let match=t.match(/^подход (\d{1,3})$/);
        if(match){const n=+match[1], ord=['','первый подход','второй подход','третий подход','четвёртый подход','пятый подход'][n];return ord&&has(pack,ord)?[ord]:has(pack,t)?[t]:['подход',...numberParts(n)];}
        match=t.match(/^(отдых\.\s*)?следующий подход (\d{1,3})$/);
        if(match){
            const next=has(pack,'следующий подход')?['следующий подход']:has(pack,'следующий')&&has(pack,'подход')?['следующий','подход']:[];
            const prefix=match[1]?['отдых']:[];
            const full=[...prefix,...next,...numberParts(+match[2])];
            if(next.length&&full.every(k=>has(pack,k)))return full;
            // Existing offline packs may lack «следующий»; keep the actual set number audible.
            const ordinal=phraseParts('подход '+match[2],pack,kind);
            const link=has(pack,'далее')?['далее']:has(pack,'дальше')?['дальше']:[];
            const fallback=[...prefix,...link,...ordinal];
            return ordinal.length&&fallback.every(k=>has(pack,k))?fallback:[];
        }
        match=t.match(/^цель[: —-]* (\d{1,3}) повторени[еяй]$/);
        if(match)return ['цель',...unitParts(+match[1],'rep',pack)];
        match=t.match(/^(\d{1,3}) подход(?:а|ов)? по (\d{1,3}) (повторени[еяй]|секунд[аы]?)$/);
        if(match)return [...unitParts(+match[1],'set',pack),'по',...unitParts(+match[2],match[3].startsWith('сек')?'sec':'rep',pack)];
        match=t.match(/^(.*?)\s*,\s*((?:цель[: —-]* \d+ повторени[еяй]|\d+ подход(?:а|ов)? по .+))$/);
        if(match){const a=phraseParts(match[1],pack,kind),b=phraseParts(match[2],pack,kind);return a.length&&b.length?[...a,...b]:[];}
        match=t.match(/^(отдых|необходимо попить воды)\.\s*следующее (.+)$/);
        if(match){const parts=phraseParts('следующее '+match[2],pack,kind);return parts.length?[match[1],...parts]:[];}
        match=t.match(/^следующее (.+)$/);
        if(match){const parts=phraseParts(match[1],pack,'exercise');return parts.length?['следующее',...parts]:[];}
        match=t.match(/^(\d{1,3})\.\s*(.+)$/);
        if(match){const parts=phraseParts(match[2],pack,kind);return parts.length?[...numberParts(+match[1]),...parts]:[];}
        const parts=[];let rest=t;
        while(rest){
            match=rest.match(/^(\d{1,3}) (секунд[аы]?|минут[аы]?|час(?:а|ов)?|повторени[еяй]|подход(?:а|ов)?)(?: |$)/);
            if(!match)break;
            const type=match[2].startsWith('сек')?'sec':match[2].startsWith('мин')?'min':match[2].startsWith('час')?'hour':match[2].startsWith('пов')?'rep':'set';
            parts.push(...unitParts(+match[1],type,pack));rest=rest.slice(match[0].length).trim();
        }
        if(parts.length&&!rest)return parts;
        // An unmatched phrase is synthesized locally, never replaced with a generic word.
        return [];
    }
    function parsePack(b,id){
        if(b.byteLength<4)throw Error('Повреждённая голосовая база');
        const dv=new DataView(b),size=dv.getUint32(0,true);
        if(size<2||size>1000000||size+4>=b.byteLength)throw Error('Повреждённая голосовая база');
        const h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,size))),pcm=new DataView(b,4+size);
        if(h.version!==1||h.rate!==24000||h.voice!==id||!h.clips||pcm.byteLength%2)throw Error('Неверная голосовая база');
        for(const [k,pair] of Object.entries(h.clips))if(k.length>300||!Array.isArray(pair)||pair.length!==2||!pair.every(Number.isSafeInteger)||pair[0]<0||pair[1]<1||(pair[0]+pair[1])*2>pcm.byteLength)throw Error('Повреждённый фрагмент');
        return {...h,pcm};
    }
    function combine(pack,parts){
        if(!pack||!parts?.length||parts.some(x=>!has(pack,x)))return null;
        const gap=Math.round(pack.rate*.055),length=parts.reduce((sum,x)=>sum+clipPack(pack,x).clips[x][1],0)+gap*(parts.length-1);
        if(length>pack.rate*45)return null;
        const pcm=new Float32Array(length);let pos=0;
        for(const x of parts){const source=clipPack(pack,x),[from,len]=source.clips[x];for(let i=0;i<len;i++)pcm[pos+i]=source.pcm.getInt16((from+i)*2,true)/32768;pos+=len+gap;}
        return {pcm,rate:pack.rate};
    }
    function db(){
        if(!dbPromise){
            const pending=new Promise((res,rej)=>{
                let finished=false,r;
                const fail=e=>{if(finished)return;finished=true;clearTimeout(timer);rej(e);};
                const timer=setTimeout(()=>fail(Error('Хранилище голоса не ответило')),2500);
                try{r=indexedDB.open('ft-silero-cis-v1:'+new URL('.',document.baseURI).pathname,1);}catch(e){fail(e);return;}
                r.onupgradeneeded=()=>{r.result.createObjectStore('packs');r.result.createObjectStore('phrases');};
                r.onsuccess=()=>{
                    const d=r.result;if(finished){d.close();return;}
                    finished=true;clearTimeout(timer);
                    const invalidate=()=>{if(dbPromise===pending)dbPromise=null;try{d.close();}catch(e){}};
                    d.onversionchange=invalidate;d.onclose=invalidate;res(d);
                };
                r.onerror=()=>fail(r.error);r.onblocked=()=>fail(Error('Хранилище голоса занято'));
            });
            dbPromise=pending;pending.catch(()=>{if(dbPromise===pending)dbPromise=null;});
        }
        return dbPromise;
    }
    async function store(mode,fn,table='packs'){
        const pending=db(),d=await pending;
        try{return await new Promise((res,rej)=>{
            const tx=d.transaction(table,mode),r=fn(tx.objectStore(table));
            const timer=setTimeout(()=>{try{tx.abort();}catch(e){}rej(Error('Хранилище голоса не ответило'));},3500);
            tx.oncomplete=()=>{clearTimeout(timer);res(r.result);};
            tx.onerror=tx.onabort=()=>{clearTimeout(timer);rej(tx.error||Error('Хранилище недоступно'));};
        });}catch(e){if(dbPromise===pending){dbPromise=null;try{d.close();}catch(_){} }throw e;}
    }
    async function migrate(){
        if(typeof DB==='undefined'||!DB.settings)return;
        let changed=false;
        function visit(o){if(!o||typeof o!=='object')return;for(const k of Object.keys(o)){if(k==='voiceURI'&&typeof o[k]==='string'&&(o[k].startsWith('piper:')||o[k].startsWith('silero:'))){o[k]=null;changed=true;}else if(typeof o[k]==='object')visit(o[k]);}}
        for(const key of ['settings','workouts','templates','programs']){changed=false;visit(DB[key]);if(changed){await saveDB(key);status='Старые голоса удалены. Скачайте новый голос.';}}
        try{indexedDB.deleteDatabase('ft-silero-v1:'+new URL('.',document.baseURI).pathname);}catch(e){}
        try{indexedDB.deleteDatabase('ft-local-voice-v1:'+new URL('.',document.baseURI).pathname);}catch(e){}
        try{globalThis.caches?.delete('ft-local-voice-runtime-v1:'+new URL('.',document.baseURI).pathname).catch(()=>{});}catch(e){}
    }
    async function load(){
        if(loaded||!supported())return;
        if(!loading)loading=(async()=>{
            for(const id of await store('readonly',s=>s.getAllKeys()))if(voices.some(v=>v.id===id))installed.add(id);
            loaded=true;
            const id=voice(typeof DB!=='undefined'?DB.settings.voiceURI:null)?.id;
            if(id&&installed.has(id))await loadPack(id);
        })().catch(()=>{}).finally(()=>{loading=null;});
        await loading;
    }
    function loadPack(id){
        if(packs.has(id))return Promise.resolve(packs.get(id));
        if(packJobs.has(id))return packJobs.get(id);
        const job=(async()=>{const blob=await store('readonly',s=>s.get(id));if(!blob)return null;const p=parsePack(await blob.arrayBuffer(),id);packs.set(id,p);return p;})().catch(()=>null).finally(()=>packJobs.delete(id));
        packJobs.set(id,job);return job;
    }
    const engineCacheName=()=> 'ft-cis-model-v1:'+new URL('.',document.baseURI).pathname;
    const engineURL=name=>new URL(root+name,document.baseURI).href;
    const phraseMemory=new Map(),inflight=new Map(),engineRequests=new Map();
    let engine,engineReady,serial=Promise.resolve(),engineEpoch=0,sequence=0,idleTimer,warmItems=[],warmRunning=false,lastVoiceError=0;
    // Only repetition-goal announcements need new prosody and a new PCM cache key.
    function goalSpeechParts(text){
        const m=normalize(text).match(/^(?:(.*?)\s*,\s*)?цель\s*[:—-]?\s*(\d{1,3}\s+повторени[еяй])$/iu);
        return m?[m[1]?.trim(), 'Цель '+m[2]].filter(Boolean):null;
    }
    function setStageSpeechParts(text){
        const m=normalize(text).match(/^(?:(.*?)\s*,\s*)?(первый подход|подход \d{1,3})(?:\s*,\s*цель\s*[:—-]?\s*(\d{1,3}\s+повторени[еяй]))?$/iu);
        return m?[m[1]?.trim(),m[2],m[3]?'Цель '+m[3]:null].filter(Boolean):null;
    }
    const phraseKey=(id,text)=>id+'\n'+(setStageSpeechParts(text)?'set-flow-v3\n':goalSpeechParts(text)?'goal-flow-v2\n':'')+normalize(text).toLowerCase();
    function joinGoalAudio(parts){
        if(!parts.length||parts.some(d=>!d.pcm?.length||d.rate!==24000))throw Error('Пустая фраза');
        if(parts.length===1)return {pcm:parts[0].pcm,rate:24000};
        // Tiny boundary before the whole goal phrase; never separate «Цель» and the number.
        const gap=4320,total=parts.reduce((sum,d)=>sum+d.pcm.length,0)+gap*(parts.length-1);
        const pcm=new Float32Array(total);let offset=0;
        for(const d of parts){pcm.set(d.pcm,offset);offset+=d.pcm.length+gap;}
        return {pcm,rate:24000};
    }
    async function hash(bytes){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');}
    async function installEngine(){
        const cache=await caches.open(engineCacheName());
        const r=await fetch(engineURL('assets.json'),{cache:'no-store'});if(!r.ok)throw Error('Нет описания движка');
        const b=await r.arrayBuffer();if(await hash(b)!=='228af410f7be2ecc5d917b0538fbe88581edaebd845afb8c94f23cd9d17660f7')throw Error('Неверная версия движка');
        const manifest=JSON.parse(new TextDecoder().decode(b));const list=Object.values(manifest).flat(),total=list.reduce((n,p)=>n+p.size,0);let downloaded=0;
        for(const p of list){
            const url=engineURL(p.file),local=await cache.match(url);
            if(local&&Number(local.headers.get('Content-Length'))===p.size){downloaded+=p.size;continue;}
            status='Движок '+Math.floor(downloaded/total*100)+'%';draw();
            const res=await fetch(url,{cache:'no-store'});if(!res.ok)throw Error('Не удалось скачать движок');
            const bytes=await res.arrayBuffer();
            if(bytes.byteLength!==p.size||await hash(bytes)!==p.sha)throw Error('Повреждён файл движка');
            await cache.put(url,new Response(bytes,{headers:{'Content-Length':String(p.size)}}));downloaded+=p.size;
        }
        await cache.put(engineURL('assets.json'),new Response(b,{headers:{'Content-Type':'application/json'}}));
    }
    function killEngine(){
        clearTimeout(idleTimer);if(engine)engine.terminate();engine=null;engineReady=null;
        for(const j of engineRequests.values()){clearTimeout(j.timer);j.reject(Error('Движок остановлен'));}
        engineRequests.clear();
    }
    function workerAsk(type,text,id,timeout=45000){
        return new Promise((resolve,reject)=>{
            const request=++sequence,timer=setTimeout(()=>{if(!engineRequests.has(request))return;engineRequests.delete(request);reject(Error('Движок не ответил'));killEngine();},timeout);
            engineRequests.set(request,{resolve,reject,timer});
            try{engine.postMessage({id:request,type,text,voice:id});}catch(e){clearTimeout(timer);engineRequests.delete(request);reject(e);}
        });
    }
    function ensureEngine(){
        if(engineReady)return engineReady;
        const worker=engine=new Worker(engineURL('worker.js'));
        engine.onmessage=e=>{const d=e.data;if(d.type==='progress'){if(busy){status='Подготовка нейросети…';draw();}return;}const j=engineRequests.get(d.id);if(!j)return;clearTimeout(j.timer);engineRequests.delete(d.id);d.ok?j.resolve(d):j.reject(Error(d.error));};
        engine.onerror=()=>{if(engine===worker)killEngine();};
        engineReady=workerAsk('init',null,null,60000).catch(e=>{if(engine===worker)killEngine();throw e;});
        return engineReady;
    }
    function exclusive(fn){
        const epoch=engineEpoch;
        const job=serial.then(async()=>{if(epoch!==engineEpoch)throw Error('Устаревшая задача озвучки');clearTimeout(idleTimer);try{return await fn();}finally{if(epoch===engineEpoch)idleTimer=setTimeout(()=>{if(epoch===engineEpoch&&!inflight.size)killEngine();},120000);}});
        serial=job.catch(()=>{});return job;
    }
    function touch(key,data){
        phraseMemory.delete(key);phraseMemory.set(key,data);if(phraseMemory.size>80)phraseMemory.delete(phraseMemory.keys().next().value);return data;
    }
    async function storedPhrase(key){
        if(phraseMemory.has(key))return touch(key,phraseMemory.get(key));
        const d=await store('readonly',s=>s.get(key),'phrases').catch(()=>null);
        return d?.pcm?.length?touch(key,d):null;
    }
    async function rememberPhrase(key,data){
        touch(key,data);
        try{
            await store('readwrite',s=>s.put({...data,at:Date.now()},key),'phrases');
            const keys=await store('readonly',s=>s.getAllKeys(),'phrases');
            if(keys.length>160){const vals=await store('readonly',s=>s.getAll(),'phrases');const old=keys.map((k,i)=>[k,vals[i]?.at||0]).filter(x=>x[0]!==key).sort((a,b)=>a[1]-b[1]);for(const [k] of old.slice(0,keys.length-160))await store('readwrite',s=>s.delete(k),'phrases');}
        }catch(e){}
    }
    function synth(id,text){
        text=normalize(text);const key=phraseKey(id,text);
        if(!text)return Promise.resolve(null);
        if(inflight.has(key))return inflight.get(key);
        const epoch=engineEpoch,valid=()=>{if(epoch!==engineEpoch)throw Error('Устаревшая задача озвучки');};
        const job=exclusive(async()=>{
            const cached=await storedPhrase(key);valid();if(cached)return cached;
            const setParts=setStageSpeechParts(text),parts=setParts||goalSpeechParts(text)||[text],audio=[];
            for(const part of parts){
                valid();const pack=packs.get(id);
                const fixed=setParts&&pack&&/^(?:первый подход|подход \d{1,3})$/iu.test(part)?combine(pack,phraseParts(part,pack)):null;
                if(fixed)audio.push(fixed);
                else {await ensureEngine();valid();audio.push(await workerAsk('synth',part,id,30000));valid();}
            }
            const value=touch(key,joinGoalAudio(audio));rememberPhrase(key,value).catch(()=>{});return value;
        }).finally(()=>{if(inflight.get(key)===job)inflight.delete(key);});
        inflight.set(key,job);return job;
    }
    function queueWarm(id,text){
        text=normalize(text);if(!text||warmItems.length>=35)return;
        const key=phraseKey(id,text);if(phraseMemory.has(key)||inflight.has(key)||warmItems.some(x=>x.key===key))return;
        warmItems.push({id,text,key});
    }
    function drainWarm(){
        if(warmRunning||playingTask||document.hidden||!warmItems.length)return;
        const item=warmItems.shift();if(!installed.has(item.id)||lookup({id:item.id,text:item.text})){setTimeout(drainWarm,0);return;}
        const epoch=engineEpoch;warmRunning=true;synth(item.id,item.text).catch(()=>{}).finally(()=>{if(epoch===engineEpoch){warmRunning=false;setTimeout(drainWarm,30);}});
    }
    function prepare(uri,phrases=[]){
        const v=voice(uri);if(!v)return;
        load().then(async()=>{if(!installed.has(v.id))return;await loadPack(v.id);
            if(phrases.length){const priority=new Set(phrases.map(t=>phraseKey(v.id,t)));warmItems=warmItems.filter(x=>!priority.has(x.key));const previous=warmItems;warmItems=[];for(const text of phrases)queueWarm(v.id,text);warmItems.push(...previous.slice(0,Math.max(0,35-warmItems.length)));}drainWarm();
        }).catch(()=>{});
    }
    let progressTimer=null;
    function stopMedia() {
        clearTimeout(progressTimer);progressTimer=null;
        clearTimeout(playTimer);playTimer=null;
        if(playing){try{playing.onended=null;playing.stop();}catch(_){}playing=null;}
        if(localMedia){try{localMedia.onended=null;localMedia.onerror=null;localMedia.pause();localMedia.removeAttribute('src');localMedia.load();}catch(_){}localMedia=null;}
        if(localUrl){try{URL.revokeObjectURL(localUrl);}catch(_){}localUrl=null;}
    }
    const events=[];
    function trace(event,task){
        const type=task?.periodic?'интервал '+task.duration.seconds:task?.warning?'остаток '+task.duration?.seconds:task?.onend?'название':task?.terminal?'конец':task?.tick?'отсчёт':task?'фраза':'';
        events.push([new Date().toISOString().slice(11,23),typeof runState!=='undefined'&&runState?.phase||'-',event,type].join(' '));
        if(events.length>80)events.shift();
    }
    function diagnostics(){return events.join('\n')||'Событий пока нет';}
    function suspend(){
        trace('фон',currentTask);
        const missed=[currentTask,...playback,deferredAudio].find(t=>t?.periodic&&t.guard()&&(t.heard?.()||0)<.15&&!t.fallbackStarted);
        if(missed&&runState)runState.lastBeepTargetTime=missed.previous;
        const lost=[currentTask,...playback,deferredAudio].find(t=>t?.warning&&t.guard()&&(t.heard?.()||0)<.15&&!t.fallbackStarted);
        if(lost&&runState){
            const phase=runState.phase;
            if(phase==='work')runState.timerBeepPlayed=runState.workBeepPlayed=false;
            else if(phase==='rest'||phase==='warmup')runState[phase+'BeepPlayed']=false;
            trace('повтор при возврате',lost);
        }
        stop();
    }
    function stop(keepTerminal=false) {
        if(keepTerminal&&currentTask?.terminal&&eligible(currentTask,generation)){playback=playback.filter(t=>t.terminal);return;}
        const cancelFallback=currentTask?.fallbackStarted;
        generation++;playback=[];playingTask=false;deferredAudio=null;currentTask=null;stopMedia();
        if(cancelFallback)try{globalThis.speechSynthesis?.cancel();}catch(e){}
        if(previewAudio){try{previewAudio.pause();}catch(_){}previewAudio=null;}
    }
    const bounded=(promise,ms)=>{
        let timer;return Promise.race([Promise.resolve(promise),new Promise(resolve=>{timer=setTimeout(()=>resolve(null),ms);})]).finally(()=>clearTimeout(timer));
    };
    function wav(data){
        const n=data.pcm.length,b=new ArrayBuffer(44+n*2),v=new DataView(b);
        const word=(p,t)=>{for(let i=0;i<t.length;i++)v.setUint8(p+i,t.charCodeAt(i));};
        word(0,'RIFF');v.setUint32(4,36+n*2,true);word(8,'WAVE');word(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,data.rate,true);v.setUint32(28,data.rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);word(36,'data');v.setUint32(40,n*2,true);
        for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,data.pcm[i]))*32767),true);
        return new Blob([b],{type:'audio/wav'});
    }
    function eligible(task,mark) {
        return mark===generation && task.guard() && (!task.live||!document.hidden) && Date.now()-task.at<(task.tick?950:task.duration?8000:task.urgent?4500:14000);
    }
    function lookup(task){
        const pack=packs.get(task.id);
        if(task.data)return task.data;
        if(!pack||!installed.has(task.id))return null;
        if(task.duration){const k=task.duration.countdown&&!task.duration.plain&&task.duration.seconds===10?'осталось 10 секунд':null;return combine(pack,k&&has(pack,k)?[k]:durationParts(task.duration.seconds,task.duration.countdown,pack).slice(task.duration.plain?1:0));}
        if(/^(отдых\.\s*)?следующий подход \d{1,3}$/i.test(clean(task.text)))return phraseMemory.get(phraseKey(task.id,task.text))||combine(pack,phraseParts(task.text,pack));
        if(!goalSpeechParts(task.text)&&(/^\d{1,3}$/.test(task.text)||/^подход \d{1,3}$/i.test(task.text)||has(pack,clean(task.text))))return combine(pack,phraseParts(task.text,pack));
        return phraseMemory.get(phraseKey(task.id,task.text))||null;
    }
    async function pump() {
        if(playingTask || !playback.length)return;
        playingTask=true;
        const task=playback.shift(),mark=generation;task.at??=Date.now();currentTask=task;
        let ended=false;
        const done=(complete=true)=>{if(ended||mark!==generation)return;ended=true;stopMedia();playingTask=false;currentTask=null;if(complete)task.onend?.();pump();drainWarm();};
        if(!eligible(task,mark)){done(false);return;}
        const rescue=()=>{
            if(!eligible(task,mark)){done(false);return;}
            if((task.tick&&Date.now()-task.at>500)||!task.rescue||typeof task.fallback!=='function'||task.fallbackStarted||task.heard?.()>=0.15){done();return;}
            task.fallbackStarted=true;trace('резервный голос',task);
            // Last resort only: preserve the preferred voice setting and never play two voices together.
            stopMedia();
            playTimer=setTimeout(()=>{try{globalThis.speechSynthesis?.cancel();}catch(e){}done();},task.tick?800:task.onend?5000:3000);
            try{task.fallback(()=>done());}catch(e){done();}
        };
        let data=task.data;
        try{
            if(!data&&task.id){
                data=lookup(task);
                if(!data)await bounded(load(),task.urgent?650:1500);
                if(installed.has(task.id)) {
                    if(!packs.has(task.id))await bounded(loadPack(task.id),task.urgent?800:1500);
                    data=lookup(task);
                    if(!data&&!task.tick&&!task.duration){
                        const key=phraseKey(task.id,task.text);warmItems=warmItems.filter(x=>x.key!==key);
                        // Reading a previously generated title must never wait behind neural warmup.
                        data=await bounded(storedPhrase(key),500);
                        if(!data&&eligible(task,mark))data=await bounded(synth(task.id,task.text),task.urgent?1200:task.onend?6500:4500);
                    }
                }
            }
        }catch(e){if(mark!==generation)return;trace('ошибка подготовки',task);status='Озвучка: '+String(e.message||e).slice(0,100);draw();if(Date.now()-lastVoiceError>30000&&typeof showToast==='function'){lastVoiceError=Date.now();showToast('Не удалось озвучить фразу выбранным голосом');}}
        if(!eligible(task,mark)){done(false);return;}
        if(!data){
            // A stalled store/worker must not permanently silence the next announcement.
            if(task.live && !task.tick && !task.onend && !task.retried && !task.rescue){
                task.retried=true;playback.unshift(task);done(false);return;
            }
            if(task.live && eligible(task,mark) && !task.tick && Date.now()-lastVoiceError>30000 && typeof showToast==='function'){
                lastVoiceError=Date.now();showToast('Голос временно недоступен. Следующее сообщение будет повторно подготовлено.');
            }
            rescue();return;
        }
        task.data=data;
        // Preserve natural pitch/tempo; only enforce a lower bound for one-second tick slots.
        if(task.tick)task.rate=Math.max(task.rate||.95,Math.min(1,data.pcm.length/data.rate/.9));
        const recover=()=>{
            if(ended||mark!==generation)return;
            if(task.heard?.()>=0.15){done();return;}
            task.heard=null;
            if(eligible(task,mark)){
                if(typeof audioFreshGesture!=='undefined')audioFreshGesture=true;
                if(!task.tick && !task.outputRetried){task.outputRetried=true;playback.unshift(task);done(false);return;}
                if(task.live&&!task.onend&&!task.tick&&!task.rescue){deferredAudio=task;}
                // On iOS a fresh audio context may require the next trusted tap.
            }
            rescue();
        };
        const limit=Math.ceil(data.pcm.length/data.rate/(task.rate||1)*1000)+1200;
        try{
            if(task.skipWebAudio)throw Error('Retry with local media');
            const ctx=await bounded(task.context(),task.tick?600:1400);
            if(!eligible(task,mark)){done(false);return;}
            if(!ctx||ctx.state!=='running')throw Error('Audio interrupted');
            const buffer=ctx.createBuffer(1,data.pcm.length,data.rate);buffer.copyToChannel(data.pcm,0);
            const node=ctx.createBufferSource();node.buffer=buffer;node.playbackRate.value=task.rate||1;
            node.connect(ctx.destination);const start=ctx.currentTime;
            node.onended=()=>{
                if(ended||mark!==generation)return;
                if(ctx.state!=='running'||(data.pcm.length/data.rate>.15&&Number.isFinite(start)&&ctx.currentTime-start<.1)){
                    trace('прерван вывод',task);task.skipWebAudio=true;recover();return;
                }
                trace('завершено',task);done();
            };
            playing=node;node.start();trace('запуск',task);task.heard=()=>Math.max(0,ctx.currentTime-start);
            if(task.live&&Number.isFinite(start)&&data.pcm.length/data.rate>.3){
                progressTimer=setTimeout(()=>{
                    if(ended||mark!==generation||playing!==node)return;
                    if(ctx.currentTime-start<.04){
                        trace('остановились аудиочасы',task);
                        task.skipWebAudio=true;recover();
                    }
                },260);
            }
            // Safari can lose onended after an interruption; a watchdog always releases the queue.
            playTimer=setTimeout(()=>{if(ctx.state!=='running'||(Number.isFinite(start)&&ctx.currentTime-start < data.pcm.length/data.rate/(task.rate||1)*.8)){task.skipWebAudio=true;recover();}else done();},limit);return;
        }catch(e){if(mark!==generation)return;stopMedia();}
        // Use the SAME local PCM through HTML audio when Web Audio cannot resume.
        try{
            if(!eligible(task,mark)){done(false);return;}
            localUrl=URL.createObjectURL(wav(data));const audio=new Audio(localUrl);localMedia=audio;task.heard=()=>Number(audio.currentTime)||0;
            audio.playbackRate=task.rate||1;audio.onended=()=>done();audio.onerror=()=>recover();
            const started=await bounded(Promise.resolve(audio.play()).then(()=>true).catch(()=>false),600);
            if(ended)return;
            if(!eligible(task,mark)){done(false);return;}
            if(started){
                trace('медиа',task);
                if(task.live&&data.pcm.length/data.rate>.45)progressTimer=setTimeout(()=>{
                    if(!ended&&mark===generation&&localMedia===audio&&audio.currentTime<.04){trace('медиа не запустилось',task);recover();}
                },380);
                playTimer=setTimeout(()=>{if(audio.ended||audio.currentTime >= data.pcm.length/data.rate*.85)done();else recover();},limit);return;}
        }catch(e){}
        recover();
    }
    function resetOutput(){
        if(currentTask?.fallbackStarted)return;
        const queued=playback.slice();
        const latest=deferredAudio||(currentTask?.live?currentTask:null)||playback.findLast(x=>x.live);
        const heard=latest?.heard?.()||0;
        stop();
        playback=queued.filter(t=>t!==latest&&eligible(t,generation));
        if(latest&&heard<0.15&&eligible(latest,generation)&&!latest.fallbackStarted){latest.outputRetried=false;latest.skipWebAudio=false;latest.heard=null;deferredAudio=latest;}
    }
    function retryAudio(){
        if(deferredAudio&&!playingTask){
            const task=deferredAudio;deferredAudio=null;
            if(eligible(task,generation))playback.unshift(task);
        }
        if(!playingTask&&playback.length)pump();
    }
    function hasPending(){return !!(currentTask&&eligible(currentTask,generation)||playback.some(t=>eligible(t,generation)));}
    function foreground(hiddenMs=0){
        trace('возврат '+Math.round(hiddenMs/1000)+' с');
        const v=voice(getEffectiveSetting('voiceURI'));
        if(!v)return;
        // WebKit can freeze or discard a suspended worker without settling its requests.
        // Leave installed voice packs and PCM cache intact; isolate only the stale generation.
        if(hiddenMs>=60000&&!busy){
            engineEpoch++;killEngine();serial=Promise.resolve();inflight.clear();warmRunning=false;warmItems=[];
        }
        load().then(()=>loadPack(v.id)).catch(()=>{});prepareRun();drainWarm();
    }
    function route(uri,text,opts) {
        const v=voice(uri);
        if(!v||!supported())return false;
        text=normalize(text);if(!text){opts.onend?.();return true;}
        if(opts.button&&currentTask&&eligible(currentTask,generation)&&(currentTask.urgent||currentTask.onend||currentTask.rescue))return true;
        const ending=!!(currentTask?.terminal&&eligible(currentTask,generation)||playback.some(t=>t.terminal&&eligible(t,generation)));
        const warning=currentTask?.warning&&eligible(currentTask,generation)||playback.some(t=>t.warning&&eligible(t,generation));
        if((opts.replace||opts.tick)&&!(ending&&!opts.terminal)&&!(warning&&!opts.urgent&&!opts.tick)){
            stop();try{if(globalThis.speechSynthesis?.speaking||globalThis.speechSynthesis?.pending)globalThis.speechSynthesis.cancel();}catch(e){}
        }else deferredAudio=null;
        if(ending&&!opts.terminal)playback=playback.filter(t=>!t.tick&&(!t.replace||t.terminal));
        if(opts.live&&document.hidden){opts.onend?.();return true;}
        const task={...opts,id:v.id,text,at:Date.now()};
        if(task.tick)task.rate=Math.min(task.rate||1,.95);
        task.data=lookup(task);
        // Never switch voices just because an exercise or button phrase is not cached.
        // Discard stale timings and cap queued announcements.
        if(playback.length>=4){const stale=playback.findIndex(t=>!t.terminal);if(stale>=0)playback.splice(stale,1);}
        trace('очередь',task);playback.push(task);pump();return true;
    }
    async function download(id){
        const v=voices.find(x=>x.id===id);if(!v||busy||!supported())return;
        busy=id;status='Скачивание…';draw();
        try{
            await installEngine();
            const chunks=[];let n=0,last=-1;
            // Each asset is below GitHub's web upload file size limit.
            for(let i=1;i<=Math.ceil(v.size/16000000);i++){
                const r=await fetch(new URL(root+id+'.part'+i,document.baseURI),{cache:'no-store'});
                if(!r.ok)throw Error('Не удалось скачать голос');
                if(r.body?.getReader){
                    const reader=r.body.getReader();
                    while(true){const x=await reader.read();if(x.done)break;chunks.push(x.value);n+=x.value.length;const percent=Math.min(100,Math.floor(n/v.size*100));if(percent!==last){last=percent;status='Скачивание '+percent+'%';draw();}}
                }else{const b=await r.arrayBuffer();chunks.push(b);n+=b.byteLength;}
            }
            if(n!==v.size)throw Error('Неполная голосовая база');
            const bytes=await new Blob(chunks).arrayBuffer();
            const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
            if(hash!==v.sha)throw Error('Файл голоса повреждён');
            const pack=parsePack(bytes,id);
            if(!combine(pack,['preview']))throw Error('Нет контрольной фразы');
            status='Проверка нейросети…';draw();await ensureEngine();
            await store('readwrite',s=>s.put(new Blob([bytes]),id));packs.set(id,pack);installed.add(id);
            status='Голос готов. Можно выбрать.';clearTimeout(idleTimer);idleTimer=setTimeout(killEngine,120000);
        }catch(e){status='Не удалось установить: '+String(e.message||e).slice(0,120);}
        finally{busy='';draw();}
    }
    function choose(id){
        if(!installed.has(id)||busy)return;stop();try{speechSynthesis.cancel();}catch(e){}
        DB.settings.voiceURI=prefix+id;saveDB('settings');warmItems=warmItems.filter(x=>x.id===id);for(const other of packs.keys())if(other!==id)packs.delete(other);renderVoiceOptions();prepare(prefix+id);
    }
    async function remove(id){
        if(busy)return;busy=id;status='Удаление…';draw();stop();
        try{
            await store('readwrite',s=>s.delete(id));installed.delete(id);packs.delete(id);warmItems=warmItems.filter(x=>x.id!==id);for(const k of await store('readonly',s=>s.getAllKeys(),'phrases'))if(k.startsWith(id+'\n')){phraseMemory.delete(k);await store('readwrite',s=>s.delete(k),'phrases');}if(!installed.size){killEngine();await caches.delete(engineCacheName());}
            if(DB.settings.voiceURI===prefix+id)DB.settings.voiceURI=null;
            if(DB.settings.quickStartPrefs?.voiceURI===prefix+id)DB.settings.quickStartPrefs.voiceURI=null;
            for(const k of ['settings','workouts','templates','programs']){let changed=false;const walk=o=>{if(!o||typeof o!=='object')return;for(const key of Object.keys(o)){if(key==='voiceURI'&&o[key]===prefix+id){o[key]=null;changed=true;}else if(typeof o[key]==='object')walk(o[key]);}};walk(DB[k]);if(changed)saveDB(k);}
            saveDB('settings');status='Голос удалён';renderVoiceOptions();
        }catch(e){status='Не удалось удалить голос';}finally{busy='';draw();}
    }
    function preview(id){
        const v=voices.find(x=>x.id===id);if(!v)return;stop();try{speechSynthesis.cancel();}catch(e){}
        if(installed.has(id)){
            const mark=generation,context=getAudioCtx();
            loadPack(id).then(pack=>{if(mark!==generation)return;const data=combine(pack,['preview']);if(!data)throw Error('Нет примера');playback.push({data,context:()=>context,rate:DB.settings.voiceRate||1,guard:()=>mark===generation});pump();}).catch(()=>{status='Не удалось воспроизвести пример';draw();});
        }else{previewAudio=new Audio(new URL(root+id+'.wav',document.baseURI));previewAudio.play().catch(()=>{status='Пример недоступен. Проверьте интернет.';draw();});}
    }
    function draw(){
        const el=document.getElementById('local-voice-options');if(!el)return;
        if(!supported()){el.textContent='Локальная озвучка недоступна в этом браузере.';return;}
        el.innerHTML='<div class="sound-desc" style="padding:4px 0 8px">Silero CIS. Один общий движок (~75 МБ) и отдельные быстрые таймерные фразы. После установки любой текст генерируется на устройстве. Интернет для тренировок не нужен.</div>'+
            voices.map(v=>{const have=installed.has(v.id),sel=have&&DB.settings.voiceURI===prefix+v.id;return '<div class="sound-option ft-local-voice '+(sel?'selected':'')+'"><div class="sound-info"><div class="sound-name">'+v.name+(sel?' · выбран':'')+'</div><div class="sound-desc">'+v.desc+(have?' · установлен':' · '+Math.ceil(v.size/1048576)+' МБ')+'</div><div class="ft-local-voice-actions"><button class="btn" type="button" onclick="FTLocalVoice.preview(\''+v.id+'\')">▶ Слушать</button>'+(have?'<button class="btn '+(sel?'':'accent')+'" type="button" '+(sel||busy?'disabled':'')+' onclick="FTLocalVoice.choose(\''+v.id+'\')">'+(sel?'Выбран':'Выбрать')+'</button><button class="btn" type="button" '+(busy?'disabled':'')+' onclick="FTLocalVoice.remove(\''+v.id+'\')">Удалить</button>':'<button class="btn accent" type="button" '+(busy?'disabled':'')+' onclick="FTLocalVoice.download(\''+v.id+'\')">Скачать</button>')+'</div></div></div>';}).join('')+'<div id="local-voice-status" class="sound-desc" role="status" aria-live="polite"></div>';
        el.querySelector('#local-voice-status').textContent=status;
    }
    function render(){draw();load().then(draw);}
    function options(){return voices.filter(v=>installed.has(v.id)).map(v=>({name:v.name+' (офлайн)',voiceURI:prefix+v.id,lang:'ru-RU'}));}
    function announce(text,fallback,multiplier,replace,onend,urgent=false,duration=null,options={}){
        const uri=getEffectiveSetting('voiceURI');if(!voice(uri))return false;
        const session=runState,index=session?.index,phase=session?.phase,set=session?.currentSet;
        const tick=phase==='countdown'&&/^\d+$/.test(normalize(text));const tickValue=session?.countdownValue;
        return route(uri,text,{fallback,replace:replace||urgent,onend,urgent,duration,tick,periodic:!!options.periodic,previous:options.previous,warning:!!options.warning,button:!!options.button,terminal:!!options.terminal,rescue:!!(options.rescue||onend||urgent||tick),live:true,context:getAudioCtx,rate:tick?Math.min(getEffectiveSetting('voiceRate')||1,.95):(getEffectiveSetting('voiceRate')||1),
            guard:()=>runState===session&&!session?.isMuted&&!session?._menuOpen&&((options.terminal&&session?.index>=index&&session?.index<=index+1)||session?.index===index&&session?.phase===phase&&session?.currentSet===set&&isVoiceMode()&&getEffectiveSetting('voiceURI')===uri)&&(!tick||session?.countdownValue===tickValue)&&(!(duration||tick)||!session?.[phase+'Paused'])});
    }
    function unlock(){if(supported()&&(voice(DB.settings.voiceURI)||options().length)){unlockAudio();const uri=typeof getEffectiveSetting==='function'?getEffectiveSetting('voiceURI'):DB.settings.voiceURI;prepare(uri);load().then(()=>{const v=voice(uri);if(v&&installed.has(v.id)&&!engineReady&&!inflight.size)exclusive(ensureEngine).catch(()=>{});});}}
    function prepareBetweenSetRest(){
        if(typeof runState==='undefined'||!runState||runState.isMuted)return;
        const el=runState.workout?.exercises?.[runState.index],set=runState.currentSet||1;
        if(el?.type!=='sets'||set>=(el.setsCount||3)||el.circuit?.role==='work'&&el.restBetweenSets===0)return;
        const setting=k=>FTCore.resolved({...runState,phase:'rest',restPhase:'between-sets'},DB.settings,k);
        if(setting('soundMode')!=='voice')return;
        const uri=setting('voiceURI');if(!voice(uri))return;
        const phrases=[];
        for(let j=set+1;j<=Math.min(set+2,el.setsCount||3);j++)phrases.push(FTCore.betweenSetRestSpeech(j,setting('announceRestName'),setting('announceNumbers')));
        prepare(uri,phrases.filter(Boolean));
    }
    function prepareRun(){
        if(typeof runState==='undefined'||!runState||!isVoiceMode()||runState.isMuted)return;
        const w=runState.workout,uri=getEffectiveSetting('voiceURI');if(!voice(uri)||!w?.exercises)return;
        const phrases=[FTCore.spokenName(w.name)],indexes=Array.from({length:w.exercises.length},(_,i)=>i).sort((a,b)=>Math.abs(a-runState.index)-Math.abs(b-runState.index));
        for(const i of indexes){
            const el=w.exercises[i],setting=k=>FTCore.resolved({...runState,index:i,phase:el.kind==='rest'?'rest':'work',restPhase:null},DB.settings,k);
            if(el.kind==='rest'){
                const next=findNextElement(w.exercises,i);
                let rest=setting('announceRestName')!==false?(el.restType==='water'?'Необходимо попить воды':el.circuit?.role==='round'?'Отдых между кругами':el.circuit?.role==='between'?'Отдых между упражнениями':'Отдых'):'';
                if(next?.el.kind==='exercise'){
                    const n=next.el.circuit?.slot ?? getExerciseNumber(w.exercises,next.idx),num=setting('announceNumbers'),name=setting('announceExerciseName')!==false;
                    const part=num&&name?n+'. '+(next.el.name||''):num?String(n):name?(next.el.name||''):'';
                    if(part)rest=rest?rest+'. Следующее '+part:'Следующее '+part;
                }
                if(rest)phrases.push(rest);continue;
            }
            if(el.kind!=='exercise')continue;
            const n=el.circuit?.slot ?? getExerciseNumber(w.exercises,i),doNum=setting('announceNumbers'),doName=setting('announceExerciseName')!==false,doGoal=setting('announceExerciseGoal')!==false;
            let name=doNum&&doName?n+'. '+(el.name||'Упражнение'):doNum?String(n):doName?(el.name||'Упражнение'):'';
            if(!el.circuit&&el.type==='sets'&&el.setMode!=='time')name=doName?(el.name||'Упражнение'):'';
            if(doNum&&el.circuit?.role==='work'&&el.circuit.slot===1)name='Круг '+el.circuit.round+' из '+el.circuit.rounds+(name?', '+name:'');
            let goal='';
            if(doGoal){
                if(el.type==='reps'||timedReps(el)){const r=el.targetReps||10;goal='Цель: '+r+' '+pluralReps(r);}
                else if(el.type==='sets'&&el.setMode!=='time'){goal=FTCore.setGoalSpeech(el,1,doNum,doGoal,pluralReps);}
                else if(el.type==='sets'){const count=el.setsCount||3,r=el.targetReps||10;goal=count+' '+pluralApproaches(count)+' по '+(el.setMode==='time'?(el.setDuration||45)+' секунд':r+' '+pluralReps(r));}
            }
            if(!doGoal&&el.type==='sets'&&el.setMode!=='time')goal=FTCore.setGoalSpeech(el,1,doNum,false,pluralReps);
            phrases.push(FTCore.setStartSpeech(el,name,goal));
            if((doNum||doGoal)&&el.type==='sets'&&el.setMode!=='time')for(let j=2;j<=Math.min(5,el.setsCount||3);j++)phrases.push(FTCore.setGoalSpeech(el,j,doNum,doGoal,pluralReps));
        }
        prepare(uri,phrases.slice(0,16));
        if(runState.phase==='work'||runState.phase==='rest')prepareBetweenSetRest();
    }
    function active(){return typeof getEffectiveSetting==='function'&&!!voice(getEffectiveSetting('voiceURI'));}
    return {route,announce,hasPending,suspend,diagnostics,trace,prepare,prepareRun,prepareBetweenSetRest,unlock,stop,render,download,remove,choose,preview,options,load,active,durationParts,phraseParts,parsePack,combine,retryAudio,resetOutput,foreground,normalize,migrate,goalSpeechParts,setStageSpeechParts,joinGoalAudio};
})();
