{
const KN={e:"Struja",w:"Voda",h:"Grejanje",g:"Gas",r:"Radovi"};
const BEZ={e:"struje",w:"vode",h:"grejanja",g:"gasa"};
const ALLK=["e","w","h","g","r"];
// stavka važi na dan d: obična na svoj datum, radovi ceo period
const on=(x,d)=>x.to?(x.date<=d&&d<=x.to):x.date===d;
const KC={e:"#e8b931",w:"#4fa3d1",h:"#d9725e",g:"#5fb8a0",r:"#9a8fd1"};
// jedno pravilo za broj na vrhu i brojeve na mapi: isključenja (struja, voda, grejanje, gas) koja važe tog dana
const counted=(x,d)=>on(x,d)&&x.k!=="r"&&!x.may;
// kvar grejanja koji pogađa samo poslovne prostore ("lokal"), ne stanove
const onlyLokal=x=>x.k==="h"&&/lokal/i.test(x.u+" "+(x.n||""))&&!/\bstan(ov|ar|a\b|u\b)|domaćinstv|potrošač/i.test(x.u+" "+(x.n||""));
const CN={bg:"Beogradu",ns:"Novom Sadu",rs:"ostatku Srbije"};
const $=s=>document.querySelector(s);
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const C2L={а:"a",б:"b",в:"v",г:"g",д:"d",ђ:"dj",е:"e",ж:"z",з:"z",и:"i",ј:"j",к:"k",л:"l",љ:"lj",м:"m",н:"n",њ:"nj",о:"o",п:"p",р:"r",с:"s",т:"t",ћ:"c",у:"u",ф:"f",х:"h",ц:"c",ч:"c",џ:"dz",ш:"s"};
const norm=s=>String(s).toLowerCase().replace(/[\u0400-\u04ff]/g,c=>C2L[c]??c).normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"dj");
const RM=matchMedia("(prefers-reduced-motion: reduce)").matches;
const ymd=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
const addDays=n=>{const d=new Date();d.setDate(d.getDate()+n);return ymd(d)};
let TODAY=ymd(new Date()),DAYS=[0,1,2,3].map(addDays); // pomeraju se u ponoć (dayRoll)
const dayName=(iso,i)=>i===0?"Danas":i===1?"Sutra":new Date(iso+"T12:00:00").toLocaleDateString("sr-Latn-RS",{weekday:"short",day:"numeric",month:"numeric"});
const longDate=iso=>new Date(iso+"T12:00:00").toLocaleDateString("sr-Latn-RS",{weekday:"long",day:"numeric",month:"numeric"});

let guest=null; // adresa iz QR koda ili stranice ulice, dok je ne dodaš
let D=[],city="bg",day=TODAY,kind=null,q="",watch=[],fo=null;
// brojanje akcija (GoatCounter, bez kolačića; radi samo ako je uključen na Netlify-ju)
const track=n=>{try{window.goatcounter&&goatcounter.count&&goatcounter.count({path:"akcija/"+n,title:n,event:true})}catch(e){}};
// koren sajta (stranice opština su u podfolderima, npr. /beograd/zemun/)
const cap=s=>String(s).charAt(0).toUpperCase()+String(s).slice(1);
const ROOT=document.currentScript&&document.currentScript.src?new URL(".",document.currentScript.src).href:"";
try{watch=JSON.parse(localStorage.getItem("bsv-watch")||"[]")}catch(e){}
const save=()=>{try{localStorage.setItem("bsv-watch",JSON.stringify(watch))}catch(e){}};
const txt=x=>x.o+" "+x.u;
// prepoznavanje ulice je na jednom mestu, u addr.js (isto pravilo koriste obaveštenja i istorija)
const sameStreet=(name,street)=>Addr.sameStreet(name,street);
// spisak adresa iz EDS objave (naselja → ulice → brojevi), računa se jednom po stavci
const AD=x=>(x._ad===undefined?(x._ad=window.Addr?Addr.parse(x.u):null):x._ad);
const hitWatch=(x,w)=>Addr.look(x,w).hit;
// pretraga: tekst kako piše, ili ulica i kad je u objavi skraćena ("Bul Kralj.Aleksandra")
const inSearch=x=>!q||norm(txt(x)).includes(norm(q))||(q.length>3&&Addr.look(x,q).street);
const mine=x=>watch.some(w=>hitWatch(x,w));

// --- status po vremenu
const mins=s=>{const m=String(s).match(/(\d{1,2})[:.](\d{2})/);return m?+m[1]*60+ +m[2]:null};
function status(x){
  if(x.to){if(x.to<TODAY)return{c:"done",l:"Završeno"};if(x.date>TODAY)return{c:"tom",l:"Od "+x.date.slice(8,10)+"."+x.date.slice(5,7)+"."};return{c:"live",l:"U toku"}}
  if(x.date>TODAY){const n=DAYS.indexOf(x.date);return{c:"tom",l:n===1?"Sutra":dayName(x.date,n)}}
  if(x.date<TODAY)return{c:"done",l:"Završeno"};
  const n=new Date(),now=n.getHours()*60+n.getMinutes();
  const parts=x.t.split("–");let a=null,b=null;
  if(parts.length===2){a=mins(parts[0]);b=mins(parts[1]);if(a!==null&&b!==null&&b<=a)b=1440} // "22:00–06:00": danas traje do ponoći
  else if(/^do/.test(x.t))b=mins(x.t);
  else if(/^od/.test(x.t))a=mins(x.t);
  if(b!==null&&now>=b)return{c:"done",l:"Završeno"};
  if(a!==null&&now<a){const r=a-now;return{c:"soon",l:"Počinje za "+(r>=60?Math.floor(r/60)+" h ":"")+(r%60?r%60+" min":"")}}
  return{c:"live",l:"U toku"};
}

// --- mapa
const B=[[18.82,45.91],[19.4,46.05],[19.68,46.18],[20.26,46.12],[20.76,45.75],[20.8,45.48],[21.08,45.32],[21.49,45.2],[21.4,44.98],[21.4,44.78],[21.98,44.64],[22.47,44.72],[22.7,44.53],[22.47,44.45],[22.68,44.21],[22.42,44.0],[22.36,43.81],[22.53,43.48],[22.75,43.39],[23.0,43.2],[22.82,42.98],[22.5,42.85],[22.44,42.55],[22.36,42.31],[21.95,42.33],[21.57,42.25],[21.25,42.1],[21.1,42.2],[20.8,42.05],[20.6,41.86],[20.52,42.2],[20.22,42.33],[20.07,42.56],[20.35,42.89],[20.0,43.1],[19.73,43.17],[19.5,43.32],[19.22,43.52],[19.48,43.7],[19.5,43.97],[19.32,44.2],[19.12,44.33],[19.15,44.5],[19.34,44.88],[19.02,44.86],[19.15,45.12],[19.42,45.23],[19.0,45.48],[18.92,45.75]];
const KO=[[20.07,42.56],[20.35,42.89],[20.6,43.2],[20.85,43.22],[21.15,43.08],[21.55,42.72],[21.75,42.65],[21.57,42.25]];
// približne koordinate opština (lon, lat)
const LL={bg:[20.46,44.81],ns:[19.84,45.25],"Vršac":[21.3,45.12],"Zrenjanin":[20.39,45.38],"Kikinda":[20.47,45.83],"Sremska Mitrovica":[19.61,44.97],"Subotica":[19.67,46.1],"Pančevo":[20.64,44.87],"Sombor":[19.11,45.77],"Ruma":[19.82,45.01],"Inđija":[20.08,45.05],"Stara Pazova":[20.16,44.99],"Bačka Palanka":[19.39,45.25],"Vrbas":[19.64,45.57],"Bečej":[20.04,45.62],"Senta":[20.08,45.93],"Kovin":[20.98,44.75],"Bela Crkva":[21.42,44.9],"Šid":[19.23,45.12],"Apatin":[18.98,45.67],"Kula":[19.53,45.61],"Temerin":[19.89,45.41],"Žabalj":[20.06,45.37],"Titel":[20.29,45.21],"Novi Bečej":[20.13,45.6],"Kanjiža":[20.05,46.07],"Alibunar":[20.97,45.08],"Opovo":[20.43,45.05],"Kovačica":[20.62,45.11],"Sečanj":[20.77,45.37],"Bačka Topola":[19.63,45.81],"Odžaci":[19.26,45.51],"Beočin":[19.72,45.21],"Irig":[19.86,45.1],"Pećinci":[19.97,44.91],
"Rekovac":[21.09,43.86],"Paraćin":[21.41,43.86],"Ćuprija":[21.37,43.93],"Svilajnac":[21.19,44.23],"Jagodina":[21.26,43.98],"Despotovac":[21.44,44.09],"Ivanjica":[20.23,43.58],"Gornji Milanovac":[20.46,44.03],"Čačak":[20.35,43.89],"Lučani":[20.14,43.86],"Šabac":[19.69,44.75],"Vladimirci":[19.78,44.61],"Bogatić":[19.48,44.84],"Koceljeva":[19.82,44.47],"Loznica":[19.22,44.53],"Mali Zvornik":[19.11,44.37],"Krupanj":[19.36,44.37],"Ljubovija":[19.37,44.19],"Valjevo":[19.89,44.27],"Užice":[19.84,43.86],"Nova Varoš":[19.81,43.46],"Bajina Bašta":[19.57,43.97],"Kosjerić":[19.91,43.99],"Požega":[20.04,43.85],"Arilje":[20.1,43.75],"Čajetina":[19.72,43.75],"Priboj":[19.53,43.58],"Prijepolje":[19.65,43.39],"Sjenica":[20.01,43.27],"Kraljevo":[20.69,43.72],"Vrnjačka Banja":[20.9,43.62],"Trstenik":[21.0,43.62],"Kruševac":[21.33,43.58],"Novi Pazar":[20.51,43.14],"Raška":[20.61,43.29],"Tutin":[20.34,42.99],"Aleksandrovac":[21.05,43.46],"Brus":[21.03,43.38],"Kragujevac":[20.91,44.01],"Smederevo":[20.93,44.66],"Smederevska Palanka":[20.95,44.36],"Požarevac":[21.19,44.62],"Petrovac":[21.42,44.38],"Golubac":[21.63,44.65],"Veliko Gradište":[21.52,44.76],"Kučevo":[21.67,44.48],"Žagubica":[21.79,44.2],"Topola":[20.68,44.25],"Aranđelovac":[20.56,44.31],"Batočina":[21.08,44.15],"Lapovo":[21.1,44.18],"Knić":[20.72,43.92],"Rača":[20.98,44.23],"Velika Plana":[21.08,44.33],"Lajkovac":[20.17,44.37],"Ub":[20.07,44.46],"Mionica":[20.08,44.25],"Ljig":[20.24,44.23],
"Niš":[21.9,43.32],"Zaječar":[22.29,43.9],"Kuršumlija":[21.27,43.14],"Prokuplje":[21.59,43.23],"Bujanovac":[21.77,42.46],"Vladičin Han":[22.07,42.71],"Vranje":[21.9,42.55],"Leskovac":[21.95,43.0],"Pirot":[22.59,43.15],"Knjaževac":[22.26,43.57],"Bor":[22.1,44.07],"Negotin":[22.53,44.23],"Kladovo":[22.61,44.61],"Majdanpek":[21.94,44.42],"Aleksinac":[21.7,43.54],"Sokobanja":[21.87,43.64],"Svrljig":[22.12,43.42],"Dimitrovgrad":[22.78,43.02],"Babušnica":[22.41,43.07],"Bela Palanka":[22.31,43.22],"Vlasotince":[22.13,42.97],"Lebane":[21.74,42.92],"Medveđa":[21.58,42.84],"Bojnik":[21.72,43.01],"Blace":[21.28,43.29],"Žitorađa":[21.71,43.18],"Doljevac":[21.83,43.2],"Merošina":[21.72,43.28],"Gadžin Han":[22.03,43.23],"Surdulica":[22.17,42.69],"Preševo":[21.65,42.31],"Trgovište":[22.08,42.35],"Bosilegrad":[22.47,42.5],"Crna Trava":[22.3,42.81],"Ražanj":[21.55,43.67],"Ćićevac":[21.44,43.72],"Varvarin":[21.36,43.72],"Boljevac":[21.95,43.83]};
const LLn={};for(const k in LL)LLn[norm(k)]=LL[k];
const NM={bg:"Beograd",ns:"Novi Sad"};
const PJ=(lon,lat)=>[(lon-18.7)*72,(46.3-lat)*100];
const path=a=>"M"+a.map(p=>PJ(p[0],p[1]).map(n=>n.toFixed(1)).join(",")).join("L");
{const d=path(B)+"Z";for(const id of ["#land","#rimline"])$(id).setAttribute("d",d);$("#kos").setAttribute("d",path(KO))}
// glavne reke (lon, lat), približno
const RIV=[
  [[18.86,45.92],[18.95,45.72],[19.0,45.55],[19.15,45.33],[19.39,45.25],[19.62,45.22],[19.85,45.25],[20.05,45.2],[20.27,45.12],[20.4,44.92],[20.45,44.83],[20.62,44.78],[20.93,44.67],[21.2,44.75],[21.52,44.77],[21.66,44.66],[22.0,44.6],[22.15,44.48],[22.45,44.65],[22.61,44.62],[22.68,44.21]],
  [[19.08,44.88],[19.4,44.93],[19.61,44.97],[19.7,44.77],[19.95,44.72],[20.2,44.66],[20.32,44.74],[20.44,44.82]],
  [[20.08,46.12],[20.08,45.93],[20.12,45.62],[20.18,45.4],[20.3,45.2],[20.27,45.12]],
  [[20.98,44.7],[21.1,44.45],[21.25,44.2],[21.37,43.93],[21.41,43.68]],
  [[21.41,43.68],[21.65,43.5],[21.85,43.35],[21.95,43.1],[21.95,42.85],[21.9,42.55]],
  [[21.41,43.68],[21.0,43.62],[20.69,43.72],[20.35,43.89],[20.0,43.85]],
  [[21.85,43.35],[22.2,43.25],[22.59,43.15]]];
$("#rivers").innerHTML=RIV.map((r,i)=>`<path class="river" d="${path(r)}" stroke-width="${i<3?1.2:.8}"/>`).join("");
// Beograd po opštinama: boja = vrsta koja preovlađuje, jače = više isključenja; klik otvara spisak te opštine
let mview=null;
const mv=()=>mview||(city==="bg"?"bg":"rs");
// opštine u centru su premale za natpis: ime stoji pored mape, tanka linija vodi do opštine
const BGC={"Novi Beograd":[[60,139]],"Stari Grad":[[272,119]],"Vračar":[[272,136]],"Zvezdara":[[272,153]],"Savski Venac":[[200,180],[272,170]],"Rakovica":[[272,187]]};
function drawBG(){
  const g=$("#bgo");if(!g||!window.BGO)return;
  const m={};D.filter(x=>x.c==="bg"&&on(x,day)&&(!kind||x.k===kind)&&BGO[x.o]).forEach(x=>{const p=(m[x.o]=m[x.o]||{n:0,r:0,k:{},live:0});if(counted(x,day))p.n++;else p.r++;p.k[x.k]=(p.k[x.k]||0)+1;if(day===TODAY&&!x.may&&!x.old&&status(x).c==="live")p.live++});
  const isk=n=>n%10===1&&n%100!==11?"isključenje":"isključenja";
  const info=o=>{const p=m[o];const n=p?p.n||p.r:0;const ks=p?Object.keys(p.k).sort((a,b)=>(a==="r")-(b==="r")||p.k[b]-p.k[a]):[];
    return{p,n,col:ks.length?KC[ks[0]]:null,cnt:p?[p.n?`${p.n} ${isk(p.n)}`:"",p.r?`radovi na putu: ${p.r}`:""].filter(Boolean).join(", "):""}};
  const SG=BGO["Stari Grad"].c;const E=Object.entries(BGO).sort((a,b)=>b[1].a-a[1].a);
  const fill=(o,z,cls,extra)=>{const{n,col,cnt}=info(o);const d=Math.hypot(z.c[0]-SG[0],z.c[1]-SG[1]);
    return `<g class="op${n?" hit":""}${fo===o?" sel":""}${cls||""}" ${extra||`tabindex="0" role="button"`} data-o="${esc(o)}" aria-label="${esc(o)}: ${esc(cnt||"nema najava")}" style="--d:${Math.round(Math.min(d*2.6,520))}ms${col?";--c:"+col:""}"><title>${esc(o)}${cnt?": "+esc(cnt):""}</title><path d="${z.d}" fill="${col||"#1a1c21"}" fill-opacity="${n?Math.min(.4+.08*n,.72):1}"/></g>`};
  const rivers=s=>Object.entries(window.BGR||{}).map(([k,d])=>`<path class="rv ${k}" d="${d}" pathLength="1"${s?` stroke-width="${(k==="dunav"?3.2:2.4)/s}"`:""}/>`).join("");
  const clip=`<clipPath id="bgclip">${E.map(([,z])=>`<path d="${z.d}"/>`).join("")}</clipPath>`;
  let h=clip+`<g class="fills">${E.map(([o,z])=>fill(o,z)).join("")}</g><g class="rivers" clip-path="url(#bgclip)">${rivers()}</g>`;
  // natpisi i brojevi iznad svega, da ih susedna opština ne preseče
  let L="";
  for(const[o,z]of E){const{p,n,col}=info(o);const[cx,cy]=z.c;
    if(p&&p.live&&!RM)L+=`<circle class="pulse" cx="${cx}" cy="${cy}" r="6" stroke="${col}"><animate attributeName="r" values="6;20" dur="2.4s" repeatCount="indefinite"/><animate attributeName="opacity" values=".8;0" dur="2.4s" repeatCount="indefinite"/></circle>`;
    const[ox,oy]={"Čukarica":[-9,7],"Voždovac":[2,6],"Grocka":[10,-2],"Zemun":[-6,2]}[o]||[0,0];
    if(z.a>=2500)L+=`<text class="on${n?" hit":""}" x="${cx+ox}" y="${cy+oy-(n?3:0)}">${esc(o)}</text>${n?`<text class="on s" x="${cx+ox}" y="${cy+oy+10}">${n}</text>`:""}`;
    else if(n)L+=`<circle class="bub" cx="${cx}" cy="${cy}" r="6.5" fill="${col}"/><text class="bubn" x="${cx}" y="${cy}">${n}</text>`}
  let C="";
  for(const[o,pts]of Object.entries(BGC)){const{n,col,cnt}=info(o),[cx,cy]=BGO[o].c,[tx,ty]=pts[pts.length-1],left=tx<cx;
    C+=`<polyline class="cl" points="${[[cx,cy],...pts].map(q=>q.join(",")).join(" ")}"/>${n?"":`<circle class="cd" cx="${cx}" cy="${cy}" r="1.6"/>`}<text class="cn${n?" hit":""}" data-o="${esc(o)}" x="${tx+(left?-4:4)}" y="${ty+3.5}" text-anchor="${left?"end":"start"}"><title>${esc(o)}${cnt?": "+esc(cnt):""}</title>${esc(o)}${n?` <tspan style="fill:${col}">${n}</tspan>`:""}</text>`}
  h+=`<g class="calls">${C}</g><g class="lbls">${L}</g>`;
  g.innerHTML=h;
  const w=document.querySelector(".mapwrap");if(w){w.classList.toggle("v-bg",mv()==="bg");w.classList.toggle("v-rs",mv()!=="bg")}
  setSeg("#mview",mv(),"v");
}
// ulazak mape: opštine se slažu od centra ka obodu, reke se iscrtaju, sat se okrene do sadašnjeg trenutka
let mapIn=false;
function mapEnter(){
  if(RM)return;const w=document.querySelector(".mapwrap");if(!w)return;
  w.classList.remove("enter");void w.offsetWidth;w.classList.add("enter");clearTimeout(mapEnter.t);mapEnter.t=setTimeout(()=>w.classList.remove("enter"),2600);
}
function drawMap(){
  drawBG();if(D.length&&!mapIn){mapIn=true;mapEnter()}
  const m={};
  D.filter(x=>on(x,day)&&(!kind||x.k===kind)).forEach(x=>{const key=x.c==="rs"?x.o:x.c;const c=x.c==="rs"?LLn[norm(x.o)]:LL[key];if(!c)return;const p=(m[key]=m[key]||{key,c,n:0,r:0,k:{},city:x.c,live:0});
    if(counted(x,day))p.n++;else p.r++;p.k[x.k]=(p.k[x.k]||0)+1;if(day===TODAY&&status(x).c==="live")p.live++});
  const pts=Object.values(m).sort((a,b)=>(a.n+a.r)-(b.n+b.r));
  // natpisi: gradovi i najveća mesta, bez preklapanja
  const top=new Set(),placed=[];
  pts.slice().sort((a,b)=>(a.city==="rs")-(b.city==="rs")||b.n-a.n).forEach(p=>{const[x,y]=PJ(p.c[0],p.c[1]);if(p.city==="rs"&&(p.n<2||top.size>=4))return;if(placed.some(([a,b])=>Math.abs(a-x)<64&&Math.abs(b-y)<26))return;placed.push([x,y]);top.add(p.key)});
  const isk=n=>n%10===1&&n%100!==11?"isključenje":"isključenja";
  $("#spots").innerHTML=pts.map((p,i)=>{
    const[x,y]=PJ(p.c[0],p.c[1]);const ks=Object.keys(p.k).sort((a,b)=>(a==="r")-(b==="r")||p.k[b]-p.k[a]);const col=KC[ks[0]];const r=4+2.2*Math.sqrt(p.n+p.r);
    const name=NM[p.key]||p.key;const big=top.has(p.key);const cnt=p.n?`${p.n} ${isk(p.n)}`:"radovi na putu";
    // prsten koji se širi = isključenje u toku sada (jedina animacija na mapi)
    return `<g class="spot${p.city===city?"":" dim"}" style="--d:${Math.min(i*30,700)}ms" tabindex="0" role="button" data-c="${p.city}" data-o="${esc(p.city==="rs"?p.key:"")}" aria-label="${esc(name)}: ${esc(cnt)}${p.live?`, ${p.live} u toku sada`:""}">
      ${p.live&&!RM?`<circle class="pulse" cx="${x}" cy="${y}" r="${r.toFixed(1)}" stroke="${col}"><animate attributeName="r" values="${r.toFixed(1)};${(r*2.8).toFixed(1)}" dur="2.4s" repeatCount="indefinite"/><animate attributeName="opacity" values=".8;0" dur="2.4s" repeatCount="indefinite"/></circle>`:""}
      <circle class="core" cx="${x}" cy="${y}" r="${r.toFixed(1)}" fill="${col}"/>
      ${big?`<text class="lbl" x="${(x+r+5).toFixed(1)}" y="${(y-1).toFixed(1)}">${esc(name)}</text><text class="lbl s" x="${(x+r+5).toFixed(1)}" y="${(y+10).toFixed(1)}">${esc(cnt)}</text>`:""}
    </g>`}).join("");
}
// --- primer obaveštenja: zaključan ekran na kom stižu prava obaveštenja iz današnjih podataka
// tri trenutka u danu: ujutru kvar na vodi i na grejanju, uveče najava za sutra
let simOn=false,simT=0,simScenes=null;
function simData(){
  const ok=x=>x.u.length<140&&!/^(deo|delovi|kompletno|potrošači|naselje|selo|celo)/i.test(x.u);
  const KG=BEZ;
  const cut=x=>`${x.o}: ${x.u.length>84?x.u.slice(0,84).replace(/[\s,;:]+\S*$/,"")+"…":x.u}`;
  const ok2=x=>!/^(deo|delovi|kompletno|potrošači|naselje|selo|celo)/i.test(x.u);
  const bgFirst=(a,b)=>(b.c==="bg")-(a.c==="bg");
  const plan=D.filter(x=>x.date>TODAY&&x.k!=="r"&&ok(x)).sort((a,b)=>(b.k==="e")-(a.k==="e")||bgFirst(a,b));
  const kv=D.filter(x=>x.date===TODAY&&x.s==="k"&&(x.k==="w"||x.k==="h")&&ok2(x)).sort((a,b)=>bgFirst(a,b));
  const dn=d=>{const t=new Date(d+"T12:00:00");return t.toLocaleDateString("sr-Latn-RS",{weekday:"long",day:"numeric",month:"long"})};
  const prev=d=>{const t=new Date(d+"T12:00:00");t.setDate(t.getDate()-1);return t.toISOString().slice(0,10)};
  const S=[],used=new Set();
  const addP=x=>{used.add(x);S.push({row:0,time:"19:00",date:dn(prev(x.date)),t:`Sutra bez ${KG[x.k]} · ${x.t}`,b:cut(x)})};
  const a=plan[0];if(a)addP(a);
  // jutro: kvarovi na vodi i grejanju, po jedan od svake vrste
  const T=["07:42","09:15"];let ti=0;
  for(const k of ["w","h"]){const x=kv.find(y=>y.k===k);if(x)S.push({row:1,time:T[ti++],date:dn(TODAY),t:`Danas bez ${KG[x.k]} · ${x.t}`,b:cut(x)})}
  // ako danas nema kvarova, još jedna najava druge vrste
  for(const x of plan){if(S.length>=3)break;if(!used.has(x)&&!S.some(m=>m.t.includes(KG[x.k])))addP(x)}
  // redom kako bi stizala tokom dana: jutarnji kvarovi, pa veče pre planiranog
  S.sort((p,q)=>p.time.localeCompare(q.time));
  return S;
}
const ntfCard=m=>`<div class="ntf"><img src="${ROOT}icons/icon-192.png" alt="" width="34" height="34"><div><div class="nh"><span>Bez struje i vode</span><span>sada</span></div><b>${esc(m.t)}</b><p>${esc(m.b)}</p></div></div>`;
function simShow(i){
  const S=simScenes,m=S[i],stack=$("#chat");if(!m||!stack)return;
  const lt=$("#lkt"),ld=$("#lkd");
  if(lt.textContent!==m.time){lt.classList.remove("flip");void lt.offsetWidth;lt.textContent=m.time;lt.classList.add("flip")}
  ld.textContent=cap(m.date);
  $("#when").classList.add("live");document.querySelectorAll(".when > div").forEach((r,k)=>r.classList.toggle("on",k===m.row));
  // stariji kartoni dobijaju vreme kad su stigli
  stack.querySelectorAll(".ntf").forEach(c=>{const t=c.querySelector(".nh span:last-child");if(t&&c.dataset.at)t.textContent=c.dataset.at});
  const first=[...stack.children].map(c=>c.getBoundingClientRect().top);
  stack.insertAdjacentHTML("afterbegin",ntfCard(m));const c=stack.firstElementChild;c.dataset.at=m.time;
  [...stack.children].slice(1).forEach((el,k)=>{const dy=first[k]-el.getBoundingClientRect().top;el.animate([{transform:`translateY(${dy}px)`},{transform:"none"}],{duration:420,easing:"cubic-bezier(.2,.8,.2,1)"})});
  c.classList.add("arr");
}
function simLoop(){
  clearTimeout(simT);if(!simOn||!simScenes||!simScenes.length)return;
  const stack=$("#chat");let i=0;stack.innerHTML="";
  const step=()=>{if(!simOn)return;
    if(i<simScenes.length){simShow(i++);simT=setTimeout(step,i<simScenes.length?2600:4200)}
    else{stack.classList.add("out");simT=setTimeout(()=>{stack.innerHTML="";stack.classList.remove("out");i=0;step()},450)}};
  step();
}
function sim(){
  if(!D.length)return;
  if(!simScenes){simScenes=simData();$("#lock").hidden=!simScenes.length;$("#chat").style.setProperty("--n",Math.min(simScenes.length,3))}
  if(!simScenes.length)return;
  if(RM){const S=simScenes,l=S[S.length-1];$("#lkt").textContent=l.time;$("#lkd").textContent=cap(l.date);$("#chat").innerHTML=S.slice().reverse().map(m=>{const h=ntfCard(m);return h.replace(">sada<",`>${m.time}<`)}).join("");return}
  if(!simOn){simOn=true;simLoop()}
}
const simObs=new IntersectionObserver(es=>{const v=es.some(e=>e.isIntersecting);if(v)sim();else if(simOn){simOn=false;clearTimeout(simT)}},{threshold:.25});
simObs.observe($("#chat"));
document.addEventListener("visibilitychange",()=>{if(document.hidden&&simOn){simOn=false;clearTimeout(simT)}});

function days(){
  $("#day").innerHTML=DAYS.map((d,i)=>`<button data-d="${d}" aria-pressed="${d===day}">${esc(dayName(d,i))}</button>`).join("");
}
function kinds(){
  const b=D.filter(x=>x.c===city&&on(x,day));
  $("#kinds").innerHTML=ALLK.filter(k=>k!=="g"||kind==="g"||D.some(x=>x.k==="g"&&x.c===city)).map(k=>`<button class="kb ${k}${b.some(x=>x.k===k)?"":" zero"}" data-k="${k}" aria-pressed="${kind===k}">${KN[k]} <b>${b.filter(x=>x.k===k).length}</b></button>`).join("");
}
function hl(s){if(!q)return esc(s);const i=norm(s).indexOf(norm(q));if(i<0)return esc(s);return esc(s.slice(0,i))+'<span class="hl">'+esc(s.slice(i,i+q.length))+"</span>"+esc(s.slice(i+q.length))}
const order={live:0,soon:1,tom:2,done:3};
function streets(x){
  const note=x.n?`<p class="nn">${hl(x.n)}</p>`:"";
  return streetsU(x)+note;
}
// dugačak EDS spisak → kratak pregled + ulice i brojevi na klik
function streetsAddr(x,g){
  const all=[];g.forEach(z=>z.streets.forEach(s=>{if(!all.includes(s.name))all.push(s.name)}));
  if(all.length<2&&!g.some(z=>z.naselje))return null;
  const my=watch.some(w=>Addr.look(x,w).street)?all.filter(n=>watch.some(w=>Addr.look(x,w).street&&sameStreet(n,Addr.splitWatch(w).street))):[];
  const order=[...my,...all.filter(n=>!my.includes(n))];
  const show=order.slice(0,3);const rest=all.length-show.length;
  const nas=g.map(z=>z.naselje).filter(Boolean);
  // praćene adrese sa brojem: da li je tvoj broj na spisku
  const badges=watch.map(w=>{const{num}=Addr.splitWatch(w);if(!num)return"";const st=Addr.look(x,w).num;
    return st===true?`<span class="nb yes">✓ ${esc(w)} je na spisku</span>`:st===false?`<span class="nb no">${esc(w)}: broj nije na spisku</span>`:""}).join("");
  const inQ=q&&!norm(show.join(" ")+" "+nas.join(" ")).includes(norm(q))&&norm(x.u+" "+all.join(" ")).includes(norm(q));
  const body=g.map(z=>`${z.naselje?`<h4>${hl(z.naselje)}</h4>`:(g.length>1?`<h4>${esc(x.o)}</h4>`:"")}<dl>${z.streets.map(s=>`<dt>${hl(s.name)}</dt><dd>${s.parts.map(p=>(p.label?`<i>${esc(p.label.replace(/\bprol\b/i,"prolaz").replace(/\bpr\b/i,"prilaz"))}:</i> `:"")+(p.nums?Addr.pretty(p.nums).split(", ").map(t=>`<span class="nw">${hl(t)}</span>`).join(", "):"cela ulica")).join("<br>")}</dd>`).join("")}</dl>`).join("");
  return `<p class="u">${show.map(n=>my.includes(n)?`<mark class="me">${hl(n)}</mark>`:hl(n)).join(", ")}${rest>0?` <span class="mut2">i još ${rest} ${rest%10>=2&&rest%10<=4&&(rest%100<12||rest%100>14)?"ulice":rest%10===1&&rest%100!==11?"ulica":"ulica"}</span>`:""}</p>`+
    (nas.length?`<p class="nas">${nas.length===1?"Naselje":"Naselja"}: ${nas.map(hl).join(", ")}</p>`:"")+badges+
    `<details class="more adr"${inQ?" open":""}><summary><span class="mutl">Sve ulice i kućni brojevi</span></summary><div class="adrb">${body}</div></details>`;
}
function streetsU(x){
  const u=x.u;
  const g=x.k==="e"&&AD(x);if(g){const h=streetsAddr(x,g);if(h)return h}
  if(u.length<=240||(q&&norm(u).indexOf(norm(q))>200))return `<p class="u">${hl(u)}</p>`;
  return `<details class="more"><summary><span class="u">${hl(u.slice(0,200).replace(/[,\s]+\S*$/,""))}…</span> <span class="mutl">prikaži sve</span></summary><p class="u">${hl(u)}</p></details>`;
}
// red "Danas nema … Sledeće: …" za vrstu koja tog dana nema ništa
function nextOf(k){
  const c=D.filter(x=>x.c===city&&(!fo||x.o===fo)&&x.k===k&&x.date>day&&!on(x,day)).sort((a,b)=>a.date.localeCompare(b.date)||String(a.t).localeCompare(String(b.t)));
  return c[0]?{date:c[0].date,o:fo?"":c[0].o,t:/^\d/.test(c[0].t)?c[0].t:""}:null}
function noneLines(v){
  if(q)return "";
  const ks=(kind?[kind]:["e","w","h","r"]).filter(k=>SR.covers(k,city,fo)&&!v.some(x=>x.k===k)),gap=fo&&!v.some(x=>x.k==="w"||x.k==="h")?SR.gapLine(city,fo,kind==="e"||kind==="r"||kind==="g"?"-":kind):"";
  return ks.map(k=>{const nx=nextOf(k);const L=SR.emptyLine({kind:k,day,today:TODAY,city,o:fo,next:nx});
    const jump=nx?(DAYS.includes(nx.date)?`<button type="button" class="jump" data-d="${nx.date}">${esc(L.next)}</button>`:`<span class="nx">${esc(L.next)}</span>`):"";
    return `<p class="nl"><span class="dot ${k}" aria-hidden="true"></span><span>${esc(L.text)}</span>${jump}</p>`}).join("")+(gap?`<p class="nl gap"><span class="dot no" aria-hidden="true"></span><span>${esc(gap)}</span></p>`:"");
}
function list(){
  const v=D.filter(x=>x.c===city&&(!fo||x.o===fo)&&on(x,day)&&(!kind||x.k===kind)&&inSearch(x));
  const i=DAYS.indexOf(day);
  $("#ttl").innerHTML=esc(cap(i<2?dayName(day,i):longDate(day))+(fo?" · "+fo:" u "+CN[city])+(kind?" · "+KN[kind]:""))+(fo?` <button type="button" class="fox" id="fox">ceo ${city==="rs"?"spisak":"grad"} ✕</button>`:"");
  $("#oall").hidden=true;
  if(!D.length){if(!$("#list").dataset.pre)$("#list").innerHTML='<p class="empty">Učitavam isključenja…</p>';return}
  if(!v.length){$("#list").innerHTML=q?`<p class="empty">Ništa ne odgovara pretrazi „${esc(q)}“. Proveri pravopis ili pogledaj drugi dan.</p>`:`<div class="none only">${noneLines(v)}</div>`;return}
  const top=v.filter(mine),rest=v.filter(x=>!mine(x));
  const groups={};rest.forEach(x=>{const o=SR.placeLabel(x);(groups[o]=groups[o]||[]).push(x)});
  // red kao na tabli sa polascima: vreme, ulica, pa vrsta i izvor. Opština je u naslovu grupe i ne ponavlja se.
  const row=(x,place)=>{const st=status(x),lk=onlyLokal(x),o=[place?SR.placeLabel(x):"",x.c==="rs"&&x.ogr&&x.ogr!==x.o?x.ogr:""].filter(Boolean).map(hl).join(" · ");
    return `<div class="row${mine(x)?" mine":""}${lk?" lokal":""}${st.c==="done"?" done":""}"><div class="tm">${esc(SR.timeText(x,TODAY))}${x.as?`<span class="st tom">stanje od ${esc(x.as)}</span>`:x.to?"":`<span class="st ${st.c}">${esc(st.l)}</span>`}</div><span class="dot ${x.k}" aria-hidden="true"></span><div class="what">${streets(x)}<p class="s">${o?o+" · ":""}${KN[x.k]}${x.s==="k"?", kvar":""}${lk?", samo lokal":""} · <a class="src" href="${esc(x.src)}" target="_blank" rel="noopener">izvor</a></p></div><div class="acts">${x.k==="r"&&window.StreetMap&&(x.m||StreetMap.key(x))?`<button class="cp mp" data-id="${x.id}" aria-expanded="${OPENMAP.has(x.id)}">${OPENMAP.has(x.id)?"Sakrij mapu":"Mapa"}</button>`:""}<details class="mm"><summary class="cp dots" aria-label="Još: štampa i kopiranje">⋯</summary><div class="menu"><button class="cp pr" data-id="${x.id}">Odštampaj za oglasnu tablu</button><button class="cp" data-id="${x.id}">Kopiraj za zgradu</button></div></details></div>${x.k==="r"?`<div class="mapp" id="mp${x.id}"${OPENMAP.has(x.id)?"":" hidden"}></div>`:""}</div>`};
  // radovi traju mesecima, a kvarovi satima: u opštini sa više radova stoje u jednom redu koji se otvara
  const rows=(a,o)=>{const s=sortT(a),R=s.filter(x=>x.k==="r");if(kind||q||R.length<2)return s.map(x=>row(x)).join("");
    const nm=[...new Set(R.map(SR.brief))],n=R.length,w=n%10===1&&n%100!==11?"rad":n%10>=2&&n%10<=4&&(n%100<12||n%100>14)?"rada":"radova";
    return s.filter(x=>x.k!=="r").map(x=>row(x)).join("")+`<details class="rw" data-o="${esc(o)}"${OPENRW.has(o)?" open":""}><summary class="row"><span class="tm">${n} ${w}</span><span class="dot r" aria-hidden="true"></span><span class="what"><span class="u">${esc(nm.slice(0,4).join(", "))}${nm.length>4?` <span class="mut2">i još ${nm.length-4}</span>`:""}</span><span class="s">Radovi na putu</span></span><span class="mutl"></span></summary>${R.map(x=>row(x)).join("")}</details>`};
  // "samo lokal" ide na kraj grupe
  const sortT=a=>a.slice().sort((p,r)=>(p.k==="r")-(r.k==="r")||onlyLokal(p)-onlyLokal(r)||order[status(p).c]-order[status(r).c]||p.t.localeCompare(r.t));
  const nl=noneLines(v),keys=Object.keys(groups).sort(SR.byPlace),few=!!q||!!fo||rest.length<=6||keys.length<=2;
  const oa=$("#oall");oa.hidden=few;oa.textContent=ALLOPEN?"Zatvori sve":"Otvori sve";
  $("#list").innerHTML=(top.length?`<div class="grp mineg"><h3>Tvoje ulice</h3><div class="rows">${sortT(top).map(x=>row(x,1)).join("")}</div></div>`:"")+
    // opštine su sklopljene u po jedan red; kratak spisak, pretraga i izabrana opština odmah su otvoreni
    keys.map(o=>`<details class="grp" data-o="${esc(o)}"${ALLOPEN||few||OPENGR.has(o)?" open":""}>${SR.groupHead(o,sortT(groups[o]),esc)}<div class="rows">${rows(groups[o],o)}</div></details>`).join("")+
    (nl?`<div class="none">${nl}</div>`:"");
  OPENMAP.forEach(id=>{const el=document.getElementById("mp"+id);if(el)showMap(D[id],el)});
}
// --- mapa zatvorene ulice: prvo spremljena mapa, pa keš u telefonu, pa uživo iz OpenStreetMap-a
const OPENMAP=new Set(),OPENRW=new Set(),OPENGR=new Set(),GEO={};let ALLOPEN=false;
$("#list").addEventListener("toggle",e=>{const d=e.target;if(d.classList.contains("rw"))OPENRW[d.open?"add":"delete"](d.dataset.o);else if(d.classList.contains("grp")&&!ALLOPEN)OPENGR[d.open?"add":"delete"](d.dataset.o)},true);
$("#oall").addEventListener("click",()=>{ALLOPEN=!ALLOPEN;OPENGR.clear();list();track("otvori-sve")});
async function streetGeo(x){
  if(x.m){ // tačna lokacija: mapa spremljena uz sajt, pa keš u telefonu, pa okolne ulice iz OpenStreetMap-a
    const k="r"+x.m.id,sig=JSON.stringify([x.m.p,x.m.z||0,x.m.a||0,x.m.b||0]);if(GEO[k])return GEO[k];
    try{const r=await fetch(ROOT+"data/radovi/"+x.m.id+".json");if(r.ok){const j=await r.json();if(j.sig===sig)return GEO[k]=j.g}}catch(e){}
    try{const c=JSON.parse(localStorage.getItem("bsv-geo-"+k)||"null");if(c&&c.sig===sig&&Date.now()-c.at<30*864e5)return GEO[k]=c.g}catch(e){}
    const g=await StreetMap.zone(x.m);
    try{localStorage.setItem("bsv-geo-"+k,JSON.stringify({at:Date.now(),sig,g}))}catch(e){}
    return GEO[k]=g;
  }
  const k=StreetMap.key(x);if(GEO[k])return GEO[k];
  try{const r=await fetch(ROOT+"data/streets/"+k+".json");if(r.ok)return GEO[k]=await r.json()}catch(e){}
  try{const c=JSON.parse(localStorage.getItem("bsv-geo-"+k)||"null");if(c&&Date.now()-c.at<30*864e5)return GEO[k]=c.g}catch(e){}
  const g=await StreetMap.build(x);
  try{localStorage.setItem("bsv-geo-"+k,JSON.stringify({at:Date.now(),g}))}catch(e){}
  return GEO[k]=g;
}
async function showMap(x,el){
  if(el.dataset.ok)return;
  el.innerHTML='<p class="smwait">Crtam mapu…</p>';
  try{const g=await streetGeo(x);StreetMap.render(el,g,{cyr:CYR,ends:x.m?[x.m.a,x.m.b]:[],label:x.m?(x.m.n||[])[0]||"":StreetMap.streetNames(x.u).join(" i ")});el.dataset.ok=1}
  catch(err){const p=x.m&&x.m.p;el.innerHTML=`<p class="smwait">Mapa trenutno ne može da se učita.${p?` <a href="https://www.google.com/maps/search/?api=1&query=${p[1]}%2C${p[0]}" target="_blank" rel="noopener">Otvori mesto radova u <span data-lat>Google</span> mapama</a>`:` Mesto radova je opisano na <a href="${esc(x.src)}" target="_blank" rel="noopener">izvoru</a>.`}</p>`}
}
// --- obaveštenje za oglasnu tablu zgrade (A4, štampa ili „Sačuvaj kao PDF“)
const TIPS={
  e:["Napunite telefon i prenosne baterije.","Isključite iz struje računar, TV i druge osetljive uređaje pre početka.","Ne otvarajte frižider i zamrzivač bez potrebe.","Lift ne radi dok nema struje."],
  w:["Natočite vodu za piće i kuvanje pre početka.","Napunite kantu ili kadu za ispiranje WC-a.","Kad voda dođe, pustite je da teče dok ne postane bistra."],
  h:["Provetravajte kratko i držite prozore zatvorene.","Posle ponovnog puštanja radijatori se greju postepeno."],
  g:["Zatvorite ventil ispred šporeta, kotla i drugih gasnih uređaja.","Kad gas dođe, uređaje palite jedan po jedan.","Ako osetite miris gasa, otvorite prozore, ne palite svetlo i pozovite dežurnu službu distributera."],
  r:["Računajte na izmene linija gradskog prevoza i zastoje.","Parkiranje u zoni radova može biti zabranjeno."]};
const SRC={e:"Elektrodistribucija Srbije",w:"vodovod",h:"toplana",g:"Srbijagas",r:"gradska služba za saobraćaj"};
function printNotice(x){
  const BIG={e:"Bez struje",w:"Bez vode",h:"Bez grejanja",g:"Bez gasa",r:"Radovi na putu"}[x.k];
  const day=d=>cap(new Date(d+"T12:00:00").toLocaleDateString("sr-Latn-RS",{weekday:"long",day:"numeric",month:"long"}));
  const tm=String(x.t||"").match(/(\d{1,2}[:.]\d{2})\s*[–-]\s*(\d{1,2}[:.]\d{2})/);
  const when=x.to?`${day(x.date)} – ${day(x.to)}`:day(x.date);
  const time=x.to?"":tm?`od ${tm[1]} do ${tm[2]}`:esc(x.t||"");
  const g=x.k==="e"&&AD(x);
  let where;
  if(g){
    // jedna strana A4: ulice koje pratiš prve, pa ostale dok ima mesta
    const all=[];g.forEach(z=>z.streets.forEach(s=>all.push(s)));
    const mineS=s=>watch.some(w=>sameStreet(s.name,Addr.splitWatch(w).street));
    all.sort((p,q)=>mineS(q)-mineS(p));
    let used=0;const shown=[];for(const s of all){const txt=s.name+" "+s.parts.map(p=>p.label+" "+p.nums).join(" ");if(used+txt.length>1150&&shown.length)break;used+=txt.length+40;shown.push(s)}
    const rest=all.length-shown.length;
    where=`<p class="ps-area">${esc(x.o)}${g.some(z=>z.naselje)?" · "+esc(g.map(z=>z.naselje).filter(Boolean).join(", ")):""}</p><div class="ps-streets">${shown.map(s=>`<p><b>${esc(s.name)}</b> ${s.parts.map(p=>(p.label?esc(p.label)+": ":"")+(p.nums?esc(Addr.pretty(p.nums)):"cela ulica")).join("; ")}</p>`).join("")}</div>${rest>0?`<p class="ps-more">i još ${rest} ${rest%10>=2&&rest%10<=4&&(rest%100<12||rest%100>14)?"ulice":"ulica"}: ceo spisak sa kućnim brojevima je na sajtu (QR kod dole)</p>`:""}`}
  else where=`<p class="ps-area">${esc(x.o)}</p><div class="ps-streets"><p>${esc(x.u)}</p>${x.n?`<p>${esc(x.n)}</p>`:""}</div>`;
  const url=location.origin+location.pathname+(location.pathname.length>1?"":"?grad="+x.c);
  let qr="";try{qr=QR.svg(url,{size:110})}catch(e){}
  let el=$("#print");if(!el){el=document.createElement("div");el.id="print";document.body.appendChild(el)}
  el.innerHTML=`<div class="ps"><div class="ps-top"><span>Obaveštenje za stanare</span><span>Odštampano ${esc(new Date().toLocaleDateString("sr-Latn-RS"))}</span></div>
    <h1>${BIG}</h1><p class="ps-when">${esc(when)}${time?`<br>${time}`:""}</p>${where}
    <div class="ps-tips"><b>Pripremite se</b><ul>${(TIPS[x.k]||[]).map(t=>`<li>${esc(t)}</li>`).join("")}</ul></div>
    <div class="ps-foot"><p>Izvor: ${esc(SRC[x.k]||"nadležna služba")}. Termin može da se promeni. Proverite pre početka, i za svoju ulicu, na <b>${esc(location.host||"sajtu Bez struje i vode")}</b>.</p>${qr}</div></div>`;
  track("stampa");
  setTimeout(()=>{try{window.print()}catch(e){toast("Štampanje nije dostupno u ovom pregledu")}},60);
}
// list za ulaz zgrade: QR otvara baš ovu adresu, a praćenje je na jedan dodir
function printQR(w){
  const url=location.origin+"/?u="+encodeURIComponent(w).replace(/%20/g,"+").replace(/%2C/g,",");
  const{street,num,place}=Addr.splitWatch(w);let qr="";try{qr=QR.svg(url,{size:300})}catch(e){toast("Adresa je predugačka za QR kod");return}
  let el=$("#print");if(!el){el=document.createElement("div");el.id="print";document.body.appendChild(el)}
  el.innerHTML=`<div class="ps psq"><div class="ps-top"><span>Obaveštenje za stanare</span><span>${esc(placeName(place||""))}</span></div>
    <h1>Kad nestaje struja, voda ili grejanje</h1><p class="ps-when">${esc(street+(num?" "+num:""))}</p>
    <div class="psq-c">${qr}<div><p>Skenirajte kod kamerom telefona. Otvara se strana sa najavama i kvarovima za ovu adresu.</p><p>Dodirnite „Prati ovu ulicu“ i telefon će vam javiti veče pre isključenja, a kvar čim ga služba objavi.</p><p>Besplatno je i bez registracije.</p></div></div>
    <div class="ps-foot"><p>Podaci su sa sajtova Elektrodistribucije Srbije, vodovoda i toplana. <b>${esc(location.host)}</b> je nezavisan projekat, nije zvanični servis.</p></div></div>`;
  track("qr-zgrada");
  setTimeout(()=>{try{window.print()}catch(e){toast("Štampanje nije dostupno u ovom pregledu")}},60);
}
// --- istorija za praćene ulice (radi kad je sajt na Netlify-ju)
let apiOK=false;const HIST={};
async function histFor(w){
  if(w in HIST)return;
  if(!apiOK){HIST[w]=histLocal(w);return} // pregled bez servera: iz podataka koje sajt već ima
  HIST[w]=null;
  try{const r=await fetch("/api/history?days=90&q="+encodeURIComponent(w));if(r.ok&&/json/.test(r.headers.get("content-type")||""))HIST[w]=await r.json()}catch(e){}
  watchUI();
}
// isto pravilo kao lib/history.mjs (countFor)
const hoursOf=t=>{const m=String(t||"").match(/(\d{1,2})[:.](\d{2})\s*[–-]\s*(\d{1,2})[:.](\d{2})/);if(!m)return null;let a=+m[1]*60+ +m[2],b=+m[3]*60+ +m[4];if(b<=a)b+=1440;return(b-a)/60};
function histLocal(w){
  const seen=new Set(),hits=[];
  for(const x of D){if(x.k==="r"||x.k==="g"||x.may||x.old||x.date>TODAY||!hitWatch(x,w))continue;const k=[x.date,x.k,x.o,x.t].join("|");if(seen.has(k))continue;seen.add(k);hits.push(x)}
  const byKind={e:0,w:0,h:0},hours={e:0,w:0,h:0};for(const x of hits){byKind[x.k]++;const h=hoursOf(x.t);if(h)hours[x.k]+=h}
  const since=D.filter(x=>x.k!=="r"&&!x.may&&!x.old&&!x.to).map(x=>x.date).filter(d=>d<=TODAY).sort()[0]||TODAY;
  const faults=hits.filter(x=>x.s==="k").length,r={total:hits.length,byKind,hours,since,faults,planned:hits.length-faults,local:true};
  r.score=streetScore(r);return r;
}
// ocena ulice kao u školi, isto pravilo kao lib/score.mjs
const GRADES=[[5,"odličan",0],[4,"vrlo dobar",4],[3,"dobar",8],[2,"dovoljan",14],[1,"nedovoljan",Infinity]];
function streetScore(h){const hr=Object.values(h.hours||{}).reduce((a,b)=>a+(b||0),0);const p=Math.round(((h.faults||0)*2+(h.planned||0)+(h.long||0)+hr/6)*10)/10;const[g,word]=GRADES.find(x=>p<=x[2]);return{grade:g,word,points:p}}
const pl=(n,a,b,c)=>{const t=n%10,h=n%100;return n+" "+(t===1&&h!==11?a:t>=2&&t<=4&&(h<12||h>14)?b:c)};
const fmtDur=m=>{if(m<60)return Math.max(5,Math.round(m/5)*5)+" min";const h=Math.floor(m/60),r=Math.round((m%60)/15)*15;return r===60?(h+1)+" h":h+" h"+(r?" "+r+" min":"")};
const fmtH=h=>(Math.round(h*10)/10).toLocaleString("sr-Latn-RS")+" h";
const ddmm=iso=>iso.split("-").reverse().slice(0,2).map(Number).join(". ")+".";
function histText(w,h){
  const per=h.since&&h.since>addDays(-89)?`od ${ddmm(h.since)}`:"u poslednjih 90 dana";
  const parts=[["e","struje"],["w","vode"],["h","grejanja"]].filter(([k])=>h.byKind?.[k]).map(([k,n])=>{const c=h.byKind[k];return`${c===1?"jednom":c+" puta"} bez ${n}${h.hours?.[k]?` (ukupno ${fmtH(h.hours[k]).replace(" h"," sati")})`:""}`});
  const sc=h.score||streetScore(h);
  return parts.length?`Ulica ${w} je ${per} bila ${parts.join(", ")}. Ocena ulice: ${sc.grade} (${sc.word}).`:`Ulica ${w} ${per} nije imala najavljeno isključenje struje, vode ni grejanja.`;
}
// ocena ulice iz istorije: kvar se računa dvostruko, planirano jednom, plus sati bez struje, vode ili grejanja
// strana ulice ako je imamo (/ulica/vracar/krunska/), inače početna sa tom adresom
const slug=s=>norm(s).replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
function streetUrl(w){const{street,place}=Addr.splitWatch(w);return location.origin+(place&&Addr.cityOf(place)!=="rs"&&Ulice.exact(street).some(x=>x.place===place)?`/ulica/${slug(place)}/${slug(street)}/`:"/?u="+encodeURIComponent(w).replace(/%20/g,"+").replace(/%2C/g,","))}
// QR za ulaz zgrade: samo za adresu koju pratiš i kojoj znamo mesto
const qrBtn=(w,i)=>i>=0&&Addr.splitWatch(w).place?`<button type="button" class="cp qrb" data-i="${i}">QR za ulaz</button>`:"";
function histCard(w,i){const h=HIST[w];if(!h)return"";const k=h.byKind||{},H=h.hours||{};
  const sc=h.score||streetScore(h);const tot=(k.e||0)+(k.w||0)+(k.h||0);
  const per=h.since&&h.since>addDays(-89)?`od ${ddmm(h.since)}`:"poslednjih 90 dana";const lng=Math.max(0,...(h.recent||[]).map(x=>x.days||0));
  if(!tot)return `<p class="scq"><b class="gr g5">5</b><span>Ocena ulice: <strong>odličan</strong> · ${esc(per)} nema objavljenih isključenja</span>${qrBtn(w,i)}</p>`;
  const hrs=Math.round(((H.e||0)+(H.w||0)+(H.h||0)));
  const why=[h.faults?pl(h.faults,"kvar","kvara","kvarova"):"",h.planned?pl(h.planned,"planirano isključenje","planirana isključenja","planiranih isključenja"):"",lng>1?(h.faults===1?"trajao je ":"najduži je trajao ")+pl(lng,"dan","dana","dana"):"",hrs?"planirano ukupno oko "+pl(hrs,"sat","sata","sati"):""].filter(Boolean).join(", ");
  const cell=(x,lbl)=>!k[x]?"":`<div class="${x}"><b>${k[x]||0}<em>×</em></b><span>bez ${lbl}</span><small>${H[x]?"ukupno "+fmtH(H[x]):k[x]?"trajanje nepoznato":"nijednom"}</small></div>`;
  return `<div class="hcard"><div class="hh"><b>Ocena ulice</b><span>${esc(per)}</span></div><div class="sc"><b class="gr g${sc.grade}">${sc.grade}</b><div><strong>${esc(sc.word)}</strong><small>${esc(why)}</small></div></div><div class="hn">${cell("e","struje")}${cell("w","vode")}${cell("h","grejanja")}</div>${i<0?"":`<div class="hact"><button type="button" class="cp hshare" data-i="${i}">Podeli</button>${qrBtn(w,i)}</div>`}</div>`}
// kako ulica i brojevi pišu u objavi: "Bul Kralj.Aleksandra 92, 98–122"; kvar: "Paunova 20 – Banjica"
function srcNums(x,w){
  const r=Addr.look(x,w);if(!r.street)return"";
  if(x.s==="k"||!AD(x))for(const seg of String(x.u).split(/;|,\s+(?=\p{Lu}|\d+\.\s*\p{L})/u)){const t=seg.trim();if(sameStreet(t,Addr.splitWatch(w).street)&&/\d|\s[–-]\s/.test(t))return t.length>90?t.slice(0,90)+"…":t}
  if(!r.nums)return AD(x)?r.name+", cela ulica":"";
  const t=r.name+" "+Addr.pretty(r.nums);return t.length>110?t.slice(0,110).replace(/[\s,]+\S*$/,"")+"…":t;
}
// "kad se vraća": kraj iz objave ("08:00–15:00", "do 22:00"), a kad ga nema, koliko takvi kvarovi obično traju
let TYP={};
const typFor=(k,c,o)=>TYP[[k,c,String(o||"").toLowerCase()].join("|")]||TYP[[k,c].join("|")]||null;
function etaText(x){
  const p=String(x.t).split("–");let end=p.length===2?mins(p[1]):/^do/.test(x.t)?mins(x.t):null;
  const n=new Date(),now=n.getHours()*60+n.getMinutes(),night=p.length===2&&end!==null&&end<=mins(p[0]);
  if(night)return`Vraća se sutra oko ${String(p[1]).trim()}`;
  if(end!==null&&end>now)return`Vraća se oko ${String(Math.floor(end/60)).padStart(2,"0")}:${String(end%60).padStart(2,"0")}, za ${fmtDur(end-now)}`;
  const t=typFor(x.k,x.c,x.o);return t?`Bez roka u objavi. Po prijavama komšija ovakav kvar obično traje oko ${fmtDur(t.min)}`:"";
}
// jedan dodir "nemam struju" za praćenu ulicu; opština se uzima iz objava za tu ulicu ili iz ranije prijave
let WMETA={};try{WMETA=JSON.parse(localStorage.getItem("bsv-wmeta")||"{}")}catch(e){}
let MYTAP={};try{MYTAP=JSON.parse(localStorage.getItem("bsv-mytap")||"{}")}catch(e){}
function placeOf(w){
  const own=Addr.splitWatch(w).place;if(own){const c=Addr.cityOf(own);if(c)return{c,o:own}}
  if(WMETA[w])return WMETA[w];
  const cnt={};for(const x of D){if(x.k==="r"||!hitWatch(x,w))continue;const k=x.c+"|"+x.o;cnt[k]=(cnt[k]||0)+1}
  const best=Object.entries(cnt).sort((a,b)=>b[1]-a[1])[0];if(!best)return null;const[c,o]=best[0].split("|");return{c,o};
}
const KB={e:["Struju","Struja se vratila"],w:["Vodu","Voda se vratila"],h:["Grejanje","Grejanje se vratilo"]};
function tapRow(w,i){
  if(i<0)return"";
  const pl0=placeOf(w),u=streetOf(w);
  const cl=pl0?REP.filter(r=>r.c===pl0.c&&norm(r.o)===norm(pl0.o)&&norm(r.u)===norm(u)):[];
  const info=cl.map(r=>{const t=typFor(r.k,r.c,r.o);return `<small class="tapi"><span class="dot ${r.k}" aria-hidden="true"></span>${esc(pl(r.n,"komšija javlja","komšije javljaju","komšija javlja"))} da nema ${esc({e:"struje",w:"vode",h:"grejanja"}[r.k])} · prva prijava ${esc(ago(r.first||r.last))}${r.back?` · kod ${r.back} se vratilo`:""}${t?` · obično traje oko ${esc(fmtDur(t.min))}`:""}</small>`}).join("");
  const btns=["e","w","h"].map(k=>{const key=pl0?ckey({k,c:pl0.c,o:pl0.o,u}):"";const mine=key&&MYTAP[key]&&Date.now()-MYTAP[key].t<6*3600e3;
    return mine?(MYTAP[key].back?`<button type="button" class="tb done" disabled>✓ ${esc(KB[k][1])}</button>`:`<button type="button" class="tb bk" data-i="${i}" data-k="${k}">${esc(KB[k][1])}</button>`):`<button type="button" class="tb" data-i="${i}" data-k="${k}">${esc(KB[k][0])}</button>`}).join("");
  return `<div class="tap"><div class="tapb"><span>Nemaš sada?</span>${btns}</div>${info}</div>`;
}
// ulica sačuvana bez mesta ("Krunska"): pitamo jednom, da ne stižu najave za istu ulicu u drugom gradu
function askPlace(w,i){
  if(i<0||Addr.splitWatch(w).place)return"";
  const st=Addr.splitWatch(w).street;let ps=[...new Set(Ulice.exact(st).map(x=>x.place))];
  if(!Ulice.ready())Ulice.load(ROOT).then(L=>{if(L)watchUI()});
  ps=ps.sort((a,b)=>(Addr.cityOf(b)===city)-(Addr.cityOf(a)===city)).slice(0,4);
  return `<div class="wask"><span>Gde je tvoja ulica?</span>${ps.map(p=>`<button type="button" class="tb ap" data-i="${i}" data-o="${esc(p)}">${esc(placeName(p))}</button>`).join("")}<button type="button" class="tb ap" data-i="${i}">${ps.length?"Drugo mesto":"Izaberi mesto"}</button></div>`}
// rezultat za jednu praćenu ulicu: naslov (ulica i grad), najave sa brojevima iz objave, istorija
function watchBlock(w,i){
  const wp=Addr.splitWatch(w).place;
  const hits=D.filter(x=>(x.to||x.date)>=TODAY&&hitWatch(x,w)&&status(x).c!=="done").sort((a,b)=>a.date.localeCompare(b.date)||String(a.t).localeCompare(String(b.t)));
  const places=[...new Set(hits.map(x=>x.c==="rs"?(x.ogr||x.o):NM[x.c]))];
  const when=x=>x.to?(x.date<=TODAY?"u toku":"od "+longDate(x.date)):x.date===TODAY?"danas":longDate(x.date);
  const lines=hits.map(x=>{const n=srcNums(x,w);const e=x.k!=="r"&&!x.may&&!x.old&&x.date===TODAY&&status(x).c==="live"?etaText(x):x.as?"Stanje od "+x.as:"";return `<div class="wl"><span class="dot ${x.k}" aria-hidden="true"></span><div><strong>${x.k==="r"?"Radovi na putu":esc(KN[x.k])}</strong> ${esc(x.to?SR.timeText(x,TODAY):x.may?x.t:when(x)+" "+x.t)}${wp?"":" · "+esc(SR.placeLabel(x))}${onlyLokal(x)?` <span class="tag lk">samo lokal</span>`:""}${e?`<small class="eta">${esc(e)}</small>`:""}${n||x.k==="r"?`<small class="wn">${esc(x.k==="r"?x.u:n)}</small>`:""}</div></div>`}).join("");
  // ulica je u objavi, ali tvoj broj nije: reci to, da ne izgleda kao da sajt nije našao ulicu
  const near=D.filter(x=>(x.to||x.date)>=TODAY&&status(x).c!=="done"&&x.k!=="r"&&!x.may&&!hits.includes(x)).map(x=>({x,r:Addr.look(x,w)})).filter(y=>y.r.street&&y.r.num===false).sort((a,b)=>a.x.date.localeCompare(b.x.date)).slice(0,2)
    .map(({x,r})=>`<p class="wnear"><span class="dot ${x.k}" aria-hidden="true"></span><span>${esc(cap(when(x)))} ${esc(x.t)} bez ${esc(BEZ[x.k])} su brojevi ${esc(Addr.pretty(r.nums).slice(0,70))}. Broj ${esc(Addr.splitWatch(w).num)} nije na spisku.</span></p>`).join("");
  const ask=askPlace(w,i),gl=wp?SR.gapLine(Addr.cityOf(wp),wp):"",gap=gl?`<p class="wgap">${esc(gl)}</p>`:"";
  const rm=i<0?"":`<button type="button" class="wrm" data-i="${i}" aria-label="Ne prati više: ${esc(w)}">Ukloni</button>`;
  if(!hits.length)return `<div class="wgrp"><div class="wh"><b>${esc(w)}</b>${rm}</div><p class="wnone">Ništa nije najavljeno u naredna 4 dana.</p>${gap}${near}${ask}${tapRow(w,i)}${histCard(w,i)}</div>`;
  return `<div class="wgrp${hits.length?" bad":""}"><div class="wh"><b>${esc(w)}</b>${!wp&&places.length?`<span>${esc(places.join(", "))}</span>`:""}${rm}</div>${lines||`<p class="wnone">Nema najavljenih isključenja u naredna 4 dana.</p>`}${gap}${near}${ask}${tapRow(w,i)}${histCard(w,i)}</div>`;
}
function watchUI(){
  $("#chips").innerHTML=D.length?"":watch.map((w,i)=>`<span class="chip">${esc(w)}<button data-i="${i}" aria-label="Ukloni ${esc(w)}">×</button></span>`).join("");
  const gst=guest&&!watch.includes(guest)?guest:null,gel=$("#guest");
  if(gel&&(D.length||!gst)){if(gst){histFor(gst);gel.innerHTML=`<div class="guest">${watchBlock(gst,-1)}<div class="gact"><button type="button" class="btn" id="gadd">Prati ovu ulicu</button><span class="note">Javljamo ti veče pre isključenja i čim se objavi kvar.</span></div></div>`}else gel.innerHTML=""}
  $("#pushbox").hidden=!!gst&&!watch.length; // tada je „Prati ovu ulicu“ jedino dugme
  if(!watch.length||!D.length){$("#alert").innerHTML="";return}
  watch.forEach(histFor);
  $("#alert").innerHTML=watch.map(watchBlock).join("")+`<p class="wrep">Nemaš struju ili vodu, a nema najave? <a href="#reports" id="toRep">Prijavi</a></p>`;
}
const facts=()=>{const dl=$("#dateline");if(dl){const d=new Date().toLocaleDateString("sr-Latn-RS",{weekday:"long",day:"numeric",month:"long"});dl.innerHTML=`<b>${esc(cap(d))}</b> · ${esc(dl.dataset.tail||"struja, voda, grejanje i radovi na putu")}`}if(!D.length)return;const t=D.filter(x=>counted(x,TODAY)),isk=n=>n%10===1&&n%100!==11?"isključenje":"isključenja",t2=D.filter(x=>counted(x,DAYS[1])).length;$("#f1").textContent=t.length;$("#f3").textContent=t2;{const l=$("#f3l");if(l)l.textContent=isk(t2)+" sutra"}const fl=$("#f1l");if(fl)fl.textContent=isk(t.length)+" danas";const w=t.filter(x=>x.k==="w"&&x.s==="k"&&x.c==="bg").length;$("#f2").textContent=w;const wl=$("#f2l");if(wl)wl.textContent=(w%10===1&&w%100!==11?"kvar":w%10>=2&&w%10<=4&&(w%100<12||w%100>14)?"kvara":"kvarova")+" na vodi"};
// sat od 24 sata oko mape: današnja isključenja po satima, kazaljka pokazuje sada
const MQ7=matchMedia("(max-width:700px)");
function drawDial(){
  const el=$("#dial");if(!el)return;
  const C=300,P=a=>[C+Math.cos(a),C+Math.sin(a)],ang=m=>m/1440*2*Math.PI-Math.PI/2;
  const pt=(m,r)=>{const t=ang(m);return[(C+r*Math.cos(t)).toFixed(1),(C+r*Math.sin(t)).toFixed(1)]};
  const arc=(m1,m2,r)=>{const[a1,b1]=pt(m1,r),[a2,b2]=pt(m2,r);return`M${a1} ${b1}A${r} ${r} 0 ${m2-m1>720?1:0} 1 ${a2} ${b2}`};
  let h=`<circle class="face" cx="300" cy="300" r="286"/>`;
  for(let i=0;i<96;i++){const m=i*15,big=i%24===0,hr=i%4===0;const[a1,b1]=pt(m,big?258:hr?268:278),[a2,b2]=pt(m,286);h+=`<line class="tk${big?" q":hr?" h":""}" x1="${a1}" y1="${b1}" x2="${a2}" y2="${b2}"/>`}
  const n=new Date(),nm=n.getHours()*60+n.getMinutes();
  // broj sata preko kog upravo prelazi kazaljka se ne crta
  for(const H of [0,6,12,18]){if(Math.min(Math.abs(nm-H*60),1440-Math.abs(nm-H*60))<14)continue;const[x,y]=pt(H*60,240);h+=`<text x="${x}" y="${y}">${String(H).padStart(2,"0")}</text>`}
  const LANE={e:[226,"#e8b931"],w:[216,"#4fa3d1"],h:[206,"#d9725e"]};
  for(const x of D){if(x.k==="r"||!on(x,TODAY)||!LANE[x.k])continue;const m=String(x.t||"").match(/(\d{1,2}):(\d{2})\s*[–-]\s*(\d{1,2}):(\d{2})/);if(!m)continue;
    const s=+m[1]*60+ +m[2];let e=+m[3]*60+ +m[4];if(e<=s)e=1440;const[r,c]=LANE[x.k];h+=`<path class="ln" pathLength="1" d="${arc(s,Math.min(e,1439.9),r)}" stroke="${c}" stroke-opacity=".28"/>`}
  if(nm>1)h+=`<path class="past" pathLength="1" d="${arc(0,nm,292)}"/>`;
  const[hx1,hy1]=pt(nm,196),[hx2,hy2]=pt(nm,292);const[tx,ty]=pt(nm,328);
  h+=`<g class="nowg" style="--a:${(-nm/4).toFixed(1)}deg"><line class="hand" x1="${hx1}" y1="${hy1}" x2="${hx2}" y2="${hy2}"/><circle class="nowdot" cx="${hx2}" cy="${hy2}" r="4"/></g>`;
  const tm=n.toLocaleTimeString("sr-Latn-RS",{hour:"2-digit",minute:"2-digit"}),side=(+tx-300)/328;
  // na telefonu levo i desno od kruga nema mesta: natpis ide uz kazaljku, sa strane na kojoj nije broj sata
  if(MQ7.matches&&Math.abs(side)>.8){const down=side>0?nm>360:nm<1080;h+=`<text class="nowtxt" x="${side>0?578:22}" style="text-anchor:${side>0?"end":"start"}" y="${(+hy2+(down?24:-22)).toFixed(1)}">${tm}</text>`}
  else if(MQ7.matches){const[mx,my]=pt(nm,314);h+=`<text class="nowtxt" x="${Math.min(Math.max(+mx,34),566)}" y="${my}">${tm}</text>`}
  else h+=`<text class="nowlbl" x="${tx}" y="${+ty-9}">sada</text><text class="nowtxt" x="${tx}" y="${+ty+8}">${tm}</text>`;
  el.innerHTML=h;
  // na užem ekranu natpis desno od kruga ne sme da izađe van ivice
  const nt=el.querySelector(".nowtxt"),over=nt?nt.getBoundingClientRect().right-document.documentElement.clientWidth+8:0;
  if(over>0&&!MQ7.matches){const k=600/el.getBoundingClientRect().width;el.querySelectorAll(".nowtxt,.nowlbl").forEach(t=>t.setAttribute("x",(+t.getAttribute("x")-over*k).toFixed(1)))}
}
setInterval(drawDial,60000);
const all=()=>{days();kinds();weather();list();watchUI();drawMap();drawDial();facts();if(typeof renderReports==="function")renderReports();if(typeof renderTop==="function")renderTop()};
const setSeg=(sel,val,attr)=>$(sel).querySelectorAll("button").forEach(x=>x.setAttribute("aria-pressed",x.dataset[attr]===val));
let tt;const toast=m=>{const t=$("#toast");t.textContent=m;t.classList.add("on");clearTimeout(tt);tt=setTimeout(()=>t.classList.remove("on"),3000)};

$("#ttl").addEventListener("click",e=>{if(e.target.id==="fox"){fo=null;all()}});
$("#city").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;city=b.dataset.c;fo=null;mview=null;setSeg("#city",city,"c");all()});
$("#day").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;day=b.dataset.d;all()});
$("#kinds").addEventListener("click",e=>{const b=e.target.closest(".kb");if(!b)return;kind=kind===b.dataset.k?null:b.dataset.k;all()});
$("#q").addEventListener("input",e=>{q=e.target.value.trim();list()});
// --- upis ulice: predlozi dok kucaš, pa mesto ako ga ne znamo
const placeName=p=>({"Stari Grad":"Stari grad","Savski Venac":"Savski venac"}[p]||p);
let sug=[],sugAt=-1;
const canon=(name,num,place)=>name.replace(/^./,c=>c.toUpperCase())+(num?" "+num:"")+(place?", "+place:"");
function addWatch(w,at){
  $("#wi").value="";closeSug();$("#pickbox").innerHTML="";
  if(at>=0)watch.splice(at,1);
  if(!watch.includes(w))at>=0?watch.splice(at,0,w):watch.push(w);
  if(w===guest)guest=null;
  save();pushSync();track("dodata-ulica");all();pushUI();
}
function closeSug(){sug=[];sugAt=-1;const b=$("#sug");b.hidden=true;b.innerHTML="";const i=$("#wi");i.setAttribute("aria-expanded","false");i.removeAttribute("aria-activedescendant")}
function drawSug(){
  const v=$("#wi").value.trim();sug=v?Ulice.suggest(v,{city,place:fo}):[];sugAt=-1;
  if(!sug.length){closeSug();return}
  const b=$("#sug");b.innerHTML=sug.map((x,i)=>`<li role="option" id="sg${i}" data-i="${i}" aria-selected="false"><b>${esc(x.label)}</b><span>${esc(placeName(x.place))}</span></li>`).join("");b.hidden=false;
  $("#wi").setAttribute("aria-expanded","true");
}
function moveSug(d){if(!sug.length)return;sugAt=(sugAt+d+sug.length+(sugAt<0&&d<0?1:0))%sug.length;$("#sug").querySelectorAll("li").forEach((l,i)=>l.setAttribute("aria-selected",i===sugAt));$("#wi").setAttribute("aria-activedescendant","sg"+sugAt)}
// mesto za ulicu koje nema u spisku ili koja postoji na više mesta; at = redni broj već praćene ulice
function askWhere(v,at=-1,opts=[]){
  const{street,num}=Addr.splitWatch(v),P=Addr.PLACES,og=(l,a)=>`<optgroup label="${l}">${a.map(p=>`<option value="${esc(p)}"${p===(fo||"")?" selected":""}>${esc(placeName(p))}</option>`).join("")}</optgroup>`;
  $("#pickbox").innerHTML=`<form class="where" id="where" data-w="${esc(canon(street,num))}" data-at="${at}"><p>${opts.length?`<b>${esc(canon(street))}</b> postoji na više mesta. Koja je tvoja?`:`Gde je <b>${esc(canon(street,num))}</b>?`}</p>${opts.length?`<div class="wopts">${opts.slice(0,8).map(o=>`<button type="button" class="tb" data-o="${esc(o)}">${esc(placeName(o))}</button>`).join("")}</div>`:""}
    <div class="wsel"><label class="sr" for="wp">Opština ili mesto</label><select id="wp"><option value="">${opts.length?"Drugo mesto":"Izaberi opštinu ili mesto"}</option>${og("Beograd",P.bg)}${og("Novi Sad i okolina",P.ns)}${og("Ostala Srbija",[...P.rs].sort((a,b)=>a.localeCompare(b,"sr")))}</select><button class="btn">Dodaj</button></div></form>`;
  $("#pickbox").scrollIntoView({block:"nearest",behavior:RM?"auto":"smooth"});
}
async function submitStreet(v){
  if(Addr.splitWatch(v).street.replace(/[^\p{L}\d]/gu,"").length<2)return;
  const w=Addr.splitWatch(v);
  if(w.place){const p=[...Addr.PLACES.bg,...Addr.PLACES.ns,...Addr.PLACES.rs].find(x=>Addr.nrm(x)===Addr.nrm(w.place));if(p){const e=Ulice.exact(w.street).find(x=>x.place===p);return addWatch(canon(e?e.name:w.street,w.num,p))}}
  await Ulice.load(ROOT);
  const ex=Ulice.exact(w.street);
  if(ex.length===1&&(!fo||ex[0].place===fo))return addWatch(canon(ex[0].name,w.num,ex[0].place));
  if(fo&&ex.some(x=>x.place===fo))return addWatch(canon(ex[0].name,w.num,fo));
  closeSug();askWhere(canon(ex[0]?ex[0].name:w.street,w.num),-1,[...new Set(ex.map(x=>x.place))].sort((a,b)=>(Addr.cityOf(b)===city)-(Addr.cityOf(a)===city)));
}
$("#wi").addEventListener("focus",()=>Ulice.load(ROOT).then(L=>{if(L&&document.activeElement===$("#wi"))drawSug()}));
$("#wi").addEventListener("input",()=>{$("#pickbox").innerHTML="";drawSug()});
$("#wi").addEventListener("keydown",e=>{if(e.key==="ArrowDown"||e.key==="ArrowUp"){if(sug.length){e.preventDefault();moveSug(e.key==="ArrowDown"?1:-1)}}else if(e.key==="Escape")closeSug();else if(e.key==="Enter"&&sugAt>=0){e.preventDefault();const x=sug[sugAt];addWatch(canon(x.name,x.num,x.place))}});
$("#wi").addEventListener("blur",()=>setTimeout(closeSug,150));
$("#sug").addEventListener("pointerdown",e=>e.preventDefault());
$("#sug").addEventListener("click",e=>{const l=e.target.closest("li");if(!l)return;const x=sug[+l.dataset.i];addWatch(canon(x.name,x.num,x.place))});
$("#wf").addEventListener("submit",e=>{e.preventDefault();const v=$("#wi").value.trim();if(!v){$("#wi").focus();return}submitStreet(v)});
$("#pickbox").addEventListener("click",e=>{const b=e.target.closest(".wopts .tb");if(!b)return;const f=$("#where");addWatch(f.dataset.w+", "+b.dataset.o,+f.dataset.at)});
$("#pickbox").addEventListener("submit",e=>{e.preventDefault();const f=$("#where"),p=$("#wp").value;if(!p){$("#wp").focus();toast("Izaberi opštinu ili mesto");return}addWatch(f.dataset.w+", "+p,+f.dataset.at)});
// adresa iz QR koda (/?u=Krunska 62, Vračar) ili stranica jedne ulice: prikaži odmah, a praćenje je na jedan dodir
$("#guest").addEventListener("click",e=>{if(e.target.id!=="gadd")return;const w=guest;addWatch(w);if(pushSupported()&&!pushOn&&!(isIOS&&!standalone))pushEnable().catch(err=>toast(err.message))});
$("#alert").addEventListener("click",e=>{const a=e.target.closest(".ap");if(a){const i=+a.dataset.i,w=watch[i];if(!w)return;if(a.dataset.o)addWatch(canon(Addr.splitWatch(w).street,Addr.splitWatch(w).num,a.dataset.o),i);else askWhere(w,i);return}
  const qb=e.target.closest(".qrb");if(qb&&watch[+qb.dataset.i])printQR(watch[+qb.dataset.i])});
$("#alert").addEventListener("click",e=>{if(e.target.id==="toRep"){e.preventDefault();repOpen=true;renderReports();$("#reports").scrollIntoView({behavior:RM?"auto":"smooth"});const w=watch[watch.length-1]||"";setTimeout(()=>{const ru=$("#ru");if(ru){ru.value=w.split(",")[0];ru.focus()}},300)}});
$("#alert").addEventListener("click",async e=>{const b=e.target.closest(".tap .tb");if(!b||b.disabled)return;
  const w=watch[+b.dataset.i],k=b.dataset.k,back=b.classList.contains("bk");if(!w)return;
  const p=placeOf(w),u=streetOf(w);
  if(!p){repOpen=true;rk=k;renderReports();$("#reports").scrollIntoView({behavior:RM?"auto":"smooth"});setTimeout(()=>{const ru=$("#ru");if(ru){ru.value=u;($("#ro")||ru).focus()}},300);toast("Izaberi opštinu, posle je zapamtimo");return}
  b.disabled=true;
  try{await sendReport({k,c:p.c,o:p.o,u,...(back?{back:true}:{})});const key=ckey({k,c:p.c,o:p.o,u});MYTAP[key]={t:back&&MYTAP[key]?MYTAP[key].t:Date.now(),back};try{localStorage.setItem("bsv-mytap",JSON.stringify(MYTAP))}catch(err){}
    if(back)toast("Hvala, zabeleženo da se vratilo");}
  catch(err){toast(err.message);b.disabled=false}
  watchUI();renderReports()});
const unwatch=i=>{watch.splice(i,1);save();pushSync();all();pushUI()};
$("#chips").addEventListener("click",e=>{const b=e.target.closest("button");if(b)unwatch(+b.dataset.i)});
$("#alert").addEventListener("click",e=>{const b=e.target.closest(".wrm");if(b)unwatch(+b.dataset.i)});
$("#list").addEventListener("click",async e=>{
  const j=e.target.closest(".jump");if(j){day=j.dataset.d;all();$("#spisak").scrollIntoView({behavior:RM?"auto":"smooth"});return}
  const b=e.target.closest(".cp");if(!b||b.classList.contains("dots"))return;const x=D[+b.dataset.id];
  const mm=b.closest("details.mm");if(mm)mm.open=false;
  if(b.classList.contains("pr")){printNotice(x);return}
  if(b.classList.contains("mp")){const el=document.getElementById("mp"+x.id);const open=!OPENMAP.has(x.id);
    if(open){OPENMAP.add(x.id);el.hidden=false;showMap(x,el);track("mapa-ulice")}else{OPENMAP.delete(x.id);el.hidden=true}
    b.textContent=open?"Sakrij mapu":"Mapa";b.setAttribute("aria-expanded",open);return}
  const m=`Obaveštenje: ${KN[x.k].toLowerCase()} ${x.to?SR.timeText(x,TODAY).replace(/\.$/,""):(x.date===TODAY?"danas":longDate(x.date))+" "+x.t}. ${SR.placeLabel(x)}: ${x.u.length>300?x.u.slice(0,300)+"…":x.u}. Izvor: ${x.src}`;
  try{await navigator.clipboard.writeText(m);toast("Kopirano, nalepi u Viber grupu zgrade");track("kopirano")}catch(err){toast("Kopiranje nije dozvoljeno ovde")}});
// otvoren je najviše jedan meni "⋯"; klik van njega ga zatvara
document.addEventListener("click",e=>{document.querySelectorAll("details.mm[open]").forEach(d=>{if(!d.contains(e.target))d.open=false})});
const pick=g=>{city=g.dataset.c;fo=null;setSeg("#city",city,"c");if(g.dataset.o){q=g.dataset.o;$("#q").value=q}else{q="";$("#q").value=""}all();$("#spisak").scrollIntoView({behavior:RM?"auto":"smooth"})};
const pickO=g=>{city="bg";fo=g.dataset.o;q="";$("#q").value="";setSeg("#city",city,"c");all();$("#spisak").scrollIntoView({behavior:RM?"auto":"smooth"})};
$("#bgo").addEventListener("click",e=>{const g=e.target.closest(".op,.cn");if(g)pickO(g)});
$("#bgo").addEventListener("keydown",e=>{const g=e.target.closest(".op");if(g&&(e.key==="Enter"||e.key===" ")){e.preventDefault();pickO(g)}});
$("#mview").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;mview=b.dataset.v;drawMap();mapEnter()});
$("#spots").addEventListener("click",e=>{const g=e.target.closest(".spot");if(g)pick(g)});
$("#spots").addEventListener("keydown",e=>{const g=e.target.closest(".spot");if(g&&(e.key==="Enter"||e.key===" ")){e.preventDefault();pick(g)}});

// --- upozorenja na vreme (RHMZ preko Meteoalarma, /api/vreme): žuta samo u spisku, narandžasta i crvena i na vrhu
let WX=[],wxAt=0;
async function loadWx(){wxAt=Date.now();try{const r=await fetch("/api/vreme",{cache:"no-store"});if(r.ok&&/json/.test(r.headers.get("content-type")||"")){WX=(await r.json()).items||[];weather()}else WX=[]}catch(e){}}
const WXI='<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4 2.8 20h18.4z"/><path d="M12 10.5v4.2M12 17.4v.1"/></svg>';
function wxRow(x,open){
  const i=DAYS.indexOf(x.day),d=i<2?dayName(x.day,i).toLowerCase():SR.dayWord(x.day,TODAY).replace(/^U/,"u"),s=new Date(x.sent);
  const at=ymd(s)===TODAY?"danas":s.toLocaleDateString("sr-Latn-RS",{day:"numeric",month:"numeric"}),h=s.toLocaleTimeString("sr-Latn-RS",{hour:"2-digit",minute:"2-digit"});
  return `<details class="wx l${x.lv}" data-k="${esc([x.ev,x.day,x.lv].join("|"))}"${open?" open":""}><summary>${WXI}<span class="wxt"><b>${esc(x.ev)} ${esc(d)}, ${esc(x.h)}</b><small>${Vreme.LEVEL[x.lv]} upozorenje za ${esc(Vreme.where(x.regs))}<span class="wxr"> · RHMZ, izdato ${esc(at)} u ${esc(h)}</span></small></span><span class="mutl">Detalji</span></summary><div class="wxb">${x.d?`<p>${esc(x.d)}.</p>`:""}${x.i?`<p>${esc(x.i)}</p>`:""}${x.regs.length>2?`<p>Važi za ${esc(Vreme.names(x.regs))}.</p>`:""}<p class="wxs">Izdao Republički hidrometeorološki zavod (RHMZ) ${esc(at)} u ${esc(h)}. Do nas može da stigne kasnije, pa najnovije stanje proveri na <a href="https://www.meteoalarm.org" target="_blank" rel="noopener">www.meteoalarm.org</a>.</p></div></details>`}
function weather(){
  const el=$("#wx"),top=$("#wxtop");if(!el||!window.Vreme)return;
  const was=new Set([...document.querySelectorAll(".wx[open]")].map(d=>d.dataset.k)),row=x=>wxRow(x,was.has([x.ev,x.day,x.lv].join("|")));
  // uz današnji spisak idu i upozorenja za naredna 3 dana
  const pick=(regs,ds)=>ds.flatMap(d=>Vreme.forDay(WX,d,regs));
  el.innerHTML=pick(Vreme.regions(city,fo),day===TODAY?DAYS:[day]).map(row).join("");
  const mineR=[...new Set([...watch,...(guest?[guest]:[])].map(w=>Addr.splitWatch(w).place).filter(p=>p&&Addr.cityOf(p)).flatMap(p=>Vreme.regions(Addr.cityOf(p),p)))];
  if(top)top.innerHTML=pick(mineR.length?mineR:Vreme.regions(city,fo),DAYS.slice(0,2)).filter(x=>x.lv>2).map(row).join("");
}

// --- prijave građana "Nemam ni ja"
const PLACES={bg:["Stari Grad","Vračar","Savski Venac","Novi Beograd","Zemun","Zvezdara","Voždovac","Palilula","Čukarica","Rakovica","Surčin","Grocka","Barajevo","Lazarevac","Mladenovac","Obrenovac","Sopot"],ns:["Novi Sad","Petrovaradin","Sremska Kamenica","Sremski Karlovci","Futog","Veternik","Kać","Kovilj","Begeč","Rumenka","Kisač","Čenej","Ledinci","Bukovac"]};
let REP=[],repMode="api",rk="e",repOpen=false,repErr="";
let myRep=[];try{myRep=JSON.parse(localStorage.getItem("bsv-myrep")||"[]")}catch(e){}
const streetOf=u=>String(u).replace(/,.*$/,"").replace(/\s+\d+[\p{L}]?(\s*[-/]\s*\d+)?\s*$/u,"").trim();
const ckey=r=>[r.k,r.c,norm(r.o),norm(streetOf(r.u))].join("|");
const ago=t=>{const m=Math.max(1,Math.round((Date.now()-t)/60000));return m<60?`pre ${m} min`:`pre ${Math.floor(m/60)} h ${m%60?m%60+" min":""}`};
function localList(){let l=[];try{l=JSON.parse(localStorage.getItem("bsv-local-reports")||"[]")}catch(e){}return l.filter(r=>Date.now()-r.t<3*3600e3)}
function localSummary(){const g=new Map();for(const r of localList()){const k=ckey(r);const x=g.get(k)||{key:k,k:r.k,c:r.c,o:r.o,u:streetOf(r.u),n:0,back:0,first:Infinity,last:0};if(r.back)x.back++;else{x.n++;x.first=Math.min(x.first,r.t);x.last=Math.max(x.last,r.t)}g.set(k,x)}return[...g.values()].filter(x=>x.n).sort((a,b)=>b.n-a.n||b.last-a.last)}
async function loadReports(){
  try{const r=await fetch("/api/reports",{cache:"no-store"});if(!r.ok||!/json/.test(r.headers.get("content-type")||""))throw 0;const j=await r.json();REP=j.clusters||[];TYP=j.typical||{};repMode="api"}
  catch(e){repMode="local";REP=localSummary()}
  renderReports();watchUI();
}
let CID="";try{CID=localStorage.getItem("bsv-cid")||"";if(!CID){CID=[...crypto.getRandomValues(new Uint8Array(12))].map(b=>b.toString(16).padStart(2,"0")).join("");localStorage.setItem("bsv-cid",CID)}}catch(e){}
async function sendReport(r){
  repErr="";
  if(repMode==="api"){
    const res=await fetch("/api/reports",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({...r,cid:CID})});
    const j=await res.json().catch(()=>({}));if(!res.ok)throw new Error(j.error||"Prijava nije poslata. Pokušaj ponovo.");REP=j.clusters||REP;
  }else{
    const l=localList();if(!l.some(x=>ckey(x)===ckey(r)&&!!x.back===!!r.back))l.push({...r,t:Date.now()});try{localStorage.setItem("bsv-local-reports",JSON.stringify(l))}catch(e){}REP=localSummary();
  }
  if(!r.back){myRep.push(ckey(r));try{localStorage.setItem("bsv-myrep",JSON.stringify(myRep.slice(-50)))}catch(e){}}
  if(!r.back)toast("Hvala, prijava je zabeležena");track(r.back?"vratilo-se":"prijava")
}
function placeField(){
  if(PLACES[city])return `<select id="ro" aria-label="Opština ili mesto">${PLACES[city].map(p=>`<option>${esc(p)}</option>`).join("")}</select>`;
  return `<input id="ro" placeholder="Mesto, npr. Kraljevo" aria-label="Mesto" autocomplete="off">`;
}
function renderReports(){
  const v=REP.filter(x=>x.c===city&&(!kind||x.k===kind));
  const done=new Set(myRep);
  const empty=!v.length&&!repOpen;$("#reports").classList.toggle("one",empty);
  if(empty){$("#reports").innerHTML=`<div class="rone"><span><b>Prijave građana:</b> nijedna u poslednja 3 sata</span><button class="rbtn" id="ropen" aria-expanded="false">Prijavi nestanak</button></div>`;return}
  $("#reports").innerHTML=`<div class="rhead"><div><h3>Prijavili građani</h3><p>Nemaš struju, vodu ili grejanje, a nema najave? Javi, da i drugi vide.</p></div><button class="rbtn" id="ropen" aria-expanded="${repOpen}">${repOpen?"Zatvori":"Prijavi nestanak"}</button></div>
  <form class="rform${repOpen?" on":""}" id="rform" novalidate>
    <div><span class="lbl2">Šta nemaš?</span><div class="kpick" role="group" aria-label="Šta nemaš">${["e","w","h"].map(k=>`<button type="button" class="${k}" data-k="${k}" aria-pressed="${rk===k}"><i style="background:${KC[k]}"></i>${KN[k]}</button>`).join("")}</div></div>
    <div class="rgrid"><div><label class="lbl2" for="ro">${city==="rs"?"Mesto":"Opština"}</label>${placeField()}</div><div><label class="lbl2" for="ru">Ulica</label><input id="ru" placeholder="npr. Dimitrija Tucovića" autocomplete="off"></div></div>
    ${repErr?`<p class="rerr">${esc(repErr)}</p>`:""}
    <div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center"><button class="btn">Pošalji prijavu</button><span class="note">Anonimno. Prijave nestaju posle nekoliko sati.${repMode==="local"?" Probni režim: prijave vidiš samo ti.":""}</span></div>
  </form>
  <div class="rlist">${v.length?v.map(x=>{const me=done.has(x.key||ckey(x));return `<div class="rrow"><span class="cnt" style="color:${KC[x.k]}">${x.n}</span><div><b>Nema: ${esc(KN[x.k].toLowerCase())} · ${esc(x.u)}</b><small>${esc(x.o)} · ${x.n===1?"1 prijava":x.n+" prijava"} · poslednja ${ago(x.last)}${x.back?` · kod ${x.back} se vratilo`:""}${(()=>{const t=typFor(x.k,x.c,x.o);return t?` · obično traje oko ${esc(fmtDur(t.min))}`:""})()}</small></div>${me?`<button class="plus bk" data-key="${esc(x.key||ckey(x))}">Vratilo se</button>`:`<button class="plus" data-key="${esc(x.key||ckey(x))}">Nemam ni ja +1</button>`}</div>`}).join(""):`<p class="note" style="margin:0">Trenutno nema prijava (${esc({bg:"Beograd",ns:"Novi Sad",rs:"ostatak Srbije"}[city])}, poslednja 3 sata).</p>`}</div>`;
}
$("#alert").addEventListener("click",async e=>{const b=e.target.closest(".hshare");if(!b)return;const w=watch[+b.dataset.i],h=HIST[w];if(!h)return;
  const url=streetUrl(w),text=histText(w,h);track("podeljena-istorija");
  try{if(navigator.share){await navigator.share({text,url});return}}catch(err){if(err&&err.name==="AbortError")return}
  try{await navigator.clipboard.writeText(text+" "+url);toast("Kopirano, nalepi gde hoćeš")}catch(err){toast(text)}});
$("#reports").addEventListener("click",async e=>{
  if(e.target.closest("#ropen")){repOpen=!repOpen;repErr="";renderReports();if(repOpen)$("#ru").focus();return}
  const kb=e.target.closest(".kpick button");if(kb){rk=kb.dataset.k;$("#reports").querySelectorAll(".kpick button").forEach(b=>b.setAttribute("aria-pressed",b===kb));return}
  const p=e.target.closest(".plus");if(p&&!p.disabled){const x=REP.find(r=>(r.key||ckey(r))===p.dataset.key);if(!x)return;p.disabled=true;const back=p.classList.contains("bk");
    try{await sendReport({k:x.k,c:x.c,o:x.o,u:x.u,...(back?{back:true}:{})});if(back){toast("Hvala, zabeleženo da se vratilo");myRep=myRep.filter(k=>k!==ckey(x));try{localStorage.setItem("bsv-myrep",JSON.stringify(myRep))}catch(err){}}}catch(err){toast(err.message);p.disabled=false}renderReports();watchUI()}
});
$("#reports").addEventListener("submit",async e=>{
  e.preventDefault();const o=$("#ro").value.trim(),u=$("#ru").value.trim();
  if(o.length<2||streetOf(u).length<3){repErr="Upiši mesto i ulicu.";renderReports();return}
  const btn=e.target.querySelector(".btn");btn.disabled=true;
  try{await sendReport({k:rk,c:city,o,u});repOpen=false;
    const w=watch.find(x=>norm(streetOf(x))===norm(streetOf(u)));if(w){WMETA[w]={c:city,o};MYTAP[ckey({k:rk,c:city,o,u:streetOf(u)})]={t:Date.now()};try{localStorage.setItem("bsv-wmeta",JSON.stringify(WMETA));localStorage.setItem("bsv-mytap",JSON.stringify(MYTAP))}catch(err){}watchUI()}
  }catch(err){repErr=err.message}
  renderReports();
});
setInterval(()=>{if(repMode==="api"&&!repOpen)loadReports()},120000);
// --- gde je najviše kvarova (Beograd po opštinama, ostalo po mestima)
let TOP=null;
// slika nedelje: preuzima se tek kad je neko zatraži
$("#weekbtn").addEventListener("click",async()=>{
  const b=$("#weekbtn");b.disabled=true;
  try{if(!window.Slika)await new Promise((ok,no)=>{const t=document.createElement("script");t.src=ROOT+"slika.js";t.onload=ok;t.onerror=no;document.head.appendChild(t)});
    await Slika.open({city,o:fo,D,today:TODAY,placeName,pl,esc,toast,track,isLokal:onlyLokal})}
  catch(e){toast("Slika trenutno nije dostupna. Pokušaj ponovo malo kasnije.")}
  b.disabled=false});
async function loadTop(){try{const r=await fetch("/api/top?days=30");if(r.ok){TOP=await r.json();renderTop()}}catch(e){}}
const TOPN={bg:"u Beogradu",ns:"u Novom Sadu i okolini",rs:"u ostatku Srbije"};
function renderTop(){
  const sec=$("#top");if(!sec)return;const L=TOP&&TOP[city]||[];
  if(L.length<3){sec.hidden=true;return}
  sec.hidden=false;const max=L[0].n;
  $("#topttl").textContent="Gde je najviše kvarova "+TOPN[city];
  const per=TOP.from&&TOP.from>addDays(-28)?"Od "+ddmm(TOP.from)+" do danas":"Poslednjih 30 dana";
  $("#topsub").textContent=`${per}, po ${city==="bg"?"opštinama":"mestima"}. Brojimo kvarove na vodovodu i grejanju, a kvar koji traje više dana brojimo jednom.`;
  const KW={w:"voda",h:"grejanje",e:"struja"};
  const T5=5;$("#toplist").innerHTML=(TOPALL?L:L.slice(0,T5)).map((x,i)=>{const parts=["w","h","e"].filter(k=>x.k[k]);
    const bar=parts.map(k=>`<i class="${k}" style="width:${(x.k[k]/max*100).toFixed(1)}%"></i>`).join("");
    return `<li><button type="button" class="trow" data-o="${esc(x.o)}"><span class="tn">${i+1}</span><span class="tnm">${esc(x.o)}</span><span class="tbar" aria-hidden="true">${bar}</span><span class="tc">${esc(pl(x.n,"kvar","kvara","kvarova"))}</span><small class="tk">${esc(parts.map(k=>KW[k]+" "+x.k[k]).join(" · "))}</small></button></li>`}).join("")+(L.length>T5?`<li class="tmore"><button type="button" id="topall">${TOPALL?"Prikaži prvih "+T5:"Prikaži svih "+L.length}</button></li>`:"");
}
let TOPALL=false;$("#toplist").addEventListener("click",e=>{if(!e.target.closest("#topall"))return;TOPALL=!TOPALL;renderTop();if(!TOPALL)$("#top").scrollIntoView({behavior:RM?"auto":"smooth"})});
$("#toplist").addEventListener("click",e=>{const b=e.target.closest(".trow");if(!b)return;fo=b.dataset.o;q="";$("#q").value="";all();$("#spisak").scrollIntoView({behavior:RM?"auto":"smooth"});track("top-opstina")});

// --- ćirilica / latinica
const DIG=[["DŽ","Џ"],["Dž","Џ"],["dž","џ"],["LJ","Љ"],["Lj","Љ"],["lj","љ"],["NJ","Њ"],["Nj","Њ"],["nj","њ"]];
const ONE={A:"А",B:"Б",V:"В",G:"Г",D:"Д",Đ:"Ђ",E:"Е",Ž:"Ж",Z:"З",I:"И",J:"Ј",K:"К",L:"Л",M:"М",N:"Н",O:"О",P:"П",R:"Р",S:"С",T:"Т",Ć:"Ћ",U:"У",F:"Ф",H:"Х",C:"Ц",Č:"Ч",Š:"Ш"};
for(const k of Object.keys(ONE))ONE[k.toLowerCase()]=ONE[k].toLowerCase();
const cyrWord=w=>{if(/[\/@]|\.[a-z]{2,}$|^https?|^[A-Z]{2,}\d|[qwxy]/i.test(w))return w;let s=w;for(const[a,b]of DIG)s=s.split(a).join(b);return s.replace(/[A-Za-zĐđŽžĆćČčŠš]/g,c=>ONE[c]||c)};
const toCyr=s=>s.replace(/[^\s]+/g,cyrWord);
const ORIG=new WeakMap();let CYR=false;try{CYR=localStorage.getItem("bsv-script")==="cyr"}catch(e){}
const SKIP=/^(SCRIPT|STYLE|TEXTAREA|CODE)$/;
function convert(root){
  const tw=document.createTreeWalker(root,NodeFilter.SHOW_TEXT,{acceptNode:n=>!n.nodeValue.trim()||SKIP.test(n.parentNode.nodeName)||n.parentNode.closest("[data-lat]")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
  const ns=[];while(tw.nextNode())ns.push(tw.currentNode);
  for(const n of ns){if(CYR){if(!ORIG.has(n))ORIG.set(n,n.nodeValue);n.nodeValue=toCyr(ORIG.get(n))}else if(ORIG.has(n)){n.nodeValue=ORIG.get(n)}}
  (root.querySelectorAll?root:document).querySelectorAll("input[placeholder]").forEach(i=>{if(!i.dataset.ph)i.dataset.ph=i.placeholder;i.placeholder=CYR?toCyr(i.dataset.ph):i.dataset.ph});
}
let converting=false;
const mo=new MutationObserver(ms=>{if(!CYR||converting)return;converting=true;for(const m of ms)for(const n of m.addedNodes){if(n.nodeType===1)convert(n);else if(n.nodeType===3&&n.nodeValue.trim()&&!SKIP.test(n.parentNode?.nodeName||"")){ORIG.set(n,n.nodeValue);n.nodeValue=toCyr(n.nodeValue)}}converting=false});
mo.observe(document.body,{childList:true,subtree:true});
function setScript(c){CYR=c;try{localStorage.setItem("bsv-script",c?"cyr":"lat")}catch(e){}document.documentElement.classList.toggle("cyr",c);document.documentElement.lang=c?"sr-Cyrl":"sr-Latn";converting=true;convert(document.body);converting=false;const b=$("#script");b.textContent=c?"Latinica":"Ћирилица";b.setAttribute("aria-pressed",c)}
$("#script").addEventListener("click",()=>setScript(!CYR));
if(CYR)setScript(true);

// --- PWA: service worker, instalacija, obaveštenja
let SWR=null,deferredInstall=null,pushOn=false;
try{pushOn=localStorage.getItem("bsv-push")==="on"}catch(e){}
const isIOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
const standalone=matchMedia("(display-mode: standalone)").matches||navigator.standalone===true;
if("serviceWorker" in navigator)navigator.serviceWorker.register("/sw.js").then(r=>{SWR=r;pushUI()}).catch(()=>pushUI());
addEventListener("beforeinstallprompt",e=>{e.preventDefault();deferredInstall=e;const b=$("#install");if(matchMedia("(max-width:700px)").matches)$("#simcta").after(b);b.hidden=false}); // na telefonu nema mesta u zaglavlju
$("#install").addEventListener("click",async()=>{if(!deferredInstall)return;deferredInstall.prompt();const ch=await deferredInstall.userChoice.catch(()=>({}));if(ch&&ch.outcome==="accepted")track("instalirano");deferredInstall=null;$("#install").hidden=true});
const pushSupported=()=>!!SWR&&"PushManager" in window&&"Notification" in window;
const b64u=s=>{const p="=".repeat((4-s.length%4)%4);const r=atob((s+p).replace(/-/g,"+").replace(/_/g,"/"));return Uint8Array.from([...r].map(c=>c.charCodeAt(0)))};
async function pushSave(sub,hello){const r=await fetch("/api/push",{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({subscription:sub.toJSON(),streets:watch,hello:!!hello})});const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||"Prijava nije uspela");return j}
async function pushEnable(){
  if(!watch.length){toast("Prvo upiši svoju ulicu");$("#wi").focus();return}
  if(Notification.permission==="denied"){toast("Obaveštenja su blokirana u podešavanjima pregledača");return}
  const perm=await Notification.requestPermission();if(perm!=="granted"){toast("Bez dozvole ne možemo da šaljemo obaveštenja");return}
  const kr=await fetch("/api/push");if(!kr.ok){toast("Obaveštenja još nisu podešena na serveru");return}
  const {publicKey}=await kr.json();
  const sub=await SWR.pushManager.getSubscription()||await SWR.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64u(publicKey)});
  const res=await pushSave(sub,true);pushOn=true;track("obavestenja");try{localStorage.setItem("bsv-push","on")}catch(e){}
  pushUI(res.hello?"Uključeno. Upravo ti je stiglo probno obaveštenje.":"Uključeno. Javljamo kad se najavi isključenje.");toast("Obaveštenja su uključena");
}
async function pushDisable(){
  const sub=SWR&&await SWR.pushManager.getSubscription();
  if(sub){await fetch("/api/push",{method:"DELETE",headers:{"content-type":"application/json"},body:JSON.stringify({endpoint:sub.endpoint})}).catch(()=>{});await sub.unsubscribe().catch(()=>{})}
  pushOn=false;try{localStorage.setItem("bsv-push","off")}catch(e){}toast("Obaveštenja su isključena");pushUI();
}
async function pushSync(){if(!pushOn||!pushSupported())return;const sub=await SWR.pushManager.getSubscription();if(sub)pushSave(sub).catch(()=>{})}
function pushUI(msg){
  const box=$("#pushbox");if(!box)return;
  if(isIOS&&!standalone){box.innerHTML=`<details class="pinfo"><summary><span class="ii" aria-hidden="true">i</span>Obaveštenja na iPhone-u</summary><p>Rade kad sajt dodaš na početni ekran: dugme <b>Deli</b> → <b>Dodaj na početni ekran</b>, pa ga otvori odatle.</p></details>`;return}
  if(!pushSupported()){box.innerHTML=`<details class="pinfo"><summary><span class="ii" aria-hidden="true">i</span>Obaveštenja nisu dostupna ovde</summary><p>Ovaj pregledač ne podržava obaveštenja. Otvori sajt u Chrome-u, Firefox-u ili Safariju.</p></details>`;return}
  box.innerHTML=pushOn?`<button class="pushbtn on" id="pushoff" type="button"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8.5 3 8.5H3S6 15 6 8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/></svg> Obaveštenja uključena · isključi</button><span class="note"${msg?' role="status"':""}>${msg?esc(msg):"Javljamo za "+(watch.length===1?"tvoju ulicu":watch.length+" ulice")+"."}</span>`
    :`<button class="pushbtn" id="pushon" type="button"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 8a6 6 0 0 1 12 0c0 7 3 8.5 3 8.5H3S6 15 6 8"/><path d="M10.3 20a1.9 1.9 0 0 0 3.4 0"/></svg> Uključi obaveštenja</button><span class="note">Veče pre isključenja i čim se objavi kvar.</span>`;
}
$("#pushbox").addEventListener("click",e=>{if(e.target.closest("#pushon"))pushEnable().catch(err=>toast(err.message));if(e.target.closest("#pushoff"))pushDisable()});
$("#simcta").addEventListener("click",()=>{$("#wi").scrollIntoView({behavior:RM?"auto":"smooth",block:"center"});setTimeout(()=>{if(watch.length&&pushSupported()&&!pushOn)pushEnable().catch(err=>toast(err.message));else $("#wi").focus()},400)});
// telefon: rezultat pretrage i spisak odmah ispod polja za ulicu, mapa i brojevi ispod spiska
const MQ=matchMedia("(max-width:640px)");
function placeMobile(){const mw=$(".mapwrap"),fc=$("#facts"),slot=$("#mslot");if(!mw||!fc||!slot)return;
  if(MQ.matches){slot.querySelector(".in").append(fc,mw);slot.hidden=false}else{$(".hero").append(mw);$(".htxt").append(fc);slot.hidden=true}}
if(MQ.addEventListener)MQ.addEventListener("change",placeMobile);else MQ.addListener(placeMobile);
placeMobile();
// adresa ?grad=bg|ns|rs otvara taj grad
{const g=new URLSearchParams(location.search).get("grad");if(["bg","ns","rs"].includes(g)){city=g;setSeg("#city",city,"c")}}
// stranica za jednu opštinu ili grad (npr. /beograd/zemun/) postavlja window.PRESET
if(window.PRESET&&["bg","ns","rs"].includes(PRESET.c)){city=PRESET.c;setSeg("#city",city,"c");fo=PRESET.o||null;if(PRESET.u)guest=PRESET.u}
{const u=(new URLSearchParams(location.search).get("u")||"").replace(/[<>\u0000-\u001f]/g,"").trim().slice(0,80);if(u.length>2){const p=Addr.splitWatch(u).place,c=Addr.cityOf(p);if(c){guest=u;city=c;setSeg("#city",c,"c")}else setTimeout(()=>{$("#wi").value=u;submitStreet(u)},0);track("qr-ili-link")}}

// svetlo prelazi preko mape jednom, kad stignu novi podaci (ne u krug)
let lastFetched=null,lastLoad=0;
function sweepOnce(){if(RM)return;const m=$("#map");if(!m)return;m.classList.remove("sweep-on");void m.getBoundingClientRect();m.classList.add("sweep-on")}
async function load(){
  lastLoad=Date.now();
  let data=null;
  for(const url of ["/api/data",ROOT+"data/snapshot.json"]){
    try{const r=await fetch(url,{cache:"no-store"});if(r.ok&&/json/.test(r.headers.get("content-type")||"")){data=await r.json();if(data&&data.items){apiOK=url==="/api/data";break}}}catch(e){}
  }
  if(!data){$("#list").innerHTML='<p class="empty">Podaci trenutno nisu dostupni. Pokušaj ponovo za par minuta.</p>';return}
  SR.setDown(data.down);
  D=data.items.filter(x=>x.date&&(x.to||x.date)>=TODAY);D.forEach((x,i)=>x.id=i);
  const f=new Date(data.fetched);
  $("#upd").innerHTML='<span class="uw">Ažurirano </span>'+esc((ymd(f)===TODAY?"danas":f.toLocaleDateString("sr-Latn-RS",{day:"numeric",month:"numeric"}))+" u "+f.toLocaleTimeString("sr-Latn-RS",{hour:"2-digit",minute:"2-digit"}));
  // zakazano preuzimanje je svakog sata: ako su podaci stariji od 3 sata, reci to otvoreno
  if(apiOK&&Date.now()-f>3*36e5){const u=$("#upd"),at=u.textContent.replace(/^Ažurirano /,"poslednji put ");u.classList.add("late");u.title=cap(at);u.innerHTML=`Podaci kasne<span class="uw"> · ${esc(at)}</span>`}else $("#upd").classList.remove("late")
  if(!D.length&&data.items.length){ // snimak je stariji: prikaži ga sa njegovim datumima
    D=data.items;D.forEach((x,i)=>x.id=i);
    $("#upd").textContent+=" · stariji snimak";
  }
  all();
  if(data.fetched!==lastFetched){lastFetched=data.fetched;sweepOnce()}
  sim(); // primer obaveštenja sa današnjim podacima
}
all();load();loadReports();loadTop();loadWx();pushUI();
// dok je stranica otvorena, proveri nove podatke na 10 minuta (server ih osvežava svakog sata)
setInterval(()=>{if(apiOK&&!document.hidden)load()},10*60*1000);
setInterval(()=>{if(!document.hidden)loadWx()},5*60*1000);
setInterval(()=>{if(!dayRoll()&&!document.querySelector("#list details[open]"))list()},60000);
// posle ponoći "danas" je novi dan, i kad je sajt ostao otvoren
function dayRoll(){
  const t=ymd(new Date());if(t===TODAY)return false;
  TODAY=t;DAYS=[0,1,2,3].map(addDays);if(!DAYS.includes(day)||day<TODAY)day=TODAY;
  D=D.filter(x=>(x.to||x.date)>=TODAY);D.forEach((x,i)=>x.id=i);OPENMAP.clear();
  for(const k in HIST)delete HIST[k];simOn=false;clearTimeout(simT);simScenes=null;all();load();return true;
}
document.addEventListener("visibilitychange",()=>{if(document.hidden)return;if(!dayRoll()&&apiOK&&Date.now()-lastLoad>5*60000)load();if(Date.now()-wxAt>5*60000)loadWx()});
}
