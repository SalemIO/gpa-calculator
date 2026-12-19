/* Keep the model independent of the view. Grade points are hundredths,
   hours are hundredths and prior GPA uses up to four decimal places. */
(function (root) {
  "use strict";
  const letters = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'C-', 'D+', 'D', 'D-', 'F'];
  const standard = [4,4,3.67,3.33,3,2.67,2.33,2,1.67,1.33,1,.67,0];
  const tenths = [4,4,3.7,3.3,3,2.7,2.3,2,1.7,1.3,1,.7,0];
  const skipped = ['W','P','I','EX'];
  function clean(value) {
    return String(value ?? '').trim().replace(/[٠-٩]/g, d=>String(d.charCodeAt(0)-1632))
      .replace(/[۰-۹]/g,d=>String(d.charCodeAt(0)-1776)).replace(/[٫,]/g,'.');
  }
  function number(value,decimals,max){
    const s = clean(value);
    if(s === '') return null;
    if(!/^(?:\d+(?:\.\d*)?|\.\d+)$/.test(s) || (s.split('.')[1]||'').length > decimals || Number(s)>max) return NaN;
    return Number(s);
  }
  function scaleValid(scale) {
    return Array.isArray(scale) && scale.length===letters.length && scale.every((v,i)=>
      Number.isFinite(v) && number(v,2,4)===v && (!i || v<=scale[i-1])) && scale[0]===4 && scale[scale.length-1]===0;
  }
  function calculate({courses,priorGpa,priorHours,scale}) {
    if (!scaleValid(scale)) throw new Error('Invalid grade scale');
    let H=0, Q=0, count=0, pending=0, excluded=0;
    const rows=courses.map(({grade,credits,name})=>{
      const h=number(credits,2,9999.99);
      const index=letters.indexOf(grade);
      if(skipped.includes(grade) || h===0) {excluded++; return {status:'excluded'};}
      if(h===null && !grade && !String(name||'').trim()) return {status:'empty'};
      if(!Number.isFinite(h) || index<0) {
        pending++;
        return {status:'pending', reason: Number.isNaN(h)?'invalid': h===null?'credits':'grade'};
      }
      const hours=Math.round(100*h), points=hours*Math.round(100*scale[index]);
      H+=hours;
      Q+=points;
      count++;
      return {status:'included',hours:h,value:scale[index],points:points/10000};
    });
    const g=number(priorGpa,4,4), p=number(priorHours,2,99999.99);
    let priorError='', cumulative=null, totalHours=null, oldPoints=null;
    if (Number.isNaN(g)) priorError='gpa';
    else if (Number.isNaN(p)) priorError='hours';
    else if (p===0 && (g===0 || g===null)) {
      oldPoints=0;
      totalHours=H/100;
      if (H>0) cumulative=Q/(100*H);
    }
    else if (p===null && (g===null || g===0)) priorError='empty';
    else if (p===null || p===0) priorError='needHours';
    else if (g===null) priorError='needGpa';
    else {
      const G=Math.round(g*10000), P=Math.round(p*100);
      oldPoints=G*P/1e6;
      totalHours=(H+P)/100;
      if (H>0) cumulative=(G*P+Q*100)/((H+P)*10000);
    }
    return {rows,count,excluded,pending,hours:H/100,points:Q/10000,
      semester:H===0?null:Q/(100*H),priorError,priorGpa:g,priorHours:p,oldPoints,totalHours,cumulative};
  }
  const api={letters,standard,tenths,skipped,clean,number,calculate,scaleValid};
  if (typeof module!=='undefined') module.exports=api;
  else root.GradeMath=api;
})(globalThis);
