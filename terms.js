/* Semester-aware reader for Banner's View Grades table. Its empty cells
   collapse when copied, so use the first attempted-hours field as the anchor.
   Never substitute an earned-hours value, CRN, term year or section number. */
(function(root){
'use strict';
function num(s){return s.replace(/[Zz]/g,'2').replace(/[OoQ]/g,'0').replace(/[Il|]/g,'1').replace(/\s+/g,'');}
function semester(s){
 const m=s.match(/\b(Fa[1il!|] ?[1il!|]{0,2}|Autumn|[S5]u[a-z1|!]{1,7}er|[S5]p[rni1l|!]{1,7}g|Winter)\s*[-/]?\s*([2Z][0oQ]\s*[0-9oIlZ]\s*[0-9oIlZ])\b/i);
 if(!m)return null;
 const name=/^[S5]u/i.test(m[1])?'Summer':/^[S5]p/i.test(m[1])?'Spring':/^W/i.test(m[1])?'Winter':'Fall';
 return {term:name+' '+num(m[2]),i:m.index};
}
function normalize(s){
 return s.normalize('NFKC').replace(/^C[lI] *1M(?=\s*\d)/i,'CHM').replace(/^(\w{2,4}\s+\d{2})\/(?=[, .\t])/,'$17').replace(/^P[58]Y(?=\s*\d)/i,'PSY').replace(/[٠-٩]/g,ch=>String(ch.charCodeAt(0)-1632))
  .replace(/[−–—‐‑]/g,'-').replace(/[’'\u200b-\u200f]/g,'').replace(/\s*\|\s*/g,'\t')
  .replace(/([0-9]) *[.,٫] *([0-9Oo]{2,3})(?=\s|$)/g,'$1.$2')
  .replace(/(?:^|\t)([0-9OIlZ]) [O0]{3}(?=\t|$)/g,(_,v)=>'\t'+num(v)+'.000')
  .replace(/ {2,}/g,'\t').trim();
}
function overall(lines){
 for(let i=0;i<Math.min(lines.length,35);i++){
  const s=lines[i];
  const summary=s.match(/^[-–—]?\s*([0-4]\.\d{3})\s+0\.0{2,3}\s+([0-4]\.\d{3})$/);
  if(summary&&summary[1]===summary[2]&&Number(summary[2])<=4&&/view grades/i.test(lines.slice(0,i).join(' ')))return summary[2];
  if(!/\bovera[lI1]{2}\b/i.test(s))continue;
  const right=s.match(/\bovera[lI1]{2}(?:\s+GPA)?\s*[:=]?\s*([0-4]\.\d{2,4})\b/i);
  const left=s.match(/\b([0-4]\.\d{2,4})\s+overa[lI1]{2}\b/i);
  const above=(lines[i-1]||'').match(/\b[0-4]\.\d{2,4}\b/g)||[];
  const v=right?.[1]||left?.[1]||(above.length>=2?above.at(-1):'');
  if(v&&Number(v)<=4)return v;
 }
 return '';
}
function subject(line){
 const m=line.match(/^\s*(?:[|•·:]+\s*)?([A-Z]{2,6}(?: [A-Z])?|[A-Z] [A-Z]{1,3})[.\s-]*([0-9OIl](?: *[0-9OIl]){2,3})([A-Z]?)(?=[\s,.\-;:]|$)/i);
 if(!m||!/[0-9]/.test(m[2]))return null;
 const code=m[1].replace(/ /g,'').toUpperCase();
 if(/^(?:YEAR|FALL|SUMMER|WINTER|SPRING|ROOM|GRADE|TERM|ID|GPA|CRN|PAGE|TOTAL|PHONE|HOURS|DATE|AUM|LEVEL|TIME|YEAR|CLASS|VIEW|STUDENT|SCORE)$/.test(code))return null;
 let id=code+' '+num(m[2])+m[3].toUpperCase();
 let tail=line.slice(m[0].length);
 const section=tail.match(/^\s*(?:[.;,:-]\s*)?(?:[A-Z]{1,2}\s*[0-9IlO](?: *[0-9IlO])?|[.;,:-]\s*\d{1,2})(?=\s|$)/i);
 if(section)tail=tail.slice(section[0].length);
 return {id,tail:tail.replace(/^[,.:;\s-]+/,'').trim(),section:!!section};
}
function row(s,header){
 const sub=subject(s);
 if(!sub)return null;
 const sem=semester(sub.tail);
 if(!sem&&!sub.section&&!header)return null;
 const body=(sem?sub.tail.slice(0,sem.i):sub.tail).replace(/[\s,]*(?:components|attendance)\b.*$/i,'').trim();
 // Credit values on Banner have a decimal part, even when the final grade is empty.
 const match=/(?:^|\s)([0-9OIlZ]{1,2})\s*[.,]\s*([0-9Oo]{2,3})(?=\s|$)/.exec(body)
  ||/(?:^|\s)(\d{1,2})(?=\s|$)/.exec(body);
 let credits='',grade='',prefix=body;
 if(match){
  const n=Number(num(match[1])+'.'+num(match[2]||'0'));
  if(n<=12&&Math.abs(n*100-Math.round(n*100))<1e-6)credits=String(n);
  prefix=body.slice(0,match.index).trim();
 }
 // OCR can leave parentheses from the outline of Banner's grade badge.
 prefix=prefix.replace(/(\t[ABCD])\t[.j|]$/i,'$1');
 const gradeToken=prefix.match(/(?:^|\s)[(\[<{]?\s*([ABCD](?:\s*[+-])?|F|W|P|I|EX)\s*[)\]}>]?\s*$/i);
 if(gradeToken&&(!/^i$/i.test(gradeToken[1])||gradeToken[0].includes('\t')||/[()]/.test(gradeToken[0]))){
   grade=gradeToken[1].replace(/\s/g,'').toUpperCase();prefix=prefix.slice(0,gradeToken.index).trim();
 }
 // A faint minus sign can become a period. Repair only if the independent
 // GPA-hours and quality-points columns confirm the corresponding mark.
 if(match&&credits&&Number(credits)>0){
   const nums=body.slice(match.index).match(/\b\d{1,2}\.\d{2,3}\b/g)||[];
   const mark=prefix.match(/\t([ABCD])\.$/i);
   if(mark&&nums.length>=4&&Number(nums[2])>0){
     const v=Number(nums[3])/Number(nums[2]),letter=mark[1].toUpperCase();
     if(Math.abs(v-({A:3.67,B:2.67,C:1.67,D:.67})[letter])<.005){
       prefix=prefix.slice(0,mark.index);grade=letter+'-';
     }
   }
 }
 if(match&&!grade){
   const rest=body.slice(match.index+match[0].length).trim().match(/^([ABCD][+-]?|F|W|P|I)(?:\s|$)/i);
   if(rest)grade=rest[1].toUpperCase();
 }
 let title=prefix.replace(/[({\[]\s*[)}\]]/g,'').replace(/\s+/g,' ').replace(/^[, .|:-]+|[ ,|:-]+$/g,'');
 if(!match&&!title&&!grade&&!sem)return null;
 return {name:(sub.id+(title?' '+title:'')).slice(0,100),credits,grade,term:sem?.term||'',section:sub.section};
}
function parse(text){
 const lines=String(text||'').slice(0,150000).split(/\r?\n/).map(normalize).filter(Boolean);
 const header=lines.some(s=>/attempted\b/i.test(s)&&/grade|gpa|earned/i.test(s));
 const candidates=lines.map(s=>row(s,header)).filter(Boolean);
 const tagged=candidates.filter(r=>r.term).length;
 if(!candidates.length||(!header&&!tagged&&!candidates.some(r=>r.section)))return null;
 if(!header&&!tagged&&!/\d\s*[,.;]\s*[A-Z]\s*[0-9Il]/i.test(text))return null;
 const courses=candidates.map(({section,...r})=>r);
 const terms=[...new Set(courses.map(r=>r.term).filter(Boolean))];
 const rank=t=>Number(t.slice(-4))*10+['Winter','Spring','Summer','Fall'].indexOf(t.split(' ')[0]);
 terms.sort((a,b)=>rank(b)-rank(a));
 const mixed=terms.length&&courses.some(c=>!c.term);
 if(mixed)terms.push('Unassigned');
 for(const c of courses)if(!c.term&&mixed)c.term='Unassigned';
 const rows=courses.filter(c=>c.credits!=='0');
 const skipped=courses.filter(c=>c.credits==='0');
 return {text,rows,terms:terms.filter(t=>rows.some(c=>c.term===t)),skipped,overall:overall(lines),banner:true,tagged};
}
function readText(text){
 const portal=parse(text);
 if(portal&&portal.rows.length)return portal;
 return {text,rows:(root.CourseParser||require('./course-parser.js')).parse(text)};
}
function reconcile(best,extra){
 if(!best?.tagged||!extra?.tagged)return best;
 if(!best.overall&&extra.overall)best.overall=extra.overall;
 // Same course and same season must agree. Favor a cleanly recognized
 // year over a year with letter/number substitutions in the second read.
 for(const r of best.rows){
   const code=r.name.split(' ').slice(0,2).join(' ');
   const alt=extra.rows.filter(c=>c.name.split(' ').slice(0,2).join(' ')===code&&c.credits===r.credits&&c.term.split(' ')[0]===r.term.split(' ')[0]);
   if(alt.length!==1)continue;
   const b=alt[0];
   if(b.term!==r.term&&b.term!=='Unassigned'){
     const otherConfirmed=extra.rows.some(c=>c!==b&&c.term===b.term);
     if(extra.text.includes(b.term.slice(-4))&&(!best.text.includes(r.term.slice(-4))||
       (!best.text.includes(r.term)&&otherConfirmed&&!extra.terms.includes(r.term))))r.term=b.term;
   }
   if(b.term===r.term&&!r.grade&&b.grade)r.grade=b.grade;
 }
 const terms=[...new Set(best.rows.map(c=>c.term))];
 const rank=t=>t==='Unassigned'?0:Number(t.slice(-4))*10+['Winter','Spring','Summer','Fall'].indexOf(t.split(' ')[0]);
 best.terms=terms.sort((a,b)=>rank(b)-rank(a));
 return best;
}
const api={parse,readText,reconcile,all:'All semesters'};
if(typeof module!=='undefined'&&module.exports)module.exports=api;
else root.TermReader=api;
})(globalThis);
