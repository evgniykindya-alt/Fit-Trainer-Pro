/* Transactional application data storage. Legacy snapshots are retained for recovery. */
const FTHistoryStore = (() => {
  let db, queue=Promise.resolve();
  const keys=['workouts','templates','programs','history','measurements','settings'];
  function open(){return new Promise((resolve,reject)=>{const r=indexedDB.open('fit-trainer-history',1);r.onupgradeneeded=()=>r.result.createObjectStore('snapshots');r.onsuccess=()=>{db=r.result;db.onversionchange=()=>db.close();resolve();};r.onerror=()=>reject(r.error);r.onblocked=()=>reject(Error('IndexedDB blocked'));});}
  function read(key){return queue.catch(()=>{}).then(()=>new Promise((resolve,reject)=>{const r=db.transaction('snapshots').objectStore('snapshots').get(key);r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);}));}
  function commit(data){const snapshot=JSON.parse(JSON.stringify(data));const job=queue.catch(()=>{}).then(()=>new Promise((resolve,reject)=>{const t=db.transaction('snapshots','readwrite');for(const [k,v] of Object.entries(snapshot))t.objectStore('snapshots').put(v,k);t.oncomplete=resolve;t.onabort=t.onerror=()=>reject(t.error||Error('Storage write failed'));}));queue=job;return job;}
  async function init(legacy){await open();const result={};for(const k of keys){const existing=await read(k);result[k]=existing===undefined?legacy[k]:existing;}await commit(result);return result;}
  return {init,read,write:(key,value)=>commit({[key]:value}),writeAll:data=>commit(Object.fromEntries(keys.map(k=>[k,data[k]])))};
})();
