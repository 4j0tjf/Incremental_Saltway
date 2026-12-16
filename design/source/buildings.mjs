// Draw seven MVP machines on an integer grid. Run with node design/source/buildings.mjs.
import {writeFileSync} from 'node:fs'
const palette={a:'#312034',b:'#6b3e37',c:'#a25634',d:'#e18b42',e:'#ffcc6c',f:'#fff2b5',g:'#37516d',h:'#5a8597',i:'#a2d7d6',j:'#fffedd',k:'#0e6762',l:'#32a891',m:'#9deeac',n:'#ba3827',o:'#ec6032',p:'#3075ae',q:'#66cef0',r:'#66548b',s:'#b99ed1',t:'#cfb098'}
let pixels
function rect(x,y,w,h,k){pixels+='<path fill="'+palette[k]+'" d="M'+x+' '+y+'h'+w+'v'+h+'h-'+w+'Z"/>'}
function frame(x,y,w,h,d='b',l='e',m='c'){
 rect(x,y,w,h,'a');rect(x+1,y+1,w-2,h-2,d);rect(x+1,y+1,w-2,1,l);rect(x+1,y+2,1,h-3,m);rect(x+2,y+2,w-4,h-4,m)
}
function feet(w){
 frame(1,37,w-2,9,'g','i','h');rect(2,43,w-4,1,'g')
 for(let x=3;x<w-3;x+=6){rect(x,40,3,2,'a');rect(x,40,2,1,'i')}
}
function roof(x,y,w,a,b,c){
 for(let i=0;i<9;i++){
  rect(x+8-i,y+i,w-16+i*2,2,'a');if(i)rect(x+9-i,y+i,w-18+i*2,1,i%3===0?a:b)
  for(let j=x+12-i;j<x+w-10+i;j+=6)if(i%3)rect(j,y+i,1,1,c)
 }
 frame(x,y+9,w,4,a,c,b);rect(x+7,y-1,w-14,2,'a');rect(x+8,y,w-16,1,c)
}
function post(x,y,h){frame(x,y,4,h);rect(x+1,y+3,2,1,'a');rect(x+1,y+h-4,2,1,'a')}
function windowAt(x,y){frame(x,y,7,8,'g','i','p');rect(x+2,y+2,3,3,'q');rect(x+3,y+1,1,6,'a');rect(x+1,y+4,5,1,'a');rect(x+1,y+1,1,2,'j')}
function crate(x,y){frame(x,y,10,10);for(let i=1;i<9;i++){rect(x+i,y+i,1,1,'e');rect(x+9-i,y+i,1,1,'d')}}
function save(name,w=32){
 writeFileSync(new URL('../art/unit-'+name+'.svg',import.meta.url),'<svg xmlns="http://www.w3.org/2000/svg" width="'+w*2+'" height="96" viewBox="0 0 '+w+' 48" shape-rendering="crispEdges">'+pixels+'</svg>\n')
 pixels=''
}
pixels=''
feet(32);frame(3,19,26,21);roof(0,9,32,'n','o','e');post(3,21,19);post(25,21,19);frame(8,23,16,17,'g','e','a');crate(9,29);crate(20,31);frame(10,15,12,7);rect(13,17,6,3,'f');save('store')
feet(16);frame(1,25,14,16,'g','i','h');frame(0,30,16,6);frame(2,22,12,10,'b','e','d');rect(4,25,8,2,'a');rect(7,25,2,5,'a');rect(3,26,2,2,'a');rect(11,26,2,2,'a');post(4,35,8);post(9,35,8);save('split',16)
feet(32);frame(6,30,20,10,'g','i','h');post(7,12,6);post(19,12,6)
for(let i=0;i<17;i++){rect(4+Math.floor(i/2),30-i,5,3,'a');rect(5+Math.floor(i/2),30-i,3,2,'d');rect(22-Math.floor(i/2),30-i,5,3,'a');rect(23-Math.floor(i/2),30-i,3,2,'d')}
frame(2,10,28,6);frame(12,8,8,10,'g','i','h');rect(15,16,2,12,'a')
for(let i=0;i<4;i++)frame(10+i,24+i*3,12-2*i,5,'g','i','h');frame(1,33,10,8,'g','q','p');rect(4,36,4,2,'e');save('mine')
feet(32);frame(3,19,26,19,'g','i','h');frame(6,13,6,15,'g','q','p');frame(5,12,8,5);frame(1,25,30,15,'g','i','p');frame(4,28,24,9,'k','j','l');for(let j=0;j<4;j++)rect(6+j*5,31+j%2,3,2,'j')
frame(17,18,9,9);rect(20,20,3,5,'j');rect(19,21,5,3,'j');post(3,33,8);post(25,33,8);save('wash')
feet(48);post(3,17,24);post(41,17,24);roof(0,7,48,'k','l','m');frame(2,24,44,5)
for(let i=0;i<6;i++){let x=5+i*7;frame(x,25,5,13+i%2*3,'k','m','l');rect(x+2,28,1,6,'m')}
frame(1,37,46,5);save('dry',48)
feet(32);frame(3,12,26,23,'r','s','a');for(let x=6;x<28;x+=3)rect(x,16,2,17,x%2?'f':'s');post(2,9,5+26);post(26,9,31);frame(1,14,30,5);frame(1,28,30,6);frame(6,32,20,10,'g','i','j');for(let i=9;i<25;i+=5)rect(i,34,1,5,'q');save('loom')
feet(32);frame(5,13,22,27);roof(2,5,28,'g','p','q');windowAt(8,21);windowAt(17,21);frame(11,30,10,11);rect(17,35,2,2,'f');frame(13,1,6,7,'g','i','h');frame(16,1,10,5,'g','e','d');frame(23,0,4,7,'p','q','i');crate(1,32);save('lab')
