'use strict'
// Seeded 3× pixel landscapes. Each bay uses a different water mask.
const ports=[
['갈대만','갈대 늪','해초 · 해수 · 조개','천','150','3,600','늪 바깥에 양식장을 나누고 말린 섬유 두 묶음으로 천을 짜세요.','양식장','직조기','dry','loom','lab','127e84 28b8ae 92e7c4 7c502f dfb25d b2cb52 558837 1e5640 ffe17a'],
['붉은톱','역류까지 18초','철광 · 점토 · 모래','철판','300','7,200','지선이 20초 동안 거꾸로 흐릅니다. 수문을 닫아 철광을 지키세요.','철광 지선','역류 수문','mine','store','split','155370 428fa2 94cdd1 6c302c f4a15d db7641 b34325 832138 ffdc64'],
['유목항','합류 수로','목재 · 구리광','펌프','600','15,000','숲과 광산에서 온 두 물길을 합치세요. 한쪽이 밀리면 분배비를 조정하세요.','벌목장','합류점','store','split','mine','126d88 32aebb b2f2d6 663e25 d5a066 87ae51 42804b 224c32 fddb6a'],
['거울여','반사 표식','수정','제어기','900','32,000','한 쌍의 수정에 비친 빛을 따라 안전한 환적지에 부표를 놓으세요.','수정 광맥','환적지','mine','dock','lab','3b559b 5bbad1 c2ffff 524282 ac96cd 72d7d5 5393b4 4c3984 f7dafa'],
['온천섬','분출까지 12초','유황','정수기','1,200','54,000','김이 솟는 땅은 피하고 두 물줄기 사이에 정수 시설을 배치하세요.','간헐천','정수 시설','pump','wash','wheel','176587 3ab7b9 fbffee 694146 d79560 e6bd7f ba784b 984636 ffebac'],
['진주협','왕복선 2개','진주','신호기','1,800','72,000','북쪽과 남쪽에 왕복선을 따로 배치해 선착장 대기를 줄이세요.','북쪽 항로','남쪽 항로','dock','dock','store','293074 6166b7 62d8ec 452763 c679b5 965fa9 6348a1 3e2766 ffddc4'],
['편지바다','우편선 대기','전 항구 수입','수문핵','2,400','96,000','세 갈래 부품망을 연결하고 우편선 한 척으로 마지막 운항을 시작하세요.','부품 선단','우편선','lab','dock','store','164577 2182a6 69d9c7 663846 ffa96a efbd67 b95959 5d345b fff2b1']]
function paintPort(canvas,num){
 const i=num>=133?Math.min(6,num-133):0,c=canvas.getContext('2d')
 const [deep,sea,foam,edge,sand,grass,leaf,dark,shine]=ports[i][12].split(' ').map(k=>'#'+k)
 let seed=706+i*181
 function rnd(n){seed=(1664525*seed+1013904223)>>>0;return Math.floor(n*seed/4294967296)}
 function r(x,y,w,h,col){c.fillStyle=col;c.fillRect(Math.floor(x),Math.floor(y),w,h)}
 function lump(x,y,w,h,col){for(let j=-h;j<=h;j++){let a=Math.floor(w*Math.sqrt(1-j*j/(h*h)));r(x-a,y+j,a*2+1,1,col)}}
 function rock(x,y,w,col){lump(x,y+1,w,Math.ceil(.6*w),edge);lump(x,y-1,w-1,Math.ceil(.52*w),col);r(x-w+2,y-2,w-2,2,shine);r(x+1,y,w-2,2,'#40224355')}
 function wet(x,y){
  if(y<15||y>274||x<14||x>498||Math.abs(y-140-5*Math.sin(x*.047+i))<(i===5?17:10))return true
  switch(i){
   case 0:return x>143&&x<159&&y>140||x>315&&x<329&&y<140
   case 1:return x>209&&x<225&&y>135
   case 2:return Math.abs(x-120-y*.48)<9&&y<140||x>181&&x<200&&y>140
   case 3:return Math.abs(y-215-7*Math.sin(.04*x))<9||Math.abs(x-232)<12
   case 4:return (x-122)**2+(y-206)**2<1296||(x-278)**2+(y-65)**2<1225
   case 5:return Math.abs(y-218+6*Math.cos(.04*x))<13||Math.abs(x-320)<11
   case 6:return [88,203,308].some(v=>Math.abs(x-v)<8)&&y<145||x>250&&x<278&&y>145
  }
 }
 for(let y=0;y<288;y+=2)for(let x=0;x<512;x+=2){
  if(wet(x,y)){
   let rim=!wet(x,y-2)||!wet(x,y+2)||!wet(x-2,y)||!wet(x+2,y)
   r(x,y,2,2,rim?foam:(!wet(x,y-7)||!wet(x,y+7)||rnd(10)<3?sea:deep))
   if(!rnd(15))r(x,y,2+rnd(5),1,rnd(2)?'#ffffff65':'#1427553d')
  }else{
   let path=Math.abs(y-108)<9||Math.abs(y-192)<11||Math.abs(x-251)<10||Math.abs(x-71)<8
   let near=wet(x+4,y)||wet(x-4,y)||wet(x,y+4)||wet(x,y-4)
   r(x,y,2,2,near?(wet(x,y+3)?edge:sand):path?sand:3*Math.sin(.22*x)+2*Math.cos(y*.43)+rnd(4)<0?leaf:grass)
   if(!rnd(4))r(x,y,1+rnd(3),1,rnd(2)?'#fffcaa49':'#52274c35')
  }
 }
 function plant(x,y){
  r(x-1,y-7,3,8,edge)
  for(let [dx,dy,a] of [[0,-10,8],[-5,-7,5],[5,-8,6],[0,-15,6]]){
   lump(x+dx,y+dy,a,a-1,dark);lump(x+dx-1,y+dy-2,a-1,a-2,leaf)
   for(let k=0;k<13;k++)r(x+dx-4+rnd(7),y+dy-5+rnd(5),2,2,rnd(3)?grass:shine)
  }
 }
 function gem(x,y){
  let m=6+rnd(12)
  for(let a=0;a<m;a++){let w=Math.min(4,a+1,m-a+1);r(x-w,y+a-m,2*w+1,1,dark);r(x-w+1,y+a-m,w,1,foam);r(x,y+a-m,w,1,leaf)}
  r(x-2,y-m+3,2,6,'white')
 }
 for(let j=0;j<435;j++){
  let x=rnd(510),y=rnd(282)
  if(wet(x,y))continue
  if(y<65||y>252||x>451||x<43){
   if(i===3)gem(x,y)
   else if(i===1||i===4)rock(x,y,5+rnd(6),leaf)
   else plant(x,y)
  }else if(!rnd(3)){r(x,y,1,4,dark);r(x-1,y,3,2,shine)}
 }
 for(let x=20;x<485;x+=7)if(!wet(x,119)&&!wet(x+3,119)){
  r(x,117,7,2,edge);r(x,117,7,1,sand);r(x,114,2,7,edge);r(x,114,2,1,shine)
 }
 for(let x of [53,255]){
  r(x-3,115,24,55,'#331d2c')
  for(let y=115;y<170;y+=5){r(x-2,y,22,4,'#ae5c39');r(x-1,y,19,1,'#f4ae58')}
  for(let y=116;y<170;y+=10)for(let dx of [-4,18])rock(x+dx,y,3,'#bc7542')
 }
 for(let a=0;a<68;a++){
  let x=22+rnd(310),y=212+rnd(58)
  if(wet(x,y))continue
  if(i===0)for(let j=0;j<6;j++){let q=x+rnd(7),l=8+rnd(8);r(q,y-l,1,l,dark);r(q,y-l,2,5,shine)}
  if(i===1)rock(x,y,5+rnd(5),'#655066')
  if(i===2){r(x,y,15,5,edge);r(x,y,15,1,sand);rock(x+14,y+2,3,sand)}
  if(i===3)gem(x,y)
  if(i===4)rock(x,y,4,'#f8e359')
  if(i===5){lump(x,y,4,3,dark);lump(x,y-2,3,3,'#ffb5df');r(x-2,y-4,3,2,'white')}
  if(i===6){r(x,y,3,3,shine);r(x-1,y+1,5,1,'white')}
 }
 if(i===4)for(let x of [114,126,273,283])for(let j=1;j<12;j++)lump(x+Math.sin(j)*3,(x>200?66:219)-4*j,2+rnd(4),4,'#e5ffff8c')
 if(i>=5)for(let x=34;x<460;x+=29){lump(x,117,6,6,'#ffbb642c');r(x,109,1,9,dark);r(x-1,110,3,4,'#ffdc76');r(x-1,110,1,3,'white')}
}
