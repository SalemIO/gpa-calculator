(() => {
'use strict';
const M=window.GradeMath, $=id=>document.getElementById(id);
const ALL=window.TermReader?.all||'All semesters';
const storeKey='gradebook:calculator:v1';
const empty=()=>({name:'',credits:'',grade:''});
function example(scale=M.standard){
  return {example:true,priorGpa:'3.20',priorHours:'50',scale:[...scale],courses:[
    {name:'Web Development',credits:'4',grade:'A'},
    {name:'Statistics',credits:'3',grade:'B+'},
    {name:'Design Studio',credits:'3',grade:'A-'},
    {name:'Public Speaking',credits:'3',grade:'B'}
  ]};
}
function blank(scale){
  return {example:false,priorGpa:'',priorHours:'',scale:[...scale],courses:Array.from({length:4},empty)};
}
function read(){
  try{
    const s=JSON.parse(localStorage.getItem(storeKey));
    if(s && M.scaleValid(s.scale) && typeof s.priorGpa==='string' && typeof s.priorHours==='string' &&
       Array.isArray(s.courses) && s.courses.length>0 && s.courses.every(c=>c && typeof c.name==='string' &&
       typeof c.credits==='string' && ['',...M.skipped,...M.letters].includes(c.grade))) return s;
  }catch{}
  return example();
}
function persist(){
  try{
    localStorage.setItem(storeKey,JSON.stringify(state));
    $('privacy').textContent='Saved in this browser only';
  }catch{
    $('privacy').textContent='Changes last until you close or reload this tab';
  }
}
let state=read(), result, backup, undoTimer, liveTimer;
function applyTheme(dark){
 const root=document.documentElement;
 if(root)root.dataset.theme=dark?'dark':'light';
 const button=$('themeBtn');
 button.setAttribute('aria-label',dark?'Switch to light mode':'Switch to dark mode');
 button.title=dark?'Light mode':'Dark mode';
}
let dark=false;
try{dark=localStorage.getItem('gradebook:theme')==='dark';}catch{}
applyTheme(dark);
$('themeBtn').onclick=()=>{
 dark=!dark;applyTheme(dark);
 try{localStorage.setItem('gradebook:theme',dark?'dark':'light');}catch{}
};
const fixed=(v,n=2)=>v==null?'—':new Intl.NumberFormat('en-US',{useGrouping:false,minimumFractionDigits:n,maximumFractionDigits:n}).format(v);
const fmt=(v,min=0)=>new Intl.NumberFormat('en-US',{useGrouping:false,minimumFractionDigits:min,maximumFractionDigits:6}).format(v);
const gpa=v=>fixed(v,state.term?3:2);
const plural=(n,a,b=a+'s')=>n+' '+(n===1?a:b);
function hiddenText(id,s){
 const el=$(id);
 el.textContent=s;
 el.hidden=!s;
}
function mark(el,v){if(v)el.setAttribute('aria-invalid','true');else el.removeAttribute('aria-invalid');}
function svg(tag,attrs,parent){
 const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
 Object.entries(attrs).forEach(([key,value])=>n.setAttribute(key,value));
 parent.append(n);
}
for(let i=0;i<=40;i++){
 const t=i*Math.PI/40, len=i%5===0?10:5;
 svg('line',{x1:160-115*Math.cos(t),y1:152-115*Math.sin(t),x2:160-(115-len)*Math.cos(t),y2:152-(115-len)*Math.sin(t),'stroke-width':i%5===0?1.7:1.2,opacity:i%5===0?.77:.44},$('ticks'));
}
for (let i=0;i<22;i++){
 svg('path',{d:'M '+(200+7*i)+' -20 Q '+(250+6*i)+' '+(63-i*2)+' '+(430+i*3)+' '+(95+i*7)},$('art'));
 svg('path',{d:'M -20 '+(135+i*7)+' C '+(45-i*3)+' '+(238+i*2)+' '+(64-i*2)+' '+(40+13*i)+' '+(129-i*4)+' 458'},$('art'));
}
function hideUndo(){
  clearTimeout(undoTimer);
  backup=null;
  $('undoPanel').hidden=true;
}
function remember(message){
  backup=JSON.stringify(state);
  $('undoText').textContent=message;
  $('undoPanel').hidden=false;
  clearTimeout(undoTimer);
  undoTimer=setTimeout(hideUndo,10000);
}
$('dismiss').onclick=hideUndo;
$('undo').onclick=()=>{
 if(!backup)return;
 state=JSON.parse(backup);
 hideUndo();
 build();
 $('reset').focus();
};
const hasData=()=>state.priorHours.trim() || state.priorGpa.trim() || state.courses.some(c=>c.name.trim()||c.credits.trim()||c.grade);
$('reset').onclick=()=>{
 if(hasData()){
   remember(state.example && !state.edited?'Example cleared':'All entries cleared');
   state=blank(state.scale);
 }else{
   remember('Example loaded');
   state=example(state.scale);
 }
 build();
};
function displayGrade(row,letter){
 const tag=row.querySelector('.grade');
 tag.textContent=letter==='EX'?'Excl.':letter.replace('-','−')||'Pick';
 tag.dataset.grade=letter[0]||'';
}
function grouped(courses){
 const groups=new Map();
 for(const c of courses){
   const term=c.term||'Unassigned';
   if(!groups.has(term))groups.set(term,[]);
   groups.get(term).push(c);
 }
 return groups;
}
const combined=()=>state.term===ALL;
const mainTitle=()=>combined()?'Combined GPA':'Semester GPA';
const registeredHours=courses=>courses.reduce((sum,c)=>sum+(M.number(c.credits,2,9999.99)||0),0);
function termResults(){
 const totals=new Map();
 if(combined()){
   for(const [name,courses] of grouped(state.courses)){
     const result=M.calculate({courses,scale:state.scale,priorGpa:'',priorHours:''});
     totals.set(name,{...result,registered:registeredHours(courses)});
   }
 }
 return totals;
}
function termSummary(r){
 if(r.semester===null)return plural(Number(fmt(r.registered)),'credit')+' · '+(r.pending?'Awaiting grades':'No GPA credits');
 const credits=r.hours<r.registered?fmt(r.hours)+' of '+fmt(r.registered)+' credits':plural(r.hours,'GPA credit');
 return credits+' · GPA '+gpa(r.semester);
}
function makeRow(c,i){
 const row=$('course').content.firstElementChild.cloneNode(true);
 const name=row.querySelector('.name'), hours=row.querySelector('.hours'), grade=row.querySelector('select');
 const num=(combined()?c.term+' · ':'')+'Course '+(i+1);
 if(combined()&&(!i||state.courses[i-1].term!==c.term)){
   const heading=el('h3',c.term,'termHeading');
   row.termStats=el('span');
   heading.append(row.termStats);
   row.replaceChildren(heading,...row.children);
 }
 name.setAttribute('aria-label',num+' name (optional)');
 hours.setAttribute('aria-label',num+' credit hours');
 grade.setAttribute('aria-label',num+' grade');
 row.querySelector('output').setAttribute('aria-label',num+' quality points');
 row.querySelector('button').setAttribute('aria-label','Remove course '+(i+1));
 name.placeholder=i===0?'e.g. Algebra':'Course '+(i+1);
 name.value=c.name;name.title=c.name;
 hours.value=c.credits;
 grade.add(new Option('Pick grade',''));
 M.letters.forEach((v,k)=>grade.add(new Option(v+'  ·  '+fixed(state.scale[k]),v)));
 const group=document.createElement('optgroup');
 group.label='Excluded from GPA';
 ['W · Withdrawn','P · Pass','I · Incomplete','Exclude'].forEach((v,k)=>group.append(new Option(v,M.skipped[k])));
 grade.append(group);
 grade.value=c.grade;
 displayGrade(row,c.grade);
 const edit=e=>{
  if(c[e.target.dataset.field]===e.target.value) return;
  hideUndo();
  if (state.example) state.coursesEdited=state.edited=true;
  c[e.target.dataset.field]=e.target.value;
  if(e.target===name)name.title=c.name;
  if(e.target===grade) displayGrade(row,c.grade);
  update();
 };
 row.addEventListener('input',edit);
 grade.addEventListener('change',edit);
 row.querySelector('.remove').onclick=()=>{
  remember('Course removed');
  state.courses.splice(i,1);
  if (state.example) state.coursesEdited=state.edited=true;
  if(!state.courses.length){
    state.courses.push(empty());
    if(combined()){state.term='';state.portalGpa='';state.history=false;}
  }
  if(!hasData()) state.example=false;
  build();
  const next=$('rows').children[Math.min(i,state.courses.length-1)];
  next.querySelector('.remove').focus({preventScroll:true});
 };
 return row;
}
function build(){
 const select=$('addTerm'),previous=select.value;
 $('addTermWrap').hidden=!combined();
 select.replaceChildren();
 if(combined()){
   const terms=[...grouped(state.courses).keys()];
   terms.forEach(t=>select.add(new Option(t,t)));
   select.value=terms.includes(previous)?previous:terms[0];
 }
 $('rows').replaceChildren(...state.courses.map(makeRow));
 $('priorGpa').value=state.priorGpa;
 $('priorHours').value=state.priorHours;
 update();
}
$('add').onclick=()=>{
 hideUndo();
 const c=empty();
 if (state.example) state.coursesEdited=state.edited=true;
 c.term=combined()?$('addTerm').value:state.term||'';
 const idx=combined()?state.courses.map(r=>r.term).lastIndexOf(c.term)+1:state.courses.length;
 state.courses.splice(idx,0,c);
 build();
 $('rows').children[idx].querySelector('input').focus();
};
for(const id of ['priorGpa','priorHours']){
 $(id).addEventListener('input',()=>{
  hideUndo();
  if (state.example) state.edited=true;
  if(state.example)state[id+"Edited"]=true;
  state[id]=$(id).value;
  update();
 });
}
function update(){
 result=M.calculate(state);
 const r=result,multi=combined(),totals=termResults();
 $('coursesTitle').textContent=multi?'Courses':'Semester courses';
 $('semesterTitle').textContent=mainTitle();
 $('prevHelp').textContent=multi?'Use only totals from before the earliest semester listed above. Leave both fields blank if all your courses are included.':'Use the cumulative totals on your transcript before this semester.';
 $('priorLabel').textContent=multi?'Earlier GPA':'Current GPA';
 if(!hasData())state.example=false;
 $('example').hidden=!state.example&&!state.term;
 $('example').textContent=state.term||(state.edited && state.example?'Edited example':'Example');
 $('reset').querySelector('span').textContent=state.example && !state.edited?'Clear example':hasData()?'Clear all':'Load example';
 let warnings=[];
 r.rows.forEach((info,i)=>{
   const row=$('rows').children[i];
   if(row.termStats)row.termStats.textContent=termSummary(totals.get(state.courses[i].term));
   const hours=row.querySelector('.hours'), grade=row.querySelector('select');
   mark(hours,info.reason==='invalid'||info.reason==='credits');
   mark(grade,false);
   const points=row.querySelector('.quality');
   points.textContent=info.status==='included'?fixed(info.points):info.status==='excluded'?'Skip':'—';
   if(info.reason&&info.reason!=='grade'){
     const text={invalid:'enter credit hours as a positive number, such as 3 or 1.5',credits:'enter credit hours',grade:'pick a grade'}[info.reason];
     warnings.push('Course '+(i+1)+' — '+text+'.');
   }
 });
 hiddenText('rowWarning',warnings.length?warnings.join(' ')+' Incomplete rows are skipped.':'');
 const registered=registeredHours(state.courses);
 const awaiting=r.rows.filter(c=>c.reason==='grade').length;
 const ratio=registered?Math.min(1,r.hours/registered):0;
 $('creditFill').style.width=(ratio*100)+'%';
 $('scoreFlag').textContent=state.example&&!state.edited?'Example':r.hours===0?'Awaiting grades':awaiting?'Partial estimate':'Live estimate';
 $('rowStatus').textContent=[fmt(registered)+' registered credits',awaiting?awaiting+' ungraded':plural(r.count,'course')+' counted',r.excluded?r.excluded+' excluded':''].filter(Boolean).join(' · ');
 $('creditFill').title=fmt(r.hours)+' of '+fmt(registered)+' credits counted';
 $('courseHelp').textContent=state.example&&!state.edited?'Try changing a grade, or clear the example to enter your own courses.':multi?'Select final or expected grades. The combined GPA weights each graded course by its credits.':awaiting?'Select final or expected grades. Only graded credits count toward GPA.':'Enter credit hours and choose a final or expected grade for each course.';
 $('semester').textContent=gpa(r.semester);
 $('semester').className=state.term&&r.semester!==null?'precise':'';
 $('hours').textContent=fmt(r.hours);
 $('points').textContent=fixed(r.points);
 const fraction=(r.semester||0)/4;
 $('progress').style.strokeDashoffset=String(100*(1-fraction));
 $('progress').style.opacity=fraction===0?'0':'1';
 $('needle').style.transform='rotate('+(180*fraction)+'deg)';
 $('needle').style.opacity=r.semester===null?'0':'1';
 const err=r.priorError;
 const msg={gpa:'Enter a GPA from 0 to 4 with up to four decimals.',hours:'Use zero or more GPA hours with up to two decimal places.',needHours:'Enter the GPA hours your transcript lists for your current GPA.',needGpa:'Enter your previous GPA, including zero if applicable.'};
 hiddenText('priorWarn',state.term&&err==='needHours'&&!state.priorHours?'':msg[err]||'');
 mark($('priorGpa'),err==='gpa'||err==='needGpa');
 mark($('priorHours'),err==='hours'||err==='needHours'&&!!state.priorHours);
 const hasCurrent=state.term&&r.cumulative===null&&Number.isFinite(r.priorGpa)&&(!err||err==='needHours');
 const portal=multi&&state.portalGpa&&!state.priorGpa.trim()&&!state.priorHours.trim();
 $('cumulative').textContent=portal?state.portalGpa:hasCurrent?fmt(r.priorGpa,3):gpa(r.cumulative);
 $('cumulativeTitle').textContent=portal?'Portal GPA':hasCurrent?(multi?'Earlier GPA':'Current GPA'):r.cumulative!==null?'Projected cumulative GPA':'Cumulative GPA';
 $('delta').hidden=r.cumulative===null || !r.priorHours;
 let note='';
 if(portal){
   note='From your uploaded grades. This stays separate from the combined GPA, which uses only the courses above.';
 }else if(r.cumulative!==null && !r.priorHours){
   note=multi?'With zero earlier GPA hours, this equals your combined GPA.':'Your first semester sets your cumulative GPA.';
 }else if(r.cumulative!==null){
   const change=Number(gpa(r.cumulative-r.priorGpa));
   $('delta').textContent=(change>0?'+':change<0?'−':'')+gpa(Math.abs(change));
   $('delta').className=change>0?'':change<0?'negative':'neutral';
   note='Previously '+fmt(r.priorGpa,2)+' · '+fmt(r.totalHours)+' total GPA hours';
 }else if(hasCurrent){
   note=err==='needHours'?'Enter previous GPA hours to project your cumulative GPA.':'Select a grade to see your new cumulative GPA.';
 }else if(multi&&err==='empty'){
   note='For a cumulative estimate, include only totals from before the earliest semester above.';
 }else if(state.term&&state.history&&err==='empty'){
   note='To include this completed term, use only the GPA and GPA hours from before it.';
 }else if(err==='empty'){
   note='Enter your previous GPA and GPA hours to see your cumulative estimate.';
 }else if(err) note='Check both previous semester fields to see your estimate.';
 else note='Enter credits and a grade for at least one course.';
 $('overallNote').textContent=note;
 clearTimeout(liveTimer);
 liveTimer=setTimeout(()=>{
  $('live').textContent=(r.semester===null?'No graded credits.':mainTitle()+' '+gpa(r.semester)+'. ')+
   (r.cumulative===null?'':'Cumulative GPA '+gpa(r.cumulative)+'. ')+$('rowStatus').textContent;
 },320);
 persist();
}
const show=id=>{$(id).showModal();$(id).scrollTop=0;};
document.querySelectorAll('.close').forEach(el=>el.onclick=()=>el.closest('dialog').close());
document.querySelectorAll('dialog').forEach(d=>d.addEventListener('click',e=>{
 const b=d.getBoundingClientRect();
 if(e.target===d && (e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)) d.close();
}));
$('helpBtn').onclick=()=>show('guide');
function el(tag,txt,cls){
 const n=document.createElement(tag);
 if(txt!=null) n.textContent=txt;
 if(cls)n.className=cls;
 return n;
}
function scaleValues(){return [...$('scaleFields').querySelectorAll('input')].map(el=>M.number(el.value,2,4));}
function highlightPreset(){
 const list=scaleValues();
 $('hundredths').setAttribute('aria-pressed',list.every((v,i)=>v===M.standard[i]));
 $('tenths').setAttribute('aria-pressed',list.every((v,i)=>v===M.tenths[i]));
}
function drawScale(values){
 hiddenText('scaleWarn','');
 $('scaleFields').replaceChildren(...M.letters.map((letter,i)=>{
  const label=el('label'), input=el('input');
  input.disabled=i===0||i===M.letters.length-1;
  input.value=fixed(values[i]);
  input.type='text';
  input.inputMode='decimal';
  input.autocomplete='off';
  input.setAttribute('aria-label',letter+' grade points');
  input.oninput=()=>{mark(input,false);hiddenText('scaleWarn','');highlightPreset();};
  label.append(el('span',letter.replace('-','−')),input);
  return label;
 }));
 highlightPreset();
}
$('scaleBtn').onclick=()=>{drawScale(state.scale);show('scale');};
$('hundredths').onclick=()=>drawScale(M.standard);
$('tenths').onclick=()=>drawScale(M.tenths);
$('apply').onclick=()=>{
 const list=scaleValues();
 if(!M.scaleValid(list)){
   const i=list.findIndex((v,k)=>!Number.isFinite(v)||(k>0 && v>list[k-1]));
   const input=$('scaleFields').querySelectorAll('input')[i];
   hiddenText('scaleWarn',!Number.isFinite(list[i])?'Enter a number from 0 to 4 with up to two decimals for '+M.letters[i]+'.':M.letters[i]+' must be worth no more than '+M.letters[i-1]+'.');
   mark(input,true);input.focus();return;
 }
 remember('Grading scale applied');
 state.scale=list;
 $('scale').close();
 build();
};
$('detailsBtn').onclick=()=>{
 const box=$('math'), r=result;
 box.replaceChildren();
 const add=(tag,s,cls)=>box.append(el(tag,s,cls));
 const totals=termResults();
 let lastTerm='';
 add('h3',mainTitle());
 add('p','Multiply each grade’s point value by its credit hours. Divide the total quality points by the credits that count.');
 r.rows.forEach((info,i)=>{
  if(info.status==='empty')return;
  const c=state.courses[i], row=el('div',null,'calcRow');
  if(combined()&&lastTerm!==c.term){
    lastTerm=c.term;
    const heading=el('h4',c.term,'termHeading');
    heading.append(el('span',termSummary(totals.get(c.term))));box.append(heading);
  }
  const name=c.name.trim()||'Course '+(i+1);
  const text=info.status==='included'?fmt(info.hours)+' × '+fixed(info.value)+' = '+fmt(info.points,2):info.status==='pending'?'Incomplete · skipped':'Excluded';
  row.append(el('span',name+(c.grade&&c.grade!=='EX'?' ('+c.grade+')':'')),el('span',text));
  box.append(row);
 });
 if(r.semester!==null)add('div',fmt(r.points,2)+' ÷ '+fmt(r.hours)+' = '+gpa(r.semester),'formula');
 else add('p','Enter a course with positive credits and a letter grade to calculate your GPA.');
 add('h3','Cumulative GPA');
 if(r.cumulative!==null && !r.priorHours){
   add('p','With zero prior GPA hours, your cumulative GPA equals your '+(combined()?'combined':'semester')+' GPA of '+gpa(r.semester)+'.');
 }else if(r.cumulative!==null){
   add('p','Earlier quality points equal your previous GPA multiplied by your previous GPA hours.');
   add('div',fmt(r.priorGpa,2)+' × '+fmt(r.priorHours)+' = '+fmt(r.oldPoints,2),'formula');
   add('p','Combine both sets of points and divide by the combined GPA hours.');
   add('div','('+fmt(r.oldPoints,2)+' + '+fmt(r.points,2)+') ÷ ('+fmt(r.priorHours)+' + '+fmt(r.hours)+') = '+gpa(r.cumulative),'formula');
 }else add('p',$('overallNote').textContent);
 add('p','Results are rounded to '+(state.term?'three':'two')+' decimals. A rounded starting GPA, a repeated course or a different university policy can change your official result.');
 const ref=el('p','Calculation method from the ','reference');
 const a=el('a','University of Illinois Registrar');
 a.href='https://www.registrar.illinois.edu/courses-grades/calculate-your-gpa/';
 a.target='_blank';a.rel='noopener noreferrer';
 ref.append(a,'.');box.append(ref);
 show('details');
};
if(window.setupCourseImport) window.setupCourseImport({
  current:()=>state,
  importCourses(courses,append,meta={}){
    if(!courses.length)return;
    remember(plural(courses.length,'course')+' imported');
    const keep=append?state.courses.filter(c=>c.name.trim()||c.credits.trim()||c.grade):[];
    const next={...state,courses:[...keep,...courses],example:false,edited:false,coursesEdited:false};
    if(state.example){
      if(!state.priorGpaEdited&&state.priorGpa==='3.20')next.priorGpa='';
      if(!state.priorHoursEdited&&state.priorHours==='50')next.priorHours='';
    }
    next.term=meta.term||(append?state.term:'')||'';
    next.history=!!meta.completed||!!(append&&state.history);
    next.portalGpa='';
    if(meta.term===ALL||append&&combined()){
      // Keep earlier totals and the screenshot's overall GPA out of the course calculation.
      next.term=ALL;
      next.priorGpa='';next.priorHours='';
      next.portalGpa=meta.overall||(append&&state.portalGpa)||'';
      const tagged=next.courses.map((c,i)=>({...c,term:c.term||(i<keep.length&&!combined()&&state.term)||'Unassigned'}));
      next.courses=[...grouped(tagged).values()].flat();
    }else if(next.term&&meta.completed&&!append){
      // The visible overall GPA already includes completed semesters.
      next.priorGpa='';next.priorHours='';
    } else if(meta.overall&&!meta.completed&&!next.priorGpa){
      next.priorGpa=meta.overall;
    }
    state=next;
    build();
  }
});
build();
})();
