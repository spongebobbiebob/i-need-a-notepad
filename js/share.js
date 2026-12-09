// Share links: publishes a read-only snapshot of one note and lets you update or stop it.
(()=>{
 "use strict";
 const SHARES_KEY="notepad-shares-v1",CODE_KEY="notepad-share-passcode-v1",MAX_BYTES=4500000;
 const dialog=document.createElement("dialog");dialog.id="shareDialog";dialog.setAttribute("aria-labelledby","shareTitle");
 dialog.innerHTML='<div class="share-heading"><div><h2 id="shareTitle">Share link</h2><p id="shareName"></p></div><button type="button" id="shareClose" aria-label="Close share link window">×</button></div><p class="share-warning">Anyone with the link can view a read-only copy of this note, including its photos and drawing. Only share what you are happy for others to see. People you send it to can pass it on.</p><div id="shareSetup" class="share-block"><p id="shareSetupHelp"></p><div id="sharePasscodeRow"><label for="sharePasscode">Sharing passcode</label><input id="sharePasscode" type="password" autocomplete="off" spellcheck="false"></div></div><div id="shareLinkBox" class="share-block" hidden><label for="shareUrl">Your link</label><div class="share-row"><input id="shareUrl" readonly><button type="button" id="shareCopy">Copy link</button></div><p id="shareMeta"></p></div><p id="shareStatus" role="status" aria-live="polite"></p><div class="share-actions"><button type="button" id="shareStop" class="share-stop" hidden>Stop sharing</button><button type="button" id="shareUpdate" hidden>Update shared copy</button><button type="button" id="shareCreate" class="primary">Create link</button></div><section id="shareAll" class="share-all" hidden><h3>All your shared links</h3><ul id="shareList"></ul></section>';
 document.body.append(dialog);
 const q=s=>dialog.querySelector(s);
 let current=null,busy=false,opener=null;
 class ShareError extends Error{constructor(message,status=0){super(message);this.status=status;}}
 function readShares(){try{const v=JSON.parse(localStorage.getItem(SHARES_KEY)||"{}");return v&&typeof v==="object"&&!Array.isArray(v)?v:{};}catch{return{};}}
 function writeShares(map){try{localStorage.setItem(SHARES_KEY,JSON.stringify(map));return true;}catch{return false;}}
 function getCode(){try{return localStorage.getItem(CODE_KEY)||"";}catch{return"";}}
 function setCode(value){try{if(value)localStorage.setItem(CODE_KEY,value);else localStorage.removeItem(CODE_KEY);}catch{}}
 const linkFor=id=>location.origin+"/s/"+id;
 const noteOf=id=>state.notes.find(n=>n.id===id)||null;
 function say(text,bad=false){const s=q("#shareStatus");s.textContent=text;s.classList.toggle("is-error",bad);}
 function working(on,text){busy=on;dialog.toggleAttribute("data-busy",on);dialog.setAttribute("aria-busy",String(on));if(text)say(text);}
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
 async function copy(url){try{await navigator.clipboard.writeText(url);say("Link copied.");}catch{prompt("Copy this link:",url);}}
 function render(){
  const shares=readShares(),entry=current?shares[current.id]:null,hasCode=!!getCode();
  q("#shareName").textContent=current?title(current):"";
  q("#shareSetup").hidden=!!entry;q("#shareLinkBox").hidden=!entry;q("#shareCreate").hidden=!!entry;q("#shareUpdate").hidden=!entry;q("#shareStop").hidden=!entry;
  q("#sharePasscodeRow").hidden=hasCode;
  q("#shareSetupHelp").textContent=hasCode?"Creating a link publishes a snapshot of this note. Your sharing passcode is saved on this device.":"Enter the sharing passcode you set in Netlify. It keeps strangers from creating links on your site. It is saved on this device after the first use.";
  if(entry){q("#shareUrl").value=linkFor(entry.id);const stale=current&&(current.updatedAt||0)>(entry.noteUpdatedAt||0);q("#shareMeta").textContent="Shared "+new Date(entry.sharedAt).toLocaleString([],{dateStyle:"medium",timeStyle:"short"})+". "+(stale?"This note has changes the shared copy doesn't have yet. Choose Update shared copy.":"The shared copy is up to date.");}
  const ids=Object.keys(shares).sort((a,b)=>(shares[b].sharedAt||0)-(shares[a].sharedAt||0)),list=q("#shareList");list.replaceChildren();
  q("#shareAll").hidden=!ids.length;
  for(const noteId of ids){
   const e=shares[noteId],li=document.createElement("li"),name=document.createElement("span"),copyButton=document.createElement("button"),stopButton=document.createElement("button");
   name.textContent=(noteOf(noteId)?title(noteOf(noteId)):e.title||"Untitled note")+(noteOf(noteId)?"":" (note deleted)");
   copyButton.type=stopButton.type="button";copyButton.textContent="Copy link";stopButton.textContent="Stop sharing";stopButton.className="share-stop";
   copyButton.setAttribute("aria-label","Copy link for "+name.textContent);stopButton.setAttribute("aria-label","Stop sharing "+name.textContent);
   copyButton.onclick=()=>copy(linkFor(e.id));stopButton.onclick=()=>stop(noteId);
   li.append(name,copyButton,stopButton);list.append(li);
  }
 }
 async function create(){
  if(busy||!current)return;
  const code=q("#sharePasscode").value||getCode();
  if(!code){say("Enter your sharing passcode first.",true);q("#sharePasscode").focus();return;}
  working(true,"Creating link…");
  try{
   const note=current,snap=snapshot(note),data=await api("POST","",{body:snap,passcode:code});
   const shares=readShares();shares[note.id]={id:data.id,token:data.token,title:snap.title,sharedAt:Date.now(),updatedAt:data.updatedAt,noteUpdatedAt:note.updatedAt||0};
   if(!writeShares(shares)){try{await api("DELETE",data.id,{token:data.token});}catch{}throw new ShareError("This browser couldn't save the link's key, so the link was cancelled. Free up browser storage and try again.");}
   setCode(code);q("#sharePasscode").value="";working(false);render();say("Link created. Anyone with it can view this note.");q("#shareCopy").focus();
  }catch(error){working(false);if(error.status===401)setCode("");render();say(error.message,true);}
 }
 async function update(){
  if(busy||!current)return;const shares=readShares(),entry=shares[current.id];if(!entry)return;
  working(true,"Updating shared copy…");
  try{
   const note=current,snap=snapshot(note),data=await api("PUT",entry.id,{body:snap,token:entry.token});
   shares[note.id]={...entry,title:snap.title,updatedAt:data.updatedAt,noteUpdatedAt:note.updatedAt||0};writeShares(shares);working(false);render();say("Shared copy updated. The same link now shows your latest version.");
  }catch(error){working(false);if(error.status===404){delete shares[current.id];writeShares(shares);render();say("That link no longer exists, so it was removed. Create a new link if you still want to share.",true);}else say(error.message,true);}
 }
 async function stop(noteId){
  if(busy)return;const shares=readShares(),entry=shares[noteId];if(!entry)return;
  const label=noteOf(noteId)?title(noteOf(noteId)):entry.title||"this note";
  if(!confirm("Stop sharing “"+label+"”? The link will stop working for everyone. People who already saved a copy keep it."))return;
  working(true,"Stopping…");
  try{await api("DELETE",entry.id,{token:entry.token});delete shares[noteId];writeShares(shares);working(false);render();say("Sharing stopped. The link no longer works.");}
  catch(error){working(false);say(error.message+" The link is still active.",true);}
 }
 function open(note){if(!note||dialog.open)return;current=note;opener=document.activeElement;say("");q("#sharePasscode").value="";render();dialog.showModal();(q("#shareCreate").hidden?q("#shareCopy"):q("#sharePasscodeRow").hidden?q("#shareCreate"):q("#sharePasscode")).focus();}
 q("#shareCreate").onclick=create;q("#shareUpdate").onclick=update;q("#shareStop").onclick=()=>current&&stop(current.id);
 q("#shareCopy").onclick=()=>{const entry=current&&readShares()[current.id];if(entry)copy(linkFor(entry.id));};
 q("#shareClose").onclick=()=>dialog.close();
 q("#sharePasscode").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();create();}});
 dialog.addEventListener("click",e=>{if(e.target===dialog&&!busy)dialog.close();});
 dialog.addEventListener("close",()=>{current=null;if(opener?.isConnected&&opener!==document.body)opener.focus();});
 window.NotepadShare={open};
})();
