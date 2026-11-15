// @ts-nocheck: ported verbatim from prototype/index.html (pixel helpers, hero sprites, 64x40 answer art).
// Regenerate with the snippet in apps/game/README if the prototype art changes.
/* eslint-disable */
export const K = "#1d1a3a";
/* ---------- pixel helpers ---------- */
function mk(c){
  const r=(x,y,w,h,col)=>{c.fillStyle=col;c.fillRect(Math.round(x),Math.round(y),Math.max(1,Math.round(w)),Math.max(1,Math.round(h)));};
  const circ=(cx,cy,rad,col)=>{for(let y=-rad;y<=rad;y++){const w=Math.round(Math.sqrt(rad*rad-y*y));r(cx-w,cy+y,w*2+1,1,col);}};
  const tri=(cx,y,w,h,col)=>{for(let i=0;i<h;i++){const ww=Math.max(1,Math.round((i+1)/h*w));r(cx-ww/2,y+i,ww,1,col);}};
  const dith=(x,y,w,h,col,off)=>{c.fillStyle=col;off=off||0;for(let yy=y;yy<y+h;yy++)for(let xx=x;xx<x+w;xx++)if((xx+yy+off)%2===0)c.fillRect(xx,yy,1,1);};
  const sky=(a,b,split)=>{split=split||22;r(0,0,64,40,a);r(0,split,64,40-split,b);dith(0,split-3,64,3,b);};
  const cloud=(x,y)=>{r(x+2,y,5,1,'#fff');r(x,y+1,9,2,'#fff');r(x+1,y+3,7,1,'#dbe8f7');};
  const spr=(s,x,y,sc)=>{sc=sc||1;s.g.forEach((row,j)=>{[...row].forEach((ch,i)=>{if(s.p[ch])r(x+i*sc,y+j*sc,sc,sc,s.p[ch]);});});};
  return {r,circ,tri,dith,sky,cloud,spr};
}
function seeded(n){let s=n;return()=>{s=(s*9301+49297)%233280;return s/233280;};}

/* ---------- hero sprites (original) ---------- */
const SPR={
  pip:{p:{g:'#1f8a4c',G:'#35d16f',S:'#f6a98a',K:K,m:'#c0505a',P:'#5a3df0',O:'#ff5a1f'},g:[
  "...gGGGg....","..GGgGGGG...",".gGGGGgGGg..",".gSSSSSSSg..","..SKSSSKS...","..SSSSSSS...","...SSmSS....",
  "..OPPPPPO...",".OOPPKPPOO..",".OOPPPPPOO..",".SOPPKPPOS..","..OOOOOOO...","..OOO.OOO...","..OOO.OOO...",
  "..OOO.OOO...","..GGG.GGG...","..KKK.KKK..."]},
  juno:{p:{H:'#2e2018',S:'#f2c9a0',K:K,m:'#c0505a',Y:'#f4ec6a',P:'#e59ad0',G:'#8a8a8a',B:'#a07040'},g:[
  "...HH.......","..HHHH.....S","..HHHHH....S",".HHSSSSH...S",".HSKSSKSH.SS",".HSSSSSSH.S.","...SSmSS..S.",
  "...YYYYYYYS.","..SYYPYYYY..","..SYYYPYY...","..S.YYYYP...","....GGGGG...","....GG.GG...","....SS.SS...",
  "....SS.SS...","....SS.SS...","....BB.BB..."]},
  rex:{p:{y:'#ffe27a',Y:'#f0a020',R:'#d0302a',h:'#6a3a1a',S:'#f2b98a',K:K,m:'#a04040',G:'#4f6b2a',g:'#7a9a3a',B:'#25407a'},g:[
  "..y.Y.y.....","..YRYRY...Y.","..YYYYY..YRY",".hhSSSShh.Y.",".hSKSSKSh.Y.",".hSSSSSSh.Y.",".hhSmmShh.Y.",
  "..GGGGGG..Y.",".BGgGGgGB.Y.","BBGGGGGGBSY.","BBGGYYGGB.Y.","SBGGGGGGB.Y.","..GGGGGG..Y.","..BBBBBB..Y.",
  ".BBBBBBBB.Y.",".BBBBBBBB...","BBBBBBBBBB.."]}
};

/* ---------- answer art (64x40 scenes) ---------- */
function heroScene(d,s){d.sky('#9ad8f5','#c8ecff',22);d.cloud(4,4);d.cloud(48,9);d.r(0,34,64,6,'#58b84a');d.dith(0,34,64,1,'#3f9e46');d.spr(s,20,0,2);}
function book(d,x,y,w,h,col,spine){d.r(x,y,w,h,col);d.r(x,y,2,h,spine);d.r(x+w,y+1,1,h-1,'#fff');}
function bigBook(d,col,spine,q){
  d.r(0,0,64,40,'#fff6e0');d.dith(0,0,64,40,'#f6ead0');
  d.r(22,36,22,2,'#d8ccb0');d.r(44,5,2,31,'#fff');d.r(46,6,1,30,'#d8ccb0');
  d.r(20,4,24,32,col);d.r(20,4,3,32,spine);
  if(q){d.r(28,10,9,2,'#fff');d.r(35,12,2,4,'#fff');d.r(31,16,4,2,'#fff');d.r(31,18,2,3,'#fff');d.r(31,23,2,2,'#fff');}
  else{d.r(26,11,14,3,'#fffaf0');d.r(26,16,10,2,'#fffaf0');d.r(28,26,10,5,spine);d.circ(33,28,2,'#fffaf0');}
}
const ART={
  pip:d=>heroScene(d,SPR.pip), juno:d=>heroScene(d,SPR.juno), rex:d=>heroScene(d,SPR.rex),
  grade0:d=>{d.r(0,0,64,40,'#e8f6d0');d.r(0,34,64,6,'#c9a26a');book(d,18,26,28,8,'#e8456b','#a02a48');d.r(30,20,2,6,'#3f9e46');d.r(27,19,3,2,'#58b84a');d.r(32,18,3,2,'#58b84a');},
  grade1:d=>{d.r(0,0,64,40,'#e0f0ff');d.r(0,34,64,6,'#c9a26a');book(d,16,28,30,6,'#2a8fd6','#1a5a9a');book(d,19,22,26,6,'#ffd23f','#c09a10');d.r(30,12,2,10,'#3f9e46');d.circ(31,10,3,'#58b84a');},
  grade2:d=>{d.r(0,0,64,40,'#efe6ff');d.r(0,34,64,6,'#c9a26a');book(d,14,29,34,5,'#5a3df0','#3a20b0');book(d,17,24,30,5,'#2f9e6a','#1a6a44');book(d,15,19,32,5,'#ff8a3d','#c05a10');book(d,19,14,28,5,'#e8456b','#a02a48');d.r(31,5,2,9,'#6b3e22');d.circ(32,5,4,'#3f9e46');d.r(30,3,1,1,'#e8456b');},
  beach:d=>{d.sky('#7cc8f5','#a8dcf8',16);d.circ(52,7,4,'#ffd23f');d.cloud(4,4);d.r(0,18,64,8,'#2a8fd6');d.dith(0,18,64,2,'#5fb4ec');for(let x=2;x<64;x+=8)d.r(x,22,3,1,'#cfeaff');
    d.r(0,26,64,14,'#f3d58b');d.dith(0,26,64,2,'#e6c06a');d.r(13,15,2,16,'#8a5a2c');d.r(6,13,8,2,'#2f9e46');d.r(14,12,8,2,'#2f9e46');d.r(8,11,4,1,'#3fbf56');d.r(16,10,4,1,'#3fbf56');d.r(11,14,5,2,'#3fbf56');d.r(13,16,2,2,'#5a3a1a');
    d.circ(46,31,4,'#a08a7a');d.circ(52,33,2,'#8a7466');d.r(30,34,2,1,'#ff9aa8');d.r(36,37,2,1,'#fff');},
  mountains:d=>{d.sky('#6fb8f0','#bfe3fb',18);d.cloud(42,3);d.tri(20,8,36,22,'#6b7a99');d.tri(20,8,10,6,'#fff');d.tri(46,12,32,18,'#57668a');d.tri(46,12,9,5,'#fff');
    d.r(0,29,64,11,'#58b84a');d.dith(0,29,64,2,'#4aa03e');d.r(34,32,12,4,'#fffaf0');d.r(39,32,1,4,'#c9b99a');d.r(33,36,14,1,'#8a5a2c');d.r(35,33,3,1,'#9a9a9a');d.r(41,33,3,1,'#9a9a9a');},
  forest:d=>{d.r(0,0,64,40,'#2d6b3a');d.dith(22,0,12,34,'#e8e07a');[4,16,46,58].forEach((x,i)=>{d.r(x,8,3,28,'#5a3a1a');d.circ(x+1,7,7,i%2?'#3f9e46':'#4aaa50');});
    d.r(0,33,64,7,'#2f7a3a');d.tri(32,22,34,18,'#c9a26a');d.r(31,22,2,4,'#3a3a5a');d.r(31,21,2,1,'#f2b98a');},
  city:d=>{d.r(0,0,64,40,'#3b2a7a');d.r(0,10,64,10,'#7a3a9a');d.dith(0,8,64,2,'#7a3a9a');d.r(0,20,64,20,'#e0709a');d.dith(0,18,64,2,'#e0709a');
    [[2,8,22],[11,6,28],[18,9,18],[28,7,32],[36,10,24],[47,6,30],[54,9,20]].forEach(b=>{const[x,w,h]=b;d.r(x,40-h,w,h,K);for(let yy=40-h+2;yy<38;yy+=3)for(let xx=x+1;xx<x+w-1;xx+=2)if((xx*7+yy*3)%5<3)d.r(xx,yy,1,1,'#ffd23f');});
    d.r(31,4,1,4,K);d.r(31,3,1,1,'#ff5a5a');},
  animals:d=>{d.sky('#9ad8f5','#bfe8ff',20);d.r(0,26,64,14,'#58b84a');d.r(51,14,3,14,'#7a4a2a');d.circ(52,12,8,'#3f9e46');
    const o='#ff7a2a';d.r(12,18,6,5,o);d.r(12,16,2,2,o);d.r(16,16,2,2,o);d.r(13,21,4,2,'#fff');d.r(14,21,2,1,K);d.r(13,19,1,1,K);d.r(16,19,1,1,K);d.r(13,23,9,5,o);d.r(14,24,4,3,'#fff');d.r(14,28,2,2,K);d.r(19,28,2,2,K);d.r(22,22,4,3,o);d.r(25,21,2,2,'#fff');
    d.r(23,4,17,9,'#fff');d.r(25,13,3,2,'#fff');d.r(26,6,1,5,K);d.r(29,6,1,5,K);d.r(27,8,2,1,K);d.r(32,6,1,1,K);d.r(32,8,1,3,K);d.r(35,6,1,3,K);d.r(35,10,1,1,K);
    const w='#f4f4f4';d.r(38,25,7,5,w);d.r(40,21,5,4,w);d.r(40,16,1,5,w);d.r(43,16,1,5,w);d.r(43,17,1,3,'#ffb0c0');d.r(43,22,1,1,K);d.r(37,27,2,2,w);},
  powers:d=>{d.sky('#4ea6f2','#8fd0ff',24);[[0,8],[7,12],[16,6],[24,10],[34,7],[42,13],[52,9],[58,11]].forEach(b=>d.r(b[0],40-b[1],7,b[1],'#2a5aa0'));
    d.r(6,16,8,1,'#fff');d.r(4,19,10,1,'#fff');d.r(8,22,6,1,'#fff');d.r(16,15,10,6,'#e8302a');d.r(22,15,12,4,'#2a4ad0');d.r(34,14,4,4,'#f2b98a');d.r(34,13,4,1,'#2e2018');d.r(38,15,2,2,'#f2b98a');d.r(28,15,1,4,'#ffd23f');d.r(25,16,2,2,'#ffd23f');
    const y='#ffd23f';d.r(49,3,4,2,y);d.r(48,5,4,2,y);d.r(46,7,6,2,y);d.r(48,9,3,2,y);d.r(47,11,2,2,y);d.r(46,13,2,1,y);},
  royals:d=>{d.sky('#b9a6f2','#e6dcff',22);d.r(14,18,36,22,'#a8a8c0');d.r(9,10,9,30,'#9090b0');d.r(46,10,9,30,'#9090b0');for(let x=14;x<50;x+=4)d.r(x,16,2,2,'#a8a8c0');
    d.tri(13.5,2,11,8,'#5a3df0');d.tri(50.5,2,11,8,'#5a3df0');d.r(28,29,8,11,'#5a3a1a');d.circ(32,29,4,'#5a3a1a');d.r(12,16,2,3,'#ffd23f');d.r(49,16,2,3,'#ffd23f');d.r(20,22,3,3,'#ffd23f');d.r(41,22,3,3,'#ffd23f');
    d.r(26,7,12,4,'#ffd23f');d.r(26,5,2,2,'#ffd23f');d.r(31,4,2,3,'#ffd23f');d.r(36,5,2,2,'#ffd23f');d.r(29,8,1,1,'#e8302a');d.r(34,8,1,1,'#2a8fd6');
    [[4,5],[58,8],[22,2],[42,3]].forEach(p=>{d.r(p[0],p[1]-1,1,3,'#fff');d.r(p[0]-1,p[1],3,1,'#fff');});},
  kids:d=>{d.sky('#9ad8f5','#c8ecff',22);d.r(0,34,64,6,'#58b84a');d.r(34,14,26,20,'#d0503a');d.tri(47,5,30,10,'#7a2a2a');d.r(46,8,3,3,'#ffd23f');d.r(45,25,5,9,'#5a3a1a');d.r(37,18,4,4,'#bfe8ff');d.r(53,18,4,4,'#bfe8ff');
    d.r(9,20,4,4,'#f2c9a0');d.r(9,19,4,2,'#2e2018');d.r(8,24,6,6,'#2a8fd6');d.r(14,24,2,5,'#ffd23f');d.r(9,30,2,4,K);d.r(12,30,2,4,K);
    d.r(21,20,4,4,'#8a5a3a');d.r(21,19,4,2,'#1a1a1a');d.r(20,18,1,4,'#1a1a1a');d.r(20,24,6,6,'#e8456b');d.r(18,24,2,5,'#2f9e6a');d.r(21,30,2,4,K);d.r(24,30,2,4,K);},
  race:d=>{d.r(0,0,64,40,'#9ad8f5');d.r(0,6,64,10,'#8a8aa0');const rnd=seeded(3);for(let i=0;i<60;i++)d.r(Math.floor(rnd()*64),7+Math.floor(rnd()*8),1,1,['#ffd23f','#e8456b','#fff','#2a8fd6'][i%4]);
    d.r(0,16,64,6,'#58b84a');d.r(0,22,64,18,'#c8503a');d.r(0,27,64,1,'#fff');d.r(0,33,64,1,'#fff');for(let y=22;y<40;y+=2)for(let x=52;x<56;x+=2){d.r(x+((y/2)%2?1:0),y,1,1,'#fff');d.r(x+((y/2)%2?0:1),y+1,1,1,K);}
    [[18,22,'#2a4ad0'],[30,28,'#ffd23f']].forEach(rn=>{const[x,y,c]=rn;d.r(x+2,y,3,3,'#8a5a3a');d.r(x+1,y+3,5,3,c);d.r(x+5,y+3,2,1,'#8a5a3a');d.r(x,y+5,1,1,'#8a5a3a');d.r(x,y+6,2,1,K);d.r(x+5,y+6,2,1,K);d.r(x-6,y+2,4,1,'#fff');});},
  space:d=>{d.r(0,0,64,40,'#1a1238');const rnd=seeded(9);for(let i=0;i<30;i++)d.r(Math.floor(rnd()*64),Math.floor(rnd()*24),1,1,i%5?'#fff':'#ffd23f');
    d.circ(46,14,8,'#5a3d9a');d.dith(40,8,8,12,'#7a5dc0');d.r(32,14,28,1,'#a8a0ff');d.r(34,13,4,1,'#a8a0ff');
    [[4,4,24,'#2a2050'],[11,5,16,'#241a48'],[18,3,30,'#2a2050'],[24,6,14,'#241a48']].forEach(t=>{const[x,w,h,c]=t;d.r(x,40-h,w,h,c);d.tri(x+w/2,40-h-5,w,5,c);for(let yy=40-h+2;yy<38;yy+=4)d.r(x+1,yy,w-2,1,'#7ae0ff');});
    d.circ(52,38,7,'#3a2e6a');d.r(0,37,64,3,'#120c28');},
  dragon:d=>{d.r(0,0,64,40,'#f2b04a');d.r(0,0,64,12,'#e88a3a');d.dith(0,12,64,2,'#e88a3a');d.circ(42,16,5,'#fff2b0');
    d.r(32,26,32,14,'#4a3020');d.tri(52,10,22,17,'#5a3a26');d.r(30,32,4,8,'#4a3020');d.r(53,20,2,6,K);d.r(53,19,2,1,'#c0c0c0');d.r(55,16,1,5,'#e0e8f0');
    const D='#3a2018';d.r(10,14,14,5,D);d.r(22,11,3,4,D);d.r(23,9,6,3,D);d.r(28,11,2,1,D);d.r(4,16,7,2,D);d.r(1,17,4,1,D);for(let i=0;i<9;i++)d.r(12+i,13-i,Math.max(1,9-i),1,D);
    d.r(13,19,2,3,D);d.r(20,19,2,3,D);d.r(30,9,3,2,'#ff5a1f');d.r(33,8,3,4,'#ffd23f');d.r(36,9,2,2,'#ff5a1f');},
  party:d=>{d.r(0,0,64,40,'#1e2a6a');d.dith(8,8,8,26,'#3a4aa0');d.dith(46,8,8,26,'#3a4aa0');d.r(32,0,1,3,'#cccccc');d.circ(32,7,5,'#c8d0e0');d.dith(27,2,11,11,'#8890a8');d.r(30,4,2,1,'#fff');
    const rnd=seeded(5),cs=['#ffd23f','#e8456b','#7ae0ff','#7ae04a','#fff'];for(let i=0;i<40;i++)d.r(Math.floor(rnd()*64),Math.floor(rnd()*28),1+(i%2),1,cs[i%5]);
    for(let x=4;x<64;x+=8){d.circ(x,32,3,'#0e1238');d.r(x-4,35,9,5,'#0e1238');if(x%16===4){d.r(x+3,25,1,6,'#0e1238');d.r(x-4,25,1,6,'#0e1238');}}},
  strange:d=>{d.r(0,0,64,40,'#3a2a5a');d.dith(0,0,64,10,'#4a3a6a');d.r(16,21,32,13,K);d.r(14,18,36,3,'#38344e');d.r(16,18,32,2,'#7ae04a');d.circ(24,15,2,'#7ae04a');d.circ(37,12,3,'#9af06a');d.circ(29,9,1,'#9af06a');
    d.circ(31,17,2,'#fff');d.r(31,17,1,1,K);d.r(42,9,2,9,'#c050c0');d.r(44,8,2,2,'#c050c0');d.r(43,12,1,1,'#ff9aff');
    d.r(18,34,2,4,K);d.r(44,34,2,4,K);d.r(22,34,20,3,'#ff5a1f');d.dith(22,34,20,3,'#ffd23f');},
  healthy:d=>{d.r(0,0,64,40,'#e8f6d0');d.r(0,30,64,10,'#c9a26a');d.dith(0,30,64,1,'#b08a50');d.circ(22,20,5,'#3f9e46');d.circ(30,18,6,'#58b84a');d.circ(38,20,5,'#3f9e46');d.circ(34,22,2,'#e8302a');d.circ(26,22,2,'#ff8a2a');
    d.r(14,23,30,7,'#fffaf0');d.r(16,30,26,2,'#e0d8c8');d.r(14,23,30,1,'#e0d8c8');d.r(50,16,3,14,'#ff8a2a');d.r(50,13,1,3,'#3f9e46');d.r(52,13,1,3,'#3f9e46');d.circ(7,26,4,'#e8302a');d.r(7,20,1,2,'#5a3a1a');d.r(8,20,2,1,'#3f9e46');d.r(5,24,1,1,'#ff8080');},
  pizza:d=>{d.r(0,0,64,40,'#fff2d0');for(let y=0;y<40;y+=4)for(let x=0;x<64;x+=4)if((x+y)%8===0)d.r(x,y,4,4,'#f6c0c0');
    for(let i=0;i<26;i++){const w=Math.round(30*(1-i/26));d.r(32-w/2,9+i,w,1,'#ffd23f');}d.dith(22,10,20,10,'#ffbf3a');d.r(16,6,32,4,'#c07a2a');d.r(16,6,32,1,'#e09a4a');
    d.circ(27,13,2,'#c0302a');d.circ(37,14,2,'#c0302a');d.circ(32,21,2,'#c0302a');d.r(30,16,2,1,'#3f9e46');d.r(35,19,2,1,'#3f9e46');},
  cake:d=>{d.r(0,0,64,40,'#ffe0e8');d.r(12,34,40,2,'#fff');d.r(14,36,36,1,'#e0d0d8');d.r(18,16,28,18,'#5a2e1a');d.r(18,25,28,2,'#f2d0b0');d.r(18,16,28,3,'#3a1a0e');
    d.r(20,19,2,3,'#3a1a0e');d.r(27,19,2,4,'#3a1a0e');d.r(35,19,2,2,'#3a1a0e');d.r(42,19,2,3,'#3a1a0e');d.circ(32,13,2,'#e8302a');d.r(33,9,1,3,'#3f9e46');
    [[22,15,'#ffd23f'],[38,14,'#7ae0ff'],[26,14,'#fff'],[42,15,'#e8456b']].forEach(s=>d.r(s[0],s[1],2,1,s[2]));},
  laugh:d=>{d.r(0,0,64,40,'#fff2b0');d.dith(0,0,64,40,'#ffe680');d.circ(32,20,14,K);d.circ(32,20,13,'#ffd23f');d.r(24,15,5,1,K);d.r(23,16,1,1,K);d.r(29,16,1,1,K);d.r(35,15,5,1,K);d.r(34,16,1,1,K);d.r(40,16,1,1,K);
    d.r(24,22,16,7,'#7a1a2a');d.r(24,22,16,1,'#fff');d.r(28,26,8,3,'#e8456b');d.r(16,17,2,4,'#4fb3e8');d.r(46,17,2,4,'#4fb3e8');},
  adventure:d=>{d.r(0,0,64,40,'#2a8fd6');d.dith(0,0,64,40,'#3a9fe6');d.r(8,4,48,32,'#f2d8a0');d.dith(8,4,48,2,'#d8b878');d.dith(8,34,48,2,'#d8b878');d.circ(22,16,6,'#7ac05a');d.circ(42,24,7,'#7ac05a');d.r(20,15,3,2,'#3f9e46');
    [[14,28],[17,26],[20,25],[24,24],[28,24],[31,25],[34,26],[37,25]].forEach(p=>d.r(p[0],p[1],1,1,'#8a3a1a'));for(let i=0;i<5;i++){d.r(41+i,21+i,1,1,'#d0302a');d.r(45-i,21+i,1,1,'#d0302a');}
    d.r(48,8,1,5,K);d.r(46,10,5,1,K);d.r(48,7,1,1,'#d0302a');},
  spooky:d=>{d.r(0,0,64,40,'#1a1838');d.circ(50,8,5,'#f2f0d0');d.circ(48,7,1,'#d8d4b0');d.r(0,36,64,4,'#100e24');d.r(12,17,28,23,'#2a2440');d.tri(26,6,32,12,'#120f28');d.r(34,7,4,8,'#2a2440');
    d.r(16,21,4,4,'#ffd23f');d.r(31,21,4,4,'#ffd23f');d.r(17,22,1,1,'#2a2440');d.r(23,30,6,10,'#0e0c1e');
    d.circ(51,24,4,'#f0f0ff');d.r(47,24,9,7,'#f0f0ff');d.r(47,31,2,1,'#f0f0ff');d.r(50,31,2,1,'#f0f0ff');d.r(53,31,2,1,'#f0f0ff');d.r(49,23,1,2,K);d.r(52,23,1,2,K);d.r(50,27,2,1,K);
    [[8,8],[18,4]].forEach(b=>{d.r(b[0],b[1],1,1,K);d.r(b[0]-2,b[1]-1,2,1,'#06051a');d.r(b[0]+1,b[1]-1,2,1,'#06051a');});},
  puzzle:d=>{d.r(0,0,64,40,'#c8e6ff');d.dith(0,0,64,40,'#b8daf8');d.r(12,8,10,3,'#5a3df0');d.r(20,11,3,5,'#5a3df0');d.r(16,15,5,3,'#5a3df0');d.r(16,18,3,4,'#5a3df0');d.r(16,25,3,3,'#5a3df0');
    d.circ(40,17,10,K);d.circ(40,17,8,'#e8f6ff');d.dith(33,10,14,14,'#bfe8ff');d.r(35,12,4,1,'#fff');d.r(34,13,1,3,'#fff');for(let i=0;i<9;i++)d.r(47+i,24+i,4,4,'#8a5a2c');},
  willems:d=>bigBook(d,'#4fb3e8','#2a7fb0'), pilkey:d=>bigBook(d,'#e8456b','#a02a48'), osborne:d=>bigBook(d,'#2f9e6a','#1a6a44'),
  kinney:d=>bigBook(d,'#ffd23f','#c09a10'), telgemeier:d=>bigBook(d,'#7a4cf0','#4a2ab0'), none:d=>bigBook(d,'#b8b0a0','#8a8270',true)
};


export { mk, seeded, SPR, ART };
