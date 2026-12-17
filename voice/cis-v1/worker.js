/* Local Silero CIS engine. All model assets are read from the verified local cache. */
'use strict';
importScripts('ort.min.js','silero-lib.js');
let tts,stresser,ready,queue=Promise.resolve();
const manifestURL=new URL('assets.json',self.location.href).href;
const cacheName='ft-cis-model-v1:'+new URL('../../',self.location.href).pathname;
async function load(){
 const cache=await caches.open(cacheName);
 const manifestResponse=await cache.match(manifestURL);
 if(!manifestResponse)throw Error('Движок не установлен');
 const assets=await manifestResponse.json();
 async function payload(name){
  const blobs=[];
  for(const p of assets[name]){
   const response=await cache.match(new URL(p.file,self.location.href).href);
   if(!response)throw Error('Нет файла '+p.file);
   blobs.push(await response.blob());
  }
  return new Response(new Blob(blobs).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
 }
 const js=URL.createObjectURL(new Blob([await payload('ort-mjs')],{type:'text/javascript'})),wasm=URL.createObjectURL(new Blob([await payload('ort-wasm')],{type:'application/wasm'}));
 ort.env.wasm.wasmPaths={mjs:js,wasm};ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false;
 const sessions={};
 try{for(const name of ['predictor','acoustic','vocoder','bert']){
  self.postMessage({type:'progress',name});
  sessions[name]=await ort.InferenceSession.create(await payload(name),{executionProviders:['wasm'],graphOptimizationLevel:'all'});
 }}finally{URL.revokeObjectURL(js);URL.revokeObjectURL(wasm);}
 const meta=JSON.parse(new TextDecoder().decode(await payload('stress-json')));
 stresser=new SileroStressLib.SileroStress(meta,SileroStressLib.readWeights(meta,await payload('stress-bin')),sessions.bert);
 tts=new SileroTTSLib.SileroTTS(JSON.parse(new TextDecoder().decode(await payload('tts-meta'))),sessions);
}
function trim(audio){
 let a=0,b=audio.length;const threshold=.002;
 while(a<b&&Math.abs(audio[a])<threshold)a++;
 while(b>a&&Math.abs(audio[b-1])<threshold)b--;
 return audio.slice(Math.max(0,a-240),Math.min(audio.length,b+480));
}
async function synth(text,voice){
 const paragraphs=SileroText.splitSentences(String(text).slice(0,300));
 const chunks=[];
 for(const paragraph of paragraphs)for(const sentence of paragraph){
  let normalized=SileroText.normalizeForSilero(sentence);
  if(SileroText.cyrillicRatio(normalized)>=.6)normalized=SileroText.keepSourceStress(normalized,await stresser.stress(normalized,{singleVowel:true,skipSingle:SileroStressLib.UNSTRESSED_WORDS}));
  if(!/[а-яё]/i.test(normalized))continue;
  const chunk=trim(await tts.synthesize(normalized,voice));
  if(chunk.length)chunks.push(chunk);
 }
 const gap=2400,total=chunks.reduce((n,x)=>n+x.length,0)+Math.max(0,chunks.length-1)*gap;
 if(!total||total>24000*45)throw Error('Не удалось синтезировать фразу');
 const pcm=new Float32Array(total);let offset=0;
 for(const p of chunks){pcm.set(p,offset);offset+=p.length+gap;}
 return pcm;
}
self.onmessage=e=>{const m=e.data;queue=queue.then(async()=>{
 try{
  if(!ready)ready=load().catch(err=>{ready=null;throw err;});await ready;
  if(m.type==='init'){self.postMessage({id:m.id,ok:true});return;}
  if(m.type==='synth'){
   const pcm=await synth(m.text,m.voice);self.postMessage({id:m.id,ok:true,pcm,rate:24000},[pcm.buffer]);
  }
 }catch(err){self.postMessage({id:m.id,ok:false,error:String(err.message||err)});}
 });};
