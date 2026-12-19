(function(root){
'use strict';
// Rebuild visual rows even if OCR segmented the cells into separate blocks.
function groupWords(tsv){
 const words=String(tsv||'').split(/\r?\n/).map(line=>line.split('\t')).filter(a=>a[0]==='5'&&a.length>=12).map(a=>({
  x:+a[6],y:+a[7],w:+a[8],h:+a[9],text:a.slice(11).join(' ').trim()
 })).filter(w=>w.text && !/^[|¦]+$/.test(w.text)&&w.w>0&&w.h>0&&Number.isFinite(w.x+w.y));
 words.forEach(w=>{w.cy=w.y+w.h/2;});
 words.sort((a,b)=>a.cy-b.cy);
 const lines=[];
 for(const word of words){
   let row=lines.at(-1);
   if(!row||Math.abs(row.mid-word.cy)>Math.max(4,Math.max(row.height,word.h)*.62)){
     row={mid:word.cy,height:word.h,words:[]}; lines.push(row);
   }
   row.words.push(word);
   row.mid+=(word.cy-row.mid)/row.words.length;
   row.height+=(word.h-row.height)/row.words.length;
 }
 return lines.map(({height,words})=>{
   let s='',right=-1;
   for(const {x,w,text} of words.sort((a,b)=>a.x-b.x)){
     const gap=x-right;
     if(right>=0)s+=gap>height*1.15?'\t':/^[+−-]$/.test(text)&&/[ABCD]$/.test(s)&&gap<height*.5?'':' ';
     s+=text;
     right=x+w;
   }
   return s;
 }).join('\n');
}
function choose(inputs,parse){
 const scored=inputs.filter(Boolean).map(text=>{
   const termResult=root.TermReader?.parse(text);
   const rows=termResult?.rows?.length?termResult.rows:parse(text);
   const weight=rows.reduce((s,r)=>s+(/^[A-Z]{2,6} \d{3,4}/.test(r.name)?4:1)+(r.credits!==''?2:0)+(r.grade?2:0),0);
   return termResult?.rows?.length?{...termResult,weight:weight+termResult.tagged*28+termResult.skipped.length*3}:{text,rows,weight};
 });
 return scored.sort((a,b)=>b.weight-a.weight)[0]||{text:'',rows:[]};
}
const api={groupWords,choose};
if(typeof module!=='undefined'&&module.exports){module.exports=api;return;}
// Load local Tesseract assets only when the lightweight reader needs help.
let enginePromise;
function loadEngine(){
 if(!enginePromise)enginePromise=new Promise((resolve,reject)=>{
   const script=document.createElement('script');
   script.src='ocr-engine.js';
   script.onload=()=>resolve(root.GradebookEngine);
   script.onerror=()=>{enginePromise=null;script.remove();reject(Error('Reader unavailable'));};
   document.head.append(script);
 });
 return enginePromise;
}
let languageBytes=null;
const MODEL='https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng@1.0.0/4.0.0_best_int/eng.traineddata.gz';
async function decompress(bytes){
 if(new Uint8Array(bytes,0,2)[0]!==31)return bytes;
 const raw=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
 return new Response(raw).arrayBuffer();
}
function cache(value){
 return new Promise(resolve=>{
   let request;
   try{request=indexedDB.open('gradebook-ocr-v1',1);}catch{resolve(null);return;}
   request.onerror=request.onblocked=()=>resolve(null);
   request.onupgradeneeded=()=>request.result.createObjectStore('models');
   request.onsuccess=()=>{
     const db=request.result;
     try{
       const store=db.transaction('models',value?'readwrite':'readonly').objectStore('models');
       const result=value?store.put(value,'eng-1'):store.get('eng-1');
       result.onsuccess=()=>resolve(result.result);
       result.onerror=()=>resolve(null);
     }catch{resolve(null);}
     db.close();
   };
 });
}
async function language(signal,status){
 if(languageBytes)return languageBytes;
 const saved=await Promise.race([cache(),new Promise(r=>setTimeout(()=>r(null),900))]);
 signal.throwIfAborted();
 if(saved instanceof ArrayBuffer && saved.byteLength>1000000 && saved.byteLength<15000000) return languageBytes=saved;
 status('Getting the English reader (2.8 MB)…',10);
 const controller=new AbortController();
 const stop=()=>controller.abort();
 signal.addEventListener('abort',stop,{once:true});
 const timer=setTimeout(stop,18000);
 try{
  const res=await fetch(MODEL,{signal:controller.signal,credentials:'omit',referrerPolicy:'no-referrer',cache:'force-cache'});
  if(!res.ok)throw Error('Could not load the English reader');
  const bytes=await decompress(await res.arrayBuffer());
  if(bytes.byteLength<1000000||bytes.byteLength>15000000)throw Error('Invalid English model');
  languageBytes=bytes;
  cache(bytes).catch(()=>{});
  return bytes;
 }finally{clearTimeout(timer);signal.removeEventListener('abort',stop);}
}
function makeCanvas(img,mode){
 const w=img.naturalWidth,h=img.naturalHeight;
 if(!w||!h||w*h>50000000)throw Error('Crop the image to the course table and try again.');
 const maxPixels=mode==='simple'?3400000:6400000;
 const k=Math.min(Math.sqrt(maxPixels/(w*h)),4000/Math.max(w,h),mode==='simple'?Math.min(1,2048/w):Math.min(3,Math.max(1.25,1920/w)));
 const canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(w*k));canvas.height=Math.max(1,Math.round(h*k));
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
 ctx.imageSmoothingQuality='high';
 ctx.drawImage(img,0,0,canvas.width,canvas.height);
 if(mode==='simple')return canvas;
 // Normalize dark screenshots and remove thin full-width table dividers.
 const W=canvas.width,H=canvas.height, pix=ctx.getImageData(0,0,W,H),d=pix.data;
 let sum=0;
 for(let i=0;i<d.length;i+=60)sum+=d[i]*.3+d[i+1]*.58+d[i+2]*.12;
 const invert=sum/Math.ceil(d.length/60)<115;
 const rowCount=new Uint32Array(H),columnCount=new Uint32Array(W);
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
   const i=(y*W+x)*4;
   const gray=d[i]*.3+d[i+1]*.58+d[i+2]*.12;
   d[i]=d[i+1]=d[i+2]=((invert?255-gray:gray)-145)*1.23+145;
   if(d[i]<145){rowCount[y]++;columnCount[x]++;}
 }
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  if(rowCount[y]>W*.75||columnCount[x]>H*.86){
    const i=(y*W+x)*4;d[i]=d[i+1]=d[i+2]=255;
  }
 }
 ctx.putImageData(pix,0,0);
 return canvas;
}
async function detailed(img,signal,status){
 const model=await language(signal,status);
 signal.throwIfAborted();
 status('Preparing your screenshot…',23);
 const canvas=makeCanvas(img,'detailed');
 const blob=await new Promise(r=>canvas.toBlob(r,'image/png'));
 canvas.width=canvas.height=1;
 if(!blob)throw Error('No image');
 const png=await blob.arrayBuffer();
 const engine=await loadEngine();
 const binary=await decompress(Uint8Array.from(atob(engine.gzip),v=>v.charCodeAt(0)).buffer);
 signal.throwIfAborted();
 const workerURL=URL.createObjectURL(new Blob([engine.worker],{type:'text/javascript'}));
 let worker;
 try{
   worker=new Worker(workerURL);
   status('Reading courses on this device…',32);
   const answer=await new Promise((resolve,reject)=>{
    const fail=()=>{finish();reject(Error('Reading interrupted'));};
    const timer=setTimeout(fail,50000);
    const finish=()=>{clearTimeout(timer);signal.removeEventListener('abort',fail);};
    signal.addEventListener('abort',fail,{once:true});
    worker.onerror=()=>{finish();fail();};
    worker.onmessage=({data})=>{
      if(data.percent!==undefined){status('Reading courses on this device…',32+Math.floor(.63*data.percent));return;}
      finish();
      if(data.failed)fail();else resolve(data);
    };
    try{worker.postMessage({language:model,binary,png},[binary,png]);}catch(err){finish();reject(err);}
   });
   return choose([groupWords(answer.tsv),answer.text],root.CourseParser.parse);
 }finally{worker?.terminate();URL.revokeObjectURL(workerURL);}
}
// The portal uses high contrast text in a wide grid. Isolate the subject,
// title, grade, attempted hours and term. Ignore the browser and button area.
// Try this path only when the layout is consistent across several rows.
function cleanGrid(canvas){
 const w=canvas.width,h=canvas.height;
 if(w<760||h<90)return null;
 const ctx=canvas.getContext('2d',{willReadFrequently:true});
 const px=ctx.getImageData(0,0,w,h),bytes=px.data;
 const cut=p=>Math.round(w*p);
 function count(y,l,r,blue=false){
   let n=0;
   for(let x=cut(l);x<cut(r);x++){
     const p=4*(w*y+x);
     if(blue?bytes[p+2]>bytes[p]+32&&bytes[p]<145:bytes[p+1]<145)n++;
   }
   return n;
 }
 let match=[];
 for(let y=0;y<h;y++){
   if(count(y,.002,.082)<4||count(y,.326,.361)<3||count(y,.698,.773)<3)continue;
   if(count(y,.09,.247,true)<3||count(y,.365,.404)>2)continue;
   const last=match.at(-1);
   if(!last||y-last.end>Math.max(4,w*.0035))match.push({start:y,end:y});
   else last.end=y;
 }
 match=match.filter(b=>b.end-b.start>=Math.max(3,w*.002)&&b.end-b.start<w*.017);
 if(match.length<2)return null;
 const centers=match.map(b=>(b.start+b.end)/2);
 const lines=centers.filter(y=>centers.some(v=>Math.abs(y-v)>w*.016&&Math.abs(y-v)<w*.056));
 if(lines.length<2)return null;
 const allow=new Uint8Array(h);
 for(const y of lines)allow.fill(1,Math.max(0,Math.floor(y-w*.0075)),Math.min(h,Math.ceil(y+w*.0075)));
 for(let y=0;y<h;y++){
   if(!allow[y]){bytes.fill(255,y*w*4,(y+1)*w*4);continue;}
   for(let x=0;x<w;x++){
     const i=(w*y+x)*4, a=x/w;
     let shade=255;
     if(a<.245||a>.260&&a<.281||a>.325&&a<.405||a>.697&&a<.803){
       const v=bytes[i+1];
       shade=(a>.088&&a<.246)?(v-100)*1.55+25:v;
       if(v>210)shade=255;
     }
     bytes[i]=bytes[i+1]=bytes[i+2]=shade;
   }
 }
 ctx.putImageData(px,0,0);
 return lines.length;
}
async function read(img,signal,status){
 status('Finding course rows and semesters…',6);
 await new Promise(r=>setTimeout(r,10));
 signal.throwIfAborted();
 let quick=null, count=0;
 const original=makeCanvas(img,'simple');
 try{
   const raw=root.QuickRead.read(original);
   const inputs=[raw];
   count=cleanGrid(original);
   if(count){
     const clean=root.QuickRead.read(original);
     // Reuse only the overall value from the grade summary, never a student identifier.
     const g=root.TermReader.parse(raw)?.overall;
     inputs.unshift((g?g+' Overall\n':'')+clean);
   }
   quick=choose(inputs,root.CourseParser.parse);
   if(quick.banner&&inputs.length>1){
      for(const input of inputs)if(input!==quick.text)root.TermReader.reconcile(quick,root.TermReader.parse(input));
   }
   // If OCR split one semester across years in a newest-first table, 
   // or left an uncertain badge, ask the detailed reader for another pass.
   const order=quick.terms?.map(t=>quick.rows.findIndex(c=>c.term===t))||[];
   const unsorted=order.some((v,i)=>i&&v<order[i-1]);
   if(unsorted||count&&count>quick.tagged)quick.verifyTerms=true;
   if(!unsorted&&quick.banner&&quick.tagged>=2&&quick.tagged>=count&&quick.rows.every(c=>c.credits!==''&&c.term!=='Unassigned'&&!/[^\s]\d[^\s]/.test(c.name.split(' ').slice(2).join(' ')))&&
      quick.rows.length+quick.skipped.length===quick.tagged){
     return {...quick,simple:true,expected:count};
   }
 }catch(e){signal.throwIfAborted();}
 finally{original.width=original.height=1;}
 let result;
 try{result=await detailed(img,signal,status);}catch(e){signal.throwIfAborted();}
 signal.throwIfAborted();
 if(quick?.tagged&&(!result?.tagged||quick.weight>result.weight&&!quick.verifyTerms)){
   root.TermReader.reconcile(quick,result);
   return {...quick,simple:true,expected:count};
 }
 if(result?.tagged)root.TermReader.reconcile(result,quick);
 if(result?.rows.length)return {...result,expected:count};
 return quick?{...quick,simple:true}:result||{rows:[],text:''};
}
root.CourseScan={...api,read};
})(globalThis);
