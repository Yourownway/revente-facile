"use strict";
const $=id=>document.getElementById(id),KEY="revente-facile-v1",STEPS=["À préparer","En ligne","Vendu"];
const TEXT=["name","step","state","details"],NUMS=["price","cost","fee","ship","time"],FIELDS=[...TEXT,...NUMS],DAY=864e5;
const eur=n=>n.toLocaleString("fr-FR",{style:"currency",currency:"EUR"}),pos=v=>Math.max(0,Number.isFinite(+v)?+v:0);
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2);
// Bénéfice = prix - commission - achat - envoi
const net=o=>Math.round(o.price*100-o.price*o.fee-o.cost*100-o.ship*100)/100;
// Plus petit prix, au centime supérieur, qui laisse le bénéfice voulu
const minPrice=(o,w)=>Math.ceil((w+o.cost+o.ship)/(1-o.fee/100)*100-1e-6)/100;
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
function icon(d){const s=document.createElementNS("http://www.w3.org/2000/svg","svg"),p=document.createElementNS("http://www.w3.org/2000/svg","path");s.setAttribute("viewBox","0 0 24 24");s.setAttribute("aria-hidden","true");p.setAttribute("d",d);s.append(p);return s}
const ICONS={objets:"M3 8l9-5 9 5v8l-9 5-9-5zM3 8l9 5 9-5M12 13v8",bilan:"M4 20V11h4v9zM10 20V4h4v16zM16 20v-6h4v6z",idees:"M9 18h6M10 21h4M8 15a6 6 0 1 1 8 0v3H8z",bientot:"M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3",plus:"M4 7h16M4 12h16M4 17h16"};
const SOON=[["Prix estimé par photo","M4 8h4l2-3h4l2 3h4v12H4zM12 10a4 4 0 1 0 0 8 4 4 0 0 0 0-8"],["Annonce écrite par IA","M4 20l1-5L16 4l4 4L9 19zM14 6l4 4"],["Tous tes appareils","M7 18a4 4 0 0 1 0-8 5 5 0 0 1 10-1 4.500 4.500 0 0 1 0 9z"],["Rappels de relance","M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 21h4"],["Vente en famille","M9 4a3 3 0 1 0 0 6 3 3 0 0 0 0-6M3 20v-2a5 5 0 0 1 12 0v2M16 5a3 3 0 0 1 0 5M18 14a5 5 0 0 1 3 4v2"],["Défis et badges","M8 4h8v6a4 4 0 0 1-8 0zM12 14v4M8 20h8M8 6H4c0 3 1 5 4 5M16 6h4c0 3-1 5-4 5"]];
const IDEAS=["Livres et BD","Jeux vidéo et consoles","Vêtements jamais portés","Chaussures","Ancien téléphone","Chargeurs et casques","Jouets","Petit électroménager","Outils","Décoration","Vélo et sport","Instruments de musique"];
const DEMO=[{name:"Casque audio",step:"En ligne",state:"Très bon état",price:45,cost:0,fee:5,ship:1,time:25,details:"Boîte d’origine."},{name:"Lot de 8 romans",step:"Vendu",state:"Bon état",price:18,cost:0,fee:0,ship:.5,time:15,details:"Format poche."},{name:"Console portable",step:"À préparer",state:"Bon état",price:80,cost:0,fee:5,ship:2,time:40,details:"Petite rayure au dos."}];
function clean(x){ // contrôle tout ce qui vient du disque
  if(!x||!Array.isArray(x.items))throw Error("format");
  const seen=new Set(),date=v=>{v=pos(v);return v<864e13?v:0};
  return{goal:Math.max(1,pos(x.goal)||200),defFee:Math.min(99,pos(x.defFee)),days:Math.min(365,Math.max(1,pos(x.days)||14)),demo:!!x.demo,items:x.items.filter(o=>o&&typeof o==="object").map(o=>{
    const ok=typeof o.id==="string"&&/^[\w-]{1,60}$/.test(o.id)&&!seen.has(o.id),r={id:ok?o.id:uid()};seen.add(r.id);
    for(const f of TEXT)r[f]=String(o[f]??"").slice(0,1500);for(const f of NUMS)r[f]=pos(o[f]);
    r.fee=Math.min(99,r.fee);if(!STEPS.includes(r.step))r.step=STEPS[0];
    r.online=r.step==="En ligne"?date(o.online)||Date.now():date(o.online);r.sold=r.step==="Vendu"?date(o.sold)||Date.now():0;
    r.photo=typeof o.photo==="string"&&/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(o.photo)?o.photo:"";return r})}}
let db,cur=null,photo="",dirty=false,armed=false,closing=false,locked=false,filter="",okImport=false,seq=0;
let undoTo=null,undoFrom=null,toastTimer;
// Message au-dessus des onglets ; avec « Annuler » quand un changement peut être défait
function say(t,before){clearTimeout(toastTimer);$("msg").textContent=t;undoTo=before||null;undoFrom=before?JSON.stringify(db):null;$("undo").hidden=!before;$("toast").hidden=!t;
  if(t&&!locked)toastTimer=setTimeout(()=>{if($("toast").contains(document.activeElement))return;say("")},before?12000:6000)}
function load(){try{const s=localStorage.getItem(KEY);db=clean(s?JSON.parse(s):{demo:true,items:DEMO});locked=false}
  catch{db=clean({demo:true,items:DEMO});locked=true;say("Données illisibles : elles restent intactes et rien ne sera enregistré. Ouvre une sauvegarde dans Plus pour les remplacer.")}}
// Applique un changement ; l'annule si le navigateur refuse de l'enregistrer
function commit(change){
  if(locked){say("Enregistrement bloqué : données illisibles. Ouvre une sauvegarde dans Plus.");return false}
  const old=JSON.stringify(db);change();
  try{localStorage.setItem(KEY,JSON.stringify(db))}catch{db=JSON.parse(old);draw();say("Mémoire du navigateur pleine ou bloquée : rien n’a été modifié. Retire des photos ou fais une sauvegarde.");return false}
  draw();return true}
function setStep(o,s){o.step=s;if(s==="En ligne"&&!o.online)o.online=Date.now();o.sold=s==="Vendu"?o.sold||Date.now():0;if(s===STEPS[0])o.online=0}
const daysOnline=o=>o.step==="En ligne"?Math.floor((Date.now()-o.online)/DAY):0;
function row(o){
  const li=el("li","item s"+STEPS.indexOf(o.step)),b=el("button","open"),d=daysOnline(o),t=el("span",null,o.name);let p;
  if(o.photo){p=el("img");p.width=p.height=56;p.loading="lazy";p.src=o.photo;p.alt=""}else p=el("span","ph",(o.name[0]||"?").toUpperCase());
  t.append(el("small",null,(db.demo?"Exemple, ":"")+o.step.toLowerCase()+(d?" depuis "+d+" j":"")+", prix "+eur(o.price)));
  const n=el("span","tag num"+(net(o)<0?" bad":""));n.append(el("small",null,"il te reste"),el("b",null,eur(net(o))));b.append(p,t,n);b.onclick=()=>openItem(o);li.append(b);
  const nx=STEPS[STEPS.indexOf(o.step)+1];
  if(nx&&!db.demo){const n=el("button","next",nx==="Vendu"?"C’est vendu":"C’est en ligne");n.onclick=()=>{const before=JSON.stringify(db);if(commit(()=>setStep(db.items.find(x=>x.id===o.id),nx)))say(o.name+" : "+nx.toLowerCase()+".",before);$("undo").hidden||$("undo").focus()};li.append(n)}
  return li}
function draw(){
  const sum=a=>a.reduce((t,o)=>t+net(o),0),sold=db.items.filter(o=>o.step==="Vendu"),rest=db.items.filter(o=>o.step!=="Vendu"),won=sum(sold),timed=sold.filter(o=>o.time),min=timed.reduce((t,o)=>t+o.time,0),ex=db.demo?" (exemple)":"";
  $("totals").textContent=(db.demo?"Exemple : ":"")+eur(won)+" / "+eur(db.goal);$("bar").value=Math.max(0,Math.min(100,won/db.goal*100));$("demo").hidden=!db.demo;$("add").hidden=db.demo;$("tools").hidden=db.items.length<5&&!$("search").value;
  $("chips").replaceChildren(...["",...STEPS].map(s=>{const b=el("button",null,(s||"Tous")+" ("+db.items.filter(o=>!s||o.step===s).length+")");b.setAttribute("aria-pressed",filter===s);b.onclick=()=>{filter=s;draw()};return b}));
  const q=$("search").value.trim().toLowerCase(),s=$("sort").value,shown=db.items.filter(o=>(!filter||o.step===filter)&&(o.name+" "+o.details).toLowerCase().includes(q));
  if(s==="net")shown.sort((a,b)=>net(b)-net(a));if(s==="name")shown.sort((a,b)=>a.name.localeCompare(b.name,"fr"));
  $("list").replaceChildren(...(shown.length?shown.map(row):[el("li","soft","Aucun objet ici. Regarde l’onglet Idées.")]));
  $("stats").replaceChildren(...[["Gagné",eur(won)],["Encore possible",eur(sum(rest))],["Gain par heure",min?eur(sum(timed)/min*60):"–"],["Reste à atteindre",eur(Math.max(0,db.goal-won))]].map(([a,v])=>{const d=el("div");d.append(el("dt",null,a+ex),el("dd",null,v));return d}));
  const m={};for(const o of sold){const d=new Date(o.sold),k=d.getFullYear()*12+d.getMonth();m[k]=(m[k]||0)+net(o)}
  const keys=Object.keys(m).map(Number).sort((a,b)=>b-a).slice(0,12),max=Math.max(1,...keys.map(k=>Math.abs(m[k])));
  $("months").replaceChildren(...(keys.length?keys.map(k=>{const li=el("li","month"),t=el("span"),i=el("i",m[k]<0?"neg":"");i.style.width=Math.abs(m[k])/max*100+"%";t.append(i);li.append(el("span",null,new Date(Math.floor(k/12),k%12,1).toLocaleDateString("fr-FR",{month:"short",year:"numeric"})),t,el("span",null,eur(m[k])+ex));return li}):[el("li","soft","Tes ventes apparaîtront ici.")]));
  const late=db.items.filter(o=>o.step==="En ligne"&&daysOnline(o)>=db.days);
  $("late").replaceChildren(...(late.length?late.map(o=>{const li=row(o),p=Math.round(o.price*90)/100,b=el("button","next","Baisser de 10 % : "+eur(p));b.onclick=()=>{const before=JSON.stringify(db);if(commit(()=>{const x=db.items.find(x=>x.id===o.id);x.price=p;x.online=Date.now()}))say("Prix baissé ici. Change-le aussi sur le site de vente.",before);$("undo").hidden||$("undo").focus()};li.append(b);return li}):[el("li","soft","Aucune annonce en ligne depuis "+db.days+" jours.")]));
  for(const f of["goal","defFee","days"])if(document.activeElement!==$(f))$(f).value=db[f]}
function read(){const o={};for(const f of TEXT)o[f]=$(f).value.trim();for(const f of NUMS)o[f]=pos($(f).value);o.fee=Math.min(99,o.fee);return o}
function preview(){
  const o=read(),n=net(o);$("result").textContent="Il te reste "+eur(n)+(o.time?", soit "+eur(n/o.time*60)+" par heure":"");$("result").className="num "+(n<0?"bad":"good");
  const w=$("want").value;$("usemin").hidden=w==="";if(w!==""){const p=minPrice(o,pos(w));$("usemin").textContent="Mettre le prix à "+eur(p);$("usemin").dataset.p=p}
  $("ad").value=[(o.name||"Objet")+" - "+o.state.toLowerCase(),"",...(o.details?[o.details,""]:[]),"État : "+o.state,"Prix : "+eur(o.price),"","Envoi soigné. Questions bienvenues."].join("\n");
  $("thumb").hidden=!photo;if(photo)$("thumb").src=photo;$("nopic").hidden=!photo;$("pick").textContent=photo?"Changer la photo":"Ajouter une photo";$("soldBtn").hidden=o.step==="Vendu"}
function reset(){armed=closing=false;$("del").textContent="Supprimer";$("close").textContent="Fermer"}
function openItem(o,isNew){
  seq++;cur=isNew?null:o.id;photo=o.photo||"";$("form").reset();for(const f of FIELDS)$(f).value=o[f]??"";if(!$("state").value)$("state").value="Bon état";
  $("formtitle").textContent=isNew?"Nouveau":db.demo?"Exemple":"Objet";$("del").hidden=$("dup").hidden=!!isNew;clearErr();$("costs").open=false;reset();dirty=!!isNew&&!!(o.name||o.price);preview();
  if(!$("sheet").open)$("sheet").showModal();$("sheet").scrollTop=0}
const fresh=(name,price="",fee=db.defFee)=>{openItem({name,step:STEPS[0],state:"Bon état",price,cost:0,fee,ship:0,time:20,details:""},true);if(!name)$("name").focus()};
function clearErr(){$("err").textContent="";for(const f of["name","price"])$(f).removeAttribute("aria-invalid")}
function askClose(){if(dirty&&!closing){closing=true;$("close").textContent="Quitter ?";$("err").textContent="Modifications non enregistrées. Touche « Quitter ? » pour les abandonner.";$("sheet").scrollTop=0;return}$("sheet").close()}
$("sheet").oncancel=e=>{if(e.target===$("sheet")&&dirty&&!closing){e.preventDefault();askClose()}};
$("sheet").onclose=()=>{seq++;dirty=false;reset()};$("close").onclick=askClose;
$("form").oninput=e=>{if(e.target!==$("want"))dirty=true;reset();clearErr();preview()};
function store(){const o=read();
  if(!o.name||!(o.price>0)){$("err").textContent=o.name?"Indique un prix supérieur à 0.":"Donne un nom à l’objet.";$(o.name?"price":"name").setAttribute("aria-invalid","true");$(o.name?"price":"name").focus();return}
  if(commit(()=>{let t=db.items.find(x=>x.id===cur);
    if(!t||db.demo){if(db.demo){db.items=[];db.demo=false}t={id:uid(),online:0,sold:0};db.items.unshift(t)}
    Object.assign(t,o,{photo});setStep(t,o.step)})){$("sheet").close();say("Objet enregistré.");scrollTo(0,0)}
  else $("err").textContent=$("msg").textContent}
$("form").onsubmit=e=>{e.preventDefault();store()};
$("soldBtn").onclick=()=>{const before=$("step").value;$("step").value="Vendu";store();if($("sheet").open){$("step").value=before;preview()}};
$("usemin").onclick=()=>{$("price").value=$("usemin").dataset.p;dirty=true;preview()};
$("pick").onclick=()=>$("photoFile").click();$("nopic").onclick=()=>{seq++;photo="";dirty=true;preview()};
$("photoFile").onchange=async()=>{const f=$("photoFile").files[0];if(!f)return;const mine=++seq,url=URL.createObjectURL(f);
  try{const i=new Image();i.src=url;await i.decode();const k=Math.min(1,400/Math.max(i.width,i.height)),c=el("canvas");c.width=Math.max(1,i.width*k);c.height=Math.max(1,i.height*k);
    const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);x.drawImage(i,0,0,c.width,c.height);if(mine!==seq)return;photo=c.toDataURL("image/jpeg",.7);dirty=true;preview()}
  catch{if(mine===seq)$("err").textContent="Cette image ne peut pas être lue. Essaie une photo JPEG ou PNG."}finally{URL.revokeObjectURL(url);$("photoFile").value=""}};
$("dup").onclick=()=>openItem({...read(),photo,step:STEPS[0]},true);
$("del").onclick=()=>{if(!armed){armed=true;$("del").textContent="Confirmer";return}const before=JSON.stringify(db);if(commit(()=>{db.items=db.items.filter(o=>o.id!==cur);if(!db.items.length)db.demo=false})){$("sheet").close();say("Objet supprimé.",before);$("undo").focus()}};
$("copy").onclick=async()=>{try{await navigator.clipboard.writeText($("ad").value);$("copy").textContent="Copiée"}catch{$("ad").focus();$("ad").select();$("copy").textContent="Texte sélectionné"}setTimeout(()=>$("copy").textContent="Copier l’annonce",2500)};
$("share").hidden=!navigator.share;$("share").onclick=async()=>{try{await navigator.share({title:$("name").value,text:$("ad").value})}catch(e){if(e.name!=="AbortError")$("err").textContent="Partage impossible ici. Copie l’annonce."}};
$("shareApp").onclick=async()=>{const url=location.origin+location.pathname;try{if(navigator.share)await navigator.share({title:"Revente facile",url});else{await navigator.clipboard.writeText(url);say("Lien copié.");scrollTo(0,0)}}catch(e){if(e.name!=="AbortError"){say("Lien à partager : "+url);scrollTo(0,0)}}};
$("add").onclick=()=>fresh("");$("start").onclick=()=>fresh("",+$("tryPrice").value,+$("tryFee").value);
function tryIt(){const o={price:+$("tryPrice").value,fee:+$("tryFee").value,cost:0,ship:0};$("tryOut").textContent=eur(o.price);$("tryNet").textContent="il te reste "+eur(net(o))}
$("tryPrice").oninput=$("tryFee").onchange=tryIt;tryIt();
$("undo").onclick=()=>{const to=undoTo;if(!to)return;if(JSON.stringify(db)!==undoFrom){say("Impossible d’annuler : les objets ont changé depuis.");return}if(commit(()=>{db=JSON.parse(to)}))say("Changement annulé.");$("main").focus({preventScroll:true})};
$("skip").onclick=e=>{e.preventDefault();$("main").focus()};
addEventListener("beforeunload",e=>{if($("sheet").open&&dirty)e.preventDefault()});$("search").oninput=$("sort").onchange=draw;
for(const i of IDEAS){const li=el("li"),b=el("button",null,i);b.onclick=()=>fresh(i);li.append(b);$("ideas").append(li)}
for(const[t,d]of SOON){const li=el("li","soon");li.append(icon(d),el("span",null,t),el("em",null,"Bientôt"));$("soon").append(li)}
for(const s of STEPS)$("step").add(new Option(s));
const tabs=[...document.querySelectorAll("nav a")];
function view(v){for(const b of tabs){const on=b.dataset.v===v;$("v-"+b.dataset.v).hidden=!on;if(on)b.setAttribute("aria-current","page");else b.removeAttribute("aria-current")}scrollTo(0,0)}
for(const b of tabs){b.prepend(icon(ICONS[b.dataset.v]));}
// L'onglet suit l'adresse (#bilan), pour le bouton retour et les liens
function route(){const v=location.hash.slice(1);if(tabs.some(b=>b.dataset.v===v)||!v){if($("sheet").open){if(dirty){history.pushState(null,"","#objets");askClose();return}$("sheet").close()}if(!locked)say("");okImport=false;view(v||"objets")}}
addEventListener("hashchange",route);
for(const f of["goal","defFee","days"])$(f).onchange=()=>{const v=pos($(f).value);if(commit(()=>{db[f]=f==="defFee"?Math.min(99,v):f==="days"?Math.min(365,Math.max(1,v||14)):Math.max(1,v||200)}))say("Réglage enregistré.");$(f).value=db[f]};
$("export").onclick=()=>{const a=el("a");a.href=URL.createObjectURL(new Blob([JSON.stringify(db)],{type:"application/json"}));a.download="revente-facile-sauvegarde.json";a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000)};
$("import").onclick=()=>{if((locked||!db.demo&&db.items.length)&&!okImport){okImport=true;say("Ouvrir une sauvegarde remplace les données actuelles. Touche encore pour continuer.");scrollTo(0,0);return}okImport=false;$("file").click()};
$("file").onchange=async()=>{const f=$("file").files[0];if(!f)return;let d;try{d=clean(JSON.parse(await f.text()))}catch{say("Ce fichier n’est pas une sauvegarde de Revente facile.");scrollTo(0,0);return}finally{$("file").value=""}
  const was=locked;locked=false;if(commit(()=>{db=d}))say("Sauvegarde ouverte.");else locked=was;scrollTo(0,0)};
// Autre onglet : on reprend ses changements au lieu de les écraser
addEventListener("storage",e=>{if(e.key===KEY||e.key===null){load();draw()}});
let ask;addEventListener("beforeinstallprompt",e=>{e.preventDefault();ask=e;$("install").hidden=false});$("install").onclick=async()=>{$("install").hidden=true;await ask?.prompt()};
if("serviceWorker"in navigator&&location.protocol==="https:")navigator.serviceWorker.register("sw.js").catch(()=>{});
$("toast").hidden=true;load();draw();view("objets");route();
