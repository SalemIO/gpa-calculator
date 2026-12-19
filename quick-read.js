/* Lightweight, offline glyph matcher for clean, machine-printed English tables. */
(function (root) {
'use strict';
const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-,.()&:/';
const sx=10, sy=12, size=sx*sy;
function shape(src,stride,x0,x1,y0,y1){
 const a=new Float32Array(size),w=x1-x0,h=y1-y0;
 for(let j=0;j<sy;j++){
   const y=Math.max(0,Math.min(h-1,(j+.5)*h/sy-.5)),iy=Math.floor(y),dy=y-iy;
   const top=(y0+iy)*stride+x0, bottom=iy===h-1?top:top+stride;
   for(let i=0;i<sx;i++){
     const x=Math.max(0,Math.min(w-1,(i+.5)*w/sx-.5)),ix=Math.floor(x),dx=x-ix;
     const b=ix===w-1?ix:ix+1;
     a[j*sx+i]=(1-dy)*(src[top+ix]*(1-dx)+src[top+b]*dx)+dy*(src[bottom+ix]*(1-dx)+src[bottom+b]*dx);
   }
 }
 return a;
}
function bounds(src,stride,left,right,y0,y1,threshold){
 let x=right,r=left,y=y1,b=y0;
 for(let j=y0;j<y1;j++)for(let i=left;i<right;i++)if(src[j*stride+i]>=threshold){
   if(i<x)x=i;if(i>=r)r=i+1;if(j<y)y=j;if(j>=b)b=j+1;
 }
 if(x>=r)return null;
 return {x,r,y,b,w:r-x,h:b-y,p:shape(src,stride,x,r,y,b)};
}
function templates(cap,extra=0){
 const scale=Math.round(Math.min(36,Math.max(10,cap/.72+extra))),cell=scale*2, width=cell*chars.length;
 const c=document.createElement('canvas'); c.width=width;c.height=cell;
 const g=c.getContext('2d',{willReadFrequently:true}),all=[];
 for(const font of ['400 #px Arial','600 #px Arial','400 #px system-ui','400 #px "Helvetica Neue", sans-serif','400 #px "Times New Roman"']){
   g.clearRect(0,0,width,cell);g.fillStyle='#000';g.font=font.replace('#',scale);
   const baseline=Math.floor(scale*1.45);
   for(let i=0;i<chars.length;i++)g.fillText(chars[i],cell*i+(scale>>2),baseline);
   const data=g.getImageData(0,0,width,cell).data;
   const alpha=new Float32Array(width*cell);
   for(let i=0;i<alpha.length;i++)alpha[i]=data[4*i+3]/255;
   const height=bounds(alpha,width,0,cell,0,cell,.46)?.h||cap;
   for(let i=0;i<chars.length;i++){
     const t=bounds(alpha,width,cell*i,cell*(i+1),0,cell,.46);
     if(t)all.push({ch:chars[i],w:t.w/height,h:t.h/height,b:(t.b-baseline)/height,p:t.p});
   }
 }
 c.width=1;c.height=1;
 return all;
}
function classify(a,cap,baseline,bank){
 let cost=1e6,ch='';
 for(const t of bank){
   const dw=a.w/cap-t.w,dh=a.h/cap-t.h,db=(a.b-baseline)/cap-t.b;
   let score=dw*dw*.33+dh*dh*.34+db*db*.43;
   if(score>=cost)continue;
   let s=0;
   for(let j=0;j<size;j++){const d=t.p[j]-a.p[j];s+=d*d;}
   score+=s/size;
   if(score<cost){cost=score;ch=t.ch;}
 }
 return {ch,cost};
}
function line(src,w,y,b,banks,deadline){
 const heights=[],cols=new Float32Array(w),bottoms=new Uint32Array(b-y);
 for(let x=0;x<w;x++){
   let bottom=y,top=b;
   for(let j=y;j<b;j++){
     const a=src[j*w+x];if(a>cols[x])cols[x]=a;
     if(a>=.42){top=Math.min(top,j);bottom=j+1}
   }
   if(bottom>top){heights.push(bottom-top);bottoms[bottom-1-y]++}
 }
 if(heights.length<4)return '';
 heights.sort((a,b)=>a-b);
 const baseline=y+bottoms.indexOf(Math.max(...bottoms))+1;
 const cap=Math.max(heights[Math.floor(.86*heights.length)],baseline-y,6);
 const key=Math.min(26,cap);
 if(!banks.has(key))banks.set(key,[...templates(key),...templates(key,-1),...templates(key,1)]);
 const bank=banks.get(key);
 // Cut adjacent glyphs where antialiasing leaves a low-contrast valley.
 function recognize(left,right,depth){
   const a=bounds(src,w,left,right,y,b,.42);
   if(!a)return {ch:'',cost:.2};
   const best=classify(a,cap,baseline,bank);
   if(depth>=4||a.w<cap*.75||best.cost<.037||a.w>cap*8)return best;
   const splits=[];
   for(let x=a.x+1;x<a.r;x++){
     const width=x-a.x;
     if(width<.12*cap||a.r-x<.11*cap)continue;
     let ink=0;
     for(let j=y;j<b;j++)ink+=Math.min(src[j*w+x-1],src[j*w+x]);
     splits.push({x,score:ink+Math.abs(x-(a.r+a.x)*.5)*.08});
   }
   splits.sort((i,j)=>i.score-j.score);
   for(const s of splits.slice(0,depth>=1?1:3)){
     const leftPart=recognize(a.x,s.x,depth+1),rightPart=recognize(s.x,a.r,depth+1);
     const cost=(leftPart.cost+rightPart.cost)/2+.033;
     if(cost<best.cost){best.cost=cost;best.ch=leftPart.ch+rightPart.ch}
   }
   return best;
 }
 let out='',last=-1;
 for(let x=0;x<w;){
   if(cols[x]<.46){x++;continue}
   if(Date.now()>deadline||out.length>320)return '';
   const start=x;while(x<w&&cols[x]>=.46)x++;
   if(x-start>cap*8)continue;
   const a=recognize(start,x,0);
   if(!a.ch||a.cost>.205)continue;
   const gap=start-last;
   if(last>=0&&gap>=cap*.285)out+=gap>=cap*.97?'\t':' ';
   out+=a.ch;last=x;
 }
 return out.replace(/^([A-Z])5([A-Z]{1,3})(?=\s+[0-9IJlOZ]{3}\b)/,'$1S$2')
   .replace(/([a-z])([A-HJ-Z])(?=[a-zI])/g,'$1 $2')
   .replace(/([a-zA-Z])[I1](?=[a-z]|\s|$)/g,'$1l')
   .replace(/([a-z])0(?=[a-z]|\s)/g,'$1o')
   .replace(/\b([A-Z]{2,5}) ?([0-9IJlOZ]) ?([0-9IJlOZ]) ?([0-9IJlOZ])(?=\s|$)/g,
      (_,code,i,j,k)=>code+' '+(i+j+k).replace(/[IJl]/g,'1').replace(/O/g,'0').replace(/Z/g,'2'))
   .replace(/\b([0-9])[.,]([0O]{2,3})\b/g,'$1.00')
   .replace(/\b8([+-])$/,'B$1')
   .replace(/\s+([+-])(?=\s|$)/g,'$1').replace(/([A-Z]{2,5})\s+([0-9O]{3})(?=\s|$)/g,(_,code,num)=>code+' '+num.replace(/O/g,'0'));
}
function read(canvas){
 const w=canvas.width,h=canvas.height;
 if(!w||!h||w>12000||h>24000||w*h>16000000)return '';
 const rgba=canvas.getContext('2d',{willReadFrequently:true}).getImageData(0,0,w,h).data;
 const gray=new Uint8Array(w*h),hist=new Uint32Array(256);
 for(let i=0;i<gray.length;i++){
   const j=i*4;
   const v=255-((255-((rgba[j]*54+rgba[j+1]*183+rgba[j+2]*19)>>8))*rgba[j+3]/255);
   hist[gray[i]=v]++;
 }
 let bg=0;for(let i=0;i<256;i++)if(hist[i]>hist[bg])bg=i;
 const dir=bg>128?-1:1;
 let lo=0,n=0;
 for(let i=dir<0?0:255;i>=0&&i<=255;i-=dir){n+=hist[i];if(n>=w*h*.003){lo=i;break}}
 const range=Math.max(78,Math.abs(bg-lo));
 const src=new Float32Array(w*h),rows=new Uint32Array(h);
 for(let i=0;i<gray.length;i++)src[i]=Math.max(0,Math.min(1,(gray[i]-bg)*dir/range));
 // Remove rules without deleting short grade plus and minus signs.
 for(let j=0;j<h;j++){
   for(let i=0;i<w;){
     if(src[j*w+i]<.4){i++;continue}
     const x=i;while(i<w&&src[j*w+i]>=.4)i++;
     if(i-x>Math.max(55,w*.11))src.fill(0,j*w+x,j*w+i);
   }
 }
 for(let x=0;x<w;x++){
   for(let j=0;j<h;){
     if(src[j*w+x]<.4){j++;continue}
     const y=j;while(j<h&&src[j*w+x]>=.4)j++;
     if(j-y>Math.max(40,h*.06))for(let k=y;k<j;k++)src[k*w+x]=0;
     else for(let k=y;k<j;k++)rows[k]++;
   }
 }
 const lines=[],banks=new Map(),deadline=Date.now()+1700;
 for(let j=0;j<h&&lines.length<100;){
   if(rows[j]<2){j++;continue}
   const y=j;while(j<h&&rows[j]>=1)j++;
   if(j-y<6||j-y>110)continue;
   const s=line(src,w,y,j,banks,deadline);
   if(Date.now()>deadline)break;
   if(s.trim())lines.push(s.trim());
 }
 return lines.join('\n');
}
root.QuickRead={read};
})(globalThis);
