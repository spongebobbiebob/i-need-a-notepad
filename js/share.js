// Share links: publishes read-only snapshots of notes, and subject pages that list the notes you choose.
(()=>{
 "use strict";
 const SHARES_KEY="notepad-shares-v1",SUBJECTS_KEY="notepad-subject-shares-v1",CODE_KEY="notepad-share-passcode-v1",MAX_BYTES=4500000;
 class ShareError extends Error{constructor(message,status=0){super(message);this.status=status;}}
 const noteDialog=document.createElement("dialog");noteDialog.id="shareDialog";noteDialog.setAttribute("aria-labelledby","shareTitle");
 noteDialog.innerHTML='<div class="share-heading"><div><h2 id="shareTitle">Share link</h2><p id="shareName"></p></div><button type="button" id="shareClose" aria-label="Close share link window">×</button></div><p class="share-warning">Anyone with the link can view a read-only copy of this note, including its photos and drawing. Only share what you are happy for others to see. People you send it to can pass it on.</p><div id="shareSetup" class="share-block"><p id="shareSetupHelp"></p><div id="sharePasscodeRow"><label for="sharePasscode">Sharing passcode</label><input id="sharePasscode" type="password" autocomplete="off" spellcheck="false"></div></div><div id="shareLinkBox" class="share-block" hidden><label for="shareUrl">Your link</label><div class="share-row"><input id="shareUrl" readonly><button type="button" id="shareCopy">Copy link</button></div><p id="shareMeta"></p></div><p id="shareStatus" role="status" aria-live="polite"></p><div class="share-actions"><button type="button" id="shareStop" class="share-stop" hidden>Stop sharing</button><button type="button" id="shareUpdate" hidden>Update shared copy</button><button type="button" id="shareCreate" class="primary">Create link</button></div><section id="shareAll" class="share-all" hidden><h3>All your shared links</h3><ul id="shareList"></ul></section>';
 const subjectDialog=document.createElement("dialog");subjectDialog.id="subjectShareDialog";subjectDialog.setAttribute("aria-labelledby","subjectTitle");
 subjectDialog.innerHTML='<div class="share-heading"><div><h2 id="subjectTitle">Share subject link</h2><p id="subjectName"></p></div><button type="button" id="subjectClose" aria-label="Close subject share window">×</button></div><p class="share-warning">Anyone with the link can see a list of the notes you choose and open each one as a read-only copy, including photos and drawings. Notes you leave out stay private. People you send it to can pass it on.</p><fieldset class="subject-notes"><legend>Notes to include</legend><div class="subject-tools"><button type="button" id="subjectAll">Select all</button><button type="button" id="subjectNone">Select none</button></div><ul id="subjectNotes"></ul><p id="subjectEmpty" hidden>This subject has no notes yet.</p></fieldset><div id="subjectSetup" class="share-block"><div id="subjectPasscodeRow"><label for="subjectPasscode">Sharing passcode</label><input id="subjectPasscode" type="password" autocomplete="off" spellcheck="false"><p>Enter the sharing passcode you set in Netlify. It is saved on this device after the first use.</p></div></div><div id="subjectLinkBox" class="share-block" hidden><label for="subjectUrl">Your subject link</label><div class="share-row"><input id="subjectUrl" readonly><button type="button" id="subjectCopy">Copy link</button></div><p id="subjectMeta"></p></div><p id="subjectStatus" role="status" aria-live="polite"></p><div class="share-actions"><button type="button" id="subjectStop" class="share-stop" hidden>Stop sharing</button><button type="button" id="subjectCreate" class="primary">Create link</button></div>';
 document.body.append(noteDialog,subjectDialog);
 const q=s=>noteDialog.querySelector(s),sq=s=>subjectDialog.querySelector(s);
 let current=null,currentFolder=null,busy=false,opener=null,subjectOpener=null;
 function readMap(key){try{const v=JSON.parse(localStorage.getItem(key)||"{}");return v&&typeof v==="object"&&!Array.isArray(v)?v:{};}catch{return{};}}
 function writeMap(key,map){try{localStorage.setItem(key,JSON.stringify(map));return true;}catch{return false;}}
 const readShares=()=>readMap(SHARES_KEY),writeShares=m=>writeMap(SHARES_KEY,m),readSubjects=()=>readMap(SUBJECTS_KEY),writeSubjects=m=>writeMap(SUBJECTS_KEY,m);
 function getCode(){try{return localStorage.getItem(CODE_KEY)||"";}catch{return"";}}
 function setCode(value){try{if(value)localStorage.setItem(CODE_KEY,value);else localStorage.removeItem(CODE_KEY);}catch{}}
 const linkFor=id=>location.origin+"/s/"+id;
 const noteOf=id=>state.notes.find(n=>n.id===id)||null,folderOf=id=>state.folders.find(f=>f.id===id)||null;
 const notesIn=id=>{const list=state.notes.filter(n=>n.folderId===id);return typeof sortNotes==="function"?sortNotes(list):list;};
 function say(text,bad=false){const s=q("#shareStatus");s.textContent=text;s.classList.toggle("is-error",bad);}
 function sSay(text,bad=false){const s=sq("#subjectStatus");s.textContent=text;s.classList.toggle("is-error",bad);}
 function report(text,bad=false){if(subjectDialog.open)sSay(text,bad);else say(text,bad);}
 function setBusy(on,text){busy=on;for(const d of[noteDialog,subjectDialog]){d.toggleAttribute("data-busy",on);d.setAttribute("aria-busy",String(on));}if(text)report(text);}
 function snapshot(note){return{title:title(note),content:cleanHTML(note.content),drawing:validImage(note.drawing)?note.drawing:""};}
 async function api(method,id,{body,token,passcode}={}){
  if(location.protocol==="file:")throw new ShareError("Sharing only works on your published website, not on a downloaded copy.");
  const headers={};let payload;
  if(body!==undefined){payload=JSON.stringify(body);const size=new Blob([payload]).size;if(size>MAX_BYTES)throw new ShareError("This note is too large to share ("+(size/1e6).toFixed(1)+" MB). Remove or shrink some photos and try again.",413);headers["content-type"]="application/json";}
  if(token)headers.authorization="Bearer "+token;
  if(passcode)headers["x-share-passcode"]=passcode;
  let res;try{res=await fetch("/api/share"+(id?"/"+encodeURIComponent(id):""),{method,headers,body:payload,cache:"no-store"});}catch{throw new ShareError("Couldn't reach the server. Check your connection and try again.");}
  let data=null;try{data=await res.json();}catch{}
  if(res.ok&&data)return data;
  if(!data)throw new ShareError("Sharing isn't available on this site yet. The share function hasn't been deployed.",res.status);
  throw new ShareError(data.error||"Something went wrong ("+res.status+").",res.status);
 }
 async function copy(url){try{await navigator.clipboard.writeText(url);report("Link copied.");}catch{prompt("Copy this link:",url);}}
 function refreshOpen(){if(noteDialog.open)render();if(subjectDialog.open)renderSubject();}
 async function detachNote(noteId,folderId,shares){
  const e=shares[noteId];if(!e||e.origin!=="subject")return true;
  e.subjects=(e.subjects||[]).filter(x=>x!==folderId);
  if(e.subjects.length){shares[noteId]=e;writeShares(shares);return true;}
  try{await api("DELETE",e.id,{token:e.token});delete shares[noteId];writeShares(shares);return true;}catch{shares[noteId]=e;writeShares(shares);return false;}
 }

 /* ---------- single note ---------- */
 function render(){
  const shares=readShares(),subjects=readSubjects(),entry=current?shares[current.id]:null,hasCode=!!getCode();
  q("#shareName").textContent=current?title(current):"";
  q("#shareSetup").hidden=!!entry;q("#shareLinkBox").hidden=!entry;q("#shareCreate").hidden=!!entry;q("#shareUpdate").hidden=!entry;q("#shareStop").hidden=!entry;
  q("#sharePasscodeRow").hidden=hasCode;
  q("#shareSetupHelp").textContent=hasCode?"Creating a link publishes a snapshot of this note. Your sharing passcode is saved on this device.":"Enter the sharing passcode you set in Netlify. It keeps strangers from creating links on your site. It is saved on this device after the first use.";
  if(entry){q("#shareUrl").value=linkFor(entry.id);const stale=current&&(current.updatedAt||0)>(entry.noteUpdatedAt||0);q("#shareMeta").textContent="Shared "+new Date(entry.sharedAt).toLocaleString([],{dateStyle:"medium",timeStyle:"short"})+". "+(stale?"This note has changes the shared copy doesn't have yet. Choose Update shared copy.":"The shared copy is up to date.");}
  const list=q("#shareList");list.replaceChildren();
  const rows=[];
  for(const noteId of Object.keys(shares))rows.push({sort:shares[noteId].sharedAt||0,label:(noteOf(noteId)?title(noteOf(noteId)):shares[noteId].title||"Untitled note")+(noteOf(noteId)?"":" (note deleted)")+(shares[noteId].origin==="subject"?" · in a subject link":""),url:linkFor(shares[noteId].id),stop:()=>stop(noteId)});
  for(const folderId of Object.keys(subjects))rows.push({sort:subjects[folderId].sharedAt||0,label:"Subject: "+(folderOf(folderId)?folderOf(folderId).name:(subjects[folderId].name||"Subject")+" (deleted)"),url:linkFor(subjects[folderId].id),stop:()=>stopSubject(folderId)});
  rows.sort((a,b)=>b.sort-a.sort);
  q("#shareAll").hidden=!rows.length;
  for(const row of rows){
   const li=document.createElement("li"),name=document.createElement("span"),copyButton=document.createElement("button"),stopButton=document.createElement("button");
   name.textContent=row.label;copyButton.type=stopButton.type="button";copyButton.textContent="Copy link";stopButton.textContent="Stop sharing";stopButton.className="share-stop";
   copyButton.setAttribute("aria-label","Copy link for "+row.label);stopButton.setAttribute("aria-label","Stop sharing "+row.label);
   copyButton.onclick=()=>copy(row.url);stopButton.onclick=row.stop;li.append(name,copyButton,stopButton);list.append(li);
  }
 }
 async function create(){
  if(busy||!current)return;
  const code=q("#sharePasscode").value||getCode();
  if(!code){say("Enter your sharing passcode first.",true);q("#sharePasscode").focus();return;}
  setBusy(true,"Creating link…");
  try{
   const note=current,snap=snapshot(note),data=await api("POST","",{body:snap,passcode:code});
   const shares=readShares();shares[note.id]={id:data.id,token:data.token,title:snap.title,sharedAt:Date.now(),updatedAt:data.updatedAt,noteUpdatedAt:note.updatedAt||0,origin:"note"};
   if(!writeShares(shares)){try{await api("DELETE",data.id,{token:data.token});}catch{}throw new ShareError("This browser couldn't save the link's key, so the link was cancelled. Free up browser storage and try again.");}
   setCode(code);q("#sharePasscode").value="";setBusy(false);render();say("Link created. Anyone with it can view this note.");q("#shareCopy").focus();
  }catch(error){setBusy(false);if(error.status===401)setCode("");render();say(error.message,true);}
 }
 async function update(){
  if(busy||!current)return;const shares=readShares(),entry=shares[current.id];if(!entry)return;
  setBusy(true,"Updating shared copy…");
  try{
   const note=current,snap=snapshot(note),data=await api("PUT",entry.id,{body:snap,token:entry.token});
   shares[note.id]={...entry,title:snap.title,updatedAt:data.updatedAt,noteUpdatedAt:note.updatedAt||0};writeShares(shares);setBusy(false);render();say("Shared copy updated. The same link now shows your latest version.");
  }catch(error){setBusy(false);if(error.status===404){delete shares[current.id];writeShares(shares);render();say("That link no longer exists, so it was removed. Create a new link if you still want to share.",true);}else say(error.message,true);}
 }
 async function stop(noteId){
  if(busy)return;const shares=readShares(),entry=shares[noteId];if(!entry)return;
  const label=noteOf(noteId)?title(noteOf(noteId)):entry.title||"this note";
  if(!confirm("Stop sharing “"+label+"”? The link will stop working for everyone. People who already saved a copy keep it."))return;
  setBusy(true,"Stopping…");
  try{await api("DELETE",entry.id,{token:entry.token});delete shares[noteId];writeShares(shares);setBusy(false);refreshOpen();report("Sharing stopped. The link no longer works.");}
  catch(error){setBusy(false);report(error.message+" The link is still active.",true);}
 }
 function open(note){if(!note||noteDialog.open||subjectDialog.open)return;current=note;opener=document.activeElement;say("");q("#sharePasscode").value="";render();noteDialog.showModal();(q("#shareCreate").hidden?q("#shareCopy"):q("#sharePasscodeRow").hidden?q("#shareCreate"):q("#sharePasscode")).focus();}

 /* ---------- whole subject ---------- */
 function renderSubject(){
  const folder=currentFolder;if(!folder)return;
  const entry=readSubjects()[folder.id]||null,hasCode=!!getCode(),notes=notesIn(folder.id),excluded=new Set(entry&&entry.excluded||[]);
  sq("#subjectName").textContent=folder.name;
  const list=sq("#subjectNotes");list.replaceChildren();
  for(const n of notes){const li=document.createElement("li"),label=document.createElement("label"),box=document.createElement("input"),text=document.createElement("span");box.type="checkbox";box.value=n.id;box.checked=!excluded.has(n.id);text.textContent=title(n);label.append(box,text);li.append(label);list.append(li);}
  sq("#subjectEmpty").hidden=notes.length>0;sq("#subjectCreate").disabled=!notes.length;
  sq("#subjectPasscodeRow").hidden=hasCode;sq("#subjectSetup").hidden=hasCode;
  sq("#subjectLinkBox").hidden=!entry;sq("#subjectStop").hidden=!entry;sq("#subjectCreate").textContent=entry?"Update shared link":"Create link";
  if(entry){
   sq("#subjectUrl").value=linkFor(entry.id);
   const included=notes.filter(n=>!excluded.has(n.id)),published=new Set(entry.noteIds||[]);
   const stale=included.length!==published.size||included.some(n=>!published.has(n.id)||(n.updatedAt||0)>(entry.publishedAt||0));
   sq("#subjectMeta").textContent="Shared "+new Date(entry.sharedAt).toLocaleString([],{dateStyle:"medium",timeStyle:"short"})+". "+published.size+(published.size===1?" note":" notes")+" included. "+(stale?"Notes have changed since you last published. Choose Update shared link to apply your changes.":"Up to date.");
  }
 }
 async function publishNote(note,shares,code,folderId){
  const snap=snapshot(note);let entry=shares[note.id];
  if(entry){
   try{const data=await api("PUT",entry.id,{body:snap,token:entry.token});entry={...entry,title:snap.title,updatedAt:data.updatedAt,noteUpdatedAt:note.updatedAt||0};shares[note.id]=entry;writeShares(shares);}
   catch(error){if(error.status!==404)throw error;delete shares[note.id];entry=null;}
  }
  if(!entry){
   const data=await api("POST","",{body:snap,passcode:code});
   entry={id:data.id,token:data.token,title:snap.title,sharedAt:Date.now(),updatedAt:data.updatedAt,noteUpdatedAt:note.updatedAt||0,origin:"subject",subjects:[]};
   shares[note.id]=entry;
   if(!writeShares(shares)){delete shares[note.id];try{await api("DELETE",data.id,{token:data.token});}catch{}throw new ShareError("This browser couldn't save a link key, so that note was not shared. Free up browser storage and try again.");}
  }
  if(entry.origin==="subject"&&!(entry.subjects||[]).includes(folderId)){entry.subjects=[...(entry.subjects||[]),folderId];shares[note.id]=entry;writeShares(shares);}
  return entry;
 }
 async function publishSubject(){
  if(busy||!currentFolder)return;
  const folder=currentFolder,boxes=[...sq("#subjectNotes").querySelectorAll("input")];
  const chosen=boxes.filter(b=>b.checked).map(b=>b.value),excluded=boxes.filter(b=>!b.checked).map(b=>b.value);
  if(!chosen.length){sSay("Tick at least one note to include.",true);return;}
  const subjects=readSubjects(),entry=subjects[folder.id]||null,shares=readShares(),code=sq("#subjectPasscode").value||getCode();
  if((!entry||chosen.some(id=>!shares[id]))&&!code){sSay("Enter your sharing passcode first.",true);sq("#subjectPasscode").focus();return;}
  setBusy(true);const items=[],published=[],failed=[];
  try{
   let count=0;
   for(const id of chosen){
    const note=noteOf(id);if(!note)continue;
    sSay("Publishing note "+(++count)+" of "+chosen.length+"…");
    try{const e=await publishNote(note,shares,code,folder.id);items.push({id:e.id,title:title(note)});published.push(id);}
    catch(error){if(error.status===401)throw error;failed.push(title(note)+" – "+error.message);}
   }
   if(!items.length)throw new ShareError("None of the notes could be published. "+(failed[0]||""));
   sSay("Publishing the subject page…");
   const body={kind:"subject",name:folder.name,items};let record=null,created=false;
   if(entry){try{const data=await api("PUT",entry.id,{body,token:entry.token});record={...entry,updatedAt:data.updatedAt};}catch(error){if(error.status!==404)throw error;}}
   if(!record){const data=await api("POST","",{body,passcode:code});record={id:data.id,token:data.token,sharedAt:Date.now(),updatedAt:data.updatedAt};created=true;}
   record={...record,name:folder.name,excluded,noteIds:published,publishedAt:Date.now()};subjects[folder.id]=record;
   if(!writeSubjects(subjects)){if(created){try{await api("DELETE",record.id,{token:record.token});}catch{}}throw new ShareError("This browser couldn't save the link's key, so the subject link was cancelled. Free up browser storage and try again.");}
   for(const nid of(entry&&entry.noteIds)||[])if(!published.includes(nid))await detachNote(nid,folder.id,shares);
   setCode(code);sq("#subjectPasscode").value="";setBusy(false);renderSubject();
   sSay("Subject link ready with "+published.length+(published.length===1?" note.":" notes.")+(failed.length?" These were left out: "+failed.join("; ")+".":""),failed.length>0);
   sq("#subjectCopy").focus();
  }catch(error){setBusy(false);if(error.status===401)setCode("");renderSubject();sSay(error.message,true);}
 }
 async function stopSubject(folderId){
  if(busy)return;const subjects=readSubjects(),entry=subjects[folderId];if(!entry)return;
  const label=folderOf(folderId)?folderOf(folderId).name:entry.name||"this subject";
  if(!confirm("Stop sharing the subject “"+label+"”? The subject link will stop working, and so will links to notes that were shared only through it. People who already saved a copy keep it."))return;
  setBusy(true,"Stopping…");
  try{await api("DELETE",entry.id,{token:entry.token});}catch(error){setBusy(false);report(error.message+" The link is still active.",true);return;}
  delete subjects[folderId];writeSubjects(subjects);
  const shares=readShares();let left=0;
  for(const nid of entry.noteIds||[])if(!(await detachNote(nid,folderId,shares)))left++;
  setBusy(false);refreshOpen();
  report(left?"The subject link stopped, but "+left+" note link"+(left===1?"":"s")+" couldn't be removed. Stop them from the list of shared links.":"Sharing stopped. The subject link no longer works.",left>0);
 }
 function openSubject(folder){if(!folder||noteDialog.open||subjectDialog.open)return;currentFolder=folder;subjectOpener=document.activeElement;sSay("");sq("#subjectPasscode").value="";renderSubject();subjectDialog.showModal();(sq("#subjectNotes input")||sq("#subjectClose")).focus();}

 q("#shareCreate").onclick=create;q("#shareUpdate").onclick=update;q("#shareStop").onclick=()=>current&&stop(current.id);
 q("#shareCopy").onclick=()=>{const entry=current&&readShares()[current.id];if(entry)copy(linkFor(entry.id));};
 q("#shareClose").onclick=()=>noteDialog.close();
 q("#sharePasscode").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();create();}});
 noteDialog.addEventListener("click",e=>{if(e.target===noteDialog&&!busy)noteDialog.close();});
 noteDialog.addEventListener("close",()=>{current=null;if(opener?.isConnected&&opener!==document.body)opener.focus();});
 sq("#subjectCreate").onclick=publishSubject;sq("#subjectStop").onclick=()=>currentFolder&&stopSubject(currentFolder.id);
 sq("#subjectCopy").onclick=()=>{const entry=currentFolder&&readSubjects()[currentFolder.id];if(entry)copy(linkFor(entry.id));};
 sq("#subjectClose").onclick=()=>subjectDialog.close();
 sq("#subjectAll").onclick=()=>sq("#subjectNotes").querySelectorAll("input").forEach(b=>{b.checked=true;});
 sq("#subjectNone").onclick=()=>sq("#subjectNotes").querySelectorAll("input").forEach(b=>{b.checked=false;});
 sq("#subjectPasscode").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();publishSubject();}});
 subjectDialog.addEventListener("click",e=>{if(e.target===subjectDialog&&!busy)subjectDialog.close();});
 subjectDialog.addEventListener("close",()=>{currentFolder=null;if(subjectOpener?.isConnected&&subjectOpener!==document.body)subjectOpener.focus();});
 window.NotepadShare={open,openSubject};
})();
