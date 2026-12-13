/* Transactional application data storage. Legacy snapshots are retained for recovery. */
const FTHistoryStore = (() => {
  let db, queue=Promise.resolve(), fallback=false, current={};
  const recoveryKey="ft_storage_recovery_v1";
  function recoveryRecord(){try{return JSON.parse(localStorage.getItem(recoveryKey)||"null");}catch(e){return null;}}
  function recovery(){const r=recoveryRecord();return r?.version===2?r.snapshot:r;}
  const clone=v=>v===undefined?undefined:JSON.parse(JSON.stringify(v));
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  function conflictError(){return Object.assign(Error('Storage conflict: reload before saving'),{conflict:true});}
  function saveRecovery(data){
    const old=recoveryRecord();
    if(old && old.version!==2) throw conflictError();
    if(old && !equal(old.snapshot,current)) throw conflictError();
    const base={...(old?.base||{})};
    for(const k of Object.keys(data)) if(!Object.prototype.hasOwnProperty.call(base,k)) base[k]={value:current[k],missing:current[k]===undefined};
    localStorage.setItem(recoveryKey,JSON.stringify({version:2,base,snapshot:{...current,...data}}));
  }
  function clearRecovery(expected){try{if(equal(recoveryRecord(),expected))localStorage.removeItem(recoveryKey);}catch(e){}}
  const keys=['workouts','templates','programs','history','measurements','settings'];
  function open(){return new Promise((resolve,reject)=>{const r=indexedDB.open('fit-trainer-history',1);r.onupgradeneeded=()=>r.result.createObjectStore('snapshots');r.onsuccess=()=>{db=r.result;db.onversionchange=()=>db.close();resolve();};r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('IndexedDB blocked'));});}
  function read(key){return queue.catch(()=>{}).then(async()=>{
    if(fallback){const pending=recovery()||{}; if(Object.prototype.hasOwnProperty.call(pending,key)) return pending[key];}
    if(!db) return clone(current[key]);
    const value=await new Promise((resolve,reject)=>{const r=db.transaction('snapshots').objectStore('snapshots').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
    if(!Object.prototype.hasOwnProperty.call(current,key)) current[key]=clone(value); return clone(value);
  });}
  function commit(data){const snapshot=JSON.parse(JSON.stringify(data));const job=queue.catch(()=>{}).then(()=>fallback ? saveRecovery(snapshot) : new Promise((resolve,reject)=>{const t=db.transaction('snapshots','readwrite');const store=t.objectStore('snapshots'); let conflict=false;
      t.oncomplete=resolve;t.onabort=t.onerror=()=>reject(conflict?Object.assign(Error('Storage conflict: reload before saving'),{conflict:true}):t.error||Error('Storage write failed'));
      for(const [k,v] of Object.entries(snapshot)){
        const r=store.get(k);r.onsuccess=()=>{if(conflict)return;
          if(Object.prototype.hasOwnProperty.call(current,k)&&JSON.stringify(r.result)!==JSON.stringify(current[k])){conflict=true;t.abort();return;}
          store.put(v,k);
        };
      }}));const guarded=job.then(()=>{Object.assign(current,snapshot);}).catch(e=>{if(e.conflict || typeof localStorage==='undefined') throw e; saveRecovery(snapshot); Object.assign(current,snapshot); fallback=true;});queue=guarded;return guarded;}
  async function init(legacy){
    const record=recoveryRecord(), pending=recovery();
    try { await open(); } catch(e) { if(!pending || !keys.every(k=>Object.prototype.hasOwnProperty.call(pending,k))) throw e; fallback=true; current=clone(pending); return clone(pending); }
    const loaded=await new Promise((resolve,reject)=>{
      const result={}, t=db.transaction('snapshots','readwrite'), store=t.objectStore('snapshots');
      t.oncomplete=()=>resolve(result);
      t.onabort=t.onerror=()=>reject(t.error||Error('Storage migration failed'));
      for(const k of keys){const r=store.get(k);r.onsuccess=()=>{try{result[k]=r.result===undefined?legacy[k]:r.result;if(r.result===undefined)store.put(result[k],k);}catch(e){t.abort();reject(e);}};}
    });
    current=clone(loaded);
    if(pending){
      const changes={};
      if(record.version===2){
        for(const [k,b] of Object.entries(record.base)){
          const actual=Object.prototype.hasOwnProperty.call(loaded,k)?loaded[k]:await read(k);
          if(equal(actual,pending[k])) continue;
          if(!equal(actual,b.missing?undefined:b.value)) throw conflictError();
          changes[k]=pending[k];
        }
      }else{
        // Older recovery snapshots have no baseline: never overwrite divergent data silently.
        for(const [k,v] of Object.entries(pending)){
          const actual=Object.prototype.hasOwnProperty.call(loaded,k)?loaded[k]:await read(k);
          if(!equal(actual,v)) throw conflictError();
        }
      }
      if(Object.keys(changes).length) await commit(changes);
      if(!fallback) clearRecovery(record); Object.assign(loaded,changes);
    }
    return clone(loaded);
  }
  return {init,isFallback:()=>fallback,read,flush:()=>queue,write:(key,value)=>commit({[key]:value}),writeAll:data=>commit(Object.fromEntries(keys.map(k=>[k,data[k]])))};
})();
