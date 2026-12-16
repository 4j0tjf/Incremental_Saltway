'use strict'
const scenes = [
 ['38-arrival','부두 진입','판매 구역에 들어가면 소금 10개를 팔아 20원을 받는다. E는 상점만 연다.'],
 ['39-tools','첫 구매','채집 속도 10원과 정기 판매 10원을 한 번씩 구입할 수 있다.'],
 ['40-sale','정기 판매','첫 정기 판매를 구입하면 5초마다 내 짐의 소금을 판다. 5단계까지 간격을 줄일 수 있다.'],
 ['41-stock','비축 설정','현재 소금 32개에서 예약 4개와 비축 10개를 빼면 예상 매출은 36원이다.'],
 ['42-hire','첫 고용','첫 소금 인형은 10원이다. 다섯 마리씩 고용하면 군도 한도 20마리까지 총 580원이 든다.'],
 ['43-roles','역할 배정','군도 전체 20마리의 수거·채취·혼합·대기 인원을 조정한다.'],
 ['44-area','구역 지정','WASD로 두 모서리를 고르고 E로 확정한다. 물이 들어올 경로와 제외 칸을 먼저 확인한다.'],
 ['45-crew','작업 현장','수거와 채취를 나눠 맡긴 현장이다. 일꾼이 판 소금의 수량과 매출을 확인할 수 있다.'],
 ['46-rush','연타','연속으로 긁을수록 가속한다. 물살 갈퀴는 10중첩에서 4초 동안 더 빨라진다.'],
 ['47-crush','파쇄','단단한 칸에 첫 타격을 강화하고 남는 힘을 다음 칸으로 넘긴다.'],
 ['48-prism','결정','직접 완파한 칸 수에 따라 추가 소금을 얻는다.'],
 ['49-echo','메아리','주변에서 이미 긁던 소금을 마저 채집한다. 한 칸 모드에서는 발동하지 않는다.'],
 ['50-buoy','방향 부표','물 위에서 화물을 다음 설비까지 보낸다. 가운데 부표를 돌려 막힘과 복구를 비교할 수 있다.'],
 ['51-value','소금 단가','소금 한 개의 가격을 0.2원씩 네 번 올릴 수 있다. E로 강화한 뒤 자동 판매 탭에서 소금 40개의 예상 수입을 확인해 보자.'],
 ['52-stride','장화 강화','한 번에 초당 0.8칸씩 빨라진다. 24칸을 걷는 데 걸리는 시간이 6초에서 최단 3초로 줄어든다.'],
 ['53-limit','최대 단계','기본 강화 아홉 항목을 모두 완료한 상점이다. 최대 단계에서는 가격 대신 완료 표시가 뜨고 추가 비용이 들지 않는다.'],
 ['54-payout','강화 후 정산','단가 4단계에서 소금 40개는 112원이다. 10개를 남기면 30개만 판매해 84원을 받는다.'],
 ['55-search','자동 작업','고용한 인형이 구역 지정 없이 수거·채취·판매합니다. 일꾼 관리에서 역할을 바꾸거나 현장 상점에서 장비를 구입해 보세요.'],
 ['56-auto','자동 고용','고용을 누르고 ×로 상점을 닫으세요. 혼합 일꾼은 바닥의 소금을 먼저 줍고 다음 일감을 찾아갑니다.'],
 ['57-click','마우스 구매','강화 카드는 선택만 합니다. 장화 구입을 누르면 50원이 차감됩니다. 다른 카드에 마우스를 올려도 선택은 유지됩니다.'],
 ['58-keypad','수량 입력','32개 중 예약 4개와 비축 13개를 빼면 15개를 팔 수 있습니다. 지우기와 숫자 버튼으로 예상액을 비교해 보세요.'],
 ['59-preview','구역 미리보기','두 모서리를 클릭하고 확인한 뒤 확정합니다. 우클릭하면 변경 전으로 돌아갑니다. 깃발과 보호 대상은 건너뜁니다.'],
 ['60-empty','구역 소진','채취 전담 인형이 경계에서 멈춥니다. 자동으로 전환을 누르면 다른 곳에서 작업을 재개합니다.'],
 ['61-compare','개조 비교','단계를 클릭하면 효과를 살펴볼 수 있습니다. 개조로 구입하거나 이미 보유한 계열을 무료로 장착하세요.'],
 ['62-assign','지정 작업','수동 구역이 적용된 상태입니다. 자동으로 전환하면 채취 제한이 해제됩니다.']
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
const files=[png,'auto-search','salt-bed','shop-hand','anchor','coin','box','rake','clock','gear','post-box','sale-bell','saltling','salt','bolt','flag','walk-1','scrape-1','unit-pump','unit-press','unit-dock','platform','crystals','canals','ground','world/buoy','cargo','flow','rake-pulse','salt-loot','brick','blocked','buoy','chart','crate','hammer','wave','pin',...gear.map(g=>'up-'+g[0]),...branches.map(b=>'rake-'+b[0])]
const path=n=>'art/'+n+(n===png?'.png':'.svg')
const img=n=>'<img alt="" src="'+assets[n].src+'">'
const sprite=(n,x,y,w,h,scale=1)=>'<span class="sprite" style="width:'+w*scale+'px;height:'+h*scale+'px;background-image:url('+assets[n].src+');background-size:'+assets[n].naturalWidth*scale+'px auto;background-position:-'+x*w*scale+'px -'+y*h*scale+'px"></span>'
const bot=(row,z=1,frame=0)=>sprite('saltling',frame,row,48,48,z)
const tag=t=>'<span class="flag">'+t+'</span>'
const stat=(label,v,cl='stats')=>'<div class="'+cl+'"><span>'+label+'</span><b>'+v+'</b></div>'
const btn=(a,cl,t,txt='')=>'<button type="button" data-act="'+a+'" class="'+cl+'" '+(cl.split(' ').includes('disabled')?'disabled ':'')+(txt?'aria-label="'+txt+'"':'')+'>'+t+'</button>'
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
 if(i>=13&&i<17){
  S.i=i===16?2:1
  S.sel=i===14?4:i===16?0:8
  S.lv=i===15?gear.map(g=>g[3]):[2,1,0,1,0,1,0,0,i===16?4:0]
  S.salt=40
 }
 setupShift(i)
 $('message').textContent=''
 $('title').textContent=scenes[i][0].slice(0,2)+'　'+scenes[i][1]
 $('caption').textContent=scenes[i][2]
 $('index').textContent=(i+1)+' / '+scenes.length
 const order=scenes.map((_,k)=>k)
 $('list').innerHTML=[...order.slice(17),...order.slice(0,17)].map(k=>btn('page:'+k,(k===i?'mark ':'')+(k>=17?'recent':''),scenes[k][1])).join('')
 drawUI()
 if(i===20){keypad();$('quantity').value='13';$('quantity').dispatchEvent(new Event('input',{bubbles:true}));$('quantity').select()}
}
function tab(){return S.i===1?0:S.i<=3?1:S.i<=5?2:3}
function showTab(k){
 S.i=[1,2,4,8][(k+4)%4]
 S.sel=k===2?2:0;S.inspect=null;drawUI()
}
function say(t){clearTimeout(noticeTimer);$('message').textContent=t;noticeTimer=setTimeout(()=>$('message').textContent='',2000)}
function charge(n){if(S.cash<n){say('자금이 '+price(n-S.cash)+' 부족합니다.');return false}S.cash-=n;return true}
function shop(){
 const k=tab()
 const icons=[img('gear'),img('coin'),bot(0,.875),img('rake')]
 return '<div class="shade"></div><div class="shop frame"><div class="boxhead">'+img('anchor')+(S.i===1&&S.scene<=1?'흰부두 장비 상점':'흰부두 현장 상점')+'<span class="pill">'+(S.i===1&&S.scene<=1?'부두':'U　현장 구매')+'</span><div class="row money">'+img('coin')+'<em>공동 자금</em>'+price(S.cash)+'</div>'+btn('close','close','×','상점 닫기')+'</div><div class="tabs">'+['기본 강화','자동 판매','염전 일꾼','갈퀴 개조'].map((n,i)=>btn('tab:'+i,i===k?'active':'',icons[i]+n)).join('')+'</div>'+[tools,sale,crew,rakes][k]()+(S.scene>=17?'<div class="keybar tips">'+img('shop-hand')+'좌클릭　선택 / 실행　　우클릭　취소 / 닫기　　<kbd>↑ ↓</kbd>항목　<kbd>E</kbd>실행</div>':keys(['← →','상점 탭','right'],['↑ ↓','항목 선택','down'],['E','선택 / 구입','ok'],['Esc','닫기','close']))+'</div>'
}
function cost(i){return Math.ceil(gear[i][2]*14**S.lv[i]/10**S.lv[i])}
// Each example starts with no carried fraction. Keep prices in tenths until settlement.
function tenths(q,level=S.lv[8]){return q*(20+level*2)}
function unit(level){return tenths(1,level)/10}
function revenue(q,level){return Math.floor((tenths(q,level)+(S.fraction||0))/10)}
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
 r+='<div style="margin-top:auto" class="tip">'+(S.on?'다음 판매까지 '+periods[n]+'초 · ':'정기 판매 꺼짐 · ')+((tenths(q)+S.fraction)%10?'남은 '+((tenths(q)+S.fraction)%10)/10+'원은 다음 판매에 합산합니다.':'소금벽돌, 공장 창고와 회수함은 정기 판매에서 제외됩니다.')+'</div>'
 return '<div class="split sale"><div class="paper">'+l+'</div><div class="paper">'+r+'</div></div>'
}
function hireCost(){const q=Math.min(20-S.hires,S.qty);return q*(9+2*S.hires+q)}
function crew(){
 const n=S.hires,p=hireCost(),q=Math.min(20-n,S.qty)
 let l='<h2>소금 인형 고용<span class="end">'+tag(n+' / 20마리')+'</span></h2><div class="poster workerArt">'+bot(1,2.25)+bot(0,3.5)+bot(2,2.25,2)+'</div>'
 l+='<p>떨어진 소금을 먼저 줍고, 없으면 가까운 소금층을 캐서 팔아요.</p>'
 l+='<div class="picks">'+[1,5].map(k=>btn('qty:'+k,'tile'+(k===S.qty?' hot':''),k+'마리씩')).join('')+'</div>'
 l+=stat(n===20?'군도 고용 한도':'고용 후 잔액',n===20?'20마리':S.cash>=p?price(S.cash-p):price(p-S.cash)+' 부족')+act('hire',q?q+'마리 고용　·　'+price(p):'고용 완료　20 / 20',!q||S.cash<p)
 let r='<h2>역할 배정<small class="end">역할 변경 무료</small></h2><div class="roles">'
 roles.forEach((name,j)=>{
  r+=btn('role:'+j,'entry'+(j===S.sel?' hot':''),'<div class="row">'+bot(j+1,1.25,j===1?2:0)+'<b>'+name+'</b><strong>'+S.work[j]+'마리</strong></div><small>'+['반경 8칸의 소금 줍기','가까운 소금층 채취','수거 우선 · 없으면 채취','작업 중단 · 적재분 판매'][j]+'</small>')
 })
 r+='</div><div class="picks">'+btn('move:-1','tile','− 1')+'<div class="row" style="flex:2;justify-content:center;font-size:17px">'+roles[S.sel]+' ↔ '+(S.sel===3?'혼합':'대기')+'</div>'+btn('move:1','tile','+ 1')+'</div>'
 r+='<div class="zoneRow">'+img(S.area?'flag':'auto-search')+'<div><b>'+(S.area?'지정 구역　'+S.area.w+' × '+S.area.h:'자동 탐색')+'</b><small>'+(S.area?'채취 가능 '+available(S.area).length+'칸':'구역 없이 바로 작업')+'</small></div>'+btn('zone','tile end',S.area?'구역 변경':'구역 지정')+(S.area?btn('unset','button','자동으로 전환'):'')+'</div>'
 return '<div class="split crew"><div class="paper">'+l+'</div><div class="paper">'+r+'</div></div>'
}
function rakes(){
 const i=S.i-8,b=branches[i],n=S.mods[i],p=[30,60,120][n],active=S.equipped===i
 const choices=branches.map((x,j)=>btn('branch:'+j,'entry'+(i===j?' hot':''),img('rake-'+x[0])+'<div><b>'+x[1]+'　'+S.mods[j]+' / 3</b><small>'+(j===S.equipped?'장착 중 · ':'')+x[2]+'</small></div>')).join('')
 let t='<div class="banner" style="--lit:'+b[5]+';--tone:'+b[4]+'">'+img('rake-'+b[0])+'<div><h2>'+b[3]+'　'+tag('최종 형태')+'</h2><p>'+b[7]+'</p><small>'+b[6]+'</small></div><div class="end pulse">'+sprite('rake-pulse',2,i,64,64,1.5)+'</div></div>'
 t+='<div class="nodes">'+b.slice(8).map(([name,desc],j)=>btn('inspect:'+j,'node '+(S.inspect===j?'preview ':'')+(j<n?'own':j===n?'hot':''),'<i>0'+(j+1)+'</i><div><b>'+name+'</b><small>'+desc+'</small></div><strong>'+(j<n?'보유':(j>n?'잠김 · ':'')+price([30,60,120][j]))+'</strong>')).join('')+'</div>'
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
 const exclude=protectedTiles.filter(k=>within(k%12,Math.floor(k/12)))
 return {left,top,right,bottom,w,h,exclude,within}
}
function worldUI(){
 if(S.i===0){
  return hud(0)+popup('부두 판매　·　소금 10개　+20원')+label(365,357,'판매 구역　2 × 3')+label(504,552,'<kbd>E</kbd>상점 열기')+
   corner('up-speed','첫 강화 준비 완료','<p>남은 20원으로 두 가지를 바로 구매할 수 있어요.</p>'+stat('채집 속도 1단계','10원')+stat('정기 판매 1단계','10원')+act('dock','상점 열기'))+
   keys(['E','상점 열기','dock'],['U','현장 상점','dock'])
 }
 if(S.i===6){
  const z=zoneInfo(),step=S.second?'선택 확인':S.anchor?'두 번째 모서리':'첫 번째 모서리'
  return hud(S.salt)+popup('작업 구역 지정　·　'+step,'chart')+
  corner('flag','작업 구역 미리보기',stat('선택 크기',z.w+' × '+z.h+'칸')+stat('채취 가능',available(z).length+'칸')+stat('보호 대상',z.exclude.length+'칸')+'<p>소금층만 채취합니다. 물결은 물이 들어올 방향이고 × 표시는 보호 대상입니다.</p>'+act('ok',S.second?'이 구역으로 확정':S.anchor?'끝점 선택':'시작점 선택')+btn('back','tile undo','취소　·　우클릭'))+
  keys(['WASD','커서 이동','noop'],['E',S.second?'구역 확정':'모서리 선택','ok'],['Esc','취소','back'])
 }
 if(S.i===7)return shiftUI()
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
 const shopEl=$('ui').querySelector('.shop')
 if(shopEl){
  shopEl.setAttribute('role','dialog')
  shopEl.setAttribute('aria-label','흰부두 상점')
  shopEl.querySelectorAll('.entry,.tabs button').forEach(el=>el.setAttribute('aria-pressed',el.matches('.active,.hot')))
 }
 if(S.scene>=17){
  const name=shopMode?['기본 강화','자동 판매','염전 일꾼','갈퀴 개조'][tab()]:S.i===6?'작업 구역 선택':dry()?'구역 작업 완료':S.area?'지정 작업':'자동 작업'
  $('title').textContent=scenes[S.scene][0].slice(0,2)+'　'+name
  $('caption').textContent='시작 장면　'+scenes[S.scene][2]
 }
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
 if(S.i===7)return drawShift(t,botAt,full,piece,person,rect)
 if(S.i!==6)return
 // The world is enlarged for area selection. The field below is a 12 by 12 tile window.
 for(let i=0;i<20;i++)tile(136+i*64,314,5)
 if(S.i===6){
  let z=zoneInfo(),ox=387,oy=210,g=46
  for(let i=0;i<12;i++)tile(ox-64,oy-25+i*64,10)
  for(let x=0;x<12;x++)for(let y=0;y<12;y++){
   const a=ox+x*g,b=oy+y*g,inside=z.within(x,y)
   c.fillStyle=inside?'#75c99899':'#fff4eecf';c.fillRect(a,b,g,g)
   c.strokeStyle=inside?'#337a63aa':'#b9918166';c.lineWidth=1;c.strokeRect(a,b,g,g)
   if(S.beds.includes(y*12+x))full('salt-bed',a+2,b+8,42,29)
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
}
// Preview clock. Opening the shop pauses the workers without resetting their jobs.
const cell = k=>[258+k%12*68,358+Math.floor(k/12)*38]
const protectedTiles=[27,54,64]
const starterCells=[0,1,2,8,9,10,11,13,20,21,22,23,24,25,33,34,35,36,46,47,58,59,60,61,72,73,77,83,84,86,87,89,96,97,98,101,102,103,108,109,110,113,114,115,119,120,121,122,123,126,127,131,132,133,134,135,136,137,138,139,143]
function setupShift(i){
 Object.assign(S,{earned:0,fraction:0,soldCount:0,stamp:0,area:null,actors:[],progress:{},drops:[39,43,52,67,78,92],beds:[...starterCells],inspect:null,second:false,paused:false})
 if(i===6){S.second=true;S.salt=12}
 if(i===7){S.salt=32;S.earned=20;S.soldCount=10}
 if(i<17)return
 S.i=[7,4,1,3,6,7,8,5][i-17]
 S.cash=580;S.salt=32;S.lock=4;S.save=5;S.auto=2;S.on=true
 S.sel=[0,2,4,2,0,0,0,2][i-17]
 S.mods=[1,1,0,0];S.equipped=1
 S.work=i===18?[0,0,0,0]:i===22?[0,2,0,0]:[0,1,2,0]
 S.hires=S.work.reduce((a,b)=>a+b)
 if(i===21){S.anchor=[0,0];S.zone=[5,5];S.second=true}
 if(i===23)S.inspect=1
 if(i===22||i===24){
  S.area={left:0,top:0,right:5,bottom:5,w:6,h:6}
  if(i===22)S.beds=S.beds.filter(k=>!insideArea(k))
 }
 syncCrew()
 if(i===17){
  const [a,b,c]=S.actors
  Object.assign(a,{x:803,y:454,target:33,job:'dig'})
  S.progress[33]=3.6
  Object.assign(b,{x:313,y:525,target:39,job:'collect'})
  Object.assign(c,{x:853,y:712,sold:1.4,job:'sell'})
  S.earned=6;S.soldCount=3
 }
}
function insideArea(k,z=S.area){
 return !z||(k%12>=z.left&&k%12<=z.right&&Math.floor(k/12)>=z.top&&Math.floor(k/12)<=z.bottom)
}
function available(z){return S.beds.filter(k=>insideArea(k,z))}
function syncCrew(){
 let id=0
 S.work.forEach((n,role)=>{
  for(let j=0;j<n;j++){
   const a=S.actors[id]??{x:340+(id%5)*132,y:464+Math.floor(id/5)*84,load:0,delay:0,sold:0}
   if(a.role!==role){a.target=null;a.job='idle';a.role=role}
   S.actors[id++]=a
  }
 })
}
function changeArea(area){
 S.area=area
 for(const a of S.actors)if(a.job==='dig'){a.target=null;a.job='idle'}
}
function planJob(a){
 const taken=new Set(S.actors.map(w=>w.target))
 const dist=k=>{const [x,y]=cell(k);return Math.hypot((x-a.x)/68,(y-a.y)/38)}
 const nearest=pool=>pool.filter(k=>!taken.has(k)).sort((a,b)=>dist(a)-dist(b))[0]
 if(a.role===3)return
 if(a.role!==1){
  const k=nearest(S.drops)
  if(k!=null){a.target=k;a.job='collect';return}
 }
 if(a.role!==0){
  const k=nearest(available(S.area))
  if(k!=null){a.target=k;a.job='dig';return}
 }
 a.job='idle'
}
function stepShift(dt){
 const people=S.actors
 for(const a of people){
  a.sold=Math.max(0,a.sold-dt)
  if(a.load&&(a.role===3||a.load>=10||(a.delay-=dt)<=0)){
   const v=tenths(a.load)+S.fraction,amount=Math.floor(v/10)
   S.fraction=v%10;S.cash+=amount;S.earned+=amount;S.soldCount+=a.load
   a.load=0;a.sold=.85
  }
  if(a.sold||a.role===3)continue
  if(a.target==null)planJob(a)
  if(a.target==null)continue
  const k=a.target,[x,y]=cell(k),dx=x-a.x,dy=y-a.y
  const d=Math.hypot(dx/68,dy/38),stop=a.job==='collect'?.16:.89
  if(d>stop+.001){
   const u=Math.min(4*dt,d-stop)/d
   a.x+=dx*u;a.y+=dy*u;continue
  }
  if(a.job==='collect')S.drops.splice(S.drops.indexOf(k),1)
  else{
   S.progress[k]=(S.progress[k]||0)+dt
   if(S.progress[k]<6)continue
   S.beds.splice(S.beds.indexOf(k),1)
  }
  if(!a.load)a.delay=3
  a.load++;a.target=null;a.job='idle'
 }
}
const dry=()=>S.area&&!available(S.area).length
function crewView(){
 const mode=dry()?'구역 작업 완료':S.area?'지정 구역':'자동 탐색'
 const status=a=>a.sold?'판매 완료':a.role===3?'대기':a.job==='collect'?'소금 수거':a.job==='dig'?'소금 채취':dry()?'구역 소진':'대상 찾는 중'
 const rows=S.actors.slice(0,3).map((a,i)=>{
  const pct=a.sold?100:a.job==='dig'?Math.floor((S.progress[a.target]||0)*100/6):a.load*10
  return '<div class="activity">'+bot(a.sold?5:a.role+1,1.25)+'<div><b>'+roles[a.role]+' '+(i+1)+'</b><small>'+status(a)+'</small><div class="meter"><i style="width:'+pct+'%"></i></div></div><strong>'+(a.sold?'판매':a.job==='dig'?pct+'%':a.load+' / 10')+'</strong></div>'
 }).join('')
 return '<h2 class="row">'+img('auto-search')+mode+'<span class="end">'+tag(S.hires+'마리')+'</span></h2>'+
  (rows||'<p>상점에서 일꾼을 고용하면 소금을 줍고 가까운 염전을 캡니다.</p>')+
  (S.hires>3?'<small>외 '+(S.hires-3)+'마리 · 전체 매출에 포함</small>':'')+
  stat('일꾼 판매　'+S.soldCount+'개','+'+price(S.earned),'values')+
  '<p>'+(dry()?'지정한 곳을 다 캤어요. 다른 곳을 찾으려면 자동으로 전환하세요.':S.area?'지정한 구역 안에서만 소금층을 캡니다.':'떨어진 소금을 먼저 줍고, 없으면 가까운 소금층을 찾아갑니다.')+'</p>'
}
function shiftUI(){
 syncCrew()
 return '<div id="wallet">'+hud(S.salt)+'</div>'+
  '<div class="shiftControls">'+btn('openCrew','button',bot(3,1)+'일꾼 관리')+btn('market','button',img('post-box')+'현장 상점　<kbd>U</kbd>')+'</div>'+
  '<aside class="frame report"><div id="activity">'+crewView()+'</div>'+
  (S.area?btn('unset','button',img('auto-search')+'자동으로 전환'):btn('zone','button',img('chart')+'구역 지정　·　선택'))+'</aside>'+
  '<div class="watch dark">'+btn('freeze','',S.paused?'▶　작업 재개':'Ⅱ　일시정지')+'<span></span>'+btn('speed','',(S.rate||1)+'배속　»')+'</div>'
}
function drawShift(t,botAt,full,piece,person,rect){
 const c=ctx,fr=Math.floor(t/150)%4
 if(S.area){
  const z=S.area,[x,y]=cell(z.top*12+z.left)
  rect(x-34,y-19,z.w*68,z.h*38,dry()?'#e9a14430':'#18887833',dry()?'#b86429':'#20614c',true)
 }
 for(const k of S.beds){
  const [x,y]=cell(k)
  const size=54+((k*17)%5)*4
  full('salt-bed',x-size/2,y-size/2,size,Math.round(size*.65))
 }
 for(const k of protectedTiles){
  const [x,y]=cell(k);full('flag',x-20,y-48,47)
 }
 for(const k of S.drops){
  const [x,y]=cell(k);piece('salt-loot',x-32,y-45,32,32,fr,0,2)
 }
 person(540,607)
 const scale=S.hires<=4?2.6:S.hires<=8?2:1.45
 const drawn=[]
 for(const a of [...S.actors].sort((a,b)=>a.y-b.y)){
  // Spread overlapping sprites while keeping their true targets connected by the trail.
  let x=Math.round(a.x),y=Math.round(a.y)
  for(let step=0;step<12&&drawn.some(([px,py])=>Math.abs(px-x)<scale*40&&Math.abs(py-y)<scale*45);step++){
   const sign=(step%2?1:-1)*(a.x>650?1:-1)
   x=clamp(Math.round(a.x+sign*(1+Math.floor(step/2))*41*scale),208,1020)
  }
  drawn.push([x,y])
  if(a.target!=null&&!a.sold){
   const [gx,gy]=cell(a.target)
   c.strokeStyle='#874223';c.lineWidth=7;c.setLineDash([4,9])
   c.beginPath();c.moveTo(x,y);c.lineTo(gx,gy);c.stroke()
   c.strokeStyle='#ffc739';c.lineWidth=4;c.stroke();c.setLineDash([])
   rect(gx-31,gy-22,62,42,'#fff19544','#e6801b',false)
  }
  botAt(x,y,a.sold?5:a.job==='collect'?1:a.job==='dig'?2:a.role===3?4:0,scale)
  if(S.hires>4)continue
  const title=a.sold?'판매':a.job==='collect'?'수거':a.job==='dig'?'채취':a.role===3?'대기':dry()?'완료':'탐색'
  const y0=Math.round(y-47*scale-42)
  rect(x-51,y0,102,40,a.sold?'#8f491e':'#14544f','#42241f',false)
  full(a.sold?'coin':a.job==='dig'?'rake':a.job==='collect'?'salt':'auto-search',x-43,y0+5,30)
  c.fillStyle='#fff5bd';c.font='bold 17px G';c.fillText(title,x-5,y0+26)
 }
}
function keypad(){
 $('ui').insertAdjacentHTML('beforeend','<div class="veil"><form class="frame inlineField" role="dialog" aria-modal="true" aria-label="남길 소금 직접 입력"><h2 class="row">'+img('box')+'남길 소금'+btn('dismiss','close end','×','취소')+'</h2><div class="numberline"><label for="quantity">직접 입력　·　최대 '+(40+5*S.lv[2])+'개</label><input id="quantity" inputmode="numeric" maxlength="3" value="'+S.save+'"> 개</div><div id="estimate" class="values"></div><div class="numpad">'+[1,2,3,4,5,6,7,8,9,'초기화',0,'지우기'].map(n=>btn('digit:'+n,'tile',n)).join('')+'</div><div class="padFoot">'+btn('dismiss','button mutedButton','취소')+'<button class="button" id="saveNum">저장</button></div></form></div>')
 const form=document.querySelector('.inlineField'),input=$('quantity')
 function refresh(){
  input.value=input.value.replace(/[^0-9]/g,'').slice(0,3)
  const n=+input.value,q=Math.max(0,S.salt-S.lock-n),bad=n>40+5*S.lv[2]||!input.value
  $('estimate').innerHTML=bad?'0부터 '+(40+5*S.lv[2])+'까지 입력하세요.':'<span>판매 가능 '+q+'개</span><b>예상 '+price(revenue(q))+'</b>'
  $('saveNum').disabled=bad
 }
 form.onclick=e=>{
  const a=e.target.closest('[data-act]')?.dataset.act
  if(a==='dismiss'){drawUI();return}
  if(!a?.startsWith('digit:'))return
  const d=a.split(':')[1]
  input.value=d==='지우기'?input.value.slice(0,-1):d==='초기화'?'0':((input.selectionStart===0&&input.selectionEnd===input.value.length?'':input.value.replace(/^0$/,''))+d)
  refresh();input.focus();input.setSelectionRange(input.value.length,input.value.length)
 }
 form.oninput=refresh
 form.onsubmit=e=>{e.preventDefault();if(!$('saveNum').disabled){S.save=+input.value;drawUI();say('남길 소금 '+S.save+'개 저장')}}
 document.querySelector('.shop').inert=true
 input.focus({preventScroll:true});input.select();refresh()
}

function action(id){
 let [a,val]=id.split(':'),j=Number(val),k=tab()
 if(a==='noop')return
 if(a==='page'){selectPage(j);return}
 if(a==='tab'){showTab(j);return}
 if(a==='dock'){showTab(0);return}
 if(a==='close'){if([0,7,12].includes(S.i))return;S.i=7;S.paused=false;drawUI();return}
 if(a==='market'){if(S.i===6)return;if([7,0,12].includes(S.i))showTab(0);else action('close');return}
 if(a==='openCrew'){showTab(2);return}
 if(a==='freeze')S.paused=!S.paused
 if(a==='speed')S.rate=S.rate===4?1:(S.rate||1)*2
 if(a==='unset'){changeArea(null);say('자동 탐색으로 전환했습니다.')}
 if(a==='turn'&&S.i===12)S.turn=1-S.turn
 if(a==='hide')S.hidden=!S.hidden
 if(a==='left'||a==='right'){
  if([0,7,12].includes(S.i))return
  showTab(k+(a==='left'?-1:1));return
 }
 if(a==='down'||a==='up'){
  const step=a==='down'?1:-1
  if(k===3){S.i=8+(S.i-8+4+step)%4;S.inspect=null}
  else{
   let cap=[gear.length,3,4][k]
   S.sel=(S.sel+cap+step)%cap
   if(k===1){$('ui').querySelector(['[data-act="upgrade"]','[data-act="toggle"]','[data-act="save:10"]'][S.sel])?.focus({focusVisible:true});return}
  }
 }
 if(a==='gear'){S.sel=j}
 if(a==='branch'){S.i=8+j;S.inspect=null}
 if(a==='inspect'){S.inspect=j;say(branches[S.i-8][8+j][0]+'　·　'+branches[S.i-8][8+j][1])}
 if(a==='ok'){
  if(S.i===6){
   if(!S.anchor)S.anchor=[...S.zone]
   else if(!S.second)S.second=true
   else{
    const z=zoneInfo(),total=available(z).length
    if(!total)return say('소금층이 있는 칸을 선택하세요.')
    changeArea(z);S.i=5;S.sel=2;say('작업 구역 확정　·　'+total+'칸')
   }
  }else if(S.i===0)return showTab(0)
  else if(S.i===7)return action('market')
  else if(S.i===12)return action('turn')
  else if(k===0){
   const i=S.sel
   if(S.lv[i]>=gear[i][3])return say('이미 최대 단계입니다.')
   if(i===7&&!S.lv[3])return say('넓은 날 구입 후 열립니다.')
   if(!charge(cost(i)))return
   S.lv[i]++;say(gear[i][1]+' '+S.lv[i]+'단계 구입 완료')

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
  if(j===-1){keypad();return}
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
 if(a==='zone'){if(!S.hires){showTab(2);return say('먼저 소금 인형을 고용하세요.')}S.i=6;S.anchor=null;S.second=false;S.zone=[0,0]}
 if(a==='back'){S.i=5;S.sel=2}
 if(a==='mod'||a==='equip'){
  let i=S.i-8
  if(a==='mod'){
   if(S.mods[i]===3)return say('이미 최종 형태입니다.')
   if(j!==S.mods[i])return say('앞 단계를 먼저 구입하세요.')
   if(!charge([30,60,120][j]))return
   S.mods[i]++;S.inspect=null
  }
  S.equipped=i;say(branches[i][1]+' '+S.mods[i]+'단계 장착 완료')
 }
 drawUI()
}
function scale(){$('screen').style.transform='scale('+$('view').getBoundingClientRect().width/1536+')'}
function big(){document.body.classList.toggle('big');$('zoom').textContent=document.body.classList.contains('big')?'축소':'크게 보기';scale()}
document.addEventListener('click',e=>{
 const btn=e.target.closest('[data-act]')
 if(!S||e.target.closest('.inlineField'))return
 if(btn){
  const id=btn.dataset.act
  if(['ok','upgrade','hire','equip'].includes(id)&&S.i!==6){
   const now=performance.now()
   const target=id+':'+S.i+':'+(id==='ok'?S.sel:'')
   if(S.lastAction===target&&now-S.lastClick<400)return
   S.lastAction=target;S.lastClick=now
  }
  action(id)
 }
 else if(e.target.id==='field'||e.target.id==='ui'){
  if(S.i!==6)return
  const v=$('view').getBoundingClientRect(),z=v.width/1536
  const x=Math.floor(((e.clientX-v.left)/z-387)/46),y=Math.floor(((e.clientY-v.top)/z-210)/46)
  if(x>=0&&x<12&&y>=0&&y<12){if(S.second){S.anchor=null;S.second=false}S.zone=[x,y];action('ok')}
 }
})
$('screen').addEventListener('contextmenu',e=>{
 e.preventDefault()
 if(!S)return
 if(document.querySelector('.inlineField'))drawUI()
 else action(S.i===6?'back':'close')
})
$('screen').addEventListener('wheel',e=>{
 if(S.i===6||![0,7,12].includes(S.i))e.preventDefault()
},{passive:false})
document.addEventListener('keydown',e=>{
 if(!S||e.ctrlKey||e.altKey||e.metaKey)return
 if(document.querySelector('.inlineField')){if(e.key==='Escape')drawUI();else if(e.code==='KeyE')$('saveNum').click();return}
 if(e.code==='Escape'&&[0,7,12].includes(S.i)&&document.body.classList.contains('big')){big();return}
 if(S.i===6){
  const step={KeyA:[-1,0],KeyD:[1,0],KeyS:[0,1],KeyW:[0,-1],ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowDown:[0,1],ArrowUp:[0,-1]}[e.code]
  if(step){e.preventDefault();S.second=false;S.zone=S.zone.map((n,i)=>clamp(n+step[i],0,11));drawUI();return}
 }
 if(e.code==='KeyE'&&document.activeElement?.dataset.act&&document.activeElement.closest('.sale,.zoneRow,.picks,.watch,.shiftControls')){if(!e.repeat)document.activeElement.click();return}
 const pick={KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down',ArrowLeft:'left',ArrowRight:'right',ArrowUp:'up',ArrowDown:'down',KeyE:'ok',KeyU:'market',Escape:S.i===6?'back':'close',KeyR:'turn',F1:'hide'}[e.code]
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
 selectPage(clamp((Number(param.get('board'))||55)-38,0,scenes.length-1))
 scale();window.ready=true
 if(!param.has('still')){
  const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches
  let last=-200
  function tick(t){
   if(t-last>=120){
    const dt=Math.min(.18,(t-last)/1000)
    last=t
    if(S.i===7&&!S.paused){
     for(let n=0;n<(S.rate||1);n++)stepShift(dt)
     if(t-S.stamp>=240){
      S.stamp=t;$('activity').innerHTML=crewView();$('wallet').innerHTML=hud(S.salt)
     }
     draw(reduce?0:t)
    }
    if(reduce){animation=requestAnimationFrame(tick);return}
    if([0,6,12].includes(S.i))draw(t)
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
