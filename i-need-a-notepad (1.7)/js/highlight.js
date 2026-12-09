// Highlight color picker. Colors are translucent so text stays readable in light and dark modes.
(()=>{
 "use strict";
 const COLORS=[["Pink","rgba(245,110,170,0.35)"],["Yellow","rgba(255,214,64,0.35)"],["Green","rgba(80,200,140,0.35)"],["Blue","rgba(90,170,245,0.35)"],["Purple","rgba(165,130,245,0.35)"]];
 const KEY="notepad-highlight-color",apply=document.querySelector("#highlightApply"),menu=document.querySelector("#highlightMenu");
 if(!apply||!menu)return;
 let current=COLORS[1][1];
 try{const saved=localStorage.getItem(KEY);if(COLORS.some(c=>c[1]===saved))current=saved;}catch{}
 const popup=document.createElement("div");popup.id="highlightPopup";popup.hidden=true;popup.setAttribute("role","group");popup.setAttribute("aria-label","Highlight color");
 const title=document.createElement("p");title.className="highlight-title";title.textContent="Highlight color";
 const row=document.createElement("div");row.className="highlight-swatches";
 const remove=document.createElement("button");remove.type="button";remove.className="highlight-remove";remove.textContent="Remove highlight";
 popup.append(title,row,remove);document.body.append(popup);
 const swatches=COLORS.map(([name,color])=>{const b=document.createElement("button");b.type="button";b.className="highlight-swatch";b.style.setProperty("--swatch",color);b.dataset.color=color;b.setAttribute("aria-label",name+" highlight");b.title=name;row.append(b);return b;});
 const dot=document.createElement("span");dot.className="highlight-dot";dot.setAttribute("aria-hidden","true");apply.prepend(dot);
 function paint(){dot.style.setProperty("--swatch",current);swatches.forEach(b=>{const on=b.dataset.color===current;b.setAttribute("aria-pressed",String(on));b.classList.toggle("is-selected",on);});}
 function close(focus=false){if(popup.hidden)return;popup.hidden=true;menu.setAttribute("aria-expanded","false");if(focus)menu.focus();}
 function place(){const r=menu.getBoundingClientRect(),w=popup.offsetWidth||250;popup.style.left=Math.max(8,Math.min(r.left,innerWidth-w-8))+"px";const below=r.bottom+6,h=popup.offsetHeight||140;popup.style.top=(below+h>innerHeight-8&&r.top>h+14?r.top-h-6:below)+"px";}
 function open(){rememberRange();popup.hidden=false;menu.setAttribute("aria-expanded","true");place();(popup.querySelector(".is-selected")||swatches[0]).focus();}
 function ready(){restoreRange();const s=getSelection();if(!s.rangeCount||s.isCollapsed){toast("Select some text first.");return false;}return true;}
 function mark(color){if(!ready())return;document.execCommand("hiliteColor",false,color);rememberRange();queueSave();}
 function choose(color){current=color;try{localStorage.setItem(KEY,color);}catch{}paint();close();mark(color);}
 [apply,menu,...swatches,remove].forEach(b=>b.addEventListener("mousedown",e=>e.preventDefault()));
 apply.addEventListener("click",()=>{close();rememberRange();mark(current);});
 menu.addEventListener("click",()=>popup.hidden?open():close(true));
 swatches.forEach(b=>b.addEventListener("click",()=>choose(b.dataset.color)));
 remove.addEventListener("click",()=>{close();if(!ready())return;document.execCommand("hiliteColor",false,"transparent");rememberRange();queueSave();});
 popup.addEventListener("keydown",e=>{const items=[...swatches,remove],i=items.indexOf(document.activeElement);if(e.key==="Escape"){e.stopPropagation();close(true);}else if(e.key==="ArrowRight"||e.key==="ArrowDown"){e.preventDefault();items[(i+1)%items.length].focus();}else if(e.key==="ArrowLeft"||e.key==="ArrowUp"){e.preventDefault();items[(i-1+items.length)%items.length].focus();}else if(e.key==="Tab")close();});
 document.addEventListener("pointerdown",e=>{if(!popup.hidden&&!popup.contains(e.target)&&!menu.contains(e.target))close();});
 addEventListener("resize",()=>{if(!popup.hidden)place();});document.addEventListener("scroll",e=>{if(!popup.hidden&&!popup.contains(e.target))close();},true);
 paint();
})();
