/* Fit Trainer Pro — Silero V5.6 pre-rendered speech, stored locally. */
const FTLocalVoice = (() => {
    'use strict';
    const prefix='silero:', root='voice/silero-v1/';
    const voices=[
        {id:'aidar',name:'Айдар',desc:'Мужской · Silero V5.6',sha:'5d7e1d528c930f7d768163dca0ab5a61e63e609e3dcb9182354a7b2a954951f3',size:33042285},
        {id:'eugene',name:'Евгений',desc:'Мужской · Silero V5.6',sha:'353d0f59da105a9f8135b0c6ebce85fb1e3013a79e429d2279975784e12f9b48',size:23848442},
        {id:'xenia',name:'Ксения (Xenia)',desc:'Женский · Silero V5.6',sha:'03075866a7a946abead2fb823a4425c0c2443917f0cb2a7f94992d50711f2131',size:26818338}
    ];
    const packs=new Map(),packJobs=new Map(),installed=new Set();
    let dbPromise,loading,loaded=false,busy='',status='',previewAudio,generation=0,playing,playback=[],playingTask=false,playTimer,deferredAudio,localMedia,localUrl,currentTask=null;
    const voice=uri=>voices.find(v=>prefix+v.id===uri);
    const supported=()=>typeof indexedDB!=='undefined' && !!globalThis.crypto?.subtle;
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
        match=t.match(/^цель[: —-]* (\d{1,3}) повторени[еяй]$/);
        if(match)return ['цель',...unitParts(+match[1],'rep',pack)];
        match=t.match(/^(\d{1,3}) подход(?:а|ов)? по (\d{1,3}) (повторени[еяй]|секунд[аы]?)$/);
        if(match)return [...unitParts(+match[1],'set',pack),'по',...unitParts(+match[2],match[3].startsWith('сек')?'sec':'rep',pack)];
        match=t.match(/^(.*?)\s*,\s*((?:цель[: —-]* \d+ повторени[еяй]|\d+ подход(?:а|ов)? по .+))$/);
        if(match)return [...phraseParts(match[1],pack,kind),...phraseParts(match[2],pack,kind)];
        match=t.match(/^(отдых|необходимо попить воды)\.\s*следующее (.+)$/);
        if(match)return [match[1],...phraseParts('следующее '+match[2],pack,kind)];
        match=t.match(/^следующее (.+)$/);
        if(match){const parts=phraseParts(match[1],pack,'exercise');return parts.length===1&&parts[0]==='упражнение'?['следующее упражнение']:['следующее',...parts];}
        match=t.match(/^(\d{1,3})\.\s*(.+)$/);
        if(match)return [...numberParts(+match[1]),...phraseParts(match[2],pack,kind)];
        const parts=[];let rest=t;
        while(rest){
            match=rest.match(/^(\d{1,3}) (секунд[аы]?|минут[аы]?|час(?:а|ов)?|повторени[еяй]|подход(?:а|ов)?)(?: |$)/);
            if(!match)break;
            const type=match[2].startsWith('сек')?'sec':match[2].startsWith('мин')?'min':match[2].startsWith('час')?'hour':match[2].startsWith('пов')?'rep':'set';
            parts.push(...unitParts(+match[1],type,pack));rest=rest.slice(match[0].length).trim();
        }
        if(parts.length&&!rest)return parts;
        // An unknown custom name never switches to Apple or says a wrong exercise name.
        // Custom names can be imported as a generated Silero extension pack.
        return kind==='button'?[]:[kind==='training'?'тренировка':'упражнение'];
    }
    function parsePack(b,id){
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
        if(!dbPromise)dbPromise=new Promise((res,rej)=>{
            const r=indexedDB.open('ft-silero-v1:'+new URL('.',document.baseURI).pathname,1);
            r.onupgradeneeded=()=>r.result.createObjectStore('packs');
            r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);
        }).catch(e=>{dbPromise=null;throw e;});
        return dbPromise;
    }
    async function store(mode,fn){
        const d=await db();return new Promise((res,rej)=>{const tx=d.transaction('packs',mode),r=fn(tx.objectStore('packs'));tx.oncomplete=()=>res(r.result);tx.onerror=tx.onabort=()=>rej(tx.error||Error('Хранилище недоступно'));});
    }
    async function migrate(){
        if(typeof DB==='undefined'||!DB.settings)return;
        let changed=false;
        function visit(o){if(!o||typeof o!=='object')return;for(const k of Object.keys(o)){if(k==='voiceURI'&&typeof o[k]==='string'&&o[k].startsWith('piper:')){o[k]=null;changed=true;}else if(typeof o[k]==='object')visit(o[k]);}}
        for(const key of ['settings','workouts','templates','programs']){changed=false;visit(DB[key]);if(changed){await saveDB(key);status='Старые голоса удалены. Скачайте новый голос.';}}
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
        const job=(async()=>{const blob=await store('readonly',s=>s.get(id));if(!blob)return null;const p=parsePack(await blob.arrayBuffer(),id);const extra=await store('readonly',s=>s.get('extra:'+id));if(extra)try{p.extra=parsePack(await extra.arrayBuffer(),id);}catch(e){}packs.set(id,p);return p;})().catch(()=>null).finally(()=>packJobs.delete(id));
        packJobs.set(id,job);return job;
    }
    function prepare(uri){const v=voice(uri);if(v)load().then(()=>{if(installed.has(v.id))loadPack(v.id);});}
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
        if(task.data)return task.data;
        if(!pack||!installed.has(task.id))return null;
        return combine(pack,task.duration?durationParts(task.duration.seconds,task.duration.countdown,pack).slice(task.duration.plain?1:0):phraseParts(task.text,pack,task.onend?'training':task.button?'button':'exercise'));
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
                if(installed.has(task.id)) {
                    if(!packs.has(task.id))await bounded(loadPack(task.id),1000);
                    data=lookup(task);
                }
            }
        }catch(e){}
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
        const v=voice(getEffectiveSetting('voiceURI'));
        if(v){loadPack(v.id);prepareRun();}
    }
    function route(uri,text,opts) {
        const v=voice(uri);
        if(!v)return false;if(!supported()){opts.onend?.();return true;}
        text=normalize(text);if(!text){opts.onend?.();return true;}
        if(opts.replace){stop();try{if(globalThis.speechSynthesis?.speaking||globalThis.speechSynthesis?.pending)globalThis.speechSynthesis.cancel();}catch(e){}}else deferredAudio=null;
        if(opts.live&&document.hidden){opts.onend?.();return true;}
        const task={...opts,id:v.id,text,at:Date.now()};
        task.data=lookup(task);
        // Never switch voices just because an exercise or button phrase is not cached.
        // Discard stale timings and cap queued announcements.
        if(playback.length>=4)playback.shift();
        playback.push(task);pump();return true;
    }
    async function download(id){
        const v=voices.find(x=>x.id===id);if(!v||busy||!supported())return;
        busy=id;status='Скачивание…';draw();
        try{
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
            await store('readwrite',s=>s.put(new Blob([bytes]),id));packs.set(id,pack);installed.add(id);
            status='Голос готов. Можно выбрать.';
        }catch(e){status='Не удалось установить: '+String(e.message||e).slice(0,120);}
        finally{busy='';draw();}
    }
    function choose(id){
        if(!installed.has(id)||busy)return;stop();try{speechSynthesis.cancel();}catch(e){}
        DB.settings.voiceURI=prefix+id;saveDB('settings');for(const other of packs.keys())if(other!==id)packs.delete(other);renderVoiceOptions();prepare(prefix+id);
    }
    async function remove(id){
        if(busy)return;busy=id;status='Удаление…';draw();stop();
        try{
            await store('readwrite',s=>s.delete(id));await store('readwrite',s=>s.delete('extra:'+id));installed.delete(id);packs.delete(id);
            if(DB.settings.voiceURI===prefix+id)DB.settings.voiceURI=null;
            if(DB.settings.quickStartPrefs?.voiceURI===prefix+id)DB.settings.quickStartPrefs.voiceURI=null;
            for(const k of ['settings','workouts','templates','programs']){let changed=false;const walk=o=>{if(!o||typeof o!=='object')return;for(const key of Object.keys(o)){if(key==='voiceURI'&&o[key]===prefix+id){o[key]=null;changed=true;}else if(typeof o[key]==='object')walk(o[key]);}};walk(DB[k]);if(changed)saveDB(k);}
            saveDB('settings');status='Голос удалён';renderVoiceOptions();
        }catch(e){status='Не удалось удалить голос';}finally{busy='';draw();}
    }
    function pickExtra(id){
        const input=document.createElement('input');input.type='file';input.accept='.bin,application/octet-stream';
        input.onchange=()=>{if(input.files?.[0])importExtra(id,input.files[0]);};input.click();
    }
    async function importExtra(id,file){
        if(busy||!installed.has(id))return;busy=id;status='Импорт названий…';draw();
        try{
            if(file.size>64*1024*1024)throw Error('Файл больше 64 МБ');
            const extra=parsePack(await file.arrayBuffer(),id);
            if(!extra.custom)throw Error('Выберите файл дополнительных названий');
            const base=await loadPack(id);if(!base)throw Error('Сначала скачайте голос');
            await store('readwrite',s=>s.put(file,'extra:'+id));base.extra=extra;status='Названия добавлены: '+Object.keys(extra.clips).length;
        }catch(e){status='Не удалось импортировать: '+String(e.message||e).slice(0,120);}
        finally{busy='';draw();}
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
        el.innerHTML='<div class="sound-desc" style="padding:4px 0 8px">Silero V5.6. После скачивания работают без интернета. Таймеры, цели и стандартные названия озвучиваются готовыми фразами. Незнакомое название — «упражнение», без смены голоса.</div>'+
            voices.map(v=>{const have=installed.has(v.id),sel=have&&DB.settings.voiceURI===prefix+v.id;return '<div class="sound-option ft-local-voice '+(sel?'selected':'')+'"><div class="sound-info"><div class="sound-name">'+v.name+(sel?' · выбран':'')+'</div><div class="sound-desc">'+v.desc+(have?' · установлен':' · '+Math.ceil(v.size/1048576)+' МБ')+'</div><div class="ft-local-voice-actions"><button class="btn" type="button" onclick="FTLocalVoice.preview(\''+v.id+'\')">▶ Слушать</button>'+(have?'<button class="btn '+(sel?'':'accent')+'" type="button" '+(sel||busy?'disabled':'')+' onclick="FTLocalVoice.choose(\''+v.id+'\')">'+(sel?'Выбран':'Выбрать')+'</button><button class="btn" type="button" '+(busy?'disabled':'')+' onclick="FTLocalVoice.remove(\''+v.id+'\')">Удалить</button><button class="btn" type="button" '+(busy?'disabled':'')+' onclick="FTLocalVoice.pickExtra(\''+v.id+'\')">Свои названия</button>':'<button class="btn accent" type="button" '+(busy?'disabled':'')+' onclick="FTLocalVoice.download(\''+v.id+'\')">Скачать</button>')+'</div></div></div>';}).join('')+'<div id="local-voice-status" class="sound-desc" role="status" aria-live="polite"></div>';
        el.querySelector('#local-voice-status').textContent=status;
    }
    function render(){draw();load().then(draw);}
    function options(){return voices.filter(v=>installed.has(v.id)).map(v=>({name:v.name+' (офлайн)',voiceURI:prefix+v.id,lang:'ru-RU'}));}
    function announce(text,fallback,multiplier,replace,onend,urgent=false,duration=null){
        const uri=getEffectiveSetting('voiceURI');if(!voice(uri))return false;
        const session=runState,index=session?.index,phase=session?.phase,set=session?.currentSet;
        return route(uri,text,{fallback,replace:replace||urgent,onend,urgent,duration,button:multiplier===1.25,live:true,context:getAudioCtx,rate:Math.min((getEffectiveSetting('voiceRate')||1)*multiplier,2),
            guard:()=>runState===session&&session?.index===index&&session?.phase===phase&&session?.currentSet===set&&!session?.isMuted&&isVoiceMode()&&getEffectiveSetting('voiceURI')===uri});
    }
    function unlock(){if(supported()&&(voice(DB.settings.voiceURI)||options().length)){unlockAudio();prepare(DB.settings.voiceURI);}}
    function prepareRun(){if(typeof runState!=='undefined'&&runState&&isVoiceMode()&&!runState.isMuted)prepare(getEffectiveSetting('voiceURI'));}
    function active(){return typeof getEffectiveSetting==='function'&&!!voice(getEffectiveSetting('voiceURI'));}
    return {route,announce,prepare,prepareRun,unlock,stop,render,download,remove,choose,preview,pickExtra,importExtra,options,load,active,durationParts,phraseParts,parsePack,combine,retryAudio,resetOutput,foreground,normalize,migrate};
})();
