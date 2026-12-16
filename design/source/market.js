'use strict'
const scenes = [
 ['38-arrival','부두 진입','판매 구역에 들어가면 소금 10개를 팔아 20원을 받는다. E는 상점만 연다.'],
 ['39-tools','첫 구매','채집 속도 10원과 정기 판매 10원을 한 번씩 구입할 수 있다.'],
 ['40-sale','정기 판매','첫 정기 판매를 구입하면 5초마다 내 짐의 소금을 판다. 5단계까지 간격을 줄일 수 있다.'],
 ['41-stock','비축 설정','현재 소금 32개에서 예약 4개와 비축 10개를 빼면 예상 매출은 36원이다.'],
 ['42-hire','염전 노예','첫 소금 인형은 10원이다. 다섯 마리씩 고용하면 군도 한도 20마리까지 총 580원이 든다.'],
 ['43-roles','역할 배정','군도 전체 20마리의 수거·채취·혼합·대기 인원을 조정한다.'],
 ['44-area','구역 지정','WASD로 두 모서리를 고르고 E로 확정한다. 물이 들어올 경로와 제외 칸을 먼저 확인한다.'],
 ['45-crew','작업 현장','수거와 채취를 나눠 맡긴 현장이다. 정기 판매와 일꾼의 수익은 따로 기록한다.'],
 ['46-rush','연타','연속으로 긁을수록 가속한다. 물살 갈퀴는 10중첩에서 4초 동안 더 빨라진다.'],
 ['47-crush','파쇄','단단한 칸에 첫 타격을 강화하고 남는 힘을 다음 칸으로 넘긴다.'],
 ['48-prism','결정','직접 완파한 칸 수에 따라 추가 소금을 얻는다.'],
 ['49-echo','메아리','주변에서 이미 긁던 소금을 마저 채집한다. 한 칸 모드에서는 발동하지 않는다.'],
 ['50-buoy','방향 부표','물 위에서 화물을 다음 설비까지 보낸다. 가운데 부표를 돌려 막힘과 복구를 비교할 수 있다.'],
 ['51-value','소금 단가','소금 한 개의 가격을 0.2원씩 네 번 올릴 수 있다. E로 강화한 뒤 자동 판매 탭에서 소금 40개의 예상 수입을 확인해 보자.'],
 ['52-stride','장화 강화','한 번에 초당 0.8칸씩 빨라진다. 24칸을 걷는 데 걸리는 시간이 6초에서 최단 3초로 줄어든다.'],
 ['53-limit','최대 단계','기본 강화 아홉 항목을 모두 완료한 상점이다. 최대 단계에서는 가격 대신 완료 표시가 뜨고 추가 비용이 들지 않는다.'],
 ['54-payout','강화 후 정산','단가 4단계에서 소금 40개는 112원이다. 10개를 남기면 30개만 판매해 84원을 받는다.']
]
const gear = [
 ['speed','채집 속도',10,5,'타격 간격',n=>(.6/(1+.2*n)).toFixed(2)+'초','같은 시간에 소금을 더 자주 긁습니다.'],
 ['width','채집 범위',20,2,'채집 폭',n=>(1+2*n)+'칸','정면과 양옆을 함께 긁습니다. V로 한 칸과 최대 폭을 전환합니다.'],
 ['belt','허리띠',30,6,'내 짐',n=>40+5*n+'칸','한 번에 더 많이 실을 수 있습니다.'],
 ['blade','넓은 날',40,1,'10칸 수확',n=>10+5*n+'개','직접 채집할 때 두 칸마다 소금 1개를 더 얻습니다.'],
 ['stride','장화',50,5,'이동 속도',n=>(4+.8*n).toFixed(1)+'칸/초','강화할 때마다 초당 0.8칸씩 빨라집니다. 최대 5회 강화하면 기본 속도의 두 배로 걷습니다.'],
 ['net','흡착망',60,4,'회수 반경',n=>(1.5+.5*n)+'칸','더 먼 곳에 떨어진 소금도 끌어옵니다.'],
 ['pole','장대',70,3,'전방 거리',n=>1+n+'칸','정면의 소금층에 더 멀리 닿습니다.'],
 ['sort','소금 선별',100,1,'10칸 수확',n=>15+10*n+'개','직접 완파한 칸마다 소금 1개를 더 얻습니다.'],
 ['value','소금 단가',30,4,'개당 가격',n=>unit(n).toFixed(1)+'원','부두·정기 판매·일꾼이 파는 소금에 적용됩니다. 소금벽돌은 기존처럼 한 장에 6원입니다.']
]
const branches = [
 ['rush','연타','빠른 연속 채집','물살 갈퀴','#874024','#f69a33','속도 1단계 기준 · 물살 발동 시 초당 4.25회','타격을 이어 갈수록 작업이 빨라집니다.',
  ['박차','한 번 긁을 때마다 타격 빈도 +5%p · 최대 5중첩'],
  ['가속 톱니','최대 10중첩 · 유지 시간 2초 → 4초'],
  ['물살 갈퀴','10중첩에서 4초 동안 타격 빈도 1.5배 · 종료 후 초기화']],
 ['crush','파쇄','단단한 소금층','쐐기 갈퀴','#283b66','#6786b1','경도 3 · 기본 피해 1 기준 3회 → 2회','단단한 층을 깨고 남은 힘을 저장합니다.',
  ['돌기촉','중앙 칸에 가하는 첫 타격의 경도 피해 +1'],
  ['축력 손잡이','직접 타격 3회마다 다음 타격의 모든 대상에 피해 +1'],
  ['쐐기 갈퀴','중앙 칸의 초과 피해를 최대 2점까지 다음 칸에 전달']],
 ['prism','결정','추가 수확','별소금 갈퀴','#115055','#26b69c','넓은 날과 선별 보유 · 첫 20칸에서 50개 → 59개','같은 수의 소금 칸에서 더 많이 얻습니다.',
  ['정제 홈','직접 완파 5칸마다 소금 1개 추가'],
  ['쌍결정','10칸마다 해당 칸의 기본 수확분을 한 번 더 획득'],
  ['별소금 갈퀴','20칸마다 다음 5칸의 기본 수확분 두 배']],
 ['echo','메아리','남은 칸 마무리','종소리 갈퀴','#523063','#a071c5','반경 2칸 · V 한 칸 모드에서는 비활성화','긁다 남긴 소금 칸을 가까이에서 마무리합니다.',
  ['잔울림','직접 타격 4회마다 진행 중인 다른 한 칸의 경도 −1'],
  ['되울림','한 번에 최대 3칸 · 완료에 가까운 칸부터 처리'],
  ['종소리 갈퀴','2회마다 발동 · 메아리로 얻은 소금을 즉시 회수']]
]
const $=id=>document.getElementById(id)
const assets={},ctx=$('field').getContext('2d')
const png='white-wharf'
const files=[png,'anchor','coin','box','rake','clock','gear','post-box','sale-bell','saltling','salt','bolt','flag','walk-1','scrape-1','unit-pump','unit-press','unit-dock','platform','crystals','canals','ground','world/buoy','cargo','flow','rake-pulse','salt-loot','brick','blocked','buoy','chart','crate','hammer','wave','pin',...gear.map(g=>'up-'+g[0]),...branches.map(b=>'rake-'+b[0])]
const path=n=>'art/'+n+(n===png?'.png':'.svg')
const img=n=>'<img alt="" src="'+assets[n].src+'">'
const sprite=(n,x,y,w,h,scale=1)=>'<span class="sprite" style="width:'+w*scale+'px;height:'+h*scale+'px;background-image:url('+assets[n].src+');background-size:'+assets[n].naturalWidth*scale+'px auto;background-position:-'+x*w*scale+'px -'+y*h*scale+'px"></span>'
const bot=(row,z=1,frame=0)=>sprite('saltling',frame,row,48,48,z)
const tag=t=>'<span class="flag">'+t+'</span>'
const stat=(label,v,cl='stats')=>'<div class="'+cl+'"><span>'+label+'</span><b>'+v+'</b></div>'
const btn=(a,cl,t,txt='')=>'<button type="button" data-act="'+a+'" class="'+cl+'" '+(txt?'aria-label="'+txt+'"':'')+'>'+t+'</button>'
const act=(a,t,off=false)=>btn(a,'button'+(off?' disabled':''),'<kbd>E</kbd>'+t)
const keys=(...rows)=>'<div class="keybar">'+rows.map(([a,b,c])=>btn(c||'noop','', '<kbd>'+a+'</kbd>'+b)).join('')+'</div>'
const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi))
const price=n=>n.toLocaleString('ko-KR')+'원'
const periods=[0,5,3,2,1,.5],fees=[10,20,40,80,160],roles=['수거','채취','혼합','대기']
const startCash=[20,20,10,320,580,280,190,128,260,260,260,260,1100,300,600,840,86]
const param=new URLSearchParams(location.search)
let S,noticeTimer,animation
function selectPage(i){
 i=(i+scenes.length)%scenes.length
 S={i,scene:i,cash:startCash[i],sel:i===3?2:0,lv:Array(gear.length).fill(0),sold:i!==0,auto:i===3?1:i>=4?2:0,on:i>=3,save:i===3?10:0,salt:i===3?32:0,lock:i===3?4:0,
   hires:i===5?20:i<=4?0:6,qty:1,work:i===5?[6,8,4,2]:i<=4?[0,0,0,0]:[2,2,2,0],
   mods:Array(4).fill(i>=8?2:0),equipped:-1,zone:[7,6],anchor:[0,1],turn:0,hidden:false}
 if(i>=2)S.lv[0]=1
 if(i===0)S.cash=20
 if(i===5)S.sel=2
 if(i>=13){
  S.i=i===16?2:1
  S.sel=i===14?4:i===16?0:8
  S.lv=i===15?gear.map(g=>g[3]):[2,1,0,1,0,1,0,0,i===16?4:0]
  S.salt=40
 }
 $('message').textContent=''
 $('title').textContent=scenes[i][0].slice(0,2)+'　'+scenes[i][1]
 $('caption').textContent=scenes[i][2]
 $('index').textContent=(i+1)+' / '+scenes.length
 $('list').innerHTML=scenes.map((s,k)=>btn('page:'+k,k===i?'mark':'',s[1])).join('')
 drawUI()
}
function tab(){return S.i===1?0:S.i<=3?1:S.i<=5?2:3}
function showTab(k){
 S.i=[1,2,4,8][(k+4)%4]
 S.sel=0;drawUI()
}
function say(t){clearTimeout(noticeTimer);$('message').textContent=t;noticeTimer=setTimeout(()=>$('message').textContent='',2000)}
function charge(n){if(S.cash<n){say('자금이 '+price(n-S.cash)+' 부족합니다.');return false}S.cash-=n;return true}
function shop(){
 const k=tab()
 const icons=[img('gear'),img('coin'),bot(0,.875),img('rake')]
 return '<div class="shade"></div><div class="shop frame"><div class="boxhead">'+img('anchor')+(S.i===1&&S.scene<=1?'흰부두 장비 상점':'흰부두 현장 상점')+'<span class="pill">'+(S.i===1&&S.scene<=1?'부두':'U　현장 구매')+'</span><div class="row money">'+img('coin')+'<em>공동 자금</em>'+price(S.cash)+'</div>'+btn('close','close','×','상점 닫기')+'</div><div class="tabs">'+['기본 강화','자동 판매','염전 노예','갈퀴 개조'].map((n,i)=>btn('tab:'+i,i===k?'active':'',icons[i]+n)).join('')+'</div>'+[tools,sale,crew,rakes][k]()+keys(['← →','상점 탭','right'],['↑ ↓','항목 선택','down'],['E','선택 / 구입','ok'],['Esc','닫기','close'])+'</div>'
}
function cost(i){return Math.ceil(gear[i][2]*14**S.lv[i]/10**S.lv[i])}
// Each example starts with no carried fraction. Keep prices in tenths until settlement.
function tenths(q,level=S.lv[8]){return q*(20+level*2)}
function unit(level){return tenths(1,level)/10}
function revenue(q,level){return Math.floor(tenths(q,level)/10)}
function tools(){
 const i=S.sel,m=S.lv[i],g=gear[i],cap=g[3],locked=i===7&&!S.lv[3],max=m>=cap,p=cost(i)
 const pair=fn=>fn(m)+(max?'':' → '+fn(m+1))
 const completed=gear.filter((row,j)=>row[3]===S.lv[j]).length
 const first=S.scene<=1
 let t='<div class="split basic"><div class="tower"><div class="row paper ledger">'+img(first?'coin':'gear')+'<b class="teal">'+(first?'부두 판매　+20원':'강화 완료　'+completed+' / 9종')+'</b><small class="end">'+(first?'소금 10개 × 2원':'군도 공용　·　항목별 횟수 제한')+'</small></div><div class="cards">'
 gear.forEach(([id,name,,limit],j)=>{
  const level=S.lv[j],full=level>=limit,blocked=j===7&&!S.lv[3]
  t+=btn('gear:'+j,'entry'+(full?' complete':'')+(i===j?' hot':''),'<div class="row">'+img('up-'+id)+'<b>'+name+'</b></div>'+tier(limit,level)+'<div class="row"><small>'+level+' / '+limit+'</small><span class="price '+(!full&&S.cash<cost(j)?'scarce':'')+'">'+(full?'✓ 최대':blocked?'잠김':price(cost(j)))+'</span></div>')
 })
 t+='</div></div><div class="paper detail"><h2>'+g[1]+'　'+m+' / '+cap+'<span class="end">'+tag(max?'강화 완료':(cap-m)+'회 남음')+'</span></h2>'
 if(i===4||i===8){
  const sale=i===8
  const compare=sale?n=>price(revenue(40,n)):n=>(24/(4+.8*n)).toFixed(2)+'초'
  t+='<div class="showcase '+(sale?'gold':'wind')+'">'+img('up-'+g[0])+'<div><small>'+(sale?'소금 40개 판매':'평지 24칸 이동')+'</small><b>'+pair(compare)+'</b></div></div>'
  t+='<div class="steps">'+Array.from({length:cap+1},(_,j)=>'<div class="'+(j===m?'now':j===m+1?'soon':'')+'"><small>'+(j?j+'단계':'기본')+'</small><b>'+(sale?unit(j).toFixed(1)+'원':(4+.8*j).toFixed(1)+'칸')+'</b></div>').join('')+'</div>'
 }else t+='<div class="poster">'+img('up-'+g[0])+'</div>'
 t+='<p>'+g[6]+'</p><div style="margin-top:auto">'+stat(g[4],pair(g[5]))+(max?stat('남은 강화 횟수','0회'):stat(p>S.cash?'부족 금액':'구입 후 잔액',price(Math.abs(S.cash-p))))+'</div>'
 return t+(max?'<button class="button capped" disabled>✓　최대 단계 도달</button>':act('ok',locked?'넓은 날 필요':price(p)+'에 구입',locked||p>S.cash))+'</div></div>'
}
function tier(n,l){return '<div class="tierline">'+Array.from({length:n},(_,i)=>'<i class="'+(i<l?'done':i===l?'future':'')+'"></i>').join('')+'</div>'}
function sale(){
 let n=S.auto,p=fees[n],q=Math.max(0,S.salt-S.lock-S.save)
 let l='<h2>정기 판매<span class="end">'+tag(n?n+' / 5단계':'미구입')+'</span></h2><div class="poster">'+sprite('sale-bell',1,0,64,64,2)+'</div>'
 l+='<div class="row tier">판매 주기 <b class="end">'+(n?periods[n]+'초':'부두 진입만')+(n<5?' → '+periods[n+1]+'초':' · 최대')+'</b></div>'+tier(5,n)
 l+='<p>어디서든 내 짐의 소금을 개당 '+price(unit())+'에 팝니다. 부두에 들어가면 주기와 관계없이 즉시 정산합니다.</p><div style="margin-top:auto">'+stat(n===5?'남은 강화 횟수':S.cash>=p?'구입 후 잔액':'부족 금액',n===5?'0회':price(Math.abs(S.cash-p)))+'</div>'+act('upgrade',n===5?'최대 단계':price(p)+(n?'에 주기 단축':'에 정기 판매 시작'),n===5||S.cash<p)
 let r='<h2>내 판매 설정<span class="end">'+btn('toggle','toggle'+(S.on?'':' off'),S.on?'켜짐':'꺼짐')+'</span></h2>'
 r+=stat('내 짐 · 소금',S.salt+' / '+(40+5*S.lv[2])+'개')+stat('예약된 소금',S.lock+'개')+'<div class="row" style="margin-top:9px"><b>남길 소금</b><small class="end">개인 설정</small></div>'
 r+='<div class="picks">'+[0,5,10,20,-1].map(k=>btn('save:'+k,'tile'+(k===S.save||k===-1&&![0,5,10,20].includes(S.save)?' hot':''),k<0?'직접 입력':k+'개')).join('')+'</div>'
 r+=stat('판매 가능',(S.lock+S.save>S.salt?'비축 우선 · ':S.salt+' − '+S.lock+' − '+S.save+' = ')+q+'개')+stat('예상액 · '+q+'개 × '+price(unit()),price(revenue(q)),'values')
 r+='<div style="margin-top:auto" class="tip">'+(S.on?'다음 판매까지 '+periods[n]+'초 · ':'정기 판매 꺼짐 · ')+(tenths(q)%10?'남은 '+(tenths(q)%10)/10+'원은 다음 판매에 합산합니다.':'소금벽돌, 공장 창고와 회수함은 정기 판매에서 제외됩니다.')+'</div>'
 return '<div class="split sale"><div class="paper">'+l+'</div><div class="paper">'+r+'</div></div>'
}
function hireCost(){const q=Math.min(20-S.hires,S.qty);return q*(9+2*S.hires+q)}
function crew(){
 const n=S.hires,p=hireCost(),q=Math.min(20-n,S.qty)
 let l='<h2>소금 인형 고용<span class="end">'+tag(n+' / 20마리')+'</span></h2><div class="poster workerArt">'+bot(1,2.25)+bot(0,3.5)+bot(2,2.25,2)+'</div>'
 l+='<p>떨어진 소금을 줍고 지정한 염전을 파는 소금 인형입니다. 유지비는 없어요.</p>'
 l+='<div class="picks">'+[1,5].map(k=>btn('qty:'+k,'tile'+(k===S.qty?' hot':''),k+'마리씩')).join('')+'</div>'
 l+=stat(n===20?'군도 고용 한도':'고용 후 잔액',n===20?'20마리':S.cash>=p?price(S.cash-p):price(p-S.cash)+' 부족')+act('hire',q?q+'마리 고용　·　'+price(p):'고용 완료　20 / 20',!q||S.cash<p)
 let r='<h2>역할 배정<small class="end">역할 변경 무료</small></h2><div class="roles">'
 roles.forEach((name,j)=>{
  r+=btn('role:'+j,'entry'+(j===S.sel?' hot':''),'<div class="row">'+bot(j+1,1.25,j===1?2:0)+'<b>'+name+'</b><strong>'+S.work[j]+'마리</strong></div><small>'+['반경 8칸의 소금 줍기','지정 구역만 채집하기','수거 후 남은 시간에 채취','작업 중단 · 적재분 판매'][j]+'</small>')
 })
 r+='</div><div class="picks">'+btn('move:-1','tile','− 1')+'<div class="row" style="flex:2;justify-content:center;font-size:17px">'+roles[S.sel]+' ↔ '+(S.sel===3?'혼합':'대기')+'</div>'+btn('move:1','tile','+ 1')+'</div>'
 r+=btn('zone','button',img('chart')+(S.area?'작업 구역 변경　·　채취 가능 '+S.area+'칸':'작업 구역 지정　·　최대 12 × 12칸'))
 return '<div class="split crew"><div class="paper">'+l+'</div><div class="paper">'+r+'</div></div>'
}
function rakes(){
 const i=S.i-8,b=branches[i],n=S.mods[i],p=[30,60,120][n],active=S.equipped===i
 const choices=branches.map((x,j)=>btn('branch:'+j,'entry'+(i===j?' hot':''),img('rake-'+x[0])+'<div><b>'+x[1]+'　'+S.mods[j]+' / 3</b><small>'+(j===S.equipped?'장착 중 · ':'')+x[2]+'</small></div>')).join('')
 let t='<div class="banner" style="--lit:'+b[5]+';--tone:'+b[4]+'">'+img('rake-'+b[0])+'<div><h2>'+b[3]+'　'+tag('최종 형태')+'</h2><p>'+b[7]+'</p><small>'+b[6]+'</small></div><div class="end pulse">'+sprite('rake-pulse',2,i,64,64,1.5)+'</div></div>'
 t+='<div class="nodes">'+b.slice(8).map(([name,desc],j)=>btn(j<n?'equip':'mod:'+j,'node '+(j<n?'own':j===n?'hot':''),'<i>0'+(j+1)+'</i><div><b>'+name+'</b><small>'+desc+'</small></div><strong>'+(j<n?'보유':(j>n?'잠김 · ':'')+price([30,60,120][j]))+'</strong>')).join('')+'</div>'
 t+='<div class="row" style="align-items:stretch">'+(n>0?btn('equip','button',active?'장착 중':'무료 장착'):'')+'<div class="end" style="flex:1;display:grid">'+act('ok',n===3?'최대 단계':price(p)+'에 개조 · '+(S.cash<p?'부족 ':'잔액 ')+price(Math.abs(S.cash-p)),n===3||S.cash<p)+'</div></div>'
 return '<div class="split rake"><div class="tower">'+choices+'</div><div class="paper">'+t+'</div></div>'
}
const label=(x,y,s)=>'<div class="fieldtag dark" style="left:'+x+'px;top:'+y+'px">'+s+'</div>'
const popup=(s,ic='coin')=>'<div class="popup row frame">'+img(ic)+s+'</div>'
const corner=(ic,title,t)=>'<div class="corner frame"><h2 class="row">'+img(ic)+title+'</h2>'+t+'</div>'
function hud(salt,amount=S.cash){
 return '<div class="hud"><div class="row frame">'+img('anchor')+'흰부두 <span class="pill">혼자 하기</span></div><div class="row frame">'+img('coin')+'<em>보유 자금</em>'+price(amount)+'<i class="sep"></i>'+img('box')+'<em>내 짐</em>'+salt+' / '+(40+5*S.lv[2])+'</div></div>'
}
function zoneInfo(){
 let [x,y]=S.zone,[a,b]=S.anchor||S.zone
 let left=Math.min(a,x),top=Math.min(y,b),right=Math.max(x,a),bottom=Math.max(b,y)
 let w=right-left+1,h=bottom-top+1
 const within=(x,y)=>x>=left&&x<=right&&y>=top&&y<=bottom
 const exclude=[[3,2],[6,4],[4,5]].filter(([x,y])=>within(x,y))
 return {left,top,right,bottom,w,h,exclude,within}
}
function worldUI(){
 if(S.i===0){
  return hud(0)+popup('부두 판매　·　소금 10개　+20원')+label(365,357,'판매 구역　2 × 3')+label(504,552,'<kbd>E</kbd>상점 열기')+
   corner('up-speed','첫 강화 준비 완료','<p>남은 20원으로 두 가지를 바로 구매할 수 있어요.</p>'+stat('채집 속도 1단계','10원')+stat('정기 판매 1단계','10원')+act('dock','상점 열기'))+
   keys(['E','상점 열기','dock'],['U','현장 상점','dock'])
 }
 if(S.i===6){
  const z=zoneInfo(),step=S.anchor?'두 번째 모서리':'첫 번째 모서리'
  return hud(12)+popup('작업 구역 지정　·　'+step,'chart')+
  corner('flag','작업 구역 미리보기',stat('선택 크기',z.w+' × '+z.h+'칸')+stat('채취 가능',z.w*z.h-z.exclude.length+'칸')+stat('보호 대상',z.exclude.length+'칸')+'<p>물결 표시는 채취 후 물이 들어오는 길입니다. × 표시는 건너뜁니다.</p>'+act('ok',S.anchor?'이 구역으로 확정':'시작점 선택'))+
  keys(['WASD','커서 이동','noop'],['E',S.anchor?'구역 확정':'시작점','ok'],['Esc','취소','back'])
 }
 if(S.i===7){

  return hud(32)+popup('일꾼 판매　·　소금 10개　+20원','coin')+
   '<div class="cashlog dark">'+(S.on?'다음 판매 '+periods[S.auto]+'초　·　예상 +'+Math.max(0,32-S.save-S.lock)*2+'원':'정기 판매 꺼짐')+'</div>'+
   label(481,375,'수거　·　7 / 10')+label(873,523,'채취　·　경도 1')+
   corner('post-box','최근 1분 매출',stat('부두 진입','0원')+stat('정기 판매','+64원')+stat('일꾼 '+S.hires+'마리','+20원')+stat('선적대','0원')+stat('합계','84원','values'))+
   keys(['U','현장 상점','market'])
 }
 return hud(0)+popup(S.turn?'운송 중단　·　두 번째 부표의 방향을 확인하세요':'부표로 취수기와 압축기 잇기',S.turn?'blocked':'buoy')+
 label(224,305,'취수기　·　소금')+label(800,305,'압축기　·　소금 2개 → 벽돌 1장')+label(1312,305,'선적대　·　납품 / 판매')+
 label(576,388,S.turn?'막힘　·　북쪽':'방향 부표　·　동쪽')+
 '<div class="corner frame" style="left:228px;right:auto;bottom:117px;width:1080px"><h2 class="row">'+img('buoy')+'물길 위의 방향 부표<span class="end">'+tag('100원　·　전력 0 kW')+'</span></h2><p>설비 옆 물칸에 놓고 받는 시설 쪽으로 돌리세요. 직선 최대 8칸, 초당 2개까지 보냅니다.</p><div class="row">'+img('salt')+'소금　→　압축기　'+img('brick')+'소금벽돌　→　선적대 <div class="end">'+btn('turn','button','<kbd>R</kbd>'+(S.turn?'동쪽으로 복구':'방향 바꿔 보기'))+'</div></div></div>'+
 keys(['R','부표 방향 비교','turn'],['F1','안내 숨기기','hide'])
}
function drawUI(){
 const shopMode=![0,6,7,12].includes(S.i)
 $('ui').innerHTML=shopMode?shop():worldUI()
 if(S.hidden)$('ui').querySelector('.keybar')?.remove()
 draw(0)
}
function draw(t){
 let c=ctx;c.imageSmoothingEnabled=false
 const fr=Math.floor(t/145)%4
 const piece=(name,x,y,w,h,u=0,v=0,scale=1)=>{
   c.drawImage(assets[name],u*w,v*h,w,h,Math.round(x),Math.round(y),w*scale,h*scale)
 }
 const full=(n,x,y,w,h=w)=>c.drawImage(assets[n],x,y,w,h)
 function tile(x,y,mask){piece('canals',x,y,32,32,mask%4,Math.floor(mask/4),2)}
 function botAt(x,y,r,z=2.5){piece('saltling',x-24*z,y-48*z,48,48,fr,r,z)}
 function person(x,y,scrape=false){
  c.fillStyle='#50303344';c.fillRect(x-30,y-8,60,12)
  piece(scrape?'scrape-1':'walk-1',x-40,y-120,32,48,scrape?fr:0,0,2.5)
 }
 function rect(x,y,w,h,color,stroke,dash){
  c.fillStyle=color;c.fillRect(x,y,w,h)
  c.strokeStyle=stroke;c.lineWidth=4;c.setLineDash(dash?[12,7]:[]);c.strokeRect(x+2,y+2,w-4,h-4);c.setLineDash([])
 }
 if(S.i===0){
  c.drawImage(assets[png],0,90,836,470,0,0,1536,864)
  for(let y=0;y<3;y++)for(let x=0;x<2;x++)full('platform',264+x*96,388+y*96,96)
  rect(264,388,192,288,'#ffdc5666','#ffec63',true)
  piece('sale-bell',660,365,64,64,Math.floor(t/440)%2,0,3.5)
  for(let j=0;j<3;j++)full('coin',287+j*55,395,36)
  for(let i=0;i<4;i++)full('crystals',[605,983,905,536][i],[711,430,639,382][i],52,46)
  person(361,606);return
 }
 full(png,0,0,1536,864)
 if(S.i===12){
  const by=416
  for(let x of [160,736,1248])full('platform',x,by-32,128)
  for(let j of [0,1,2,3,4,5,6,9,10,11,12,13,14]){
   tile(288+j*64,by,5)
   if([0,4,9,12].includes(j))piece('world/buoy',288+j*64,by-26,32,48,fr%2,S.turn&&j===4?0:1,2)
   else piece('flow',288+j*64,by,32,32,1,0,2)
  }
  for(let [x,b] of [[160,'pump'],[736,'press'],[1248,'dock']])full('unit-'+b,x,by-99,128,192)
  const shift=(Math.floor(t*.25)+54)%160
  for(let j=0;j<3;j++){
   const dx=shift+j*160
   if(dx<430&&(!S.turn||dx<255))piece('cargo',285+dx,452,16,16,fr%2,0,2)
   if(!S.turn&&dx<370)piece('cargo',850+dx,452,16,16,2+fr%2,0,2)
  }
  if(S.turn)full('blocked',544,414,64)
  return
 }
 if(S.i!==6&&S.i!==7)return
 // The world is enlarged for area selection. The field below is a 12 by 12 tile window.
 for(let i=0;i<20;i++)tile(136+i*64,314,5)
 if(S.i===6){
  let z=zoneInfo(),ox=387,oy=210,g=46
  for(let i=0;i<12;i++)tile(ox-64,oy-25+i*64,10)
  for(let x=0;x<12;x++)for(let y=0;y<12;y++){
   const a=ox+x*g,b=oy+y*g,inside=z.within(x,y)
   c.fillStyle=inside?'#75c99899':'#fff4eecf';c.fillRect(a,b,g,g)
   c.strokeStyle=inside?'#337a63aa':'#b9918166';c.lineWidth=1;c.strokeRect(a,b,g,g)
   if(inside&&x===z.left&&z.left===0)piece('flow',a+6,b+6,32,32,1)
   if((x===3&&y===2)||(x===6&&y===4)||(x===4&&y===5)){
    full(x===3?'flag':'crystals',a+2,b+2,40,40)
    if(inside)full('blocked',a+6,b+6,34)
   }
  }
  rect(ox+z.left*g,oy+z.top*g,z.w*g,z.h*g,'#22634b0c','#20614c',true)
  rect(ox+g*S.zone[0],oy+g*S.zone[1],g,g,'#ffbe4044','#c14f18',false)
  if(S.anchor)full('pin',ox+g*S.anchor[0]+6,oy+g*S.anchor[1]+4,34)
  botAt(263,567,2,2);botAt(1016,431,3,2);person(1030,665)
  return
 }
 for(let j=0;j<4;j++)tile(641,378+j*64,10)
 for(let j=0;j<7;j++)tile(257+j*64,634,j===6?3:5)
 const work=[[481,515,1],[348,618,1],[873,670,2],[993,514,2],[525,765,3],[233,522,3]]
 for(let k=0;k<7;k++)piece('salt-loot',282+Math.floor(k%4)*74,490+Math.floor(k/4)*67,32,32,fr,0,2)
 for(let [x,y] of [[908,734],[1070,485],[1057,642],[606,462],[784,436]])full('crystals',x,y,52,46)
 for(let [x,y,d] of work.slice(0,S.hires))botAt(x,y,d,2.25)
 person(754,561,true)
 full('coin',372,406,46)
}
function action(id){
 let [a,val]=id.split(':'),j=Number(val),k=tab()
 if(a==='page'){selectPage(j);return}
 if(a==='tab'){showTab(j);return}
 if(a==='dock'){selectPage(1);return}
 if(a==='close'){if([0,7,12].includes(S.i))return;selectPage(7);return}
 if(a==='market'){if(S.i===0)return selectPage(1);showTab(1);return}
 if(a==='turn'&&S.i===12)S.turn=1-S.turn
 if(a==='hide')S.hidden=!S.hidden
 if(a==='left'||a==='right'){
  if([0,7,12].includes(S.i))return
  showTab(k+(a==='left'?-1:1));return
 }
 if(a==='down'||a==='up'){
  const step=a==='down'?1:-1
  if(k===3)S.i=8+(S.i-8+4+step)%4
  else{
   let cap=[gear.length,3,4][k]
   S.sel=(S.sel+cap+step)%cap
   if(k===1){$('ui').querySelector(['[data-act="upgrade"]','[data-act="toggle"]','[data-act="save:10"]'][S.sel])?.focus({focusVisible:true});return}
  }
 }
 if(a==='gear'){S.sel=j}
 if(a==='branch')S.i=8+j
 if(a==='ok'){
  if(S.i===6){
   if(!S.anchor)S.anchor=[...S.zone]
   else{const z=zoneInfo();if(!S.hires)return say('먼저 소금 인형을 고용하세요.');const area=z.w*z.h-z.exclude.length;if(!area)return say('채취 가능한 칸이 없습니다.');S.i=5;S.sel=2;S.area=area;say('작업 구역 확정　·　'+area+'칸')}
  }else if(S.i===0)return selectPage(1)
  else if(S.i===7)return action('market')
  else if(S.i===12)return action('turn')
  else if(k===0){
   const i=S.sel
   if(S.lv[i]>=gear[i][3])return say('이미 최대 단계입니다.')
   if(i===7&&!S.lv[3])return say('넓은 날 구입 후 열립니다.')
   if(!charge(cost(i)))return
   S.lv[i]++;say(gear[i][1]+' '+S.lv[i]+'단계 구입 완료')
   if(i===0&&!S.auto){showTab(1);return}
  }else if(k===1)return action('upgrade')
  else if(k===2)return action('hire')
  else return action('mod:'+S.mods[S.i-8])
 }
 if(a==='upgrade'){
  if(S.auto===5)return say('이미 최고 속도입니다.')
  if(!charge(fees[S.auto]))return
  S.auto++;S.on=true;say('정기 판매 '+S.auto+'단계　·　'+periods[S.auto]+'초마다 정산')
 }
 if(a==='toggle'){
  if(!S.auto)return say('정기 판매 1단계가 필요합니다.')
  S.on=!S.on
 }
 if(a==='save'){
  if(j===-1){
   const cap=40+5*S.lv[2]
   $('ui').insertAdjacentHTML('beforeend','<form class="frame inlineField"><label>남길 소금　0 ~ '+cap+'개<input required type="number" min="0" max="'+cap+'" value="'+S.save+'"></label><button class="button">저장</button></form>')
   const form=document.querySelector('form')
   form.onsubmit=e=>{e.preventDefault();S.save=+form.querySelector('input').value;drawUI()}
   form.querySelector('input').select();return
  }
  S.save=j
 }
 if(a==='qty')S.qty=j
 if(a==='role')S.sel=j
 if(a==='move'){
   const i=S.sel,b=i===3?2:3
   if(S.work[b]-j<0||S.work[i]+j<0)return say(j>0?roles[b]+' 인원이 없습니다.':roles[i]+' 인원이 없습니다.')
   S.work[i]+=j;S.work[b]-=j
 }
 if(a==='hire'){
  const q=Math.min(20-S.hires,S.qty)
  if(!q)return say('군도 최대 20마리입니다.')
  if(!charge(hireCost()))return
  S.hires+=q;S.work[2]+=q;S.sel=2
  say('혼합 '+q+'마리 추가　·　고용 '+S.hires+' / 20')
 }
 if(a==='zone'){if(!S.hires)return say('먼저 소금 인형을 고용하세요.');S.i=6;S.anchor=null;S.zone=[1,1]}
 if(a==='back'){
  if(S.anchor)S.anchor=null
  else{S.i=5;S.sel=2}
 }
 if(a==='mod'||a==='equip'){
  let i=S.i-8
  if(a==='mod'){
   if(S.mods[i]===3)return say('이미 최종 형태입니다.')
   if(j!==S.mods[i])return say('앞 단계를 먼저 구입하세요.')
   if(!charge([30,60,120][j]))return
   S.mods[i]++
  }
  S.equipped=i;say(branches[i][1]+' '+S.mods[i]+'단계 장착 완료')
 }
 drawUI()
}
function scale(){$('screen').style.transform='scale('+$('view').getBoundingClientRect().width/1536+')'}
function big(){document.body.classList.toggle('big');$('zoom').textContent=document.body.classList.contains('big')?'축소':'크게 보기';scale()}
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-act]')
 if(btn)action(btn.dataset.act)
 else if(e.target.id==='field'||e.target.id==='ui'){
  if(S.i!==6)return
  const v=$('view').getBoundingClientRect(),z=v.width/1536
  const x=Math.floor(((e.clientX-v.left)/z-387)/46),y=Math.floor(((e.clientY-v.top)/z-210)/46)
  if(x>=0&&x<12&&y>=0&&y<12){S.zone=[x,y];action('ok')}
 }
})
document.addEventListener('keydown',e=>{
 if(!S||e.ctrlKey||e.altKey||e.metaKey)return
 if(document.querySelector('.inlineField')){if(e.key==='Escape')drawUI();return}
 if(e.code==='Escape'&&document.body.classList.contains('big')){big();return}
 if(S.i===6){
  const step={KeyA:[-1,0],KeyD:[1,0],KeyS:[0,1],KeyW:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.code]
  if(step){e.preventDefault();S.zone=S.zone.map((n,i)=>clamp(n+step[i],0,11));drawUI();return}
 }
 if(e.code==='KeyE'&&document.activeElement?.dataset.act&&document.activeElement.closest('.sale')){document.activeElement.click();return}
 const pick={ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',KeyE:'ok',KeyU:'market',Escape:S.i===6?'back':'close',KeyR:'turn',F1:'hide'}[e.code]
 if(!pick||e.repeat)return
 e.preventDefault()
 if([0,7,12].includes(S.i)&&['up','down'].includes(pick))return
 action(pick)
})
$('prev').onclick=()=>selectPage(S.scene-1)
$('next').onclick=()=>selectPage(S.scene+1)
$('reset').onclick=()=>selectPage(S.scene)
$('zoom').onclick=big
new ResizeObserver(scale).observe($('view'))
async function start(){
 await Promise.all(files.map(async n=>{const im=new Image();assets[n]=im;im.src=path(n);await im.decode()}))
 await document.fonts.ready
 selectPage(clamp((Number(param.get('board'))||51)-38,0,scenes.length-1))
 scale();window.ready=true
 if(!param.has('still')&&!matchMedia('(prefers-reduced-motion: reduce)').matches){
  let last=-200
  function tick(t){
   if(t-last>=120){
    last=t
    if([0,6,7,12].includes(S.i))draw(t)
    const effect=document.querySelector('.pulse .sprite')
    document.querySelectorAll('.workerArt .sprite').forEach((el,i)=>{el.style.backgroundPositionX=(-el.offsetWidth*((Math.floor(t/220)+i)%4))+'px'})
    const bell=document.querySelector('.sale .sprite')
    if(bell)bell.style.backgroundPositionX=(Math.floor(t/460)%2?-128:0)+'px'
    if(effect)effect.style.backgroundPositionX=(-96*(Math.floor(t/145)%4))+'px'
   }
   animation=requestAnimationFrame(tick)
  }
  animation=requestAnimationFrame(tick)
 }
}
start()
