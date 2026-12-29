/* Die eigentliche Seite: Heute, Plan, Ziele. Wird von start.js geladen, sobald Anmeldung und Plan da sind. */
const tp=window.tp;
const $=i=>document.getElementById(i),TYP=['Belastung','Entlastung','Tapering','Test','Wettkampf','Erholung','Einstieg'],
TAGE=[['mo','Mo'],['di','Di'],['mi','Mi'],['do','Do'],['fr','Fr'],['sa','Sa'],['so','So']],
MON=['Jan','Feb','März','Apr','Mai','Juni','Juli','Aug','Sep','Okt','Nov','Dez'];
const S={profil:{},phasen:{},mesos:{},wochen:{},ziele:{},vital:{},morgen:{},ergebnis:{},sync:{}},ready={};
let db=null,sel=null,selW=null,sig='',scrolled=false,undoStack=[],pending=new Map(),busy=0,timers=new Map(),broken=false;
const el=(t,a={},...k)=>{const e=document.createElement(t);for(const[n,v]of Object.entries(a))n==='class'?e.className=v:n.startsWith('on')?e.addEventListener(n.slice(2),v):v===true?e.setAttribute(n,''):v!==false&&v!=null&&e.setAttribute(n,v);e.append(...k);return e};
const pd=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)},iso=d=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'),
plus=(s,n)=>{const d=pd(s);d.setDate(d.getDate()+n);return iso(d)},kurz=s=>{const d=pd(s);return d.getDate()+'.'+(d.getMonth()+1)+'.'},
num=v=>v==null||v===''?'':String(v).replace('.',','),
kw=s=>{const d=pd(s);d.setDate(d.getDate()+3);const y=new Date(d.getFullYear(),0,4);return 1+Math.round((d-y)/6048e5-(3-(y.getDay()+6)%7)/7)};
const weeks=()=>Object.keys(S.wochen).filter(k=>/^\d{4}-\d\d-\d\d$/.test(k)).sort();
const mesos=()=>{const o=[];for(const w of weeks()){const m=S.wochen[w].meso;let r=o.find(x=>x.id===m);if(!r)o.push(r={id:m,w:[]});r.w.push(w)}return o};
const mname=m=>S.mesos[m]?.name||'Ohne Namen',span=w=>kurz(w[0])+' bis '+kurz(plus(w.at(-1),6));
let mt;const say=t=>{$('msg').textContent=t;$('msg').hidden=false;clearTimeout(mt);mt=setTimeout(()=>$('msg').hidden=true,6000)};
const state=()=>{$('state').textContent=broken?'Nicht gespeichert':busy||timers.size?'Speichert …':'Gespeichert';$('undo').disabled=!undoStack.length};
/* Schreiben: pro Dokument nacheinander */
const queue=(p,f)=>{busy++;state();const q=(pending.get(p)||Promise.resolve()).then(f);const c=q.then(()=>{broken=false},e=>{broken=true;say(e?.code==='quota_exceeded'?'Der Speicher ist voll. Die Änderung wurde nicht gespeichert.':'Die Änderung wurde nicht gespeichert. Bitte noch einmal versuchen.')}).then(()=>{busy--;if(pending.get(p)===c)pending.delete(p);state();render()});pending.set(p,c);return q};
const stamp=()=>({am:iso(new Date())});
const put=o=>{const r=db.doc(o.p);return queue(o.p,()=>o.t==='delete'?r.delete():o.t==='set'?r.set(o.d):r.update(o.d))};
const get=(p,f)=>{const[c,i]=p.split('/');return f.split('.').reduce((a,k)=>a?.[k],S[c][i])};
const nest=(f,v)=>f.split('.').reduceRight((a,k)=>({[k]:a}),v);
async function run(ops,inv,text){undoStack.push(inv);if(undoStack.length>50)undoStack.shift();try{for(const o of ops)await put(o);if(text)say(text)}catch{}state()}
/* Felder */
const F=(p,f,kind,o={})=>{const id=(p+'-'+f).replace(/\W/g,'_');let e;
 if(kind==='typ'){e=el('select',{id});for(const t of TYP)e.append(el('option',{value:t},t))}
 else if(kind==='area')e=el('textarea',{id,rows:1});
 else e=el('input',{id,type:'text',inputmode:kind==='num'?'decimal':false});
 Object.assign(e.dataset,{p,f,kind});if(o.id)e.id=o.id;e.classList.add('e');if(o.ph!=='')e.placeholder=o.ph||'–';if(o.al)e.setAttribute('aria-label',o.al);
 const v=get(p,f);e.value=kind==='num'?num(v):v??'';
 e.addEventListener('input',()=>{clearTimeout(timers.get(e));timers.set(e,setTimeout(()=>save(e),kind==='typ'?0:900));state()});
 e.addEventListener('blur',()=>{if(timers.has(e))save(e);setTimeout(render)});
 return e};
const L=(t,e)=>el('label',{for:e.id},t,e);
function save(e){clearTimeout(timers.get(e));timers.delete(e);const{p,f,kind}=e.dataset;let v=e.value;
 if(kind==='num'){v=v.trim()===''?null:Number(v.trim().replace(',','.'));if(v!==null&&!(v>=0&&v<=(f==='km'?300:60))){e.classList.add('bad');say(f==='km'?'Bitte Kilometer zwischen 0 und 300 eingeben.':'Bitte Stunden zwischen 0 und 60 eingeben.');state();return}e.classList.remove('bad')}
 const old=get(p,f)??(kind==='num'?null:'');if(v===old){state();return}
 run([{p,t:'update',d:{...nest(f,v),...stamp()}}],[{p,t:'update',d:nest(f,old)}])}
$('undo').onclick=async()=>{for(const e of[...timers.keys()])save(e);const inv=undoStack.pop();if(!inv)return;document.activeElement?.blur();try{for(const o of inv)await put(o.t==='update'?{...o,d:{...o.d,...stamp()}}:o);say('Letzte Änderung zurückgenommen.')}catch{}state()};
/* Grenzen, Teilen, Zusammenlegen */
const flush=()=>{for(const e of[...timers.keys()])save(e)};
const assign=(ws,to,text,pre=[],post=[])=>{flush();return run([...pre,...ws.map(w=>({p:'wochen/'+w,t:'update',d:{meso:to,...stamp()}}))],[...ws.map(w=>({p:'wochen/'+w,t:'update',d:{meso:S.wochen[w].meso}})),...post],text)};
function shift(k){const M=mesos(),i=M.findIndex(m=>m.id===sel),m=M[i],a=M[i-1],b=M[i+1];
 if(k==='sf'&&a?.w.length>1)assign([a.w.at(-1)],sel,'Der Block beginnt eine Woche früher.');
 if(k==='sl'&&a&&m.w.length>1)assign([m.w[0]],a.id,'Der Block beginnt eine Woche später.');
 if(k==='ee'&&b&&m.w.length>1)assign([m.w.at(-1)],b.id,'Der Block endet eine Woche früher.');
 if(k==='el'&&b?.w.length>1)assign([b.w[0]],sel,'Der Block endet eine Woche später.')}
function split(w){const m=mesos().find(x=>x.id===sel),i=m.w.indexOf(w);if(i<1)return;const id='m'+Date.now().toString(36),s=S.mesos[sel];
 const n={...JSON.parse(JSON.stringify(s)),name:s.name+' (Teil 2)',...stamp()};
 assign(m.w.slice(i),id,'Der Block ist geteilt.',[{p:'mesos/'+id,t:'set',d:n}],[{p:'mesos/'+id,t:'delete'}])}
function merge(){const M=mesos(),i=M.findIndex(m=>m.id===sel);if(i<1)return;const old=sel,d=JSON.parse(JSON.stringify(S.mesos[old])),m=M[i],to=M[i-1].id;
 flush();run([...m.w.map(w=>({p:'wochen/'+w,t:'update',d:{meso:to,...stamp()}})),{p:'mesos/'+old,t:'delete'}],[{p:'mesos/'+old,t:'set',d},...m.w.map(w=>({p:'wochen/'+w,t:'update',d:{meso:old}}))],'Die Blöcke sind zusammengelegt.');sel=to;selW=null;render()}
/* Makrozyklus */
const tt=d=>TYP.includes(d.typ)?d.typ:'Belastung';
function chart(){const W=weeks(),M=mesos(),c=$('chart'),hi=Math.max(10,...W.flatMap(w=>[S.wochen[w].stunden||0,istOf(w)||0])),f=document.activeElement?.dataset?.k;c.style.setProperty('--n',W.length);const k=[];let lm='';
 W.forEach((w,i)=>{const d=S.wochen[w],mm=plus(w,3).slice(0,7),h=d.stunden||0,t=tt(d);
  if(mm!==lm){lm=mm;const n=W.slice(i).filter(x=>plus(x,3).slice(0,7)===mm).length;if(n>1)k.push(el('div',{class:'mon',style:`grid-column:${i+1}/span ${n}`},MON[+mm.slice(5)-1]))}
  const bar=el('b',{class:'t-'+t,style:`height:${h/hi*178}px`});const is=istOf(w);if(is!=null)bar.append(el('i',{style:`bottom:${is/hi*178-2}px`}));
  k.push(el('button',{class:'wk',style:`grid-column:${i+1}`,'data-k':w,'aria-pressed':String(w===selW),title:`${kurz(w)} bis ${kurz(plus(w,6))}: ${t}, ${num(h)} Stunden`,'aria-label':`Woche ab ${kurz(w)}, ${t}, ${num(h)} Stunden`,onclick:()=>go(d.meso,w)},...(d.marke&&['Test','Wettkampf'].includes(t)?[el('em',{},d.marke),el('s')]:[]),el('span',{},num(h)),bar))});
 M.forEach((m,i)=>k.push(el('button',{class:'me','data-k':m.id,style:`grid-column:${W.indexOf(m.w[0])+1}/span ${m.w.length}`,'aria-pressed':String(m.id===sel),title:mname(m.id)+', '+span(m.w),'aria-label':`Block ${i+1}: ${mname(m.id)}`,onclick:()=>go(m.id)},String(i+1))));
 const P=[];for(const m of M){const p=S.mesos[m.id]?.phase,l=P.at(-1);l?.p===p?l.n+=m.w.length:P.push({p,s:W.indexOf(m.w[0]),n:m.w.length})}
 for(const p of P)k.push(el('div',{class:'ph',style:`grid-column:${p.s+1}/span ${p.n}`,title:S.phasen[p.p]?.name||''},S.phasen[p.p]?.kurz||''));
 c.replaceChildren(...k);if(f)[...c.children].find(x=>x.dataset.k===f)?.focus({preventScroll:true});
 const t=iso(new Date()),i=W.findIndex(w=>t<plus(w,7)),w=W[i];let s='';
 if(w){const n=W.slice(i).find(x=>['Test','Wettkampf'].includes(S.wochen[x].typ)),q=n?W.indexOf(n)-i:0;s=(t<w?`Ab ${kurz(w)}: `:'Diese Woche: ')+`${mname(S.wochen[w].meso)}, ${num(S.wochen[w].stunden||0)} Stunden`+(n&&q>0?`. Noch ${q} ${q===1?'Woche':'Wochen'} bis ${S.wochen[n].marke||S.wochen[n].typ}`:'')}
 $('lead').textContent=s}
function go(m,w=null){flush();sel=m;selW=w;render(true);if(w)$('w'+w)?.scrollIntoView({block:'nearest',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})}
const von=p=>el('p',{class:'small','data-von':p},vt(p)),vt=p=>{const[c,i]=p.split('/'),d=S[c][i];return d?.am?`Geändert am ${kurz(d.am)}`:''};
let open=false;
function detail(M){const i=M.findIndex(m=>m.id===sel),m=M[i],p='mesos/'+sel,ph=S.mesos[sel]?.phase,a=M[i-1],b=M[i+1],q='phasen/'+ph;
 const phs=el('select',{id:'mphase',class:'e',onchange:e=>{const v=e.target.value;run([{p,t:'update',d:{phase:v,...stamp()}}],[{p,t:'update',d:{phase:ph}}])}});
 for(const x of new Set([S.mesos[a?.id]?.phase,ph,S.mesos[b?.id]?.phase]))if(S.phasen[x])phs.append(el('option',{value:x},S.phasen[x].name));phs.value=ph;
 const B=(t,k,ok)=>el('button',{onclick:()=>shift(k),disabled:!ok},t),sp=el('select',{id:'msplit',class:'e','aria-label':'Teilen ab'});m.w.slice(1).forEach(w=>sp.append(el('option',{value:w},'ab '+kurz(w))));
 const deck=el('div',{class:'deck'},
  el('div',{class:'txt'},F(p,'schwerpunkt','area',{id:'f_focus',al:'Schwerpunkt'}),L('Ziel am Ende',F(p,'ziel','area')),L('Hinweise und Wünsche',F(p,'notiz','area')),von(p)),
  el('div',{class:'days'},...TAGE.map(([k,t])=>L(t,F(p,'tage.'+k,'area')))));
 const tool=el('details',{open,ontoggle:e=>open=e.target.open},el('summary',{},'Block verlängern, teilen oder Phase ändern'),el('div',{class:'tool'},
  el('div',{},el('div',{class:'row'},B('Beginn früher','sf',a?.w.length>1),B('Beginn später','sl',a&&m.w.length>1),B('Ende früher','ee',b&&m.w.length>1),B('Ende später','el',b?.w.length>1)),
   el('div',{class:'row'},...(m.w.length>1?[el('button',{id:'dosplit',onclick:()=>split(sp.value)},'Block teilen'),sp]:[]),el('button',{id:'domerge',onclick:merge,disabled:!a},'Mit vorigem Block zusammenlegen')),L('Gehört zur Phase',phs)),
  S.phasen[ph]?el('div',{},L('Name der Phase',F(q,'name','text')),L('Kurzname im Diagramm',F(q,'kurz','text'))):'',
  S.phasen[ph]?el('div',{},L('Schwerpunkt der Phase',F(q,'schwerpunkt','area')),L('Ziel der Phase',F(q,'ziel','area'))):''));
 const ws=m.w.map(w=>{const r='wochen/'+w,d=S.wochen[w];return el('div',{class:'week'+(w===selW?' sel':''),id:'w'+w},
  el('div',{},el('h2',{title:vt(r)},`${kurz(w)} bis ${kurz(plus(w,6))}`),el('div',{class:'typ'},el('i',{'data-typ':w,class:'t-'+tt(d)}),F(r,'typ','typ',{al:'Art der Woche'})),
   el('div',{class:'nums'},L('Soll h',F(r,'stunden','num')),L('Ist h',F(r,'ist','num',{ph:autoIst(w)==null?'–':num(autoIst(w))})),L('Lauf km',F(r,'km','num')))),
  el('div',{class:'do'},L('Kraft',F(r,'kraft','area')),L('Laufen',F(r,'lauf','area')),...(d.boot||Object.values(S.mesos[sel]?.tage||{}).some(t=>/drachenboot/i.test(t))?[L('Drachenboot',F(r,'boot','area'))]:[]),L('Notiz',F(r,'notiz','area')),
   ...(['Test','Wettkampf'].includes(d.typ)?[L('Im Diagramm',F(r,'marke','text'))]:[])))});
 $('detail').replaceChildren(el('div',{class:'card',style:'margin-top:14px'},F(p,'name','area',{id:'mname',al:'Name des Blocks'}),el('p',{class:'lab'},`Block ${i+1}, ${span(m.w)}, Kalenderwoche ${kw(m.w[0])}${m.w.length>1?' bis '+kw(m.w.at(-1)):''}`),deck,tool),el('div',{id:'weeks'},...ws))}
function goals(){$('goals').replaceChildren(...Object.keys(S.ziele).sort((a,b)=>(S.ziele[a].sort??9)-(S.ziele[b].sort??9)).map(k=>{const p='ziele/'+k,d=S.ziele[k],n=F(p,'name','text',{al:'Ziel',ph:d.eigen?'Name des Ziels':undefined}),z=F(p,'ziel','area',{al:'Zielwert',ph:d.eigen?'Zielwert':undefined});n.classList.add('name');z.classList.add('ziel');
 const weg=()=>{flush();const alt=JSON.parse(JSON.stringify(S.ziele[k]));run([{p,t:'delete'}],[{p,t:'set',d:alt}],'Das Ziel ist gelöscht. Mit „Rückgängig“ holst du es zurück.')};
 const tage=()=>el('div',{class:'wtage',role:'group','aria-label':'An diesen Tagen'},...TAGE.map(([t,x])=>{const b=el('button',{type:'button','aria-pressed':String(!!S.ziele[k].tage?.includes(t)),onclick:()=>{const v=S.ziele[k].tage||[],neu=v.includes(t)?v.filter(y=>y!==t):[...v,t];b.setAttribute('aria-pressed',String(neu.includes(t)));S.ziele[k].tage=neu;run([{p,t:'update',d:{tage:neu,...stamp()}}],[{p,t:'update',d:{tage:v}}])}},x);return b}));
 return el('div',{class:'goal card','data-goal':k},n,z,L('Stand',F(p,'stand','area')),L('Termin',F(p,'wann','area')),...(d.eigen?[L('Was du dafür tust',F(p,'tun','area',{ph:'zum Beispiel 10 min üben'})),tage()]:[]),L('Hinweis',F(p,'hinweis','area')),d.eigen||d.neben?el('div',{},el('button',{type:'button',class:'gweg',onclick:weg},'Ziel löschen')):'')}));
 $('gplus').onclick=async()=>{const id='eigen'+Date.now().toString(36),p='ziele/'+id;await run([{p,t:'set',d:{name:'',stand:'',ziel:'',wann:'',hinweis:'',tun:'',tage:[],eigen:true,sort:20+Object.keys(S.ziele).length}}],[{p,t:'delete'}]);render(true);document.querySelector(`[data-goal="${id}"] .name`)?.focus()}}
/* Tagesform */
let asked=false,day=null,hsig='';
const WT=['Sonntag','Montag','Dienstag','Mittwoch','Donnerstag','Freitag','Samstag'],TK=['so','mo','di','mi','do','fr','sa'];
const today=()=>iso(new Date()),mon=d=>plus(d,-((pd(d).getDay()+6)%7)),hm=m=>Math.floor(m/60)+':'+String(Math.round(m%60)).padStart(2,'0');
const train=d=>(S.vital[d]?.akt||[]).filter(a=>a.typ!=='walking').reduce((a,b)=>a+(b.min||0),0);
const autoIst=w=>{const ds=[0,1,2,3,4,5,6].map(i=>plus(w,i)).filter(d=>S.vital[d]);return ds.length?Math.round(ds.reduce((a,d)=>a+train(d),0)/6)/10:null},istOf=w=>S.wochen[w]?.ist??autoIst(w);
const base=(d,f,ln)=>{const v=[];for(let i=1;i<=28;i++){const x=S.vital[plus(d,-i)]?.[f];if(x!=null&&x>0)v.push(ln?Math.log(x):x)}if(v.length<14)return null;const m=v.reduce((a,b)=>a+b)/v.length,sd=Math.sqrt(v.reduce((a,b)=>a+(b-m)**2,0)/(v.length-1));return{m,sd:sd||1}};
const lim=(x,a,b)=>Math.max(a,Math.min(b,x));
function form(d){const v=S.vital[d];if(!v||v.hrv==null)return null;const h=base(d,'hrv',true),r=base(d,'rhr');if(!h||!r||v.rhr==null)return null;
 const zh=(Math.log(v.hrv)-h.m)/h.sd,zr=(v.rhr-r.m)/r.sd,sl=v.score??60;
 let p=Math.round(.5*lim(60+30*zh,0,100)+.25*lim(60-30*zr,0,100)+.25*sl);
 if(zh<-1)p=Math.min(p,66);return{p:lim(p,1,99),zh,zr,hm:Math.exp(h.m),rm:r.m,c:p>=67?'green':p>=34?'yellow':'red'}}
/* Plan des Tages und Vorschlag */
function dayPlan(d){const w=mon(d),W=S.wochen[w];if(!W)return null;const k=TK[pd(d).getDay()],t=S.mesos[W.meso]?.tage?.[k]||'Kein Eintrag';
 const det=/kraft|bank/i.test(t)?seg(W.kraft,k):/drachenboot/i.test(t)?seg(W.boot,k):/lauf|km/i.test(t)?seg(W.lauf,k):'';return{w,k,t,det:det||'',anp:W.anp?.[k]||'',typ:W.typ}}
const seg=(x,k)=>{const D='Mo|Di|Mi|Do|Fr|Sa|So',a=String(x||'').split(new RegExp(`(?=(?:^|[\\s])(?:${D})\\s)`)).map(y=>y.trim()),tag=a.filter(y=>new RegExp(`^(?:${D})\\s`).test(y)),cl=y=>y.replace(/[,.\s]+$/,'');if(!tag.length)return cl(a.join(' '));const o=tag.find(y=>y.slice(0,2).toLowerCase()===k);return o?cl(o.slice(3).replace(/^\d+\.\d+\.\s*/,'')):''};
const kgs=x=>[...String(x).matchAll(/(\d+(?:,\d+)?) kg/g)].map(m=>+m[1].replace(',','.')),r25=x=>Math.round(x/2.5)*2.5,mmss=t=>{t=Math.round(t);return Math.floor(t/60)+':'+String(t%60).padStart(2,'0')},sek=x=>{const p=String(x).trim().split(':').map(Number);return p.length<2||p.length>3||p.some(n=>!(n>=0))?null:p.reduce((a,n)=>a*60+n,0)};
/* Ergebnisse. Gewichte und Tempo steigen, wenn du besser bist, als der Plan für die Woche erwartet. */
const P0=()=>S.profil.ich||{},START=()=>P0().start||'9999',mix=(w,a,b,x,y)=>w<=a?x:w>=b?y:x+(y-x)*(pd(w)-pd(a))/(pd(b)-pd(a));
const LIFT={bank:['Bankdrücken',/^bankdrück/i,'BENCH_PRESS','im Bankdrücken'],knie:['Kniebeugen',/^kniebeug/i,'SQUAT','bei Kniebeugen'],heben:['Kreuzheben',/^kreuzheb/i,'DEADLIFT','im Kreuzheben']},lid=()=>LIFT[P0().lift]?P0().lift:'bank',lift=()=>LIFT[lid()];
const linie=z=>w=>z.von>=z.bis?z.b:mix(w,z.von,z.bis,z.a,z.b),soll={bank:w=>linie(P0().bank)(w),lauf:w=>linie(P0().lauf)(w)};
const e1=(kg,n)=>kg*36/(37-Math.min(10,Math.max(1,n)));
function bankAus(d){const e=S.ergebnis[d],us=Object.values(e?.u||{}).filter(u=>u&&istBank(u.n));let be=null,mx=0;for(const u of us)for(const s of u.s||[]){if(!satzOk(s)||s.warm||!(s.kg>=20))continue;mx=Math.max(mx,s.kg);const rir=s.rpe?10-s.rpe:null,x={kg:s.kg,wdh:s.w,rir,wert:e1(s.kg,s.w+(rir||0))};if(!be||x.wert>be.wert)be=x}
 if(e?.kg&&lid()==='bank'){mx=Math.max(mx,e.kg);const x={kg:e.kg,wdh:e.wdh||1,rir:e.rir??null,wert:e1(e.kg,(e.wdh||1)+(e.rir||0))};if(!be||x.wert>be.wert)be=x}
 if(be)return{...be,max:mx};if(us.some(u=>u.s?.some(s=>s.ok)))return null;
 let o=null;for(const a of S.vital[d]?.akt||[])for(const u of a.ueb||[])if(u.n===lift()[2]&&u.kg>=20&&u.w>0){const gl=Math.abs(u.vol-u.kg*u.w)<1,n=gl?Math.round(u.w/(u.s||1)):1,x={kg:u.kg,wdh:gl?n:null,rir:null,wert:e1(u.kg,Math.min(n,10)),max:u.kg};if(!o||x.wert>o.wert)o=x}return o}
function laufAus(d){const t=S.ergebnis[d]?.t?.lauf,e=t?.ok&&t.km&&t.zeit?t:S.ergebnis[d];if(e?.km>=3&&e.zeit)return{km:e.km,zeit:e.zeit,wert:e.zeit*(5/e.km)**1.06,echt:Math.abs(e.km-5)<.06?e.zeit:null};
 let o=null;for(const a of S.vital[d]?.akt||[]){if(!/running/.test(a.typ))continue;const c=[];if(a.t5)c.push({km:5,zeit:a.t5,wert:a.t5,echt:a.t5});if(a.km>=3&&a.sek)c.push({km:a.km,zeit:a.sek,wert:a.sek*(5/a.km)**1.06,echt:null});for(const x of c)if(!o||x.wert<o.wert)o=x}return o}
function verlauf(){const ds=[...new Set([...Object.keys(S.vital),...Object.keys(S.ergebnis)])].filter(d=>d>=START()&&d<=today()).sort(),o=[],f={bank:1,lauf:1};
 for(const d of ds)for(const art of['bank','lauf']){if(!P0()[art])continue;const x=art==='bank'?bankAus(d):laufAus(d);if(!x)continue;const q=art==='bank'?x.wert/soll.bank(mon(d)):soll.lauf(mon(d))/x.wert,neu=Math.min(f[art]+.025,q),hoch=neu>f[art]+.002,aus=!!S.ergebnis[d]?.aus?.[art];if(hoch&&!aus)f[art]=neu;o.push({d,art,x,hoch,aus,f:f[art]})}return o}
const fAt=(V,art,w)=>V.filter(v=>v.art===art&&mon(v.d)<w).at(-1)?.f||1;
const mitKg=(t,f)=>Math.abs(f-1)<.0005?t:t.replace(/(\d+(?:,\d+)?) kg/g,(m,n)=>num(r25(+n.replace(',','.')*f))+' kg');
const mitTempo=(t,f)=>Math.abs(f-1)<.0005?t:t.replace(/((?:\bin|Ziel|Zieltempo|Zieltempo von) )(\d+:\d\d)(?![\d:])/g,(m,a,z)=>a+mmss(sek(z)/f));
let zieht=false,stopp=false;
async function mitziehen(){if(zieht||stopp||busy||timers.size||auf||!Object.keys(S).every(k=>ready[k]))return;const V=verlauf(),jetzt=mon(today()),ops=[];
 const pr=(p,D,fe,f,fn)=>{const cur=D[fe]||'',b=D.basis?.[fe],a=D.auto?.[fe],eig=b&&a===cur,t=eig?b.t:cur,bf=eig?b.f:b?f:1,nt=fn(t,f/bf);if(nt!==cur||b&&!eig||f>1&&!b&&nt!==t)ops.push({p,t:'update',d:{[fe]:nt,basis:{[fe]:{t,f:bf}},auto:{[fe]:nt}}})};
 for(const w of weeks()){if(w<=jetzt)continue;const W=S.wochen[w];if(!['Test','Wettkampf'].includes(W.typ))pr('wochen/'+w,W,'kraft',fAt(V,'bank',w),mitKg);pr('wochen/'+w,W,'lauf',fAt(V,'lauf',w),mitTempo)}
 for(const m of mesos()){if(m.w[0]<=jetzt)continue;for(const fe of['ziel','schwerpunkt']){const M=S.mesos[m.id];if(!M)continue;if(/×.*kg/.test(M[fe]||''))pr('mesos/'+m.id,M,fe,fAt(V,'bank',m.w[0]),mitKg);else if(/\d:\d\d/.test(M[fe]||''))pr('mesos/'+m.id,M,fe,fAt(V,'lauf',m.w[0]),mitTempo)}}
 const kg=Math.max(0,...V.filter(v=>v.art==='bank').map(v=>v.x.max)),st=kgs(S.ziele[lid()]?.stand)[0];if(st&&kg>st)ops.push({p:'ziele/'+lid(),t:'update',d:{stand:num(kg)+' kg'}});
 const t5=Math.min(...V.filter(v=>v.art==='lauf'&&v.x.echt).map(v=>v.x.echt)),s5=sek(S.ziele.fuenf?.stand||'');if(s5&&t5<s5-.5)ops.push({p:'ziele/fuenf',t:'update',d:{stand:mmss(t5)}});
 if(!ops.length)return;zieht=true;try{for(const o of ops)await put(o);say('Dein Plan ist an deine Trainingsergebnisse angepasst.')}catch{stopp=true}zieht=false;render()}
const pz=f=>num((Math.abs(f-1)*100).toFixed(1).replace('.0',''))+' %';
function fort(){const V=verlauf(),w=mon(today())<START()?START():mon(today()),pb=P0().bank,pl=P0().lauf,B=V.filter(v=>v.art==='bank'),R=V.filter(v=>v.art==='lauf'),bb=B.length?Math.max(...B.map(v=>v.x.wert)):null,rb=R.length?Math.min(...R.map(v=>v.x.wert)):null,alt=kgs(S.ziele[lid()]?.stand)[0]||0,gilt=alt>(bb||0);
 const li=V.filter(v=>v.hoch).reverse().map(v=>{const p='ergebnis/'+v.d,set=x=>run([S.ergebnis[v.d]?{p,t:'update',d:{aus:{[v.art]:x}}}:{p,t:'set',d:{aus:{[v.art]:x}}}],[{p,t:'update',d:{aus:{[v.art]:!x}}}],'');return el('li',{},el('span',{},`${kurz(v.d)} ${v.art==='bank'?`${lift()[0]} ${v.x.wdh||1}×${num(v.x.kg)} kg`:`Lauf über ${num(v.x.km)} km in ${mmss(v.x.zeit)}`}: ${v.aus?'nicht übernommen':v.art==='bank'?`Gewichte ab ${kurz(plus(mon(v.d),7))} um ${pz(v.f)} über dem ersten Plan`:`Tempo ab ${kurz(plus(mon(v.d),7))} um ${pz(v.f)} schneller als im ersten Plan`}`),el('button',{onclick:()=>set(!v.aus)},v.aus?'Doch übernehmen':'Zurücknehmen'))});
 $('fort').replaceChildren(el('h3',{},'Dein Fortschritt'),el('div',{class:'f'},pb?el('div',{},el('b',{},gilt?`${num(alt)} kg`:bb?`${Math.round(bb)} kg`:'Noch offen'),el('p',{class:'small'},`${gilt?`Dein bisheriges Maximum ${lift()[3]}.${bb?` Deine Trainings zeigen bisher mindestens ${Math.round(bb)} kg, leichte Sätze unterschätzen dich.`:''}`:`Geschätztes Maximum ${lift()[3]}.`} Der Plan erwartet diese Woche ${Math.round(soll.bank(w))} kg.`)):'',pl?el('div',{},el('b',{},rb?mmss(rb):'Noch offen'),el('p',{class:'small'},`Geschätzte Zeit über 5 km. Der Plan erwartet diese Woche ${mmss(soll.lauf(w))}.`)):''),li.length?el('ul',{},...li):el('p',{class:'small',style:'margin-top:12px'},pb||pl?'Bist du besser als erwartet, steigen Gewichte und Tempo ab der nächsten Woche automatisch, pro Training höchstens um 2,5 %.':'Wähle beim Plan ein Ziel für dein Maximalgewicht oder trag deine Zeit über 5 km ein, dann siehst du hier deinen Fortschritt.'))}
/* Training des Tages */
/* Zusatzübungen am Krafttag, abhängig von der Hauptübung und den Zielen ohne Termin */
const ZUS={druck:['Bankdrücken oder Liegestütze',8],zug:['Rudern oder Klimmzüge',8],knie:['Kniebeugen',6],schulter:['Schulterdrücken',10],huefte:['Rumänisches Kreuzheben oder Beinbeuger',10]};
function zusatz(haupt,z,x,leicht){const M=S.ziele.muskeln&&!leicht,K=S.ziele.klimm,n=K?parseInt(K.stand)||0:0,L=haupt==='bank'?['zug','knie']:haupt==='knie'?['druck','zug']:haupt==='heben'?['druck','zug']:['knie','druck','zug'];if(M)L.push('schulter',...(haupt==='heben'?[]:['huefte']));
 for(const id of L){if(id==='zug'&&K){const s=leicht?z:z+1,w=n?Math.max(1,Math.floor(n*.6)):5;n?x('Klimmzüge',`${s}×${w}`,'2 bis 3 min Pause. Jede Wiederholung sauber, mit Reserve.',{id,s:[s,w,null]}):x('Klimmzüge absenken',`${s}×5`,'Oben starten, etwa 5 s lang langsam ablassen. Oder mit einem Gummiband üben.',{id,s:[s,5,null]});continue}
  const[name,w0]=ZUS[id],w=M?10:haupt?w0:8,s=M?z+1:z;x(name,`${s}×${w}`,`Gern durch eine eigene Übung ersetzen. ${M?'Höchstens 1 bis 2 Wiederholungen':'Etwa 2 Wiederholungen'} in Reserve (RPE ${M?'8 bis 9':'8'}).`,{id,s:[s,w,null]})}}
const DEHNEN={zehen:'Oberschenkelrückseite und Waden',spagat:'Oberschenkelrückseite und Hüftbeuger',hocke:'Waden und Innenseite der Oberschenkel'};
/* Eigene Ziele und Dehnen kommen zur geplanten Einheit dazu, eigene Übungen auch am Ruhetag */
function einheit(P,A,m){const o=geplant(P,A,m)||[];if(m?.krank||m?.zeit===2)return o.length?o:null;const frei=isRest(P.t),W=S.wochen[P.w],b=S.ziele.beweglich;
 if(b&&DEHNEN[b.was]&&!frei&&m?.zeit!==1&&!['Test','Wettkampf'].includes(P.typ)){const n=Object.values(S.mesos[W.meso]?.tage||{}).filter(t=>!isRest(t)).length||1,s=Math.min(4,Math.ceil(10/n));o.push({id:'dehnen',n:'Dehnen',a:`${s}×60 s je Muskel und Seite`,b:`${DEHNEN[b.was]}. Nach dem Training, spürbar, aber ohne Schmerz.`})}
 for(const k of Object.keys(S.ziele).sort((a,b)=>(S.ziele[a].sort??9)-(S.ziele[b].sort??9))){const z=S.ziele[k];if(z.eigen&&z.tun?.trim()&&z.tage?.includes(P.k))o.push({id:k,n:z.name||'Eigenes Ziel',a:z.tun,b:''})}
 return o.length?o:null}
function geplant(P,A,m){const t=P.t,l=A.l,kurzz=m?.zeit===1,W=S.wochen[P.w],o=[],x=(n,a,b,u)=>{const id=u?.id||n.toLowerCase().replace(/ä/g,'ae').replace(/[^a-z]/g,'');o.push({id,n,a:String(a),b:b||'',...u})};
 if(isRest(t)||m?.krank===2||m?.zeit===2)return null;
 if(m?.krank===1||l===2&&P.typ==='Einstieg'){x('Heute',l===2?'Frei oder 20 min spazieren':'Höchstens 30 min sehr locker','Morgen neu entscheiden.');return o}
 const war=(neu,alt)=>neu!==alt?`Im Plan: ${alt}`:'';
 if(/kraft|bank/i.test(t)){const d=seg(W.kraft,P.k),g=kgs(d),kg=g[0],ma=d.match(/(\d+)×(\d+)/);
  if(ma&&kg){const n=+ma[1],n2=l===1?(n>=5?n-2:n>2?n-1:n):n,nn=kurzz?Math.min(n2,3):n2;
   if(l===2)x(lift()[0],`3×5 mit ${num(r25(kg*.6))} kg`,'Nur Technik. '+war(1,d),{id:lid(),s:[3,5,r25(kg*.6)]});
   else{x('Aufwärmen',kurzz?'5 min':'10 min',`Dann ${lift()[0]} mit ${[.5,.7,.85].map((q,i)=>`${[5,3,2][i]}×${num(r25(kg*q))}`).join(', ')} kg`);const h=`${nn}×${ma[2]} mit ${num(kg)} kg`;x(lift()[0],h,[war(nn,n)&&`Im Plan: ${n} Sätze.`,'3 bis 4 min Pause, 1 bis 3 Wiederholungen in Reserve (RPE 7 bis 9).'].filter(Boolean).join(' '),{id:lid(),s:[nn,+ma[2],kg]});
    const rest=d.split(/,\s(?=[A-ZÄÖÜ])/).slice(1).join(', ');if(rest&&!kurzz)x('Danach',rest);
    if(!kurzz)zusatz(lid(),l?2:3,x,l||['Entlastung','Tapering','Einstieg','Erholung','Test','Wettkampf'].includes(P.typ))}}
  else if(kg)x(lift()[0],d,`Zwischen den Versuchen 4 bis 5 min Pause.${lid()==='heben'?'':' Wenn möglich, sichert dich jemand.'}`,{id:lid(),s:[Math.min(3,g.length+(d.match(/,/g)||[]).length),1,null]});
  else if(l===2)x('Kraft','Leichte Technik, höchstens 30 min',war(1,d||t));
  else zusatz('',W.typ==='Entlastung'||l||kurzz?2:3,x,l||kurzz||['Entlastung','Tapering','Einstieg','Erholung','Test','Wettkampf'].includes(W.typ))}
 if(/lauf|interv/i.test(t)&&!/drachenboot/i.test(t)){const d=seg(W.lauf,P.k),iv=/\d×/.test(d),geh=/gehen|am Stück/.test(d);
  if(geh)x('Laufen',l===2?'20 min spazieren oder frei':kurzz&&/gehen/.test(d)?'25 min im Wechsel laufen und gehen':d,[l===2||kurzz&&/gehen/.test(d)?war(1,d):l===1?'Ist es heute zu viel, hör nach zwei Dritteln auf.':'','Vorher 5 min zügig gehen. So langsam laufen, dass du noch reden kannst.'].filter(Boolean).join(' '),{id:'lauf',lauf:1});else
  if(l===2)x('Laufen','30 min sehr locker oder frei',d?war(1,d):'',{id:'lauf',lauf:1});
  else if(iv){const main=d.replace(/, Rest locker$/,''),ne=main.replace(/(\d+)×(?=\d)/,(q,n)=>(l===1||kurzz?Math.max(2,Math.ceil(n*2/3)):n)+'×');x('Einlaufen',kurzz?'8 min locker':'15 min locker',kurzz?'':'Am Ende 3 kurze Steigerungen');x('Intervalle',ne,war(ne,main),{id:'lauf',lauf:1});x('Auslaufen',kurzz?'5 min locker':'10 min locker')}
  else x('Laufen',kurzz?'30 min locker':d||t.replace(/^Kraft kurz, danach l/,'L'),`So, dass du noch reden kannst.${!d&&W.km?` Woche insgesamt ${num(W.km)} km.`:''}`,{id:'lauf',lauf:1})}
 if(/drachenboot/i.test(t)){const d=seg(W.boot,P.k)||t,ne=l===1?d.replace(/(\d+)×(?=\d)/,(q,n)=>Math.max(2,Math.ceil(n*2/3))+'×'):d;l===2?x('Drachenboot','Locker mitpaddeln oder frei',war(1,d)):x('Drachenboot',ne,war(ne,d)||'Gibt das Team etwas anderes vor, gilt das Teamtraining.')}
 if(/schwimm/i.test(t))x('Schwimmen',kurzz||l?'30 min locker':/locker/i.test(t)?t:'45 min locker bis mittel');
 if(/polo/i.test(t)&&!/lauf|interv/i.test(t))x('Kanupolo',l===2?'Frei':l===1?'Locker mitspielen, früher aufhören':t);
 if(!o.length)x('Heute',t,P.det&&P.det!==t?P.det:'');return o}
const UN={BENCH_PRESS:'Bankdrücken',PULL_UP:'Klimmzüge',DEADLIFT:'Kreuzheben',SQUAT:'Kniebeugen',ROW:'Rudern',SHOULDER_PRESS:'Schulterdrücken',CURL:'Curls'},TN=t=>/running/.test(t)?'Laufen':/strength/.test(t)?'Krafttraining':/swim/.test(t)?'Schwimmen':/cycl|bik/.test(t)?'Radfahren':/row|paddl|kayak|boat/.test(t)?'Paddeln':'Training';
let einT=null;
/* Eintragen: jede Kachel lässt sich bestätigen oder mit dem Gemachten füllen. ergebnis/{Tag}.u = Kraftübungen mit Sätzen, .t = alles andere */
const RPE=[[10,'keine mehr möglich'],[9.5,'vielleicht noch eine'],[9,'sicher noch eine'],[8.5,'noch 1, vielleicht 2'],[8,'noch 2'],[7.5,'noch 2, vielleicht 3'],[7,'noch 3'],[6.5,'noch 3, vielleicht 4'],[6,'noch 4 oder mehr']];
let auf=null;
const zahl=(x,max)=>{const n=parseFloat(String(x).replace(',','.'));return n>=0&&n<=max?n:null},satzOk=s=>s&&s.ok&&s.w>0,sTxt=s=>(s.kg?`${s.w}×${num(s.kg)} kg`:`${s.w} Wdh.`)+(s.rpe?` @${num(s.rpe)}`:'');
const istBank=n=>lift()[1].test(String(n||'').trim());
function alt140(e){return e?.kg&&!e.u?.bank?[{kg:e.kg,w:e.wdh||1,rpe:e.rir==null?null:10-e.rir,ok:true}]:null}
function uebVon(d,k,T){const e=S.ergebnis[d],u=e?.u?.[k.id];if(u)return u;const a=k.id==='bank'&&alt140(e);return a?{n:'Bankdrücken',s:a}:null}
const leer=k=>k.s?Array.from({length:k.s[0]},()=>({kg:k.s[2],w:k.s[1],rpe:null,ok:false})):[{kg:null,w:null,rpe:null,ok:false}];
function schreib(d,D){const p='ergebnis/'+d,alt=S.ergebnis[d];S.ergebnis[d]=misch(JSON.parse(JSON.stringify(alt||{})),D);return put(alt?{p,t:'update',d:D}:{p,t:'set',d:S.ergebnis[d]}).catch(()=>{})}
const misch=(a,b)=>{for(const k in b)b[k]&&typeof b[k]==='object'&&!Array.isArray(b[k])?a[k]=misch(a[k]&&typeof a[k]==='object'?a[k]:{},b[k]):a[k]=b[k];return a};
function zuletzt(d,name){const ds=Object.keys(S.ergebnis).filter(x=>x<d).sort().reverse();for(const x of ds)for(const u of Object.values(S.ergebnis[x].u||{})){if(!u||String(u.n).toLowerCase()!==String(name).toLowerCase())continue;const s=u.s.filter(q=>satzOk(q)&&!q.warm);if(s.length)return`Zuletzt am ${kurz(x)} ${s.map(sTxt).join(', ')}`}return''}
const haken=()=>sv('svg',{viewBox:'0 0 24 24','aria-hidden':'true'},sv('path',{d:'M5 12.5l4.5 4.5L19 7.5',fill:'none',stroke:'currentColor','stroke-width':2.8,'stroke-linecap':'round','stroke-linejoin':'round'}));
function kachel(k,d,neu){const kraft=!!k.s||k.eigen,u=kraft?uebVon(d,k):null,t=kraft?null:S.ergebnis[d]?.t?.[k.id],ok=kraft?(u?.s||[]).filter(satzOk):null,da=kraft?ok.length>0:!!t?.ok,fertig=kraft?da&&u.s.every(satzOk):da,offen=auf===d+k.id,mal=()=>{hsig='';render()};
 const setzU=(s,n)=>schreib(d,{...(k.id==='bank'&&!S.ergebnis[d]?.u?.bank&&S.ergebnis[d]?.kg?{kg:null,wdh:null,rir:null}:{}),u:{[k.id]:{n:n??u?.n??k.n,s}}});
 const gleich=k.s&&ok&&!ok.some(s=>s.warm)&&ok.length===k.s[0]&&ok.every(s=>s.w===k.s[1]&&(k.s[2]==null||s.kg===k.s[2]));
 const warM=()=>{const g=ok.filter(s=>!s.warm),w=ok.length-g.length;return[g.map(sTxt).join(', '),w?`${w} ${w===1?'Aufwärmsatz':'Aufwärmsätze'}`:''].filter(Boolean).join(', dazu ')};
 const kopf=el('button',{class:'kopf','aria-expanded':String(offen),onclick:()=>{auf=offen?null:d+k.id;mal()}},el('span',{class:'kn'},k.eigen?'Eigene Übung':k.n),el('b',{},k.eigen?u?.n||'Übung':k.a),k.b&&(!da||offen)?el('small',{},k.b):'',da?el('small',{class:'ist'},kraft?(gleich&&!ok.some(s=>s.rpe)?'Gemacht wie geplant':'Gemacht: '+(u.n&&u.n!==k.n&&!k.eigen?u.n+' ':'')+warM()):t.txt||t.km?`Gemacht: ${[t.txt,t.km&&`${num(t.km)} km${t.zeit?' in '+mmss(t.zeit):''}`].filter(Boolean).join(', ')}${t.rpe?` @${num(t.rpe)}`:''}`:`Gemacht wie geplant${t.rpe?` @${num(t.rpe)}`:''}`):'');
 const tick=el('button',{class:'tick','aria-pressed':String(fertig),'aria-label':`${k.eigen?u?.n||'Übung':k.n}: ${fertig?'Bestätigung aufheben':'wie geplant bestätigen'}`,onclick:()=>{
  if(kraft){const s=(u?.s||leer(k)).map(q=>({...q}));if(fertig)s.forEach(q=>q.ok=false);else{if(s.some(q=>!q.w)){auf=d+k.id;mal();return say('Trag zuerst die Wiederholungen ein.')}s.forEach(q=>q.ok=true)}setzU(s)}else schreib(d,{t:{[k.id]:{ok:!fertig,n:k.n}}});mal()}},haken());
 const o=el('div',{class:'kach'+(da?' da':'')},el('div',{class:'kz'},kopf,tick));if(offen)o.append(kraft?saetze(k,d,u,setzU,mal):anders(k,d,t,mal));return o}
const rpeWahl=(v,f,name)=>{const b=el('span',{class:'rz'+(v?'':' leer')},v?num(v):'RPE'),s=el('select',{'aria-label':name,'data-e':'rpe',onchange:()=>{const n=s.value===''?null:+s.value;b.textContent=n?num(n):'RPE';b.classList.toggle('leer',!n);s.blur();f(n)}},el('option',{value:''},'RPE weglassen'),...RPE.map(([n,x])=>el('option',{value:String(n)},`${num(n)}: ${x}`)));s.value=v?String(v):'';return el('span',{class:'rpe'},b,s)};
function saetze(k,d,u,setzU,mal){const s=(u?.s||leer(k)).map(q=>({...q})),box=el('div',{class:'saetze'}),ruf=()=>setzU(s.map(q=>({...q})),nm?nm.value.trim()||k.n:undefined);
 const eig=k.id!==lid(),nm=eig?el('input',{type:'text',class:'uname',maxlength:'40',list:'uebungen','data-e':'name','aria-label':'Name der Übung',onchange:()=>ruf()}):null;if(nm)nm.value=u?.n||k.n;
 const z=zuletzt(d,u?.n||k.n);if(nm)box.append(el('label',{class:'small'},'Übung',nm));if(z)box.append(el('p',{class:'small'},z));
 const E=S.ergebnis[d];if(k.id==='bank'&&E?.kg&&E.u?.bank)box.append(el('p',{class:'small'},`Früherer Eintrag: ${E.wdh||1}×${num(E.kg)} kg. Er zählt für dein geschätztes Maximum. `,el('button',{class:'klein',onclick:()=>{schreib(d,{kg:null,wdh:null,rir:null});mal()}},'Entfernen')));
 box.append(el('div',{class:'satz kopfz','aria-hidden':'true'},...['Satz','kg','Wdh.','RPE',''].map(x=>el('span',{},x))));let nr=0;
 s.forEach((q,i)=>{const lb=q.warm?'Aufwärmsatz':`Satz ${++nr}`,feld=(f,max,mode)=>{const e=el('input',{type:'text',inputmode:mode,'data-e':f,'aria-label':`${lb}: ${f==='kg'?'Kilogramm':'Wiederholungen'}`,placeholder:'–',onfocus:()=>e.select(),onchange:()=>{const v=e.value.trim()===''?null:zahl(e.value,max);if(e.value.trim()!==''&&v==null){e.value=q[f]==null?'':num(q[f]);return say('Bitte eine Zahl eintragen.')}q[f]=f==='w'&&v!=null?Math.round(v):v;e.value=q[f]==null?'':num(q[f]);if(f==='w'&&!q.w)q.ok=false;ruf()}});e.value=q[f]==null?'':num(q[f]);return e};
  const art=el('select',{'aria-label':`${lb}: Art`,onchange:()=>{if(art.value==='x')s.splice(i,1);else q.warm=art.value==='w';if(!s.length)s.push({kg:null,w:null,rpe:null,ok:false});art.blur();ruf();mal()}},el('option',{value:'a'},'Arbeitssatz'),el('option',{value:'w'},'Aufwärmsatz'),el('option',{value:'x'},'Satz löschen'));art.value=q.warm?'w':'a';
  const kgF=feld('kg',500,'decimal'),wF=feld('w',100,'numeric');
  const ab=el('button',{class:'tick','aria-pressed':String(!!q.ok),'aria-label':`${lb} erledigt`,onclick:()=>{if(!q.w&&!q.ok){wF.focus();return say('Trag zuerst die Wiederholungen ein.')}q.ok=!q.ok;ruf();mal()}},haken());
  box.append(el('div',{class:'satz'+(q.ok?' ok':'')},el('span',{class:'rpe nr'+(q.warm?' w':'')},el('span',{class:'rz'},q.warm?'W':String(nr)),art),kgF,wF,rpeWahl(q.rpe,n=>{q.rpe=n;ruf()},`${lb}: RPE`),ab))});
 box.append(el('div',{class:'row'},el('button',{onclick:()=>{const l=s.at(-1);s.push({kg:l?.kg??null,w:l?.w??null,rpe:null,ok:false});ruf();mal()}},'Satz hinzufügen'),k.eigen?el('button',{onclick:()=>{auf=null;schreib(d,{u:{[k.id]:null}});mal()}},'Übung entfernen'):''),el('p',{class:'small'},'Tippe auf die Satznummer für Aufwärmsatz oder Löschen.'));return box}
function anders(k,d,t,mal){const box=el('div',{class:'saetze'}),lauf=k.lauf,D=()=>({ok:true,n:k.n,txt:tx.value.trim(),rpe:rp,...(lauf?{km:zahl(km.value,200)||null,zeit:sek(ze.value)||null}:{})});let rp=t?.rpe||null;
 const tx=el('input',{type:'text',maxlength:'120',class:'uname','data-e':'txt',placeholder:k.a});tx.value=t?.txt||'';const km=el('input',{type:'text',inputmode:'decimal','data-e':'km',placeholder:'5'}),ze=el('input',{type:'text','data-e':'zeit',placeholder:'22:30'});km.value=t?.km?num(t.km):'';ze.value=t?.zeit?mmss(t.zeit):'';
 const sich=()=>{if(ze.value.trim()&&!sek(ze.value))return say('Bitte die Zeit als Minuten:Sekunden eintragen, zum Beispiel 22:30.');schreib(d,{t:{[k.id]:D()}});auf=null;document.activeElement?.blur();mal()};
 box.append(el('label',{class:'small'},'Was hast du stattdessen gemacht? Leer lassen, wenn es wie geplant war.',tx));
 if(lauf)box.append(el('div',{class:'ein'},el('label',{},'Strecke km',km),el('label',{},'Zeit',ze)),el('p',{class:'small'},'Zügige Läufe ab 3 km am Stück gehen in deinen Fortschritt ein.'));
 box.append(el('div',{class:'ein'},el('label',{},'Anstrengung (RPE)',rpeWahl(rp,n=>rp=n,'Anstrengung')),el('button',{class:'go',onclick:sich},'Speichern')));return box}
/* Nicht mehr geplante, aber eingetragene Kacheln bleiben sichtbar */
function kacheln(E,d){const L=[...(E||[])],e=S.ergebnis[d]||{},hat=new Set(L.map(k=>k.id));if(e.kg&&!hat.has('bank')&&!e.u?.bank)L.push({id:'bank',n:'Bankdrücken',a:'Nicht im Plan',b:'',s:[1,null,null]});
 for(const[id,u]of Object.entries(e.u||{}))if(u&&!hat.has(id))L.push(id==='bank'?{id,n:'Bankdrücken',a:'Nicht im Plan',b:'',s:[1,null,null]}:{id,n:u.n,a:'',b:'',eigen:1});
 for(const[id,t]of Object.entries(e.t||{}))if(t?.ok&&!hat.has(id))L.push({id,n:t.n||'Training',a:'Nicht im Plan',b:'',lauf:id==='lauf'});return L}
function erledigt(P){const ak=(S.vital[day]?.akt||[]).filter(a=>a.typ!=='walking');if(!ak.length)return'';
 const o=el('div',{class:'done'},el('h3',{},'Von Garmin'));
 for(const a of ak)o.append(el('p',{},`${TN(a.typ)}, ${a.min} min`+(a.km?`, ${num(a.km)} km`:'')+(a.t5?`, schnellste 5 km in ${mmss(a.t5)}`:''),...(a.ueb||[]).filter(u=>UN[u.n]).map(u=>el('span',{class:'small'},` · ${UN[u.n]} ${u.s===1?'1 Satz':u.s+' Sätze'}, bis ${num(u.kg)} kg`))));
 return o}
function plusU(d){const neu=o=>{auf=d+o.id;hsig='';render();$('training').querySelector('.saetze .uname')?.focus()};return el('div',{class:'row'},el('button',{id:'uplus',onclick:()=>{const id='x'+Date.now().toString(36);schreib(d,{u:{[id]:{n:'Neue Übung',s:[{kg:null,w:null,rpe:null,ok:false}]}}});neu({id})}},'Übung hinzufügen'),el('button',{id:'lplus',onclick:()=>{if(!S.ergebnis[d]?.t?.lauf?.ok)schreib(d,{t:{lauf:{ok:true,n:'Lauf'}}});neu({id:'lauf'})}},'Lauf hinzufügen'))}
const QS=[['gefuehl','Wie geht es dir heute?',['sehr gut','gut','mittel','schlecht','sehr schlecht']],
 ['krank','Fühlst du dich krank?',['nein','Schnupfen oder Halskratzen','Fieber, Husten oder Gliederschmerzen']],
 ['alkohol','Hast du gestern Alkohol getrunken?',['nein','1 bis 2 Getränke','3 oder mehr']],
 ['kater','Hast du Muskelkater?',['keinen','leicht','stark im Oberkörper','stark in den Beinen','überall stark']],
 ['schmerz','Tut dir beim Bewegen etwas weh?',['nein','ja']],
 ['stress','Wie viel Stress hast du gerade?',['wenig','mittel','viel']],
 ['zeit','Wie viel Zeit hast du heute fürs Training?',['wie geplant','höchstens 30 Minuten','keine']]];
const isRest=t=>/^(ruhetag|frei)$/i.test(t.trim());
/* 0 = wie geplant, 1 = etwas weniger, 2 = zurücknehmen */
function level(P,f,m){let l=f?{green:0,yellow:1,red:2}[f.c]:0;if(!m)return l;const up=/kraft|bank|boot|polo|schwimm|kajak|zirkel/i.test(P.t),leg=/lauf|interv|km|polo|zirkel|rad|kniebeug|kreuzheb/i.test(P.t)&&!/schwimm/i.test(P.t);
 if(m.krank===1||m.alkohol===2||m.stress===2||m.kater===4||m.kater===2&&up||m.kater===3&&leg)l=Math.max(l,1);
 if(m.gefuehl===3)l++;if(m.gefuehl===4)l=2;return Math.min(l,2)}
function advice(P,f,m){const t=P.t,easy=/locker|frei|kurz/i.test(t)&&!/interv|schwer|tempo/i.test(t),kraft=/kraft/i.test(t),swim=/schwimm/i.test(t);
 if(m?.krank===2)return{l:2,h:'Heute nicht trainieren',t:'Pause, bis Fieber, Husten und Gliederschmerzen weg sind. Danach mit einer lockeren Einheit wieder anfangen.',warn:true};
 if(isRest(t))return{l:0,h:'Ruhetag',t:'Pause wie geplant.',same:true};
 if(m?.zeit===2)return{l:0,h:'Heute frei',t:'Die Einheit fällt aus. Die nächsten Tage laufen wie geplant weiter.'};
 if(!f&&!m)return{l:0,h:'Noch keine Werte',t:'Nach Plan und nach Gefühl trainieren.',same:true};
 const l=level(P,f,m);let A;
 if(m?.krank===1)A=l===2?{h:'Heute pausieren',t:'Heute frei oder 20 Minuten spazieren. Morgen neu entscheiden.'}:{h:'Nur locker bewegen',t:'Höchstens 30 Minuten sehr locker, keine Intervalle und keine schweren Sätze. Wird es dabei schlechter, aufhören.'};
 else if(l===0)A={h:'Bereit für den Plan',t:'Training wie geplant.',same:true};
 else if(P.typ==='Einstieg')A=l===2?{h:'Mit dem Start noch warten',t:'Heute frei oder 20 Minuten spazieren.'}:{h:'Nur locker einsteigen',t:'20 bis 30 Minuten sehr locker. Kraft nur mit leichtem Gewicht und wenigen Sätzen.'};
 else if(l===1)A=easy||swim?{h:'Locker bleiben',t:'Wie geplant, aber wirklich locker.',same:true}:kraft?{h:'Etwas weniger Umfang',t:'Gewicht wie geplant, bei jeder Übung ein bis zwei Sätze weniger.'}:{h:'Etwas weniger Umfang',t:'Intensität wie geplant, etwa ein Drittel weniger Wiederholungen oder Zeit.'};
 else A=kraft?{h:'Heute zurücknehmen',t:'Nur leichte Technik, höchstens 30 Minuten. Die schwere Einheit um ein bis zwei Tage verschieben.'}:{h:'Heute zurücknehmen',t:'30 Minuten sehr locker oder frei. Die harte Einheit um ein bis zwei Tage verschieben.'};
 if(m?.zeit===1&&l<2&&m.krank!==1&&P.typ!=='Einstieg'){A.t+=kraft?' In 30 Minuten: aufwärmen, die Hauptübung, den Rest weglassen.':' In 30 Minuten: kurz aufwärmen, einen Teil des Hauptteils, auslaufen.';A.same=false}
 if(m?.schmerz===1){A.t+=` Alles weglassen, was ${m.wo?'die schmerzende Stelle ('+m.wo+')':'die schmerzende Stelle'} belastet.`;A.same=false}
 return{l,...A}}
function why(f,m){const o=[];if(f&&f.zh<-1){const g=[m?.krank&&'der Infekt',m?.alkohol&&'der Alkohol von gestern',m?.stress===2&&'der Stress'].filter(Boolean);
  o.push(g.length?`Die niedrige HRV kann durch ${g.join(' und ').replaceAll('der ','den ')} kommen.`:m?'Deine Antworten erklären die niedrige HRV nicht. Eine einzelne Nacht sagt wenig aus.':'')}
 return o.filter(Boolean).join(' ')}
const answers=m=>[m.gefuehl==null?'':`Befinden ${QS[0][2][m.gefuehl]}`,m.krank?QS[1][2][m.krank]:m.krank===0?'nicht krank':'',m.alkohol==null?'':m.alkohol?QS[2][2][m.alkohol]+' Alkohol':'kein Alkohol',m.kater?'Muskelkater '+QS[3][2][m.kater]:'',m.schmerz?'Schmerzen'+(m.wo?' ('+m.wo+')':''):'',m.stress==null?'':QS[5][2][m.stress]+(m.stress===1?'mäßig':'')+' Stress',m.zeit?'Zeit: '+QS[6][2][m.zeit]:''].filter(Boolean).join(', ').replace('mittelmäßig Stress','mittlerer Stress');
/* Morgenfragen: einmal pro Tag beim ersten Öffnen */
let ciDay=null,ciEdit=false;
function checkin(){const T=today(),c=$('checkin'),m=S.morgen[T],show=ready.morgen&&day===T&&(ciEdit||!m||m.offen);if(!show){c.hidden=true;ciDay=null;return}
 if(ciDay===T){c.hidden=false;return}ciDay=T;const a=m&&!m.skip?{...m}:{},go=el('button',{class:'go',id:'cisave'},'Fertig'),lock=()=>go.disabled=a.gefuehl==null||a.krank==null,teil=()=>{const d={am:new Date().toISOString(),offen:true};for(const[k]of QS)if(a[k]!=null)d[k]=a[k];if(a.schmerz===1&&a.wo)d.wo=a.wo;put({p:'morgen/'+T,t:'set',d}).catch(()=>{})};
 const send=async d=>{ciEdit=false;await run([{p:'morgen/'+T,t:'set',d}],[m&&!m.offen?{p:'morgen/'+T,t:'set',d:m}:{p:'morgen/'+T,t:'delete'}],d.skip?'':'Deine Antworten sind im Vorschlag berücksichtigt.');hsig='';render()};
 const wo=el('input',{type:'text',maxlength:'60',placeholder:'Wo?','aria-label':'Wo tut es weh?',oninput:e=>a.wo=e.target.value.trim(),onchange:()=>teil()});wo.value=a.wo||'';wo.hidden=a.schmerz!==1;
 const qs=QS.map(([k,q,o])=>{const bs=o.map((x,i)=>el('button',{type:'button','data-q':k,'aria-pressed':String(a[k]===i),onclick:()=>{a[k]=i;bs.forEach((b,j)=>b.setAttribute('aria-pressed',String(i===j)));if(k==='schmerz')wo.hidden=i!==1;lock();teil()}},x));return el('fieldset',{class:'q'},el('legend',{},q),el('div',{},...bs),...(k==='schmerz'?[wo]:[]))});
 go.onclick=()=>{const d={am:new Date().toISOString()};for(const[k]of QS)if(a[k]!=null)d[k]=a[k];if(a.schmerz===1&&a.wo)d.wo=a.wo;send(d)};lock();
 c.replaceChildren(el('h2',{},new Date().getHours()<11?'Guten Morgen'+(P0().name?', '+P0().name:''):'Kurzer Check für heute'),el('p',{class:'small'},'Die ersten beiden Fragen reichen. Alles andere macht den Vorschlag genauer.'),el('div',{class:'qs'},...qs),el('div',{class:'row'},go,el('button',{id:'ciskip',onclick:()=>send(m&&!m.offen?m:{skip:true,am:new Date().toISOString()})},m&&!m.offen?'Abbrechen':'Heute überspringen')));c.hidden=false}
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&asked&&day&&day<today()&&seen!==today()){seen=today();day=today();hsig='';render()}});let seen=iso(new Date());
const NS='http://www.w3.org/2000/svg',sv=(t,a,...k)=>{const e=document.createElementNS(NS,t);for(const n in a)e.setAttribute(n,a[n]);e.append(...k);return e};
function ring(p,col,val,unit,name,sub){const C=2*Math.PI*86;const o=sv('svg',{viewBox:'0 0 200 200','aria-hidden':'true'},sv('circle',{cx:100,cy:100,r:86,fill:'none',stroke:'#2d3439','stroke-width':13}));if(p>0)o.append(sv('circle',{cx:100,cy:100,r:86,fill:'none',stroke:col,'stroke-width':13,'stroke-dasharray':`${C*Math.min(p,1)} ${C}`}));
 return el('div',{class:'ring card'},el('div',{class:'in'},o,el('div',{class:'mid'},el('b',{},val,unit?el('small',{},unit):''),el('span',{},name))),el('p',{},sub))}
function spark(d,f,col){const v=[];for(let i=27;i>=0;i--)v.push(S.vital[plus(d,-i)]?.[f]??null);const n=v.filter(x=>x!=null);if(n.length<2)return el('span');const lo=Math.min(...n),hi=Math.max(...n),y=x=>30-(x-lo)/((hi-lo)||1)*26;let p='',pen=false;v.forEach((x,i)=>{if(x==null){pen=false;return}p+=(pen?'L':'M')+(i*88/27+2).toFixed(1)+' '+y(x).toFixed(1);pen=true});
 const g=sv('svg',{viewBox:'0 0 92 34','aria-hidden':'true'},sv('path',{d:p,fill:'none',stroke:col,'stroke-width':1.8,'stroke-linejoin':'round'}));if(v[27]!=null)g.append(sv('circle',{cx:90,cy:y(v[27]),r:2.6,fill:'#fff'}));return g}
function heute(){const T=today(),ks=Object.keys(S.vital).sort(),last=ks.filter(k=>k<=T).at(-1);if(!day)day=T;checkin();
 const ns=JSON.stringify([day,T,S.vital[day],ks.length,last,S.wochen[mon(day)],S.wochen[mon(plus(day,1))],S.mesos[S.wochen[mon(day)]?.meso]?.tage,S.vital[last],S.morgen[day],S.ergebnis[day],auf,S.wochen[weeks()[0]],S.ziele]);if(ns===hsig||($('coach').contains(document.activeElement)||$('training').contains(document.activeElement))&&(document.activeElement.dataset?.p||document.activeElement.dataset?.e))return;hsig=ns;
 const v=S.vital[day]||{},f=form(day),m=S.morgen[day]?.skip||S.morgen[day]?.gefuehl==null&&S.morgen[day]?.krank==null?null:S.morgen[day],LC=['var(--green)','var(--yellow)','var(--red)'],col={green:'var(--green)',yellow:'var(--yellow)',red:'var(--red)'};
 $('dname').textContent=(day===T?'Heute, ':day===plus(T,-1)?'Gestern, ':'')+WT[pd(day).getDay()]+' '+kurz(day);$('dnext').disabled=day>=T;$('dprev').disabled=!ks.length||day<=ks[0];
 const w=mon(day),W=S.wochen[w],ih=W?istOf(w)||0:Math.round([0,1,2,3,4,5,6].reduce((a,i)=>a+train(plus(day,-i)),0)/6)/10;
 $('rings').replaceChildren(ring(f?f.p/100:0,f?col[f.c]:'',f?String(f.p):'–',f?'%':'','Erholung',f?{green:'Erholung gut',yellow:'Erholung mittel',red:'Erholung schlecht'}[f.c]:'Erholung: keine Werte'),
  ring((v.score||0)/100,'var(--sleep)',v.score!=null?String(v.score):'–','','Schlaf',v.score!=null?`Schlafwert von Garmin${v.schlaf?`, ${hm(v.schlaf)} Stunden`:''}`:'Schlafwert: noch keiner'),
  ring(W?.stunden?ih/W.stunden:0,'var(--blue)',num(ih),'h','Training',W?`Training diese Woche, Plan ${num(W.stunden||0)} Stunden`:'Training in den letzten 7 Tagen'));
 let pd0=day,P=dayPlan(day);if(!P&&day>=plus(T,-1)&&weeks()[0]>day){pd0=weeks()[0];P=dayPlan(pd0)}
 const c=$('coach'),kids=[];
 if(P){const ahead=pd0!==day,A=advice(P,f,m),fresh=(f||m)&&(day===T||ahead);kids.push(el('h3',{},(ahead?'Planstart, ':'Einheit am ')+WT[pd(pd0).getDay()]+' '+kurz(pd0)),el('p',{class:'st',style:f||m?`color:${LC[A.l]}`:''},A.h));
  const dl=el('dl',{},el('div',{},el('dt',{},'Geplant'),el('dd',{},P.t,P.det&&!/^(ruhetag|frei)$/i.test(P.t)?el('small',{},P.det):'')));
  if(P.anp)dl.append(el('div',{},el('dt',{},'Angepasst'),el('dd',{},F('wochen/'+P.w,'anp.'+P.k,'area',{al:'Angepasste Einheit'}))));else dl.append(el('div',{},el('dt',{},'Vorschlag'),el('dd',{},A.t,ahead&&f?el('small',{},'Mit den Werten vom Morgen neu prüfen.'):'')));
  if(f)dl.append(el('div',{},el('dt',{},'Grund'),el('dd',{},`HRV ${v.hrv} ms, üblich sind etwa ${Math.round(f.hm)}. Ruhepuls ${v.rhr}, üblich ${Math.round(f.rm)}.`,why(f,m)?el('small',{},why(f,m)):'')));else if(day===T&&m)dl.append(el('div',{},el('dt',{},'Grund'),el('dd',{},'Nur deine Antworten. Die Garmin-Werte von heute fehlen noch.')));
  if(m)dl.append(el('div',{},el('dt',{},'Deine Antworten'),el('dd',{},answers(m))));
  kids.push(dl);const q='wochen/'+P.w,set=(x,t)=>run([{p:q,t:'update',d:{anp:{[P.k]:x},...stamp()}}],[{p:q,t:'update',d:{anp:{[P.k]:P.anp||null}}}],t);
  if(P.anp)kids.push(el('div',{class:'row'},el('button',{onclick:()=>set(null,'Es gilt wieder der ursprüngliche Plan.')},'Wieder wie geplant')));
  else if(!A.same&&fresh)kids.push(el('div',{class:'row'},el('button',{class:'go',id:'take',onclick:()=>set(A.t,'Der Vorschlag steht jetzt im Plan.')},'Vorschlag übernehmen')));
  if(A.warn)kids.push(el('p',{class:'small',style:'margin-top:14px'},'Brustschmerz, Herzstolpern oder Atemnot ärztlich abklären lassen.'));else if(P.typ==='Einstieg')kids.push(el('p',{class:'small',style:'margin-top:14px'},'Mit Fieber, Gliederschmerzen oder starker Müdigkeit nicht trainieren, auch bei guten Werten.'));
 }else kids.push(el('h3',{},'Einheit'),el('p',{class:'st'},'Kein Plan für diesen Tag'));
 if(day===T&&S.morgen[T]&&!S.morgen[T].offen&&!ciEdit)kids.push(el('div',{class:'row'},el('button',{id:'ciedit',onclick:()=>{ciEdit=true;ciDay=null;checkin();$('checkin').scrollIntoView({block:'center'})}},m?'Antworten ändern':'Morgenfragen beantworten')));
 c.replaceChildren(...kids);
 {const T0=$('training');if(!T0.contains(document.activeElement)||document.activeElement.tagName==='BUTTON'){if(P){const A=advice(P,f,m),E=einheit(P,A,m);T0.replaceChildren(el('h3',{},pd0!==day?`Dein erstes Training, ${WT[pd(pd0).getDay()]} ${kurz(pd0)}`:day===T?'Dein Training heute':'Training am '+kurz(day)),el('h2',{},E?P.t:A.h),E?'':el('p',{},A.t),pd0===day?el('div',{class:'steps'},...kacheln(E,day).map(k=>kachel(k,day))):E?el('div',{class:'steps'},...E.map(k=>el('div',{class:'kach'},el('div',{class:'kz'},el('div',{class:'kopf'},el('span',{class:'kn'},k.n),el('b',{},k.a),k.b?el('small',{},k.b):''))))):'',pd0===day?plusU(day):'',m?el('p',{class:'small',style:'margin-top:10px'},A.l||m.zeit||m.krank?'Angepasst an deine Antworten und deine Erholung.':'Deine Antworten und Werte passen zum Plan.'):day===T&&!S.morgen[T]?el('p',{class:'small',style:'margin-top:10px'},'Beantworte die Fragen oben, dann passt sich das Training an.'):'',pd0===day?erledigt(P):'');T0.hidden=false}else{const K=kacheln(null,day);T0.replaceChildren(el('h3',{},day===T?'Dein Training heute':'Training am '+kurz(day)),el('div',{class:'steps'},...K.map(k=>kachel(k,day))),plusU(day),erledigt(null));T0.hidden=false}}}
 const R=(n,f,u,co,dg=0)=>{const b=base(day,f),x=v[f];return el('div',{class:'vit'},el('span',{},n),spark(day,f,co),el('div',{},el('b',{},x==null?'–':f==='schlaf'?hm(x):num(x)+u),el('small',{},b?'üblich '+(f==='schlaf'?hm(b.m):num(b.m.toFixed(dg))):'')))};
 $('vitals').replaceChildren(R('HRV nachts','hrv',' ms','var(--teal)'),R('Ruhepuls','rhr','','var(--red)'),R('Schlafdauer','schlaf','','var(--sleep)'),R('Atemzüge pro Minute','atem','','var(--sleep)'),R('Stress','stress','','var(--yellow)'),R('Body Battery, Höchstwert','bb','','var(--blue)'));
 const end=day>=plus(T,-13)?T:plus(day,6)>T?T:plus(day,6),ds=[];for(let i=13;i>=0;i--)ds.push(plus(end,-i));const mx=Math.max(90,...ds.map(train));
 $('days').replaceChildren(...ds.map(d=>{const g=form(d),m=train(d);return el('button',{'aria-pressed':String(d===day),'aria-label':`${kurz(d)}: Erholung ${g?g.p+' Prozent':'ohne Wert'}, Training ${m} Minuten`,title:`${kurz(d)}: ${g?g.p+' %':'kein Wert'}, ${m} min`,onclick:()=>{day=d;heute()}},g?String(g.p):'–',el('i',{},el('u',{style:`height:${g?g.p*.96:2}px;background:${g?col[g.c]:'#3a444a'}`})),el('em',{},el('u',{style:`height:${m?Math.max(4,m/mx*46):0}px`})),String(pd(d).getDate()))}));
}
$('dprev').onclick=()=>{day=plus(day,-1);heute()};$('dnext').onclick=()=>{day=plus(day,1);heute()};
/* Garmin: der eigene Server holt die Werte, sobald die Seite geöffnet wird */
const info=(t,c)=>{$('syncinfo').textContent=t;$('syncinfo').style.color=c};
const GF={schluessel:'Garmin nimmt deinen Schlüssel nicht mehr an. Trag unter „Mehr“ einen neuen ein.',kein_schluessel:'Trag unter „Mehr“ deinen Garmin-Schlüssel ein.',zuviel:'Garmin lässt gerade keine weiteren Abrufe zu. Versuch es später noch einmal.',garmin:'Garmin antwortet gerade nicht. Versuch es später noch einmal.'};
let holt=false;
function stand(){const b=$('gholen');b.hidden=!tp.garmin;b.disabled=holt;if(!tp.garmin)return info('Ohne Garmin. Unter „Mehr“ kannst du deinen Schlüssel eintragen.','var(--dim)');if(holt)return;
 const e=S.sync.garmin;if(!e?.zeit)return info('Noch kein Abruf von Garmin.','var(--dim)');const d=iso(new Date(e.zeit)),w=d===today()?'heute':d===plus(today(),-1)?'gestern':kurz(d);
 e.ergebnis==='ok'?info(`Garmin-Stand: ${w}, ${new Date(e.zeit).toTimeString().slice(0,5)} Uhr.`,'var(--dim)'):info(GF[e.code]||GF.garmin,'var(--yellow)')}
/* Rückwärts in Wochenstücken, damit die neuesten Werte zuerst da sind. Beim ersten Mal fünf Wochen. */
async function abrufen(ganz){if(holt||!tp.garmin)return;holt=true;stand();const T=today(),ks=Object.keys(S.vital).filter(k=>S.vital[k].hrv!=null||S.vital[k].rhr!=null).sort();
 const ab=ganz||ks.length<14||ks.at(-1)<plus(T,-34)?plus(T,-34):plus(ks.at(-1),-2),st=[];for(let b=T;b>=ab;b=plus(b,-7))st.push([plus(b,-6)<ab?ab:plus(b,-6),b]);let f=null;
 for(const[i,[von,bis]]of st.entries()){info(st.length>1?`Garmin wird geladen, ${i+1} von ${st.length} …`:'Garmin wird geladen …','var(--dim)');try{await tp.holen(von,bis)}catch(e){f=e.code;break}}
 holt=false;stand();if(f)info(GF[f]||GF.garmin,'var(--yellow)')}
$('gholen').onclick=()=>abrufen();tp.abrufen=abrufen;
const faellig=()=>{const z=S.sync.garmin?.zeit;if(tp.garmin&&(!z||Date.now()-new Date(z)>18e5))abrufen()};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&asked)faellig()});
/* Reiter */
function tab(){const t=['plan','ziele','mehr'].includes(location.hash.slice(1))?location.hash.slice(1):'heute';for(const x of['heute','plan','ziele','mehr']){$('v-'+x).hidden=x!==t;const a=document.querySelector(`nav a[href="#${x}"]`);x===t?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current')}if(t==='plan')render()}
addEventListener('hashchange',()=>{flush();tab();scrollTo(0,0)});
function render(force){
 if(!['phasen','mesos','wochen','ziele'].every(k=>ready[k]))return;
 const M=mesos();if(!M.length){$('empty').hidden=false;$('app').hidden=true;$('empty').textContent='Hier ist noch kein Plan gespeichert.';return}
 $('empty').hidden=true;$('app').hidden=false;heute();fort();setTimeout(mitziehen,0);
 if(!M.some(m=>m.id===sel)){const t=iso(new Date());sel=(M.find(m=>t<plus(m.w.at(-1),7))||M.at(-1)).id;selW=null}
 chart();
 if(!scrolled){scrolled=true;const x=weeks().findIndex(w=>iso(new Date())<plus(w,7));if($('v-plan').hidden)scrolled=false;else $('sc').scrollLeft=Math.max(0,x/weeks().length*$('chart').offsetWidth-60)}
 const ns=JSON.stringify([sel,selW,M,S.mesos[sel]?.phase,Object.keys(S.phasen),Object.keys(S.ziele),M.map(m=>S.mesos[m.id]?.phase),weeks().map(w=>['Test','Wettkampf'].includes(S.wochen[w].typ))]),ae=document.activeElement,typing=ae?.dataset?.p;
 if(ns!==sig&&(force||!typing)){for(const e of[...timers.keys()])save(e);sig=ns;detail(M);goals()}
 else for(const e of document.querySelectorAll('[data-p]')){if(e===ae||timers.has(e)||pending.has(e.dataset.p)||e.classList.contains('bad'))continue;const v=get(e.dataset.p,e.dataset.f),t=e.dataset.kind==='num'?num(v):String(v??'');if(e.value!==t)e.value=t}
 document.querySelectorAll('[data-von]').forEach(e=>e.textContent=vt(e.dataset.von));
 document.querySelectorAll('[data-typ]').forEach(e=>{const t=S.wochen[e.dataset.typ]?.typ;if(TYP.includes(t))e.className='t-'+t});
 const i=M.findIndex(m=>m.id===sel);$('prev').textContent=i>0?'← '+mname(M[i-1].id):'';$('next').textContent=i<M.length-1?mname(M[i+1].id)+' →':'';$('prev').disabled=i<1;$('next').disabled=i>=M.length-1}
const step=n=>{const M=mesos(),i=M.findIndex(m=>m.id===sel);if(M[i+n])go(M[i+n].id)};
$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
tab();
(async()=>{db=tp.db;
 const late=setTimeout(()=>{$('empty').textContent='Der Plan ist gerade nicht erreichbar. Die Seite versucht es weiter.';$('state').textContent='Vielleicht nicht aktuell'},10000);
 for(const c of Object.keys(S))db.collection(c).limit(1000).onSnapshot(q=>{
  if(q.metadata.fromCache&&!ready[c]&&q.empty)return;
  S[c]=Object.fromEntries(q.docs.map(d=>[d.id,d.data()]));ready[c]=true;
  if(Object.keys(S).every(k=>ready[k])){clearTimeout(late);state();if(!asked){asked=true;setTimeout(faellig,0)}}
  if(c==='sync')stand();render()},()=>{if(['vital','morgen','ergebnis','sync'].includes(c)){ready[c]=true;render();return}clearTimeout(late);$('state').textContent='Verbindung verloren. Bitte Seite neu laden.';if(!ready[c])$('empty').textContent='Der Plan konnte nicht geladen werden.'})})();
