// Loads saved notes from IndexedDB, then starts the app scripts in order.
(async()=>{
 "use strict";
 const scripts=["js/app.js","js/themes.js","js/controls.js","js/tasks.js","js/photos.js","js/highlight.js","js/share.js"];
 function showProblem(message){
  const box=document.createElement("div");box.setAttribute("role","alert");
  box.style.cssText="position:fixed;inset:0;z-index:5000;display:grid;place-content:center;gap:14px;padding:24px;text-align:center;background:var(--bg,#fff7fa);color:var(--text,#382832);font:16px/1.6 system-ui,sans-serif";
  const text=document.createElement("p");text.textContent=message;text.style.cssText="max-width:420px;margin:0";
  const button=document.createElement("button");button.type="button";button.textContent="Reload";button.style.cssText="justify-self:center;padding:11px 18px;border-radius:11px;border:1px solid var(--border,#f1dce5);background:var(--surface,#fff);color:inherit;font:inherit;cursor:pointer";button.onclick=()=>location.reload();
  box.append(text,button);document.body.append(box);
 }
 function loadScript(src){return new Promise((resolve,reject)=>{const s=document.createElement("script");s.src=src;s.async=false;s.onload=resolve;s.onerror=()=>reject(new Error("Could not load "+src));document.body.append(s);});}
 try{await NotepadStorage.load();}
 catch{showProblem("We couldn't open your saved notes. Nothing has been deleted. Close other copies of this site, then reload.");return;}
 try{for(const src of scripts)await loadScript(src);}
 catch{showProblem("Part of the app didn't load. Your notes have not been changed. Check your connection, then reload.");return;}
 NotepadStorage.announce();
})();
