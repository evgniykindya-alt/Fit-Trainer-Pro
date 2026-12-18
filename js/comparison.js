/* Read-only workout comparison. Never infer measured repetitions from a target. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.FTComparison=api;})(globalThis,function(){
 const num=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0?x:null;
 const norm=x=>String(x||'').trim().toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/\s+/g,' ');
 const date=r=>new Date(r?.startTime).getTime();
 const settings=x=>({enabled:x?.enabled!==false,finish:x?.finish!==false,live:x?.live!==false,history:x?.history!==false});
 function sameWorkout(a,b){return !!a&&!!b&&((a.workoutId!=null&&b.workoutId!=null&&String(a.workoutId)===String(b.workoutId))||(a.comparisonKey&&a.comparisonKey===b.comparisonKey));}
 function candidates(record,history){return history.filter(r=>r!==record&&r.id!==record.id&&sameWorkout(record,r)&&Number.isFinite(date(r))).sort((a,b)=>date(b)-date(a));}
 function previous(record,history){return candidates(record,history).find(r=>date(r)<date(record)&&!!r.isDeload===!!record.isDeload)||null;}
 function rows(r){
   const names=Array.isArray(r?.exerciseNames)?r.exerciseNames:[], indices=r.exerciseOriginalIndices;
   const keys=Object.keys(r.setResults||{}).filter(k=>/^\d+$/.test(k)).map(Number).sort((a,b)=>a-b);
   return names.map((name,i)=>{
     const idx=Array.isArray(indices)&&indices.length===names.length?indices[i]:keys.length===names.length?keys[i]:i;
     const c=r.exerciseCircuits?.[i],round=Number.isInteger(c?.round)&&c.round>0&&c.round<=20?c.round:null;
     const raw=r.setResults?.[idx],type=r.exerciseTypes?.[i]||null,elapsed=num(r.exerciseTimes?.[i]);
     const skipped=raw==='skipped'||r.exerciseTimes?.[i]<0;
     const measured=type==='reps'?r.exerciseMeasured?.[i]===true:null;
     const values=Array.isArray(raw)?raw.map(num):[];
     const weights=Array.isArray(r.setWeights?.[idx])?r.setWeights[idx].map(num):[];
     return {id:r.exerciseIds?.[i]||null,name:String(name||'Упражнение'),round,displayName:round?String(name||'Упражнение')+(Number.isInteger(c.block)&&c.block>1?' · Блок '+c.block:'')+' · Круг '+round:String(name||'Упражнение'),type,mode:r.exerciseModes?.[i]||null,elapsed,values,weights,measured,skipped,aliases:[]};
   });
 }
 function matches(a,b){if(a.id&&b.id)return a.id===b.id;return [a.name,...(a.aliases||[])].some(n=>norm(n)&&norm(n)===norm(b.name));}
 function pairs(current,prior){
   const a=rows(current),b=rows(prior),used=new Set();
   const result=a.map(x=>{
     const indices=b.map((y,i)=>matches(x,y)?i:-1).filter(i=>i>=0);
     if(indices.length!==1)return {current:x,prior:null,ambiguous:indices.length>1};
     const i=indices[0],y=b[i];
     if(used.has(i)||a.filter(z=>matches(z,y)).length!==1)return {current:x,prior:null,ambiguous:true};
     used.add(i);return {current:x,prior:y,ambiguous:false};
   });
   b.forEach((y,i)=>{if(!used.has(i))result.push({current:null,prior:y,ambiguous:false});});return result;
 }
 const sum=arr=>arr.length&&arr.every(x=>x!==null)?arr.reduce((a,b)=>a+b,0):null;
 function metric(row){
   if(!row||row.skipped)return null;
   if(row.type==='reps'&&row.measured===true)return sum(row.values);
   if(row.type==='time')return row.values.length?sum(row.values):row.elapsed;
   return null;
 }
 function comparable(a,b){return !!a&&!!b&&a.type&&a.type===b.type&&(!a.mode||!b.mode||a.mode===b.mode)&&metric(a)!==null&&metric(b)!==null;}
 function volume(row){return row?.type==='reps'&&row.measured===true&&!row.skipped&&row.values.length&&row.values.length===row.weights.length&&row.values.every(x=>x!==null)&&row.weights.every(x=>x!==null)?row.values.reduce((n,x,i)=>n+x*row.weights[i],0):null;}
 function rest(r){return Array.isArray(r.restLog)&&!r.restLogPartial?r.restLog.reduce((n,x)=>n+(num(x.seconds)||0),0):null;}
 function livePrevious(record,exercise,history,setNo){
   const r=previous(record,history);if(!r)return null;
   const current={id:exercise.exerciseId,name:exercise.name,aliases:exercise.previousNames||[]};
   const matchesFound=rows(r).filter(x=>matches(current,x));
   if(matchesFound.length!==1)return null;
   const row=matchesFound[0];if(exercise.comparisonMode&&row.mode&&exercise.comparisonMode!==row.mode)return null;return row.type==='reps'&&row.measured===true&&!row.skipped?row.values[setNo-1]??null:null;
 }
 function periodCounts(items,now=new Date()){
   const week=new Date(now);week.setHours(0,0,0,0);week.setDate(week.getDate()-(week.getDay()+6)%7);
   const month=new Date(now);month.setDate(1);month.setHours(0,0,0,0);
   return {week:items.filter(r=>date(r)>=+week&&date(r)<=+now).length,month:items.filter(r=>date(r)>=+month&&date(r)<=+now).length};
 }
 return {settings,sameWorkout,candidates,previous,rows,pairs,metric,comparable,volume,rest,livePrevious,periodCounts};
});
