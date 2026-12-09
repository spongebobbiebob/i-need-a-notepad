// Shows a shared note or subject. Content comes from another browser, so it is rebuilt from an allowlist and never inserted as raw HTML.
(()=>{
 "use strict";
 const stateEl=document.querySelector("#viewerState"),article=document.querySelector("#sharedNote"),titleEl=document.querySelector("#sharedTitle"),metaEl=document.querySelector("#sharedMeta"),bodyEl=document.querySelector("#sharedBody"),doodle=document.querySelector("#sharedDoodle"),backBox=document.querySelector("#viewerBack"),backLink=document.querySelector("#viewerBackLink");
 const ALLOWED=new Set(["P","DIV","BR","B","STRONG","I","EM","U","S","STRIKE","UL","OL","LI","SPAN","MARK","IMG"]);
 const DROPPED=new Set(["SCRIPT","STYLE","IFRAME","OBJECT","EMBED","SVG","MATH","TEMPLATE","NOSCRIPT","LINK","META","FORM","INPUT","BUTTON","TEXTAREA","SELECT","AUDIO","VIDEO","CANVAS"]);
 const IMAGE=/^data:image\/(?:png|jpe?g|webp|gif);base64,[A-Za-z0-9+/=]+$/i;
 const COLOR=/^(?:transparent|#[0-9a-f]{3,8}|rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*(?:,\s*(?:0|1|0?\.\d+|1\.0+)\s*)?\))$/i;
 const WIDTH=/^(\d+(?:\.\d+)?)%$/,ID=/^[A-Za-z0-9_-]{24,64}$/;
 function styleOf(node){const found={};for(const part of(node.getAttribute("style")||"").split(";")){const i=part.indexOf(":");if(i>0)found[part.slice(0,i).trim().toLowerCase()]=part.slice(i+1).trim();}return found;}
 function message(text){stateEl.hidden=false;stateEl.textContent=text;article.hidden=true;}
 function build(node,depth){
  if(node.nodeType===3)return document.createTextNode(node.textContent);
  if(node.nodeType!==1||DROPPED.has(node.tagName))return document.createDocumentFragment();
  if(depth>60)return document.createTextNode(node.textContent||"");
  if(node.tagName==="IMG"){
   const src=node.getAttribute("src")||"";if(!IMAGE.test(src))return document.createDocumentFragment();
   const img=document.createElement("img");img.src=src;img.alt=node.getAttribute("alt")||"Note photo";
   const w=WIDTH.exec(styleOf(node).width||"");if(w&&Number(w[1])>=10&&Number(w[1])<=100)img.style.width=w[1]+"%";
   return img;
  }
  const out=ALLOWED.has(node.tagName)?document.createElement(node.tagName.toLowerCase()):document.createDocumentFragment();
  if(out.nodeType===1){const bg=styleOf(node)["background-color"];if(bg&&COLOR.test(bg))out.style.backgroundColor=bg;}
  for(const child of node.childNodes)out.append(build(child,depth+1));
  return out;
 }
 function dateText(value){const when=new Date(value);return Number.isFinite(when.getTime())?when.toLocaleString([],{dateStyle:"medium",timeStyle:"short"}):"";}
 function showNote(note){
  const parsed=new DOMParser().parseFromString(typeof note.content==="string"?note.content:"","text/html"),holder=document.createDocumentFragment();
  for(const child of parsed.body.childNodes)holder.append(build(child,0));
  const title=typeof note.title==="string"&&note.title.trim()?note.title.trim().slice(0,300):"Untitled note";
  document.title=title+" - shared note";titleEl.textContent=title;
  const when=dateText(note.updatedAt);metaEl.textContent=when?"Last updated "+when:"";
  bodyEl.replaceChildren(holder);
  doodle.querySelectorAll("img").forEach(i=>i.remove());doodle.hidden=true;
  if(typeof note.drawing==="string"&&IMAGE.test(note.drawing)){const img=document.createElement("img");img.src=note.drawing;img.alt="Note drawing";doodle.append(img);doodle.hidden=false;}
  stateEl.hidden=true;article.hidden=false;
 }
 function showSubject(subject,subjectId){
  const name=typeof subject.name==="string"&&subject.name.trim()?subject.name.trim().slice(0,200):"Shared subject";
  const items=Array.isArray(subject.items)?subject.items.filter(i=>i&&typeof i.id==="string"&&ID.test(i.id)).slice(0,300):[];
  document.title=name+" - shared subject";titleEl.textContent=name;
  const when=dateText(subject.updatedAt);metaEl.textContent=items.length+(items.length===1?" note":" notes")+(when?" · Last updated "+when:"");
  const list=document.createElement("ul");list.className="subject-list";
  for(const item of items){const li=document.createElement("li"),a=document.createElement("a");a.href="/s/"+item.id+"?from="+subjectId;a.textContent=typeof item.title==="string"&&item.title.trim()?item.title.trim().slice(0,300):"Untitled note";li.append(a);list.append(li);}
  if(!items.length){const p=document.createElement("p");p.textContent="This subject has no notes shared right now.";bodyEl.replaceChildren(p);}else bodyEl.replaceChildren(list);
  doodle.querySelectorAll("img").forEach(i=>i.remove());doodle.hidden=true;
  stateEl.hidden=true;article.hidden=false;
 }
 async function start(){
  const match=/^\/s\/([A-Za-z0-9_-]{24,64})\/?$/.exec(location.pathname);
  if(!match){message("This link isn't available. It may have been typed incorrectly.");return;}
  const from=new URLSearchParams(location.search).get("from");
  if(from&&ID.test(from)&&from!==match[1]){backLink.href="/s/"+from;backBox.hidden=false;}
  try{
   const res=await fetch("/api/share/"+match[1],{cache:"no-store",headers:{accept:"application/json"}});
   if(res.status===404){message("This link isn't available. The owner may have stopped sharing it, or it may have been typed incorrectly.");return;}
   if(!res.ok)throw new Error("bad status");
   const data=await res.json();
   if(data&&data.kind==="subject")showSubject(data,match[1]);else showNote(data);
  }catch{message("This page couldn't be loaded. Check your connection and reload the page.");}
 }
 start();
})();
