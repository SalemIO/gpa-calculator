(function(root){
'use strict';
const id=s=>document.getElementById(s);
function key(name){
 const clean=name.toUpperCase().replace(/[^A-Z0-9]/g,'');
 return clean.match(/^[A-Z]{2,6}\d{3,4}/)?.[0]||clean;
}
function activeCourses(s){
 return s.example&&!s.coursesEdited?[]:s.courses.filter(c=>c.name.trim()||c.credits.trim()||c.grade);
}
function setup({current,importCourses}){
 const box=id('importer'),pic=id('courseImage'),picker=id('screenshot'),mode=id('importMode');
 const raw=id('scanText'),confirm=id('confirmRows'),list=id('scanRows');
 const grades=['',...root.GradeMath.letters,...root.GradeMath.skipped];
 let url='',job=null,rows=[],dragCount=0;
 const termSelect=id('scanTerm'),target=id('scanAddTerm'),ALL=root.TermReader.all;
 let groups=new Map(),source=null,selected='',completed=false;
 // A group owns its draft rows. The combined view shares those same objects.
 function refreshRows(){
   if(selected)rows=selected===ALL?[...groups.values()].flat():groups.get(selected)||[];
   completed=rows.some(c=>c.recorded);
   draw();
 }
 function chooseTerm(){
   selected=termSelect.value;
   id('allTerms').hidden=groups.size<2||selected===ALL;
   id('scanAddTermWrap').hidden=selected!==ALL;
   if(selected!==ALL)target.value=selected;
   mode.value='replace';
   refreshRows();
   text('scanError','');
   id('rawSection').open=false;
 } 
 termSelect.onchange=chooseTerm;
 id('allTerms').onclick=()=>{termSelect.value=ALL;chooseTerm();termSelect.focus();};
 function text(el,str){
  id(el).textContent=str;
  id(el).hidden=!str;
 }
 function setBusy(busy){
  id('scanBusy').hidden=!busy;
  id('rawSection').hidden=busy;
  if(busy)confirm.disabled=true;
 }
 function status(title,percent){
  id('scanStatus').textContent=title;
  id('scanProgress').value=percent;
 }
 function zoom(flag){
  id('zoomImage').setAttribute('aria-pressed',String(flag));
  id('zoomImage').setAttribute('aria-label',flag?'Fit screenshot':'Enlarge screenshot');
  id('zoomImage').scrollTop=id('zoomImage').scrollLeft=0;
 }
 function clean(){
   job?.abort();job=null;
   pic.removeAttribute('src');
   if(url)URL.revokeObjectURL(url);
   url='';picker.value='';raw.value='';
   rows=[];list.replaceChildren();
   groups.clear();source=null;selected='';completed=false;
   termSelect.replaceChildren();target.replaceChildren();
   id('allTerms').hidden=id('scanAddTermWrap').hidden=true;
   id('termSwitch').hidden=true;
   id('scanTable').hidden=true;
   id('imageWrap').hidden=true;
   id('rawSection').open=false;
   id('importModeLabel').hidden=true;
   text('scanError','');text('scanNotice','');text('importContext','');
   id('rawTitle').textContent='Paste course text instead';
   confirm.disabled=true;confirm.textContent='Import courses';
   setBusy(false);
   zoom(false);
 }
 function open(){
  clean();
  if(!box.open)box.showModal();
  box.scrollTop=0;
  mode.value='append';
  id('fileLabel').textContent='Choose an image or paste a course list.';
 }
 function pasteText(){
   open();
   id('rawTitle').textContent='Paste your course list';
   id('rawSection').open=true;
   raw.focus();
 }
 function courseReview(){
   const existing=activeCourses(current());
   const all=selected===ALL,prior=current().term;
   const conflict=!!selected&&!!prior&&prior!==selected&&!all&&prior!==ALL;
   if(conflict)mode.value='replace';
   const append=existing.length>0&&mode.value==='append';
   const multi=all||(append&&prior===ALL);
   const rowKey=(c,fallback)=>{
     const code=key(c.name);
     return code&&multi?(c.term||(fallback===ALL?'':fallback)||'Unassigned')+'|'+code:code;
   };
   const names=new Set((append?existing:[]).map(c=>rowKey(c,prior)).filter(Boolean));
   let duplicates=0,invalid=0,incomplete=0,usable=0;
   rows.forEach((c,i)=>{
    const row=list.children[i];
    const fields=row.querySelectorAll('input,select');
    const k=rowKey(c,selected);
    const duplicate=!!k&&names.has(k);
    if(k)names.add(k);
    if(duplicate)duplicates++;
    const val=root.GradeMath.number(c.credits,2,9999.99);
    const skip=root.GradeMath.skipped.includes(c.grade)||val===0;
    const bad=Number.isNaN(val);
    const empty=!c.name.trim()&&!c.credits.trim()&&!c.grade;
    if(!empty)usable++;
    if(bad)invalid++;
    if(!skip&&!empty&&(val===null||!c.grade))incomplete++;
    fields[0].classList.toggle('duplicate',duplicate);
    fields[1].classList.toggle('missing',!skip&&val===null);
    fields[2].classList.toggle('missing',!skip&&!c.grade);
    fields[1].setAttribute('aria-invalid',String(bad));
   });
   const n=rows.length;
   id('reviewTitle').textContent='Review '+n+' course'+(n===1?'':'s');
   const warnings=[];
   if(invalid)warnings.push('Fix the highlighted credits before importing.');
   if(duplicates)warnings.push('Check the highlighted course names for duplicates. Remove any repeated row.');
   if(incomplete&&!selected)warnings.push('Missing grades can be entered later. Only graded credits count toward GPA.');
   if(selected){
     const credits=rows.reduce((sum,c)=>sum+(Number(root.GradeMath.clean(c.credits))||0),0);
     const skipped=source.skipped?.filter(r=>all||r.term===selected).length||0;
     const count=new Set(rows.filter(c=>c.term!=='Unassigned').map(c=>c.term)).size;
     const prefix=all?count+' semester'+(count===1?'':'s')+' · ':'';
     text('termSummary',prefix+Number(credits.toFixed(2))+' registered credits'+(incomplete?' · '+incomplete+' awaiting grades or credits':'')+(skipped?' · '+skipped+' zero-credit row'+(skipped===1?'':'s')+' skipped':''));
     let message=multi?'Each semester keeps its own GPA. Only graded credits count toward the combined GPA.':completed?'This term already has posted grades. Use only GPA totals from before this term.':'Check the semester, then choose grades now or after importing.';
     if(source.overall)message='Portal GPA '+source.overall+(multi?' is shown separately. ':'. ')+message;
     if((multi||completed&&!append)&&(current().priorGpa||current().priorHours))message+=' Previous totals will be cleared to avoid counting grades twice.';
     if((conflict||all||prior===ALL)&&!append&&existing.length)message+=' This will replace the current course list.';
     if(selected==='Unassigned')message='The semester is unclear. Check these rows before importing.';
     else if(source.terms.includes('Unassigned'))message+=all?' Check the Unassigned group. Its graded courses count toward the combined GPA.':' Some courses have no clear term. Review Unassigned in the semester list.';
     if(selected!=='Unassigned'&&source.expected>source.rows.length+source.skipped.length)message+=' Some course rows could not be read.';
     if(source.verifyTerms)message+=' Check the semester years against the image or paste the table for a clearer result.';
     text('termAdvice',message);
   }
   text('scanNotice',warnings.join(' '));
   id('importModeLabel').hidden=!(n&&existing.length)||conflict;
   text('importContext',n&&!existing.length&&current().example?'Replaces the example.':'');
   confirm.disabled=!usable||!!invalid;
   confirm.textContent=usable?'Import '+usable+' course'+(usable===1?'':'s'):'Import courses';
 }
 function draw(){
   const nodes=rows.map((c,i)=>{
     const row=document.createElement('div');
     row.className='scanRow';
     const all=selected===ALL;
     if(all&&(!i||rows[i-1].term!==c.term)){
       const heading=document.createElement('h4');
       heading.className='termHeading';
       heading.textContent=c.term;
       const size=groups.get(c.term).length,info=document.createElement('span');
       info.textContent=size+' course'+(size===1?'':'s');
       heading.append(info);row.append(heading);
     }
     const label=(all?c.term+' · ':'')+'Detected course '+(i+1);
     for(const k of ['name','credits']){
       const field=document.createElement('input');
       field.type='text';field.autocomplete='off';field.maxLength=k==='name'?100:10;
       field.spellcheck=false;
       if(k==='credits')field.inputMode='decimal';
       field.placeholder=k==='name'?'Course name':'—';
       field.setAttribute('aria-label',label+' '+k);
       field.value=c[k];
       field.oninput=()=>{c[k]=field.value;courseReview();};
       row.append(field);
     }
     const holder=document.createElement('div');holder.className='picker';
     const grade=document.createElement('select');grade.setAttribute('aria-label',label+' grade');
     grades.forEach(g=>grade.add(new Option(g==='EX'?'Excl.':g||'—',g)));
     grade.value=c.grade;
     grade.onchange=()=>{c.grade=grade.value;courseReview();};
     const arrow=document.querySelector('#importModeLabel .ico').cloneNode(true);
     holder.append(grade,arrow);
     const remove=document.createElement('button');
     remove.className='icon remove';
     remove.setAttribute('aria-label','Remove detected course '+(i+1));
     remove.append(id('course').content.querySelector('.remove .ico').cloneNode(true));
     remove.onclick=()=>{
       const group=selected?groups.get(c.term):rows;
       group.splice(group.indexOf(c),1);refreshRows();
       if(!rows.length&&!selected){text('scanError','No courses left. Choose another screenshot or paste a course list.');id('rawSection').open=true;}
       else if(rows.length)list.children[Math.min(i,rows.length-1)].querySelector('button').focus();
     };
     row.append(holder,remove);
     return row;
   });
   list.replaceChildren(...nodes);
   id('scanTable').hidden=rows.length===0&&!selected;
   courseReview();
 }
 function showResults(data,fromText=false){
   setBusy(false);
   raw.value=data.text||'';
   id('rawTitle').textContent=fromText?'Edit pasted text':'Check the text from the image';
   source=data;groups.clear();termSelect.replaceChildren();target.replaceChildren();
   id('allTerms').hidden=id('scanAddTermWrap').hidden=true;
   const prepared=data.rows.map(c=>({name:String(c.name||'').slice(0,100),credits:String(c.credits??''),grade:grades.includes(c.grade)?c.grade:'',term:c.term||'',recorded:!!c.grade}));
   selected='';completed=false;
   const terms=data.terms||[];
   id('termSwitch').hidden=!terms.length;
   if(terms.length){
     for(const term of terms){
        groups.set(term,prepared.filter(c=>c.term===term));
        termSelect.add(new Option(term,term));
        target.add(new Option(term,term));
     }
     if(terms.length>1)termSelect.add(new Option(ALL,ALL));
     termSelect.value=terms[0];
     chooseTerm();
   }else{
     rows=prepared;
     if(current().term===ALL)mode.value='replace';
     draw();
   }
   text('scanError','');
   id('checkPrompt').textContent=(data.simple&&!selected?'The offline reader may miss small text. ':'')+
    (fromText?'Check the course names, credits and grades before importing.':'Compare each row with the screenshot before importing.');
   if(!rows.length){
    text('scanError',(data.simple?'The offline reader found no clear course rows. Try a closer crop or reconnect to load the English reader. ':'No course rows found. Try a clear crop of the English course table. ')+'You can also paste one course per line below.');
    if(fromText)text('scanError','No courses found. Try one course per line, such as MUS 230 Composition 3 B+.');
    id('rawSection').open=true;
   }else id('rawSection').open=false;
   box.scrollTop=0;
 }
 function fail(message){
   setBusy(false);
   text('scanError',message);
   id('rawSection').open=true;
 }
 async function upload(file){
   if(!file)return;
   open();
   id('fileLabel').textContent=file.name||'Pasted screenshot';
   if(!/^image\/(?:png|jpe?g|webp)$/i.test(file.type)&&!(file.type===''&&/\.(?:png|jpe?g|webp)$/i.test(file.name))){
     fail('Choose a PNG, JPG or WebP screenshot. For a PDF, take a screenshot of the course table.');return;
   }
   if(file.size>25*1024*1024){fail('Choose an image under 25 MB. Crop it to just the course table.');return;}
   job=new AbortController();
   const signal=job.signal;
   setBusy(true);status('Opening your screenshot…',4);
   try{
     url=URL.createObjectURL(file);
     pic.src=url;
     await pic.decode();
     if(signal.aborted)return;
     if(pic.naturalWidth*pic.naturalHeight>50000000){fail('Crop the screenshot to the course table and try again.');return;}
     id('imageWrap').hidden=false;
     const data=await root.CourseScan.read(pic,signal,(s,n)=>{if(!signal.aborted)status(s,n);});
     if(!signal.aborted)showResults(data);
   }catch{
     if(!signal.aborted)fail('Could not read this image. Try a clearer PNG or JPG screenshot, or paste the text below.');
   }
 }
 id('readText').onclick=()=>{
    const input=raw.value.trim();
    if(!input){text('scanError','Paste a course list into the text box first.');raw.focus();return;}
    showResults(root.TermReader.readText(input),true);
 };
 id('uploadBtn').onclick=id('chooseAgain').onclick=()=>{picker.value='';picker.click();};
 picker.onchange=()=>upload(picker.files[0]);
 id('pasteBtn').onclick=pasteText;
 id('zoomImage').onclick=()=>zoom(id('zoomImage').getAttribute('aria-pressed')!=='true');
 mode.onchange=courseReview;
 id('anotherRow').onclick=()=>{
   text('scanError','');
   const term=selected===ALL?target.value:selected;
   const c={name:'',credits:'',grade:'',term,recorded:false};
   (selected?groups.get(term):rows).push(c);refreshRows();
   list.children[rows.indexOf(c)].querySelector('input').focus();
 };
 box.addEventListener('close',()=>{if(!box.open)clean();});
 confirm.onclick=()=>{
   if(confirm.disabled)return;
   const incoming=rows.filter(c=>c.name.trim()||c.credits.trim()||c.grade).map(c=>({
     name:c.name.trim(),credits:root.GradeMath.clean(c.credits),grade:c.grade,term:c.term||''
   }));
   const append=mode.value==='append'&&activeCourses(current()).length>0;
   if(!incoming.length)return;
   importCourses(incoming,append,{term:selected==='Unassigned'?'':selected,overall:source?.overall||'',completed});
   box.close();
 };
 function available(){
  return ![...document.querySelectorAll('dialog[open]')].some(d=>d!==box);
 }
 document.addEventListener('paste',e=>{
   if(!available()||!e.clipboardData)return;
   const file=[...e.clipboardData.files].find(f=>/^image\//.test(f.type));
   if(file){e.preventDefault();upload(file);return;}
   if(box.open||e.target.closest?.('input,textarea,select,[contenteditable]'))return;
   const contents=e.clipboardData.getData('text/plain');
   if(contents.includes('\n')&&contents.length<=100000){
    const parsed=root.TermReader.readText(contents);
    if(parsed.rows.length){e.preventDefault();open();showResults(parsed,true);}
   }
 });
 const fileDrag=e=>Array.from(e.dataTransfer?.types||[]).includes('Files');
 function resetDrag(){dragCount=0;id('dropOverlay').hidden=true;}
 document.addEventListener('dragenter',e=>{
   if(!fileDrag(e)||!available())return;
   e.preventDefault();dragCount++;if(!box.open)id('dropOverlay').hidden=false;
 });
 document.addEventListener('dragleave',()=>{if(--dragCount<=0)resetDrag();});
 document.addEventListener('dragover',e=>{if(fileDrag(e)){e.preventDefault();e.dataTransfer.dropEffect='copy';}});
 document.addEventListener('drop',e=>{
   resetDrag();
   if(!e.dataTransfer?.files?.length)return;
   e.preventDefault();
   if(!available())return;
   if(e.dataTransfer.files.length>1){open();fail('Drop one screenshot at a time. You can add another after importing.');return;}
   upload(e.dataTransfer.files[0]);
 });
 root.addEventListener('dragend',resetDrag);
}
root.setupCourseImport=setup;
})(globalThis);
