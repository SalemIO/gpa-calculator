/* Parse a transcript or schedule into reviewable suggestions, never infer a grade from marks. */
(function (root) {
  'use strict';
  const numericDigits=s=>s.replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776));
  function normalize(s){
    return numericDigits(s.normalize('NFKC')).replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g,'')
      .replace(/[−–—‐‑]/g,'-').replace(/(\d)٫(?=\d)/g,'$1.').replace(/\b(\d{1,2}),(?=\d{1,3}\b)/g,'$1.')
      .replace(/[|¦;,]+| {2,}/g,'\t').replace(/\t+/g,'\t').trim();
  }
  const extra=/^(?:(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d|student(?:\s|$)|name\s*:|date\s*:|(?:grand\s+)?totals?\b|institution\s+credit|transfer\s+credit|overall\b|term\s+(?:totals?|gpa)|current\s+term|cumulative\b|(?:attempted|earned|quality|gpa)\s+(?:hours|hrs|points)|page\s+\d|academic\s+(?:standing|year)|(?:spring|fall|winter|summer)\s+\d{4}\b|(?:unofficial|official)\s+transcript)/i;
  const subject=/\b([a-z]{2,6}|[a-z](?:\s+[a-z]){1,3})[\s._-]*([0-9OIL]{3,4})([a-z]?)(?=$|[^a-z0-9])/gi;
  function codeOf(s){
    for(const m of s.matchAll(subject)){
      const sub=m[1].replace(/\s/g,'').toUpperCase();
      const num=m[2].toUpperCase().replace(/O/g,'0').replace(/[IL]/g,'1');
      if(!/\d/.test(m[2]) || /^(?:JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC|FALL|WINTER|SPRING|SUMMER|YEAR|TERM|ID|CRN|ROOM|RM|HALL|BLDG|BLOCK|FLOOR|CLASS|COURSE|AUM|HOURS|HR|HRS|PAGE|TOTAL|SCORE|GRADE|GRADES|LEVEL|STREET|SEC|PHONE|DATE|TIME|EXAM|GPA|SU|FA|SP|COLLEGE)$/.test(sub))continue;
      if(num.length===4 && /^(?:19|20)\d\d$/.test(num) && !/^[A-Z]{2,5}\d/.test(m[0]))continue;
      return {id:sub+' '+num+m[3].toUpperCase(),start:m.index,end:m.index+m[0].length};
    }
    return null;
  }
  const gradeRE=/^(?:[ABCD][+-]?|F|W|P|I|EX)$/i;
  const gradeOf=s=>gradeRE.test(s)?s.toUpperCase():'';
  function creditsOf(s){
    if (!/^\d{1,2}(?:\.\d{1,3})?$/.test(s))return '';
    const n=Number(s);
    return n<=12&&Number(n.toFixed(2))===n?String(n):'';
  }
  function header(row){
    if(!/\b(?:subject|course|code|title|class|description|crn|grade|quality|credits?|hours?)\b/i.test(row))return null;
    const a=row.toLowerCase().split('\t').map(s=>s.trim());
    const at=re=>a.findIndex(s=>re.test(s));
    const g=at(/^(?:(?:final|letter) )?(?:grade|grd|gr)$/);
    const h=at(/^(?:(?:credit|attempted|gpa) )?(?:hours?|hrs?|units?|cr|credits?|cr hrs?)\.?$/);
    const name=at(/^(?:course |class )?(?:title|description|name)$/);
    const count=[g,h,name,at(/^(?:subject|subj|course|course code|class|code|crn)$/)].filter(i=>i>=0).length;
    if(count>=2 || (/\b(?:course|subject|title|class)\b/i.test(row) && /\b(?:grade|credits?|hours?|hrs|crn)\b/i.test(row) && !/\d/.test(row)))
      return {g,h,name,len:a.length, hasGrade:/\b(?:grade|grd|gr)\b(?!\s+points)/i.test(row)};
    return null;
  }
  function parseRow(line,head) {
    const code=codeOf(line);
    let title='', grade='', credits='';
    const cols=line.split('\t').map(s=>s.trim());
    const aligned=head&&head.len>1&&cols.length===head.len;
    if(aligned){
      if(head.g>=0)grade=gradeOf(cols[head.g].replace(/\s/g,''));
      if(head.h>=0)credits=creditsOf(cols[head.h]);
      if(head.name>=0 && !/^[\d.]+$/.test(cols[head.name]) && !codeOf(cols[head.name]))title=cols[head.name];
    }
    const pre=code?line.slice(0,code.start).trim():'';
    const body=(code?line.slice(code.end):line).trim()
      .replace(/^(?:-(?:\d{1,3}[a-z]?|[a-z]\d{0,2})\b|\(\w{1,4}\))/i,'')
      .replace(/\b(?:sec(?:tion)?|room|rm|crn|building|bldg|campus|block|level|hall)\b\.?\s*[:#-]?\s*[\w.-]+/gi,' ')
      .replace(/\b(?:\d{4}[/-]\d{4}|\d{1,4}[/-]\d{1,2}(?:[/-]\d{1,4})?)\b/g,' ')
      .replace(/\b\d{1,2}[:.]\d{2}\s*(?:am|pm)\b|\b\d{1,2}:\d{2}\b/gi,' ')
      .replace(/^\s*(?:(?:UG|GR|U|MAIN|KUWAIT|UNDERGRADUATE|\d{4,6})\s+)+/i,'')
      .replace(/\b([a-d]) +([+-])(?=\s|$)/ig,'$1$2')
      .replace(/(^|\s)([+-])([a-d])(?=\s|$)/ig,'$1$3$2')
      .replace(/\b(?:grade|credit(?:s| hours?)?|cr(?:edit)?\.?\s*hrs?\.?|hrs?|units?|hours?)\b\s*[:=]?/gi,' ')
      .replace(/\b(\d(?:\.\d{1,3})?)(?:cr|hrs?)\b/gi,'$1')
      .replace(/(?:\s+[-:]+\s+|^[-:]+|[()])/g,' ').trim();
    const parts=body.split(/\s+/);
    const hs=[],gs=[];
    parts.forEach((word,i)=>{
      if(creditsOf(word)!==''&&!/^0\d/.test(word))hs.push(i);
      if(gradeOf(word))gs.push(i);
    });
    const labelled=line.match(/\b(?:credits?(?:\s+hours?)?|cr\.?\s*(?:hrs?\.?)?|hrs?\.?|units?)\s*[:=]\s*(\d(?:\.\d{1,3})?)\b/i);
    if(labelled)credits=creditsOf(labelled[1]);
    // A numeral at the end of a title (e.g. Physics 2) is not another credit value.
    const nearGrade=hs.find(i=>gradeOf(parts[i+1]) && (i>0 || hs.length===1));
    const hi=hs.find(i=>credits!==''&&creditsOf(parts[i])===credits)??nearGrade??hs[0];
    if(!credits&&hi!==undefined)credits=creditsOf(parts[hi]);
    const plausible=i=>{
      const word=parts[i];
      if(hi!==undefined && i<hi-1 && i!==parts.length-1)return false;
      if(hi===undefined && i!==parts.length-1)return false;
      if(/^[Ii]$/.test(word)&&(!head?.hasGrade||hi===undefined||i<hi))return false;
      if(head&&!head.hasGrade&&!/[+-]/.test(word)&&i!==parts.length-1)return false;
      if(i===0&&i<parts.length-1&&hi!==1)return false;
      return true;
    };
    const gi=gs.find(i=>grade&&gradeOf(parts[i])===grade)??gs.filter(plausible).pop();
    if(!grade&&gi!==undefined)grade=gradeOf(parts[gi]);
    if(!title){
      const stop=Math.min(hi??Infinity,gi??Infinity);
      title=parts.slice(0,stop).join(' ').replace(/\s+\d{4,}\b.*$/,'').replace(/^(?:\d+[.)]?\s+|[•#-]\s*)/,'')
        .replace(/\b(?:MWF?|TTh|TR|SuTuTh|Sun|Mon|Tue|Wed|Thu|AM|PM)\b.*$/i,'').trim();
      if(!title && hi===0 && gi>1 && parts.slice(1,gi).every(t=>/^[a-z&'-]+$/i.test(t)))title=parts.slice(1,gi).join(' ');
      if(!title&&pre&&/^[A-Za-z][A-Za-z &.-]{4,}$/.test(pre)&&!extra.test(pre))title=pre;
    }
    if (code && /^\d(?:\.\d{1,3})?\s+[ABCD][+-]?$/i.test(pre)){
      if(!credits)credits=creditsOf(pre.split(/\s+/)[0]);
      if(!grade)grade=gradeOf(pre.split(/\s+/)[1]);
    }
    if(!code){
      if(!credits&&!grade)return null;
      if(!/[a-z]{3}/i.test(title)||extra.test(title)||/\b(?:term|incomplete|passed|failed|campus|section|department|registered|spring|fall|summer|winter|gpa|grade|credits?|points?|hours?|semester|total|student|registration|repeat|withdrawn|university|date|summary|page|academic standing|instructor|room|earned|attempted|overall|status|level|crn|schedule|year)\b/i.test(title))return null;
      if(!grade && !head && !/\b(?:credits?|hours?|hrs?|cr|units?|algebra|biology|calculus|chemistry|physics|history|programming|statistics|english|writing|psychology|engineering|design|economics|math|mathematics)\b/i.test(line) && !/\t/.test(line))return null;
    }
    if(!/[a-z]{2}/i.test(title))title='';
    const name=[code?.id,title].filter(Boolean).join(' ').replace(/\s+/g,' ').trim().slice(0,100);
    return name?{name,credits,grade}:null;
  }
  function parse(text){
    const lines=String(text??'').slice(0,150000).split(/\r\n?|\n/).map(normalize).filter(Boolean);
    const out=[];
    let head=null;
    for(let i=0;i<lines.length && out.length<150;i++){
      let line=lines[i];
      if(extra.test(line)&&!codeOf(line))continue;
      if(/^[A-Z]{2,5}$/.test(line)&&/^\d{3,4}[a-z]?\b/i.test(lines[i+1]||'')&&codeOf(line+' '+lines[i+1]))line+=' '+lines[++i];
      const h=header(line);
      if(h){head=h;continue;}
      if(codeOf(line)){
        for(let j=0;j<3&&i+1<lines.length;j++){
          const next=lines[i+1];
          if(extra.test(next)||header(next)||codeOf(next))break;
          const scan=parseRow(line,head);
          if(scan.credits&&scan.grade)break;
          const more=/^(?:[ABCD][+-]?|[FWPI]|\d{1,2}(?:\.\d{1,3})?)(?:\s|$)/i.test(next);
          if(!more && (scan.credits || codeOf(line).end<line.length || !/^[A-Za-z][A-Za-z &.'-]{3,}(?:\s+\S+)*$/.test(next) || /^(?:room|crn|section|status|location|instructor|meeting|campus|class|registration|building|semester|term|course|page|faculty)\b/i.test(next)))break;
          line+='\t'+next;i++;
        }
      }
      const result=parseRow(line,head);
      if(result)out.push(result);
    }
    return out;
  }
  const api={parse};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.CourseParser=api;
})(globalThis);
