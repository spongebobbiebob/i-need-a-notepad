// IndexedDB storage for folders, notes, tasks and theme. Loads before app.js.
(()=>{
 "use strict";
 const DB_NAME="i-need-a-notepad-db",DB_VERSION=1,LEGACY_KEY="petal-notes-v1",LISTS=["folders","notes","tasks"],STORES=["meta",...LISTS];
 const tabId=Math.random().toString(36).slice(2);
 const committed={settings:null,folders:new Map(),notes:new Map(),tasks:new Map(),order:{folders:"",notes:"",tasks:""}};
 let db=null,mode="indexeddb",initial=null,latest=null,running=false,dirty=false,failed=false,waiters=[],lastToast=0,persistAsked=false,staleWarned=false,channel=null;
 try{channel=new BroadcastChannel("i-need-a-notepad-sync");}catch{}
 const setStatus=text=>{const e=document.querySelector("#saveStatus");if(e)e.textContent=text;};
 const notify=message=>{if(typeof toast==="function")toast(message);};
 const uid=()=>globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2)}`;
 const idsOf=list=>list.map(i=>i.id);
 const orderOf=state=>({folders:idsOf(state.folders),notes:idsOf(state.notes),tasks:idsOf(state.tasks)});
 function same(a,b){const ak=Object.keys(a),bk=Object.keys(b);if(ak.length!==bk.length)return false;for(const k of ak)if(a[k]!==b[k])return false;return true;}
 function wrap(request){return new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error||new Error("Database request failed."));});}
 function done(tx){return new Promise((resolve,reject)=>{tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error||new Error("Database error."));tx.onabort=()=>reject(tx.error||new Error("Database transaction aborted."));});}
 function openDatabase(){return new Promise((resolve,reject)=>{
  if(typeof indexedDB==="undefined"||!indexedDB){reject(new Error("IndexedDB is not available."));return;}
  let request;try{request=indexedDB.open(DB_NAME,DB_VERSION);}catch(error){reject(error);return;}
  const timer=setTimeout(()=>reject(new Error("IndexedDB timed out.")),8000);
  request.onupgradeneeded=()=>{const d=request.result;if(!d.objectStoreNames.contains("meta"))d.createObjectStore("meta",{keyPath:"key"});for(const n of LISTS)if(!d.objectStoreNames.contains(n))d.createObjectStore(n,{keyPath:"id"});};
  request.onsuccess=()=>{clearTimeout(timer);resolve(request.result);};
  request.onerror=()=>{clearTimeout(timer);reject(request.error||new Error("Could not open IndexedDB."));};
  request.onblocked=()=>{clearTimeout(timer);reject(new Error("IndexedDB is blocked by another tab."));};
 });}
 async function readAll(){const tx=db.transaction(STORES,"readonly");const results=await Promise.all([...STORES.map(n=>wrap(tx.objectStore(n).getAll())),done(tx)]);return{meta:results[0],folders:results[1],notes:results[2],tasks:results[3]};}
 function clean(list){const seen=new Set();return(Array.isArray(list)?list:[]).filter(i=>i&&typeof i==="object").map(i=>{if(typeof i.id!=="string"||!i.id)i.id=uid();while(seen.has(i.id))i.id=uid();seen.add(i.id);return i;});}
 function ordered(items,ids){if(!Array.isArray(ids))return items;const pos=new Map(ids.map((id,i)=>[id,i]));return[...items].sort((a,b)=>(pos.has(a.id)?pos.get(a.id):1e12)-(pos.has(b.id)?pos.get(b.id):1e12));}
 function assemble(all){const settings=all.meta.find(m=>m.key==="settings"),order=all.meta.find(m=>m.key==="order")||{};return{theme:settings?.theme==="dark"?"dark":"light",folders:ordered(all.folders,order.folders),notes:ordered(all.notes,order.notes),tasks:ordered(all.tasks,order.tasks)};}
 function markCommitted(state,orderRecord){committed.settings={theme:state.theme};for(const n of LISTS){committed[n]=new Map(state[n].map(i=>[i.id,{...i}]));committed.order[n]=orderRecord&&Array.isArray(orderRecord[n])?JSON.stringify(orderRecord[n]):"";}}
 function readLegacy(){let raw=null;try{raw=localStorage.getItem(LEGACY_KEY);}catch{return null;}if(!raw)return null;try{const parsed=JSON.parse(raw);if(!parsed||typeof parsed!=="object"||![parsed.folders,parsed.notes,parsed.tasks].every(Array.isArray))return null;return{raw,state:{theme:parsed.theme==="dark"?"dark":"light",folders:clean(parsed.folders),notes:clean(parsed.notes),tasks:clean(parsed.tasks)}};}catch{return null;}}
 async function clearAll(){const tx=db.transaction(STORES,"readwrite");STORES.forEach(n=>tx.objectStore(n).clear());await done(tx);}
 async function migrate(legacy){
  const state=legacy.state,tx=db.transaction(STORES,"readwrite"),meta=tx.objectStore("meta");
  meta.put({key:"settings",theme:state.theme});meta.put({key:"order",...orderOf(state)});meta.put({key:"migration",from:"localStorage",at:Date.now()});meta.put({key:"legacyBackup",savedAt:Date.now(),raw:legacy.raw});
  for(const n of LISTS)for(const item of state[n])tx.objectStore(n).put(item);
  await done(tx);
  const check=await readAll();
  if(check.folders.length!==state.folders.length||check.notes.length!==state.notes.length||check.tasks.length!==state.tasks.length)throw new Error("Migration verification failed.");
  const saved=new Map(check.notes.map(n=>[n.id,n]));
  for(const n of state.notes){const s=saved.get(n.id);if(!s||s.title!==n.title||s.content!==n.content||s.drawing!==n.drawing)throw new Error("Migration verification failed.");}
 }
 async function load(){
  try{db=await openDatabase();db.onversionchange=()=>{try{db.close();}catch{}db=null;};}
  catch{db=null;mode="local";const legacy=readLegacy();initial=legacy?legacy.state:null;return{mode};}
  const all=await readAll();
  const hasData=all.meta.some(m=>m.key==="settings")||all.folders.length>0||all.notes.length>0||all.tasks.length>0;
  if(hasData){initial=assemble(all);markCommitted(initial,all.meta.find(m=>m.key==="order"));return{mode};}
  const legacy=readLegacy();
  if(legacy){
   try{await migrate(legacy);initial=legacy.state;markCommitted(initial,orderOf(initial));try{localStorage.removeItem(LEGACY_KEY);}catch{}return{mode};}
   catch{try{await clearAll();}catch{}try{db.close();}catch{}db=null;mode="local";initial=legacy.state;return{mode};}
  }
  return{mode};
 }
 function fail(error){failed=true;const quota=error&&error.name==="QuotaExceededError";setStatus(quota?"Not saved: browser storage is full":"Not saved: storage full or unavailable");const now=Date.now();if(now-lastToast>8000){lastToast=now;notify("Could not save. "+(quota?"Your browser's storage is full.":"Browser storage is unavailable.")+" Export a copy of important notes before closing.");}}
 async function writeOnce(state){
  if(!db)throw new Error("The database is closed.");
  const tx=db.transaction(STORES,"readwrite"),stores=Object.fromEntries(STORES.map(n=>[n,tx.objectStore(n)])),after=[];let count=0;
  const theme=state.theme==="dark"?"dark":"light";
  if(!committed.settings||committed.settings.theme!==theme){stores.meta.put({key:"settings",theme});after.push(()=>{committed.settings={theme};});count++;}
  let orderChanged=false;const newOrder={};
  for(const n of LISTS){
   const list=state[n],seen=new Set();
   for(const item of list){seen.add(item.id);const previous=committed[n].get(item.id);if(!previous||!same(previous,item)){stores[n].put(item);const copy={...item};after.push(()=>committed[n].set(item.id,copy));count++;}}
   for(const id of [...committed[n].keys()])if(!seen.has(id)){stores[n].delete(id);after.push(()=>committed[n].delete(id));count++;}
   const ids=idsOf(list),sig=JSON.stringify(ids);newOrder[n]=ids;if(sig!==committed.order[n]){orderChanged=true;after.push(()=>{committed.order[n]=sig;});}
  }
  if(orderChanged){stores.meta.put({key:"order",...newOrder});count++;}
  if(!count)return;
  await done(tx);
  after.forEach(apply=>apply());
 }
 async function run(){
  running=true;
  try{
   while(dirty){dirty=false;await writeOnce(latest);}
   failed=false;setStatus("Saved on this browser");
   try{if(channel)channel.postMessage({from:tabId});}catch{}
  }catch(error){dirty=false;fail(error);}
  finally{running=false;const result=!failed,list=waiters;waiters=[];list.forEach(resolve=>resolve(result));}
 }
 function saveLocal(state){try{localStorage.setItem(LEGACY_KEY,JSON.stringify(state));failed=false;setStatus("Saved on this browser");return true;}catch(error){fail(error);return false;}}
 function save(state){latest=state;if(mode==="local")return saveLocal(state);if(!db){fail(new Error("The database is closed."));return false;}dirty=true;if(!running)run();return true;}
 function settled(){if(mode==="local"||(!running&&!dirty))return Promise.resolve(!failed);return new Promise(resolve=>waiters.push(resolve));}
 async function requestPersistence(){if(persistAsked||mode!=="indexeddb")return;persistAsked=true;try{if(navigator.storage&&navigator.storage.persisted&&!(await navigator.storage.persisted())&&navigator.storage.persist)await navigator.storage.persist();}catch{}}
 if(channel)channel.onmessage=event=>{if(event.data&&event.data.from!==tabId&&!staleWarned){staleWarned=true;notify("Your notes changed in another tab. Reload this page before editing to avoid overwriting them.");}};
 addEventListener("beforeunload",event=>{if(running||dirty||failed){event.preventDefault();event.returnValue="";}});
 window.NotepadStorage={load,save,settled,requestPersistence,whenSaved(callback){settled().then(ok=>{if(ok)callback();});},takeInitialState(){const state=initial;initial=null;return state;},announce(){if(mode==="local")notify("Database storage isn't available in this browser, so notes use limited storage and large photos may not save.");},get mode(){return mode;}};
})();
