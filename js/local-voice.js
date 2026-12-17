/* Fit Trainer Pro — optional offline Piper voices. No user text leaves the device. */
const FTLocalVoice = (() => {
    'use strict';
    const root = 'voice/v1/', prefix = 'piper:', revision = '6249c8a9178e606f0de19227d5426e5dfaf9fc9e';
    const voices = [
        {id:'dmitri',name:'Дмитрий',desc:'Мужской · нейросетевой',sha:'f073356ebc4bd0f80c5af58df2953a5988bd5bdab1eb38635ce960b071fbefcb',configSha:'667ef3117bc642c2892dff7690d8bdc8ca4228aeaa783b2dc1416df632855e0d'},
        {id:'ruslan',name:'Руслан',desc:'Мужской · нейросетевой · личное использование',sha:'72a5f88e0b20928064eb45d88e1daa21f8af62d18613580d32cbb4aed48dcf7f',configSha:'706a4fb17bc304abd07809b552deae615e64dcbffbfbd09854ba37ca59e88117'},
        {id:'irina',name:'Ирина',desc:'Женский · нейросетевой · личное использование',sha:'8ff38212d23da300bbe3705c645e6e5b9475f0bfde01558eb17813e22acaaaaa',configSha:'c2ec28bb38e2b59e93b959b3e40348c1afebbd272f30fed5d41205d08e98a9d7',previewPack:true},
        {id:'terra',name:'Терра',desc:'Женский · нейросетевой · экспериментальный',sha:'edf8010bf52550896347b074eaee969dc8efec72cf116cdb10db7d54a84473e8',configSha:'67f1ea8d21a2ddcb7cf60a4f60f8e35a613cc33f0378dff093a7aa8c2b85c13e',modelSize:63516050,source:'https://huggingface.co/rraaww/ru_piper/resolve/ba4a8c784ff536f71e4dd48bd6815092fb02cd65/ru_RU-terra5871-medium.onnx',previewPack:true}
    ];
    const assets = ['worker.js','vendor/ort.wasm.min.js','vendor/ort-wasm-simd.wasm','vendor/ort-wasm.wasm','vendor/piper_phonemize.js','vendor/piper_phonemize.wasm','vendor/piper_phonemize.data'];
    // Pinned, checksum-verified third-party binaries are downloaded only on demand.
    const runtimeSources = {"vendor/piper_phonemize.data": {"url": "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.data", "sha": "29f1025eb23a5b5c192cd14a6efbce4509402ff265405072ee6f7d1a09b78f8c"}, "vendor/piper_phonemize.js": {"url": "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.js", "sha": "fef0c2fc442d24fdef5c7c7cc37d5da2314407640fe11ab1bfe347c723dff19b"}, "vendor/piper_phonemize.wasm": {"url": "https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.wasm", "sha": "b777cd107a91d2bcc6a1ea46f2c26a662a7407394fe84589198aeaa83dd7a9d6"}, "vendor/ort.wasm.min.js": {"url": "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/ort.wasm.min.js", "sha": "90533a3fd7006df7f897c0d63c468996da5c8e430e39964d92ebe586c4996614"}, "vendor/ort-wasm-simd.wasm": {"url": "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/ort-wasm-simd.wasm", "sha": "f533b5f21790563d7556c611c3835ac65848ee326da2689aac54ed7d9cc8c6a4"}, "vendor/ort-wasm.wasm": {"url": "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.18.0/dist/ort-wasm.wasm", "sha": "ebe7ec327f83aabc07e3b58487522481ccff10941f24182ab0428d0123652ff2"}};
    // Short, pre-rendered voice fragments shipped with the app. No inference is needed for timer speech.
    const packs=new Map(), packJobs=new Map();
    const ones=['ноль','одна','две','три','четыре','пять','шесть','семь','восемь','девять','десять','одиннадцать','двенадцать','тринадцать','четырнадцать','пятнадцать','шестнадцать','семнадцать','восемнадцать','девятнадцать'];
    const tens=['','','двадцать','тридцать','сорок','пятьдесят','шестьдесят','семьдесят','восемьдесят','девяносто'];
    const hundreds=['','сто','двести','триста','четыреста','пятьсот','шестьсот','семьсот','восемьсот','девятьсот'];
    const form=n=>n%10===1 && n%100!==11?0:n%10>=2 && n%10<=4 && !(n%100>=12 && n%100<=14)?1:2;
    function numberParts(n){
        if(!Number.isInteger(n)||n<0||n>999)return null;
        const out=[];if(n>=100){out.push(hundreds[Math.floor(n/100)]);n%=100;if(!n)return out;}
        if(n<20)out.push(ones[n]);else{out.push(tens[Math.floor(n/10)]);if(n%10)out.push(ones[n%10]);}return out;
    }
    function durationParts(seconds,countdown=false,pack=null){
        if(!Number.isFinite(seconds)||seconds<0)return null;
        const total=Math.floor(seconds),m=Math.floor(total/60),sec=total%60;
        if(m>999)return null;
        const out=[countdown?(form(m||sec)===0?'осталась':'осталось'):(form(m||sec)===0?'прошла':'прошло')];
        const unit=(n,forms)=>{
            const noun=forms[form(n)],short=(n===1?'одна':n===2?'две':String(n))+' '+noun;
            if(pack?.clips[short])out.push(short);else out.push(...numberParts(n),noun);
        };
        if(m)unit(m,['минута','минуты','минут']);
        if(sec||!m)unit(sec,['секунда','секунды','секунд']);
        return out;
    }
    function loadPack(id){
        if(packs.has(id))return Promise.resolve(packs.get(id));
        if(packJobs.has(id))return packJobs.get(id);
        const job=(async()=>{
            const r=await fetch(new URL('voice/time-v1/'+id+'.bin',document.baseURI));if(!r.ok)throw Error('Timer pack unavailable');
            const b=await r.arrayBuffer(),dv=new DataView(b),size=dv.getUint32(0,true);
            if(size<2||size>100000||size+4>=b.byteLength)throw Error('Bad timer pack');
            const h=JSON.parse(new TextDecoder().decode(new Uint8Array(b,4,size))),pcm=new DataView(b,4+size);
            if(h.version!==1||h.rate!==22050||!h.clips||pcm.byteLength%2)throw Error('Bad timer pack');
            for(const pair of Object.values(h.clips))if(!Array.isArray(pair)||pair.length!==2||!pair.every(Number.isSafeInteger)||pair[0]<0||pair[1]<1||(pair[0]+pair[1])*2>pcm.byteLength)throw Error('Bad clip');
            const pack={...h,pcm};packs.set(id,pack);return pack;
        })().catch(()=>null).finally(()=>packJobs.delete(id));
        packJobs.set(id,job);return job;
    }
    function combine(pack,parts){
        if(!pack||!parts||parts.some(x=>!Object.hasOwn(pack.clips,x)))return null;
        const gap=Math.round(pack.rate*.025),length=parts.reduce((sum,x)=>sum+pack.clips[x][1],0)+gap*(parts.length-1);
        const pcm=new Float32Array(length);let pos=0;
        for(const x of parts){const [from,len]=pack.clips[x];for(let i=0;i<len;i++)pcm[pos+i]=pack.pcm.getInt16((from+i)*2,true)/32768;pos+=len+gap;}
        return {pcm,rate:pack.rate};
    }
    function packedText(id,text){
        const pack=packs.get(id);if(!pack)return null;
        if(Object.hasOwn(pack.clips,text))return combine(pack,[text]);
        if(/^\d{1,3}$/.test(text)){const n=Number(text),parts=numberParts(n);if(parts){const last=parts.length-1;if(parts[last]==='одна')parts[last]='один';if(parts[last]==='две')parts[last]='два';return combine(pack,parts);}}
        return null;
    }
    const common = ['1','2','3','4','5','6','7','8','9','10','Разминка','разминка завершена','Отдых','отдых закончен','время вышло','упражнение сделано','голос выбран','скорость изменена','Пауза','Продолжаем','Подход 1','Подход 2','Подход 3','Подход 4','Подход 5','30 секунд','1 минута','2 минуты','3 минуты','10 секунд','20 секунд','45 секунд','Приготовься. Одна минута'];
    let dbPromise, loaded = false, loading, busy = '', status = '', previewAudio, installed = new Set(), memory = new Map(), worker, workerVoice, serial = Promise.resolve(), requests = new Map(), nextId = 0, pending = new Set(), generation = 0, playing, playback = [], playingTask = false, idleTimer, playTimer, deferredAudio, localMedia, localUrl, warmQueue=[], warming=false, currentTask=null;
    const base = () => new URL(root, document.baseURI).href;
    const cacheName = () => 'ft-local-voice-runtime-v1:' + new URL('.',document.baseURI).pathname;
    const supported = () => typeof Worker !== 'undefined' && typeof indexedDB !== 'undefined' && typeof caches !== 'undefined' && !!globalThis.crypto?.subtle;
    const modelUrl = v => 'https://huggingface.co/rhasspy/piper-voices/resolve/'+revision+'/ru/ru_RU/'+v.id+'/medium/';
    const voice = uri => voices.find(v => prefix+v.id===uri);
    const key = (id,text) => id+'\n'+text;
    const normalize = text => String(text || '').replace(/[\p{Extended_Pictographic}\p{Regional_Indicator}\p{Emoji_Modifier}\u200D\uFE0E\uFE0F]/gu,' ').replace(/(^|[,.!?:;]\s*)цель(?=\s+\d)/giu,'$1Цель:').trim().replace(/\s+/g,' ').slice(0,300);
    function db() {
        if (!dbPromise) dbPromise = new Promise((resolve,reject) => {
            const req = indexedDB.open('ft-local-voice-v1:'+new URL('.',document.baseURI).pathname,1);
            req.onupgradeneeded = () => { req.result.createObjectStore('models'); req.result.createObjectStore('phrases'); };
            req.onsuccess = () => resolve(req.result); req.onerror = () => reject(req.error);
        }).catch(err => {dbPromise=null; throw err;});
        return dbPromise;
    }
    async function store(name,mode,action) {
        const d = await db();
        return new Promise((resolve,reject) => {
            const tx=d.transaction(name,mode), req=action(tx.objectStore(name));
            tx.oncomplete=()=>resolve(req.result); tx.onerror=tx.onabort=()=>reject(tx.error || Error('Storage unavailable'));
        });
    }
    const get=(s,k)=>store(s,'readonly',x=>x.get(k));
    const put=(s,k,v)=>store(s,'readwrite',x=>x.put(v,k));
    const del=(s,k)=>store(s,'readwrite',x=>x.delete(k));
    async function load() {
        if (loaded || !supported()) return;
        if (!loading) loading = (async()=>{
            installed = new Set(await store('models','readonly',s=>s.getAllKeys()));
            loaded = true;
            for(const id of installed)loadPack(id);
            const [keys,values]=await Promise.all([store('phrases','readonly',s=>s.getAllKeys()),store('phrases','readonly',s=>s.getAll())]);
            keys.map((k,i)=>[k,values[i]]).sort((a,b)=>(a[1]?.usedAt||0)-(b[1]?.usedAt||0)).slice(-96).forEach(([k,v])=>{if(installed.has(k.split('\n')[0])&&!memory.has(k))touch(k,v);});
        })().catch(()=>{}).finally(()=>{loading=null;});
        await loading;
    }
    async function digest(bytes) { return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),n=>n.toString(16).padStart(2,'0')).join(''); }
    async function runtime() {
        // Worker imports are served by the application's service worker from its dedicated cache.
        if (!navigator.serviceWorker?.controller) {
            await Promise.race([navigator.serviceWorker?.ready || Promise.reject(Error('Офлайн-кэш недоступен')),new Promise((_,reject)=>setTimeout(()=>reject(Error('Откройте приложение повторно')),10000))]);
            if(!navigator.serviceWorker?.controller)throw Error('Откройте приложение повторно');
        }
        const cache = await caches.open(cacheName());
        for (let i=0;i<assets.length;i++) {
            const url=base()+assets[i];
            if (await cache.match(url)) continue;
            status='Компоненты озвучки '+(i+1)+' из '+assets.length; draw();
            const source=runtimeSources[assets[i]];
            const r=await fetch(source?.url || url,{cache:'reload'});
            if (!r.ok) throw Error('Не удалось загрузить движок');
            if(source){
                const bytes=await r.arrayBuffer();
                if(await digest(bytes)!==source.sha)throw Error('Компонент озвучки повреждён');
                const type=assets[i].endsWith('.js')?'application/javascript':assets[i].endsWith('.wasm')?'application/wasm':'application/octet-stream';
                await cache.put(url,new Response(bytes,{headers:{'Content-Type':type}}));
            }else await cache.put(url,r);
        }
    }
    function kill() {
        if(worker) worker.terminate(); worker=null; workerVoice=null;
        for(const r of requests.values()){clearTimeout(r.timer);r.reject(Error('Voice reset'));}
        requests.clear();
    }
    function ask(type, payload, limit=25000) {
        return new Promise((resolve,reject)=>{
            const id=++nextId;
            const timer=setTimeout(()=>{requests.delete(id);reject(Error('Voice timeout'));kill();},limit);
            requests.set(id,{resolve,reject,timer});
            try {worker.postMessage({id,type,...payload});} catch(e){clearTimeout(timer);requests.delete(id);reject(e);}
        });
    }
    async function init(id,record) {
        if(worker && workerVoice===id) return;
        kill();
        worker=new Worker(base()+'worker.js');
        worker.onmessage=e=>{const r=requests.get(e.data.id);if(!r)return;requests.delete(e.data.id);clearTimeout(r.timer);e.data.ok?r.resolve(e.data):r.reject(Error(e.data.error));};
        worker.onerror=()=>kill();
        try {await ask('init',{model:record.model,settings:record.config},45000);workerVoice=id;} catch(e){kill();throw e;}
    }
    function exclusive(fn) {
        const job=serial.then(async()=>{clearTimeout(idleTimer);try{return await fn();}finally{idleTimer=setTimeout(()=>{if(!pending.size)kill();},90000);}});
        serial=job.catch(()=>{});return job;
    }
    // Only short, bounded phrases are persisted; long training names never leave local storage.
    function touch(k,data) {
        if(!data)return null;
        memory.delete(k);memory.set(k,data);
        if(memory.size>96)memory.delete(memory.keys().next().value);
        return data;
    }
    async function remember(id,text,data) {
        const k=key(id,text);
        data.usedAt=Date.now();touch(k,data);
        await put('phrases',k,data);
        const keys=await store('phrases','readonly',s=>s.getAllKeys());
        if(keys.length>144) {
            // Evict old phrases by generation/access time, not alphabetical order.
            const values=await store('phrases','readonly',s=>s.getAll());
            const oldest=keys.map((k,i)=>[k,values[i]?.usedAt||0]).filter(x=>x[0]!==k).sort((a,b)=>a[1]-b[1]);
            for(const [old] of oldest.slice(0,keys.length-144))await del('phrases',old);
        }
    }
    async function synth(id,text) {
        const k=key(id,text), cached=memory.get(k) || await get('phrases',k);
        if(cached)return touch(k,cached);
        if(!installed.has(id))throw Error('Voice not installed');
        const record=await get('models',id);
        if(!record)throw Error('Voice not installed');
        await init(id,record);
        const data=await ask('synth',{text});
        if(!(data.pcm?.length>0) || data.pcm.length>data.rate*12)throw Error('Invalid audio');
        const result={pcm:data.pcm,rate:data.rate};
        await remember(id,text,result).catch(()=>{});
        return result;
    }
    function drainWarm() {
        if(warming || document.hidden || !warmQueue.length)return;
        const {id,text,k}=warmQueue.shift();
        warming=true;
        exclusive(()=>synth(id,text)).catch(()=>{}).finally(()=>{
            pending.delete(k);warming=false;setTimeout(drainWarm,0);
        });
    }
    function schedule(id,text,priority=false) {
        text=normalize(text);const k=key(id,text);
        if(priority && pending.has(k)){const i=warmQueue.findIndex(x=>x.k===k);if(i>=0)warmQueue.unshift(...warmQueue.splice(i,1));return;}
        if(!text || !installed.has(id) || packedText(id,text) || memory.has(k) || pending.has(k) || pending.size>=45)return;
        pending.add(k);if(priority)warmQueue.unshift({id,text,k});else warmQueue.push({id,text,k});drainWarm();
    }
    function prioritySynth(id,text) {
        const k=key(id,text), index=warmQueue.findIndex(x=>x.k===k);
        if(index!==-1){warmQueue.splice(index,1);pending.delete(k);}
        return exclusive(async()=>{
            try{return await synth(id,text);}
            catch(e){if(!installed.has(id))throw e;kill();return synth(id,text);}
        });
    }
    function prepare(uri,phrases=[]) {
        const v=voice(uri); if(!v || !supported())return;
        load().then(()=>{
            if(!installed.has(v.id))return;
            loadPack(v.id);
            // Prioritize names and already recorded phrases, then usual announcements.
            const specific=[...new Set(phrases.map(normalize).filter(Boolean))].slice(0,30);
            for(const text of specific.reverse())schedule(v.id,text,true);
            for(const text of common)schedule(v.id,text);
        });
    }
    function stopMedia() {
        clearTimeout(playTimer);playTimer=null;
        if(playing){try{playing.onended=null;playing.stop();}catch(_){}playing=null;}
        if(localMedia){try{localMedia.onended=null;localMedia.onerror=null;localMedia.pause();localMedia.removeAttribute('src');localMedia.load();}catch(_){}localMedia=null;}
        if(localUrl){try{URL.revokeObjectURL(localUrl);}catch(_){}localUrl=null;}
    }
    function stop() {
        generation++;playback=[];playingTask=false;deferredAudio=null;currentTask=null;stopMedia();
        if(previewAudio){try{previewAudio.pause();}catch(_){}previewAudio=null;}
    }
    const bounded=(promise,ms)=>Promise.race([Promise.resolve(promise),new Promise(resolve=>setTimeout(()=>resolve(null),ms))]);
    function wav(data){
        const n=data.pcm.length,b=new ArrayBuffer(44+n*2),v=new DataView(b);
        const word=(p,t)=>{for(let i=0;i<t.length;i++)v.setUint8(p+i,t.charCodeAt(i));};
        word(0,'RIFF');v.setUint32(4,36+n*2,true);word(8,'WAVE');word(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,data.rate,true);v.setUint32(28,data.rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);word(36,'data');v.setUint32(40,n*2,true);
        for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,data.pcm[i]))*32767),true);
        return new Blob([b],{type:'audio/wav'});
    }
    function eligible(task,mark) {
        return mark===generation && task.guard() && (!task.live||!document.hidden) && Date.now()-task.at<(task.urgent?4500:14000);
    }
    function lookup(task){
        const pack=packs.get(task.id);
        return task.duration&&installed.has(task.id)?combine(pack,task.duration.plain?durationParts(task.duration.seconds,false,pack)?.slice(1):durationParts(task.duration.seconds,task.duration.countdown,pack))||task.data:task.data||touch(key(task.id,task.text),memory.get(key(task.id,task.text)))|| (installed.has(task.id)?packedText(task.id,task.text):null);
    }
    async function pump() {
        if(playingTask || !playback.length)return;
        playingTask=true;
        const task=playback.shift(),mark=generation;task.at??=Date.now();currentTask=task;
        let ended=false;
        const done=(complete=true)=>{if(ended||mark!==generation)return;ended=true;stopMedia();playingTask=false;currentTask=null;if(complete)task.onend?.();pump();};
        if(!eligible(task,mark)){done(false);return;}
        let data=task.data;
        try{
            if(!data&&task.id){
                await bounded(load(),1000);
                if(installed.has(task.id)){
                    if(!packs.has(task.id))await bounded(loadPack(task.id),task.urgent?350:1000);
                    data=lookup(task);
                    if(!data)data=await bounded(prioritySynth(task.id,task.text),task.urgent?1200:10000);
                    // An urgent timing signal must not wait behind inference.
                } else if(loaded && eligible(task,mark)){
                    // Only a genuinely missing model uses the system voice.
                    task.fallback();done(false);return;
                }
            }
        }catch(e){if(eligible(task,mark)&&!task.urgent){task.fallback();done(false);return;}}
        if(!eligible(task,mark)){done(false);return;}
        if(!data){done();return;}
        task.data=data;
        const limit=Math.ceil(data.pcm.length/data.rate/(task.rate||1)*1000)+1200;
        try{
            const ctx=await bounded(task.context(),task.urgent?350:600);
            if(!eligible(task,mark)){done(false);return;}
            if(!ctx||ctx.state!=='running')throw Error('Audio interrupted');
            const buffer=ctx.createBuffer(1,data.pcm.length,data.rate);buffer.copyToChannel(data.pcm,0);
            const node=ctx.createBufferSource();node.buffer=buffer;node.playbackRate.value=task.rate||1;
            node.connect(ctx.destination);node.onended=()=>done();playing=node;node.start();
            // Safari can lose onended after an interruption; a watchdog always releases the queue.
            playTimer=setTimeout(()=>done(),limit);return;
        }catch(e){if(mark!==generation)return;stopMedia();}
        // Use the SAME local PCM through HTML audio when Web Audio cannot resume.
        try{
            if(!eligible(task,mark)){done(false);return;}
            localUrl=URL.createObjectURL(wav(data));const audio=new Audio(localUrl);localMedia=audio;
            audio.playbackRate=task.rate||1;audio.onended=()=>done();audio.onerror=()=>done();
            const started=await bounded(Promise.resolve(audio.play()).then(()=>true).catch(()=>false),600);
            if(ended)return;
            if(!eligible(task,mark)){done(false);return;}
            if(started){playTimer=setTimeout(()=>done(),limit);return;}
        }catch(e){}
        if(mark===generation){
            // A gesture can restore iOS audio; keep only the most recent, still relevant phrase.
            if(task.live&&eligible(task,mark)&&!task.onend)deferredAudio=task;
            done();
        }
    }
    function resetOutput(){
        const latest=deferredAudio||(currentTask?.data&&currentTask.live?currentTask:null);
        stop();
        if(latest&&eligible(latest,generation)&&!latest.onend)deferredAudio=latest;
    }
    function retryAudio(){
        if(deferredAudio&&!playingTask){
            const task=deferredAudio;deferredAudio=null;
            if(eligible(task,generation)){playback.unshift(task);pump();}
        }
    }
    function foreground(){
        drainWarm();const v=voice(getEffectiveSetting('voiceURI'));
        if(v){loadPack(v.id);prepareRun();}
    }
    function route(uri,text,opts) {
        const v=voice(uri);
        if(!v || !supported())return false;
        text=normalize(text);if(!text)return true;
        if(opts.replace){stop();try{if(globalThis.speechSynthesis?.speaking||globalThis.speechSynthesis?.pending)globalThis.speechSynthesis.cancel();}catch(e){}}else deferredAudio=null;
        if(opts.live&&document.hidden)return true;
        const task={...opts,id:v.id,text,at:Date.now()};
        task.data=lookup(task);
        // Never switch voices just because an exercise or button phrase is not cached.
        // Discard stale timings and cap queued announcements.
        if(playback.length>=4)playback.shift();
        playback.push(task);pump();return true;
    }
    async function download(id) {
        const v=voices.find(x=>x.id===id); if(!v || busy || !supported())return;
        busy=id;status='Подготовка…';draw();
        try{
            if(navigator.storage?.estimate){const q=await navigator.storage.estimate();if(q.quota && q.quota-q.usage<115*1024*1024)throw Error('Недостаточно свободного места');}
            await runtime();
            const stem='ru_RU-'+id+'-medium', url=v.source || modelUrl(v)+stem+'.onnx';
            status='Скачивание голоса…'; draw();
            const r=await fetch(url,{mode:'cors'});if(!r.ok)throw Error('Не удалось скачать голос');
            let bytes;
            if(r.body?.getReader){
                const reader=r.body.getReader(), chunks=[];let n=0,previous=-1;
                while(true){const part=await reader.read();if(part.done)break;chunks.push(part.value);n+=part.value.length;const percent=Math.min(100,Math.floor(n/(v.modelSize||63201294)*100));if(percent!==previous){previous=percent;status='Скачивание '+percent+'%';draw();}}
                bytes=await new Blob(chunks).arrayBuffer();
            }else bytes=await r.arrayBuffer();
            if(await digest(bytes)!==v.sha)throw Error('Файл голоса повреждён');
            const cr=await fetch(url+'.json');if(!cr.ok)throw Error('Нет параметров голоса');
            const cb=await cr.arrayBuffer();if(await digest(cb)!==v.configSha)throw Error('Неверные параметры голоса');
            const record={model:new Blob([bytes]),config:JSON.parse(new TextDecoder().decode(cb))};
            status='Проверка локального голоса…'; draw();
            await exclusive(async()=>{await init(id,record);const a=await ask('synth',{text:'Приготовься. Одна минута'});if(!a.pcm?.length)throw Error('Нет звука');await put('models',id,record);installed.add(id);await remember(id,'Приготовься. Одна минута',{pcm:a.pcm,rate:a.rate}).catch(()=>{});});
            await loadPack(id);
            status='Голос готов. Можно выбрать.';
            prepare(prefix+id);
        }catch(e){status='Не удалось установить: '+String(e?.message||e).slice(0,120);}
        finally{busy='';draw();}
    }
    function choose(id){
        if(!installed.has(id)||busy)return;
        stop();try{speechSynthesis.cancel();}catch(_){}
        DB.settings.voiceURI=prefix+id;saveDB('settings');renderVoiceOptions();
        prepare(prefix+id); 
    }
    async function remove(id){
        if(busy)return;busy=id;status='Удаление…';draw();stop();
        try{
            installed.delete(id);packs.delete(id);warmQueue=warmQueue.filter(x=>{if(x.id===id){pending.delete(x.k);return false;}return true;});await exclusive(async()=>{if(workerVoice===id)kill();await del('models',id);const keys=await store('phrases','readonly',s=>s.getAllKeys());for(const k of keys)if(k.startsWith(id+'\n')){memory.delete(k);await del('phrases',k);}});
            if(DB.settings.voiceURI===prefix+id)DB.settings.voiceURI=null;
            if(DB.settings.quickStartPrefs?.voiceURI===prefix+id)DB.settings.quickStartPrefs.voiceURI=null;
            saveDB('settings');
            if(!installed.size)await caches.delete(cacheName());
            status='Голос удалён';renderVoiceOptions();
        }catch(e){loaded=false;await load();status='Не удалось удалить голос';}finally{busy='';draw();}
    }
    function preview(id) {
        const v=voices.find(x=>x.id===id);if(!v)return;stop();try{speechSynthesis.cancel();}catch(_){}
        // The published sample is only fetched on explicit preview. Installed voices use local samples.
        const text='Приготовься. Одна минута';
        if(v.previewPack){
            const mark=generation,context=getAudioCtx();
            loadPack(id).then(pack=>{
                if(mark!==generation)return;
                const audio=combine(pack,[text]);
                if(!audio)throw Error('Пример недоступен');
                playback.push({data:audio,context:()=>context,rate:DB.settings.voiceRate||1,guard:()=>mark===generation,fallback:()=>{status='Звук недоступен';draw();}});pump();
            }).catch(()=>{if(mark===generation){status='Не удалось воспроизвести пример';draw();}});
            return;
        }
        if(installed.has(id)){
            const mark=generation, context=getAudioCtx();
            exclusive(()=>synth(id,text)).then(a=>{if(mark!==generation)return;playback.push({data:a,context:()=>context,rate:DB.settings.voiceRate||1,guard:()=>true,fallback:()=>{status='Звук недоступен';draw();}});pump();}).catch(()=>{status='Не удалось воспроизвести голос';draw();});
        }else{
            previewAudio=new Audio(modelUrl(v)+'samples/speaker_0.mp3');
            previewAudio.play().catch(()=>{status='Пример недоступен. Проверьте интернет.';draw();});
        }
    }
    function draw(){
        const el=document.getElementById('local-voice-options');if(!el)return;
        if(!supported()){el.textContent='Локальная озвучка недоступна в этом браузере.';return;}
        el.innerHTML='<div class="sound-desc" style="padding:4px 0 8px">Голоса работают без интернета после установки. Первый голос: около 100 МБ, следующие — около 63 МБ. Новые фразы генерируются локально. Системный голос — только при недоступности модели или ошибке синтеза.</div>'+
            voices.map(v=>{const have=installed.has(v.id),sel=have && DB.settings.voiceURI===prefix+v.id;return '<div class="sound-option ft-local-voice '+(sel?'selected':'')+'"><div class="sound-info"><div class="sound-name">'+v.name+(sel?' · выбран':'')+'</div><div class="sound-desc">'+v.desc+(have?' · установлен':' · 63 МБ')+'</div><div class="ft-local-voice-actions"><button class="btn" type="button" onclick="FTLocalVoice.preview(\''+v.id+'\')">▶ Слушать</button>'+(have?'<button class="btn '+(sel?'':'accent')+'" type="button" '+(sel||busy?'disabled':'')+' onclick="FTLocalVoice.choose(\''+v.id+'\')">'+(sel?'Выбран':'Выбрать')+'</button><button class="btn" type="button" '+(busy?'disabled':'')+' onclick="FTLocalVoice.remove(\''+v.id+'\')">Удалить</button>':'<button class="btn accent" type="button" '+(busy?'disabled':'')+' onclick="FTLocalVoice.download(\''+v.id+'\')">Скачать</button>')+'</div></div></div>';}).join('')+
            '<div id="local-voice-status" class="sound-desc" role="status" aria-live="polite"></div>';
        el.querySelector('#local-voice-status').textContent=status;
    }
    function render(){draw();load().then(draw);}
    function options(){return voices.filter(v=>installed.has(v.id)).map(v=>({name:v.name+' (офлайн)',voiceURI:prefix+v.id,lang:'ru-RU'}));}
    function announce(text,fallback,multiplier,replace,onend,urgent=false,duration=null){
        const uri=getEffectiveSetting('voiceURI');
        if(!voice(uri))return false;
        const session=runState, index=session?.index, phase=session?.phase, set=session?.currentSet;
        const v=voice(uri),pack=packs.get(v.id);
        const data=duration&&installed.has(v.id)?combine(pack,duration.plain?durationParts(duration.seconds,false,pack)?.slice(1):durationParts(duration.seconds,duration.countdown,pack)):null;
        return route(uri,text,{fallback,replace:replace||urgent,onend,urgent,data,duration,live:true,context:getAudioCtx,rate:Math.min((getEffectiveSetting('voiceRate')||1)*multiplier,2),
            guard:()=>runState===session && session?.index===index && session?.phase===phase && session?.currentSet===set && !session?.isMuted && isVoiceMode() && getEffectiveSetting('voiceURI')===uri});
    }
    function unlock(){
        if(!supported())return;
        // Start audio context directly from the launch gesture (before confirmation/await).
        if(voice(DB.settings.voiceURI) || options().length) {unlockAudio();prepare(DB.settings.voiceURI);}
    }
    function prepareRun(){
        if(!supported() || !runState || !isVoiceMode() || runState.isMuted)return;
        const w=runState.workout, uri=getEffectiveSetting('voiceURI'), phrases=[FTCore.spokenName(w.name)];
        if(!voice(uri))return;
        const indexes=Array.from({length:w.exercises.length},(_,i)=>i).sort((a,b)=>Math.abs(a-runState.index)-Math.abs(b-runState.index));
        for(const i of indexes){
            const el=w.exercises[i];
            const setting=k=>FTCore.elementSetting(el,k,FTCore.effective(w,DB.settings,k,!!runState.isTemp));
            if(el.kind==='rest'){
                const next=findNextElement(w.exercises,i);
                let rest=setting('announceRestName')!==false?(el.restType==='water'?'Необходимо попить воды':'Отдых'):'';
                if(next?.el.kind==='exercise'){
                    const n=getExerciseNumber(w.exercises,next.idx),num=setting('announceNumbers'),name=setting('announceExerciseName')!==false;
                    const part=num&&name?n+'. '+(next.el.name||''):num?String(n):name?(next.el.name||''):'';
                    if(part)rest=rest?rest+'. Следующее '+part:'Следующее '+part;
                }
                if(rest)phrases.push(rest);continue;
            }
            if(el.kind!=='exercise')continue;
            const n=getExerciseNumber(w.exercises,i), doNum=setting('announceNumbers'), doName=setting('announceExerciseName')!==false, doGoal=setting('announceExerciseGoal')!==false;
            const name=doNum&&doName?n+'. '+(el.name||'Упражнение'):doNum?String(n):doName?(el.name||'Упражнение'):'';
            let goal='';
            if(doGoal){
                if(el.type==='reps'||timedReps(el)){const r=el.targetReps||10;goal='Цель: '+r+' '+pluralReps(r);}
                else if(el.type==='sets'){const count=el.setsCount||3,r=el.targetReps||10;goal=count+' '+pluralApproaches(count)+' по '+(el.setMode==='time'?(el.setDuration||45)+' секунд':r+' '+pluralReps(r));}
            }
            phrases.push([name,goal].filter(Boolean).join(', '));
        }
        prepare(uri,phrases);
    }
    function active(){return typeof getEffectiveSetting==='function' && !!voice(getEffectiveSetting('voiceURI'));}
    return {route,announce,prepare,prepareRun,unlock,stop,render,download,remove,choose,preview,options,load,active,durationParts,retryAudio,resetOutput,foreground,normalize};
})();
