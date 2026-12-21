'use strict'
const $=id=>document.getElementById(id),fmt=n=>n.toLocaleString('ko-KR'),range=n=>Array.from({length:n},(_,i)=>i)
const im=(name,w=38,h=w)=>`<img src="${arts[name]}" width="${w}" height="${h}" alt="">`
const stat=(k,v)=>`<div class="stat"><span>${k}</span><strong>${v}</strong></div>`
const bar=(a,b,red=false)=>`<div class="progress"><i class="${red?'red':''}" style="width:${Math.min(100,a/b*100)}%"></i></div>`
const grid=(cols,body,cl='')=>`<div class="grid ${cl}" style="grid-template-columns:${cols};align-items:stretch">${body}</div>`
const col=(body,size='')=>`<div class="box ${size?'':'fill'}" style="width:${size}px">${body}</div>`
const badge=(s,orange=false)=>`<span class="badge ${orange?'orange':''}">${s}</span>`
const hero=(icon,t,s)=>`<div class="hero">${icon}<div><h2>${t}</h2><small>${s}</small></div></div>`
const hint=s=>`<div class="note">${s}</div>`
const btn=(s,id,cl='',off=false)=>`<button class="${cl}" data-do="${id}" ${off?'disabled':''}>${s}</button>`
const tabs=(arr,i,key)=>`<div class="flex gap">${arr.map((x,j)=>btn(x,key+':'+j,'chip '+(j===i?'on':''))).join('')}</div>`
const next=(s,id,off=false)=>btn('<kbd>E</kbd>'+s,id,'green wide primary',off)
const cap=(icon,t,sub)=>`<div class="cap"><div class="flex">${im(icon,45)}<h1>${t}</h1></div><div class="flex">${sub}</div></div>`
const body=s=>'<div class="body">'+s+'</div>'
const nav=['연구','재고','장비','통계','해도','도감','정기선','준설','계약','강화','설비','저장','현장'],keys=['T','I','P','Y','Tab','K']
const scenes=[
 ['연구 9계열',0],['최종 연구 잠금',0,8],['통합 재고 53종',1],['철판 비축과 사용처',1,1],['장비와 유물 교체',2],['작업대 밖에서 열람',2,1],['전 항구 수지와 부하',3],['병목 위치 추적',3,1],['군도와 네 곁섬',4],['항구 수출입 비교',4,1],['업적 보상',5],['유물 24종과 단서',5,1],['봉인 편지 8통',5,2],['선착장 정기 운송',6],['도착지 포화와 우회',6,1],['준설 구역과 보호',7],['출고 포화와 처리 방식',7,1],['상업 계약 납품',8],['제약 계약 사본',8,1],['단계별 일괄 구매',9],['설비 도감 27종',10],['조선대와 수문핵',10,1],['계정별 저장 이동',11],['다른 계정의 저장',11,1],['유목항 전력과 예비량',3,2],['소금벽돌 생산선',10,2],['마지막 조선망',10,3],['유목항 펌프 생산선',10,4],['로컬과 협동 분리',11,2],['부두와 일꾼 인계',12,0],['공장 평면 보기',12,1],['현장 점검과 과급',12,2],['현장 위탁 판매 비교',12,3]]
let scene=161,mode=0,s={},stack=[],timer,wide=false
function openPage(n,back=false){
 if(!back&&scene!==n)stack.push(scene)
 scene=n
 const [t,m,v=0]=scenes[scene-161];mode=m
 s={v,branch:v||4,tech:v?5:3,filter:v?2:0,item:22,reserve:{22:20},equip:0,remote:v===1,period:1,spot:0,stats:v,port:3,trade:v||wide?1:0,tab:v,choice:v===2?2:v===1?13:0,ship:v,rule:1,interval:1,dredge:v,contract:v,bulk:1,plant:v?24:18,save:v,stamp:0,trial:0,book:0}
 draw()
}
function say(t){clearTimeout(timer);$('toast').textContent=t;timer=setTimeout(()=>$('toast').textContent='',2750)}
function draw(){
 $('toast').textContent=''
 const pane=[research,inventory,gear,stats,chart,book,shipping,dredge,contracts,bulk,plant,save,field][mode]()
 $('root').innerHTML=`<header><div class="flex">${im('anchor',46)}<b>소금길</b>　항해 수첩 <span>　/　여울의 군도</span></div><div class="flex">${badge('조작 시안')}<span> 예시 데이터　·　저장 및 결제 없음 </span>${im('coin',33)}<b>84,250원</b></div></header>
 <nav>${nav.map((x,i)=>btn((i<6?'<kbd>'+keys[i]+'</kbd>':'')+x,'nav:'+i,mode===i?'on':'')).join('')}</nav>
 <section class="${mode===1?"inventory":mode===2?"gear":mode===4?"trade":mode===10?"plant":""}">${pane}</section><footer><div class="flex">${btn('◀','prev')}<select aria-label="화면 번호" id="choose">${scenes.map(([name],i)=>`<option value="${161+i}" ${scene===161+i?'selected':''}>${161+i}　${name}</option>`).join('')}</select>${btn('▶','next')}</div><div class="flex"><span>← → 장면 이동　　E 실행　　Esc 돌아가기</span>${btn('이 장면 초기화','reset')}${btn('전체 화면','full')}</div></footer>`
 $('choose').onchange=e=>openPage(+e.target.value)
 if(location.protocol!=='file:')history.replaceState(null,'','#'+scene)
}
const allItems=db.items.slice(0,53),ports=db.ports.map(r=>r[0].split(' ')[1])
const shape=['M3 12V9H5V6H8V4H11V6H13V9H15V13H2V12Z','M3 13V10H5V7H3V3H6V5H8V9H10V5H12V2H14V8H12V11H9V14H4Z','M2 6H4V4H7V3H11V4H13V6H15V10H12V12H10V14H5V12H4V9H2Z','M7 1H9V4H11V7H13V12H11V14H5V12H3V7H5V4H7Z','M1 10H3V8H6V5H11V7H13V10H15V13H1Z','M2 6H4V4H7V2H12V5H14V11H11V13H4V11H2Z','M2 5H5V3H13V5H15V11H12V13H2Z','M1 10H3V8H5V6H7V4H10V2H13V4H15V7H13V9H11V11H9V13H7V15H3V13H1Z','M1 7H4V5H6V3H15V10H12V12H10V14H1Z','M3 5H5V3H11V5H13V10H11V12H9V15H7V12H5V10H3Z','M2 3H12V5H14V14H4V12H2Z','M2 6H3V4H5V2H11V4H13V6H14V11H12V13H10V14H5V13H3V11H2Z','M2 4H14V13H2Z','M2 5H4V3H13V5H15V12H2Z','M6 2H10V5H13V9H15V13H1V9H3V5H6Z','M1 6H4V4H12V6H15V11H11V13H4V11H1Z']
const which=[0,1,2,3,4,5,6,7,5,9,0,11,8,0,14,10,11,10,3,8,8,6,8,13,0,10,14,7,8,11,11,12,15,13,6,11,12,13,12,8,8,6,12,15,13,11,12,9,14,9,15,12,15]
const dyes='fff6da 5cb660 f8b999 52cddf e7bd68 909cb2 cf673e c68641 f69142 99d5f0 ecdc38 ffe9ee c4e3e7 ebdbac a4c475 e79584 d68f49 fcdd91 86dbf4 84e8d8 98acbc b64d34 91bade cbb794 f0d589 eb854f fff2d4 d69343 d88140 d56636 f1ac3f 84d2bd cb7a3a 5cb7bd bc9b79 7ab8ff 76cbc0 ffad4a 649ebe c34937 b2a4eb 8770c3 f5bf45 925433 6ed0dd ba7e4a e8b059 a179f3 d8863f 53dfc2 b73c3f d56c54 367966'.split(' ')
function icon(i,w=42){
 let k=which[i],detail= k===11?'M6 6h4v4H6Z':k===8?'M2 9h9V8h3M11 9v4':k===15?'M5 6V2h4V6M11 6V4h2V7':k===12?'M5 6h6v4H5Z':k===10?'M5 6h6M5 9h5':k===7?'M3 10h3v3H3Z':i>=30?'M6 7h4v3H6Z':'M6 10h3v1H6Z'
 return `<svg width="${w}" height="${w}" viewBox="0 0 16 16" shape-rendering="crispEdges"><path d="${shape[k]}" fill="#${dyes[i]}" stroke="#4b2b27" stroke-width="1.4" stroke-linejoin="round"/><path d="M4 7V5H7" fill="none" stroke="#fff9d7" opacity=".9" stroke-width="1.4"/><path d="${detail}" stroke="#6f3922" fill="${k===11?'#ffe6a0':'none'}"/><path d="M4 12H11" stroke="#4e2a26" opacity=".38"/></svg>`
}
const done=[4,3,2,3,3,3,2,1,1]
function research(){
 const b=s.branch,a=db.tech.slice(b*6,b*6+6),r=a[s.tech],ok=s.tech===done[b]&&+r[4]<=5,codes=r[0].replace('I','T')
 return cap('chart','조사실 · 기술 연구',badge('거울여　Z5')+im('post-mail',36)+'관측지 <b>'+(s.run?84-+r[5]:84)+'장</b>　분당 +6장')+body(
 '<div class="col" style="width:208px;gap:8px">'+range(9).map(i=>btn('ABCDEFGHT'[i]+'　'+db.tech[6*i][1]+'　'+done[i]+'/6','branch:'+i,'wide '+(i===b?'on':''))).join('')+'</div>'+
 col(`<div class="spread"><h2>${a[0][1]} 연구 경로</h2>${badge('완료 '+done[b]+' / 6')}</div><div class="sea fill col" style="justify-content:center;padding:16px"><div class="spread"><span>기초 연구</span><small>◆ 완료　◇ 연구 가능　× 잠금</small></div>
 <div class="flex" style="gap:7px;background:linear-gradient(transparent 48%,#d9a955 48% 52%,transparent 52%)">${a.map((v,i)=>btn('<b>'+v[0].replace('I','T')+'</b>'+im(['rake','anchor','gear','factory','cargo','bolt'][i],51)+`<small>${v[2]}</small><b>${i<done[b]?'◆':i===done[b]&&+v[4]<=5?'◇':'×'}</b>`,'tech:'+i,'card fill '+(s.tech===i?'on ':i>done[b]||+v[4]>5?'lock':''))).join('')}</div>
 <small>선택한 기술　/　${codes}　${r[2]}　→　${r[8]}</small></div>${hint('각 계열을 눌러 6개 기술을 비교하세요. 최종 계열은 기존 I1~I6을 T1~T6으로 표시했습니다.') }`)+
 col(hero(im('unit-lab',56,78),codes+'　'+r[2],r[8])+stat('선행',r[3].replaceAll('I','T'))+stat('지역','Z'+r[4]+' '+ports[r[4]-1])+stat('관측지',r[5]+'장')+stat('시간',r[6]+'초')+stat('관련 설비',r[7])+'<div class="fill"></div>'+(s.run?hint('연구 중　'+codes+'　·　잔여 '+(84-+r[5])+'장'):next(s.tech<done[b]?'완료한 기술':ok?'연구 시작':'선행 조건 미충족','run',!ok)),340))
}
function inventory(){
 const filters=['전체','기초','가공','고급','특수','연구','희귀'],i=s.item,[t,cat,from,price,z,use]=allItems[i],stored=s.reserve[i]||0,stock=n=>n===22?120:+allItems[n][4]>6?0:16+(n*37+76)%150
 const locked=+z>6,src=db.recipes.filter(r=>r[3].replace(/\d+$/,'')===t),dst=db.recipes.filter(r=>r[2].split('+').some(x=>x.replace(/\d+$/,'')===t))
 return cap('box','통합 재고',tabs(filters,s.filter,'filter')+btn('전체 20% 예약','mass','chip'))+body(
 '<div class="col fill"><div class="cells">'+allItems.map(([n,c,f,p,a],j)=>s.filter&&filters[s.filter]!==c?'':btn(icon(j,40)+n+'<small>'+ (+a>6?'×':stock(j))+'</small>','item:'+j,'slot '+(j===i?'on':a>6?'lock':''))).join('')+'</div><small>창고 합계　·　× 미개방　　상단 숫자는 총수량입니다. 예약분은 자동 판매에서 제외합니다.</small></div>'+
 col(hero(icon(i,65),t,cat+'　/　Z'+z)+stat('기준가',price+(isNaN(+price)?'':'원'))+stat('보유량',locked?'미개방':stock(i)+'개')+`<div class="spread"><b>자동 판매 보호율</b><strong id="percent">${stored}%</strong></div><input aria-label="예약 비율" type="range" min="0" max="100" value="${stored}" id="ratio" ${locked?'disabled':''}><small id="amount">보호 ${Math.ceil(stock(i)*stored/100)}개　·　판매 가능 ${Math.floor(stock(i)*(100-stored)/100)}개</small>`+hint('생산　'+(src.map(x=>x[0]+' '+x[1]).join(' · ')||from)+'<br>소비　'+(dst.map(x=>x[0]).join(' · ')||use))+'<div class="fill"></div>'+next('관련 설비 보기','factory',locked),360))
}

const relicIcons=['anchor','chart','gear','raft','up-sort','gauge','clock','up-net','unit-press','buoy','rake','crate','chart','rake-prism','crystals','boat','up-belt','press','post-lamp','post-gull','bolt','post-mail','rake-echo','gear']
function gear(){
 const gears=['연타','파쇄','메아리','결정'],i=s.equip
 return cap('rake','기사와 장비',badge(s.remote?'현장 · 열람 전용':'흰부두 작업대',s.remote)+btn(s.remote?'작업대로 돌아가기':'현장으로','remote','chip'))+body(
 col(`<div class="sea center" style="padding:11px;background-image:linear-gradient(#0a585b70,#14373390),url(${arts.bg});background-size:cover;background-position:40% 38%">${im('player-1',94,141)}　${badge('여울　·　수로 기사')}</div>`+grid('1fr 1fr',[['타격','0.30초'],['폭','5칸'],['보행','8칸/초'],['적재','70칸'],['사거리','4칸'],['획득','2.5개'],['단가','2.8원'],['속도','5단계']].map(r=>stat(...r)).join(''),'gap')+hint('기본 강화와 장비 효과는 구분해 표시합니다. 개조는 한 계열만 장착합니다.'),427)+
 col('<h2>갈퀴 개조</h2>'+hero(im('rake',65),'자동갈퀴','개조 3단계　·　'+gears[s.worn||0]+' 장착')+grid('1fr 1fr',gears.map((v,j)=>btn(im(['rake-rush','rake-crush','rake-echo','rake-prism'][j],45)+v,'equip:'+j,'card '+(i===j?'on':''))).join(''))+hint(['연속으로 긁으면 가속합니다.','단단한 소금층을 빠르게 깹니다.','주변에 추가로 충격을 줍니다.','완파 때 추가 소금을 얻습니다.'][i])+'<div class="fill"></div>'+next(s.remote?'현장에서는 교체 불가':gears[i]+' 무료 장착','wear',s.remote))+
 col('<h2>특송 장비　3 / 3</h2>'+[3,4,5].map((n,j)=>btn(im(['press','boat','pump'][j],38)+'<b>'+db.outfits[n][1]+'</b><small>'+['압축기 +20%','화물 이동 +25%','대기 용량 +10'][j]+'</small>','outfit:'+j,'menu wide')).join('')+'<div class="spread"><h2>유물　2 / 2</h2>'+btn('도감 열기','go:172','chip')+'</div>'+[0,6].map(n=>btn(im(relicIcons[n])+rel[n][0]+'　<small>장착 중</small>','relic:'+n,'menu wide')).join(''),430))
}
const rates=[[22,'붉은톱','절단기',90,112],[7,'유목항','채집장',74,86],[31,'갈대만','조립소',35,39],[29,'유목항','절단기',63,64],[44,'온천섬','조선대',60,60],[12,'흰부두','압축기',285,150],[15,'갈대만','직조기',90,78]]
function stats(){
 const a=rates[s.spot],mins=[1,10,60][s.period],graph=`<svg class="graph wide" height="115" viewBox="0 0 550 110" preserveAspectRatio="none"><path fill="#45c9ae55" stroke="#64efc1" stroke-width="3" d="M0 71H40V60H90V30H134V23H162V80H182V30H215V38H278V48H302V25H367V34H396V45H425V23H490V37H550V110H0Z"/><path d="M0 19H550" stroke="#ffc665" stroke-width="2" stroke-dasharray="7 6"/></svg>`
 if(s.stats===2)return cap('bolt','유목항 · 전력 예산',badge('무풍 30초')+btn('통계로','stats:0'))+body(col('<h2>발전과 저장</h2>'+hero(im('unit-wheel',56,84),'물레 1대　+10 kW','바람이 없어도 발전합니다.')+hero(im('wave',60),'풍차 2대　+60 kW','120초 중 90초 발전')+hero(im('bolt',60),'축전소 '+(s.extra?3:2)+'대　·　'+(s.extra?'1,500':'1,000')+' kJ','한 대에 500 kJ 저장')+next(s.extra?'기존 배치와 비교':'축전소 1대 추가 비교','extra'),490)+col('<div class="spread"><h2>펌프 생산선　/　50 kW</h2>'+badge(s.extra?'무정전 가능':'5초간 공급 부족',!s.extra)+'</div>'+stat('발전 중　·　90초','잉여 20 kW × 90초 = 1,800 kJ')+bar(1800,1800)+stat('무풍　·　30초','부족 40 kW × 30초 = 1,200 kJ')+bar(s.extra?1500:1000,1500,!s.extra)+stat('축전량',s.extra?'1,500 kJ':'1,000 kJ')+stat('무풍 직후',s.extra?'300 kJ 남음':'200 kJ 부족')+hint('풍차가 동시에 멈추는 최악 조건입니다. 충전 손실이 없고 축전소가 합계 40 kW 이상 방전할 때의 값입니다.')+btn('펌프 공정 보기','go:188')))
 if(s.stats===1)return cap('pin','병목 위치 추적',badge(a[1]+'　·　'+(18+s.spot*3)+', '+(27+s.spot))+btn('통계로','stats:0'))+body(tileMap('spot')+col(hero(icon(a[0],63),a[2]+' 02',allItems[a[0]][0]+' 생산')+stat('최근 10분 생산',a[3]+'개')+stat('최근 10분 사용',a[4]+'개')+bar(a[3],a[4],true)+hint(['철 수급이 부족합니다. 용광로와 입력 부표를 먼저 확인하세요.','남쪽 목재 원천에 채집장을 추가하세요.','넓은 천을 공급하는 직조기를 확인하세요.','구리 수송선의 입항이 지연됐습니다.','여유가 없습니다. 예비 전지를 준비하세요.'][s.spot])+'<div class="fill"></div>'+next('통계로 돌아가기','stats:0'),440))
 return cap('gauge','전 항구 생산 통계',tabs(['최근 1분','10분','1시간'],s.period,'period')+btn('전력 비교','stats:2'))+body(
 col('<div class="spread"><h2>생산과 사용</h2><small>단위　개 / '+mins+'분</small></div>'+grid('1.6fr 1fr 1fr 1fr','<b>품목</b><b>생산</b><b>사용</b><b>순증감</b>')+rates.map(([k,p,n,x,y],i)=>{let a=Math.round(x*mins/10),b=Math.round(y*mins/10);return grid('1.6fr 1fr 1fr 1fr','<div>'+icon(k,31)+' '+allItems[k][0]+'</div><span>+'+a+'</span><span>−'+b+'</span>'+(a<b?'<em>':'<strong>')+(a>b?'+':'')+(a-b)+(a<b?'</em>':'</strong>'),'stat')}).join('')+hint('순증감은 생산량에서 사용량을 뺀 값입니다. 주황색은 소비가 더 많은 품목입니다.'))+
 col('<div class="spread"><h2>전력 부하</h2><small>현재　168 / 200 kW</small></div>'+graph+'<h3>병목 후보 5곳　·　눌러서 위치 확인</h3><div class="col gap">'+rates.slice(0,5).map(([k,p,n,x,y],i)=>btn('<b>0'+(i+1)+'　'+p+'</b>　'+n+'　'+allItems[k][0]+'　<em>'+(x-y)+'/10분</em>','spot:'+i,'menu wide chip')).join('')+'</div>',610))
}
const xy=[[10,31],[19,68],[32,37],[53,22],[50,65],[67,43],[80,72],[90,33],[8,83],[29,10],[43,88],[89,89]]
const islands=['물때섬','단풍제철소','눈샘섬','별빛여']
function chart(){
 let i=s.port,n=[...ports,...islands][i],u=i<8?i:[0,2,4,6][i-8]
 const nodes=xy.map(([x,y],k)=>`<div class="abs" style="left:${x}%;top:${y}%">${btn((k<8?im(k%2?'house-red':'house-blue',52,48)+'<br>'+(k+1)+' ':'◇ ')+[...ports,...islands][k],'port:'+k,'port '+(k===i?'on':''))}</div>`).join('')
 return cap('chart','군도 해도',badge('본항 8　/　곁섬 4')+btn(s.trade?'수지표 닫기':'항구 수지표','trade'))+body(`<div class="col fill"><div class="sea fill"><svg style="position:absolute;inset:0" viewBox="0 0 1000 400" preserveAspectRatio="none" width="100%" height="100%">${xy.map(([x,y],k)=>{let [a,b]=xy[k<8?(k+1)%8:[0,2,4,6][k-8]];return `<path d="M${x*10} ${y*4}L${a*10} ${b*4}" stroke="${k<8?'#ffdf86':'#8ad8db'}" stroke-width="3" stroke-dasharray="${k<8?'10 7':'4 5'}"/>`}).join('')}</svg>${nodes}<div class="ship">${im('boat',47)}${icon(22,31)}</div></div>
 <div class="strip">${im('anchor',53)}<div class="fill"><h2>${n}</h2><small>${i<8?'소금층 '+[100,100,100,78,70,45,33,8][i]+'% 제거　·　납품 '+[100,100,100,60,48,32,17,2][i]+'%　·　부하 '+[8,20,36,50,42,60,72,230][i]+' kW':ports[u]+'에서 출발　·　곁섬 의뢰 2 / 3'}</small></div><div>${next('이동 미리보기','travel')}</div></div></div>`+
 (s.trade?col('<h2>화물 수지　/　10분</h2><small>도착 − 출항　·　개</small>'+ports.map((p,k)=>stat(p,['+15','−22','−90','+42','−36','−24','+37','+78'][k])).join('')+btn('정기선 보기','go:174','chip'),315):''))
}
function book(){
 const i=s.choice,type=s.tab
 const list=type===0?db.badges.map(r=>r[0]):type===1?rel.map(r=>r[0]):ports
 const art=k=>type===0?['wave','unit-wheel','gauge','gear','bolt','post-mail','boat'][k]:type===1?relicIcons[k]:'post-mail',got=k=>type===0?k<4:type===1?k<11:k<5
 const z=type===1?Math.floor(i/3):i
 return cap('post-stamp','기사의 도감',tabs(['업적 4 / 7','유물 11 / 24','봉인 편지 5 / 8'],type,'tab'))+body(
 `<div class="grid fill" style="gap:10px;align-items:stretch;grid-template-columns:repeat(${type===1?4:2},1fr);grid-auto-rows:1fr">${list.map((x,k)=>btn(im(art(k),type===1?38:58)+'<div><b style="font-size:17px">'+x+'</b><small>'+(got(k)?'◆ 획득':'× 미획득')+(type===1?'　Z'+(1+Math.floor(k/3)):'')+'</small></div>','choice:'+k,'menu '+(k===i?'on':!got(k)?'lock':''))).join('')}</div>`+
 col(hero(im(art(i),67),list[i],type===0?'업적 기록':'Z'+(z+1)+'　'+ports[z])+badge(got(i)?'획득 완료':'발견 단서',!got(i))+
 (type===0?stat('완료 보상',db.badges[i][2])+hint(db.badges[i][1]):type===1?hint(rel[i][1])+hint(ports[z]+'의 '+['세 갈매기 아래','늪 가장자리','마른 우물','외딴 목재섬','반사 표식 세 곳','간헐천 가장자리','북쪽 협수로','대수문 바깥'][z]+'를 조사하세요.'):hint(got(i)?['첫 물길을 파던 날, 부두의 종이 울렸어요.','갈대 사이로 당신이 보낸 첫 천이 도착했습니다.','물살이 거꾸로 흘러도 당신의 길은 지워지지 않아요.','나무가 다리를 건너와 새 배의 일부가 됐습니다.','거울 속 빛을 따라 집으로 돌아왔어요.'][i]:'항구 외곽 우체통을 조사하세요.')+stat('후일담','5 / 8통'))+'<div class="fill"></div>'+(type===0?next(s.stamp===i+1?'보상 적용 해제':'보상 적용','stamp',!got(i)):next('해도에서 위치 보기','locate:'+z)),385))
}
function shipping(){
 return cap('boat','정기선　/　붉은톱 → 거울여',badge('추가안 · E4 혼적')+btn(s.ship?'출항 설정':'도착지 포화 보기','ship'))+body(
 col(`<div class="sea fill" style="padding:22px"><div class="spread"><b>03　붉은톱</b><small>편도 60초　·　돛 0단계</small><b>05　거울여</b></div><div class="spread" style="margin:24px 0">${im('house-red',96,94)}┄ ┄ ┄ ┄ ${im('boat',90)} ┄ ┄ ┄ ┄ ▶ ${im('house-blue',96,94)}</div><div class="spread"><span>● 첫 배　100칸</span>${badge(s.ship?'30초째 정박':'적재 중',s.ship)}</div></div>`+
 stat('공동 화물칸','100 / 100개')+bar(100,100)+grid('1fr 1fr',hero(icon(22,50),'철판 50','상자 01')+hero(icon(29,50),'전선 50','상자 02'))+hint('편도 60초에 빈 배 복귀 60초를 더합니다. 대기와 상하차를 제외한 수출 한도는 분당 50개입니다.'))+
 col(s.ship?'<h2>도착지 출력칸 포화</h2>'+stat('거울여 1번','200 / 200개')+bar(200,200,true)+stat('선내 대기','100개 · 화물 보존')+stat('예비 부두 잔여','140개')+hint('예비 부두는 필요한 100칸을 예약한 뒤에만 우회합니다. 기존 예약은 출항이 확정되면 해제합니다.')+badge('급행선 · 관제소 사용 가능')+'<div class="fill"></div>'+next('예비 부두로 우회','detour'): '<h2>출항 조건</h2>'+['만재 시 출항','정시 출항','재고 부족 시 출항'].map((x,i)=>btn(x,'rule:'+i,i===s.rule?'on':'')).join('')+(s.rule===1?tabs(['30초','60초','120초'],s.interval,'interval'):hint(s.rule===2?'F3 재고선 · 도착지 철판이 40개 미만이면 출항합니다.':'적재량이 100개가 되면 출항합니다.'))+hint('배가 항해 중이면 같은 배를 중복 출항시키지 않습니다. 다음 출항은 귀항 후 가능합니다.')+'<div class="fill"></div>'+next('운항 조건 적용','apply'),480))
}
function tileMap(type){
 const at=(x,y,w,h,t)=>`<div style="left:${x*6.25}%;top:${y*10}%;width:${w*6.25}%;height:${h*10}%;">${t}</div>`
 const is=type==='dig'
 return `<div class="sunken fill"><div class="tiles" style="grid-template-rows:repeat(10,1fr)">${range(160).map(i=>{let x=i%16,y=Math.floor(i/16),water=y===4||is&&x<3||!is&&y===7
 return '<i class="'+(water?'water':is?[39,40,58,118].includes(i)?'keep':x>4&&x<14&&y>0&&y<8?'area':'':(x+y)%7===1?'rock':'')+'">'+(water&&y===4&&x%3===1?'▶':'')+'</i>'}).join('')}
 ${is?at(1,5,3,2,im('boat',58)+'준설소')+at(6,0,5,1,'우선 준설 구역')+at(9,7,5,1,'◆　결정 보호')+at(4,4,1,1,im('buoy',38)):at(1,2,2,2,im('unit-store',50,60)+'창고')+at(6,1,3,3,im('gear',66)+rates[s.spot][2]+' 02')+at(12,2,2,2,im('unit-dock',50,60)+'선적대')+at(6,5,3,1,'▲ 투입 확인')+at(5,4,1,1,im('buoy',33))}
 </div></div>`
}
function dredge(){
 return cap('rake-crush','준설소 · 수변 구역',badge('추가안　/　탐색 16칸')+btn(s.dredge?'작업 중 보기':'출고 포화 보기','dredge'))+body('<div class="col fill">'+tileMap('dig')+'<div class="spread"><b>■ 우선 준설　<strong>■ 보호 지층</strong></b><span>부분 확대　/　희귀 맥과 유적 제외</span></div></div>'+
 col('<div class="spread"><h2>준설선 01</h2>'+badge(s.dredge?'출고 대기':'작업 중',s.dredge)+'</div>'+stat('대상','경도 1~3')+stat('기본 속도','경도 1점 / 초')+stat('출고칸',(s.dredge?30:21)+' / 30개')+bar(s.dredge?30:21,30,s.dredge)+tabs(['회수 우선','제거 전용'],+!!s.trash,'trash')+hint(s.trash?'기존 30칸의 소금은 보존합니다. 이후 넘치는 소금은 버리며 판매액이 없습니다.':'출고칸이 가득 차면 멈춥니다. 물길의 방향 부표나 받는 설비를 확인하세요.')+'<div class="fill"></div>'+next(s.trash?'초과분 폐기 확인':'회수 우선 적용','apply'),448))
}
function contracts(){
 let c=s.contract
 return cap('post-mail','항구 계약',tabs(['상업 계약','제약 계약'],c,'contract'))+body(col(
 c?'<h2>유목항　/　시험용 공장</h2>'+hero(im('flag',64),'작은 공장','공간 제한　·　사본에서만 진행')+stat('부지 사용','54 / 64칸')+bar(54,64)+stat('펌프 조립','16 / 20개')+bar(16,20)+hint('기존 업적의 목표는 20개입니다. 별도 제약 계약의 200개 기준과 구별합니다.'):'<h2>갈대만　/　직물 상회</h2>'+hero(icon(15,65),'천 100장 공급','상업 계약　·　기한 없음')+stat('납품 수량','68 / 100장')+bar(68,100)+stat('기준가 × 1.25','20원 → 25원')+stat('전체 지급액','2,500원')+hint('계약은 지정한 물량까지만 적용됩니다. 동일한 화물은 공공 납품에 다시 쓸 수 없습니다.'))+
 col(c?'<h2>제약 계약 분류</h2>'+['공간　·　64칸 이내','전력　·　발전 상한','물류　·　단일 수로'].map((v,i)=>btn(v,'trial:'+i,s.trial===i?'on':'')).join('')+hint(['64칸 안에서 지정 품목 생산','공급 전력 80 kW 안에서 무정전 생산','항구의 한 수로로만 운송'][s.trial])+'<div class="fill"></div>'+next('공장 사본에서 시험','apply'):'<h2>선적대 01</h2>'+stat('공공 납품','천 150장 완료')+stat('활성 계약','1 / 2건')+btn(s.priority?'✓ 계약 우선':'계약 우선 꺼짐','priority',s.priority?'on':'')+hint(s.priority?'다음 32장은 계약으로 인도합니다. 이후에는 일반 판매로 돌아갑니다.':'공공 납품이 끝난 뒤 계약 우선을 켜면 지정 물량을 자동 인도합니다.')+'<div class="fill"></div>'+next('설정 적용','apply'),500))
}
function bulk(){
 const costs=[200,300,450,675,1013],n=[1,5,5][s.bulk],sum=costs.slice(0,n).reduce((x,y)=>x+y)
 return cap('gear','압착축 일괄 강화',badge('39장 · R1 3초안')+tabs(['1단계','10단계','최대'],s.bulk,'bulk'))+body(
 col('<h2>비용 명세</h2>'+costs.map((c,i)=>stat((i<n?'◆ ':'◇ ')+(i+1)+'단계　·　분당 '+(46+6*i)+'개',fmt(c)+'원')).join('')+hint('구매 한도는 5단계입니다. 10단계를 누르면 남아 있는 단계만 계산합니다.')+stat('구입 후 잔액',fmt(84250-sum)+'원'))+
 col(hero(im('unit-press',65,88),'압축기 한 대　0 → '+n+'단계','취수기 2대　·　분당 소금 60개')+stat('처리 한도　/　분','40 → '+(40+6*n)+'개')+stat('벽돌 생산　/　분','20 → '+Math.min(30,20+3*n)+'장')+stat('초당 추가 매출　·　장당 6원','+'+(Math.min(10,3*n)/10).toFixed(2)+'원')+hint(n===1?'여전히 분당 14개가 쌓입니다. 4단계부터 적체가 줄어듭니다.':'4단계와 5단계의 실제 장기 생산량은 같습니다. 4단계에서 멈추면 1,013원을 절약합니다.')+'<div class="fill"></div>'+next(n+'단계까지 '+fmt(sum)+'원 구매 확인','apply')))
}
const machineIcons=['unit-pump','unit-wheel','unit-press','buoy','unit-dock','unit-store','unit-split','unit-mine','unit-wash','unit-dry','unit-loom','unit-lab','bolt','drop','factory','hammer','flow','blocked','gear','boat','wave','bolt','anchor','status','boat','chart','post-stamp']
function plant(){
 if(s.v>=2&&s.v<=4)return chain()
 const i=s.plant,r=db.build[i]
 return cap('factory','설비 도감　/　27종',badge('첫 건설 비용')+btn('생산선 비교','go:186'))+body(
 `<div class="grid fill" style="grid-template-columns:repeat(6,1fr);gap:9px;align-items:stretch">${db.build.map((v,j)=>btn(im(machineIcons[j],46,49)+v[0],'plant:'+j,'card '+(j===i?'on':''))).join('')}</div>`+
 col(hero(im(machineIcons[i],62),r[0],r[2])+stat('부지 및 해금',r[1]+'칸　/　Z'+r[8])+stat('첫 설치',fmt(+r[3])+'원')+stat('전력',r[7]+' kW')+stat('강화',r[9])+hint('투입　'+r[4]+'　→　'+r[5]+'<br>관련 제조법　'+(db.recipes.filter(v=>v[1]===r[0]).map(v=>v[0]).join(' · ')||'직접 운용'))+'<div class="fill"></div>'+next(i===19?'준설 구역':i===22?'출항 설정':i===24?'수문핵 생산선':i===18?'펌프 생산선':'생산 통계','go:'+({19:176,22:174,24:187,18:188}[i]||167)),435))
}
function chain(){
 const z=s.v-2,steps=[
 [[0,'취수기 2대','소금 60개'],[12,'압축기 2대','벽돌 30장'],[12,'선적대 1대','분당 30장']],
 [[45,'구동부 3대','제어기 · 합금판'],[46,'갑문틀 3대','제방재 2 · 방염재'],[44,'정수기 3대','펌프 · 필터 · 전지'],[49,'수문핵 3대','정격 분당 9개']],
 [[20,'용광로 3대','철 22.5개'],[22,'절단기 2대','철판 · 널판 각 7.5'],[30,'조립소 1대','톱니 7.5개'],[33,'조립소 1대','펌프 7.5개']]][z]
 return cap('flow',['흰부두　/　벽돌 2라인','편지바다　/　수문핵 조립','유목항　/　펌프 조립'][z],['벽돌','수문핵','펌프'].map((x,i)=>btn(x,'go:'+(186+i),i===z?'on':'')).join(''))+body(
 col('<h2>'+['두 수로에서 출발해 한 선적대로','세 부품을 동시에 조립해 최종 공정으로','철 3개와 목재 2개로 펌프 1개'][z]+'</h2>'+`<div class="sea fill col" style="justify-content:center;padding:22px"><div class="flex">${steps.map(([k,t,v],j)=>`<div class="fill center">${icon(k,92)}<h3>${t}</h3><small>${v}</small></div>`+(j<steps.length-1?z===1&&j<2?'＋':'▶':'')).join('')}</div></div>`+hint(['분배기 없이 취수기와 압축기를 서로 한 대씩 짝짓습니다. 같은 제품을 두 번 팔 수 없습니다.','합금판은 두 공정에서 씁니다. 수문핵 1개마다 총 2장과 함께 제방재 2개, 방염재 1개를 확보하세요.','철 22.5개 중 철판에 15개, 톱니에 7.5개를 배정합니다. 철광 45개와 목재 15개가 매분 필요합니다.'][z]))+
 col('<h2>운영 기준</h2>'+stat('정상 출력　/　분',['벽돌 30장','수문핵 7.2개','펌프 7.5개'][z])+stat('소비 전력',['8 kW','230 kW','50 kW'][z])+stat('공공 납품',['60장','2,400개','600개'][z])+stat('예상 시간',['2분','5시간 33분 20초','80분'][z])+hint(['재료가 도착한 뒤의 정상 속도입니다. 판매는 공공 납품을 마친 다음 시작합니다.','가동률 80% 기준입니다. 우편선용 1개가 더 필요합니다. 준설소 16대의 전력 80 kW는 별도로 잡습니다.','무풍 30초를 견디려면 물레 1대와 500 kJ 축전소 3대가 필요합니다.'][z])+'<div class="fill"></div>'+next(z===2?'전력 예산 비교':'설비 도감','go:'+(z===2?185:181)),445))
}
function save(){
 const err=s.save===1,is=s.save===2
 return cap('house-blue',is?'항해 방식 선택':'군도 저장과 이동',badge(is?'추가안 · 로컬 분리':'서버 PC 인증 · 여울')+btn(is?'저장 관리':'로컬 모드 제안','go:'+(is?183:189)))+body(
 col(is?'<h2>이 기기에서 혼자 하기</h2>'+hero(im('house-red',84),'개인 군도 01','로그인 없이 저장　·　오프라인 실행 준비됨')+hint('기기에 저장한 군도와 계정의 군도는 서로 다른 슬롯을 씁니다. 브라우저 데이터를 지우기 전에 파일을 내보내세요.')+stat('마지막 저장','14:32:10')+'<div class="fill"></div>'+next('개인 군도 미리보기','go:169'):'<h2>정상 저장본　/　최근 3개</h2>'+['14:32:10','14:31:40','14:31:10'].map((t,i)=>btn(im('box',46)+'<div><b>유목항　'+t+'</b><small>슬롯 01　·　체크섬 정상　·　'+(1458-i*2)+'칸 개척</small></div>','book:'+i,'wide menu '+(s.book===i?'on':''))).join('')+hint('파일은 현재 기기에서만 보관합니다. 다른 기기에서 계정 인증 후 가져올 수 있습니다.')+btn('JSON 내보내기 예시','export'))+
 col(is?'<h2>친구와 온라인 협동</h2>'+hero(im('flag',73),'서버 PC 로그인','최초 접속 시 닉네임 등록')+stat('원정대','2~4명')+hint('기존 1인 저장을 방으로 열 때는 사본을 생성합니다. 협동 후에도 원래 개인 군도는 유지됩니다.')+'<div class="fill"></div>'+next('사본 확인 예시','apply'):'<h2>가져오기 검사</h2>'+hero(im('post-mail',60),'Saltway-01.json',err?'다른 계정　·　솔':'내 계정　·　여울')+stat('파일 구조','정상')+stat('계정 확인',err?'<em>불일치</em>':'일치')+hint(err?'다른 계정의 저장입니다. 현재 군도는 유지됩니다. 파일을 만든 계정으로 다시 로그인하세요.':'기존 군도는 보존하고 새 슬롯에 불러옵니다. 이미 받은 항해 보상은 다시 지급하지 않습니다.')+btn(err?'내 파일 선택 예시':'다른 계정 예시','go:'+(err?183:184))+'<div class="fill"></div>'+next('새 슬롯에 가져오기','apply',err)))
}
function act(a){
 const [k,num]=a.split(':'),n=+num
 if(k==='go')return openPage(n)
 if(k==='nav')return openPage(161+scenes.findIndex(x=>x[1]===n))
 if(k==='prev'||k==='next')return openPage(161+(scene-161+(k==='next'?1:-1)+scenes.length)%scenes.length)
 if(k==='reset')return openPage(scene)
 if(k==='full')return document.fullscreenElement?document.exitFullscreen():$('view').requestFullscreen()
 if(k==='relic'){openPage(172);s.choice=n}
 else if(k==='locate'){openPage(169);s.port=n}
 else if(k==='outfit')return say(db.outfits[n+3][2])
 else if(k==='travel')return say(([...ports,...islands][s.port])+' 도착　·　지도에 위치를 표시했습니다.')
 else if(k==='apply')return say(['','','','','','','운항 조건을 적용했습니다.',s.trash?'초과분 폐기　·　기존 재고 보존':'회수 우선　·　재고 보존',s.contract?'공장 사본에서 시험합니다.':'선적대 우선순위를 적용했습니다.','구매 예시　·　압착축 '+(s.bulk?5:1)+'단계 적용','','기존 군도 유지　·　새 슬롯 02에 사본 생성'][mode])
 else if(k==='detour'){s.ship=0;draw();return say('예비 부두 100칸 예약　·　우회 출항')}
 else if(k==='export')return say('저장본 '+(s.book+1)+'　·　Saltway-01.json　/　시안에서는 파일을 만들지 않습니다.')
 else if(k==='factory'){let v=allItems[s.item],r=db.recipes.find(x=>x[3].replace(/\d+$/,'')===v[0]),i=db.build.findIndex(x=>x[0]===(r?r[1]:s.item===0?'취수기':'채집장'));openPage(181);s.plant=i<0?5:i}
 else if(k==='mass'){s.global=!s.global;allItems.forEach((r,j)=>{if(+r[4]<=6)s.reserve[j]=s.global?20:0})}
 else if(k==='run')s.run=true
 else if(k==='wear'){s.worn=s.equip}
 else if(k==='stamp'){s.stamp=s.stamp===s.choice+1?0:s.choice+1;draw();return say(db.badges[s.choice][2]+(s.stamp?' 적용':' 해제'))}
 else if(k==='spot'){s.spot=n;s.stats=1}
 else if(k==='tab'){s.tab=n;s.choice=0}
 else if(k==='branch'){s.branch=n;s.tech=done[n];s.run=false}
 else if(k==='filter'){s.filter=n;s.item=n?allItems.findIndex(x=>x[1]===['','기초','가공','고급','특수','연구','희귀'][n]):22}
 else if(num===undefined)s[k]=+!s[k]
 else{s[k]=n;if(k==='tech')s.run=false}
 draw()
}
$('root').onclick=e=>{const b=e.target.closest('button');if(b)act(b.dataset.do)}
$('root').oninput=e=>{if(e.target.id==='ratio'){let x=+e.target.value,i=s.item;s.reserve[i]=x;let t=i===22?120:16+(i*37+76)%150,p=Math.ceil(t*x/100);$('percent').textContent=x+'%';$('amount').textContent='보호 '+p+'개　·　판매 가능 '+(t-p)+'개'}}
addEventListener('keydown',e=>{
 if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target.tagName==='SELECT')return
 let k=e.key.length===1?e.key.toUpperCase():e.key
 if(k==="H"){if(mode!==12||s.v!==1)openPage(191);else act("normal");return}
 if(k==='Tab'&&e.shiftKey)return
 if(keys.includes(k)){e.preventDefault();act('nav:'+keys.indexOf(k))}
 if(k==='Escape')openPage(stack.pop()||161,true)
 if(k==='E'||k==='Enter'&&e.target===document.body)document.querySelector('.primary:not(:disabled)')?.click()
 if(e.target.tagName!=='INPUT'&&['ArrowRight','ArrowLeft'].includes(k))act(k==='ArrowLeft'?'prev':'next')
})
function fit(){let next=innerWidth>=1900;if(next!==wide&&mode===4){s.trade=+next;draw()}wide=next;$('desk').style.transform='scale('+Math.min(innerWidth/1536,innerHeight/864)+')'}
addEventListener('resize',fit);fit()
openPage(scenes[+location.hash.slice(1)-161]?+location.hash.slice(1):161,true)
window.show=openPage;window.titles=scenes.map(a=>a[0])
function field(){
 const labor=s.v===0||s.v===3,plan=s.v===3,flat=s.v===1&&!s.normal
 const pos=(x,y,t,c='unit',extra='')=>`<div class="${c}" style="left:${x}px;top:${y}px;${extra}">${t}</div>`
 const label=(x,y,t)=>pos(x,y,t,'label')
 const tile=(x,y,n,k)=>flat?pos(x,y,n,'unit base','width:88px;height:88px'):pos(x,y-44,im(k,88,132))
 let land=range(27).map(i=>pos(364+52*(i%9),375+37*Math.floor(i/9),im('salt-bed',56,37))).join('')
 if(labor){
 land+=pos(199,123,im('house-blue',126,105))+label(185,123,'인형 대기소')+pos(475,214,im('unit-store',88,132))+label(435,196,'창고　48 / 200')+pos(690,209,im('player-1',66,99))
 for(let i=0;i<3;i++)land+=pos(284+108*i,290+15*i,'','unit','width:66px;height:66px;background:url('+arts.saltling+') 0 0/264px 396px')
 land+=pos(362,308,im('salt',32))+label(232,262,'수거 3개')+label(632,314,'여울　/　내 짐 24')
 }else{
 land+=pos(0,264,'','unit','background:url('+arts.sea+');width:792px;height:44px;border-block:3px solid #a76543')
 land+=tile(176,176,'선적대','unit-dock')+tile(352,176,'압축기','unit-press')+tile(528,176,'물레','unit-wheel')+tile(704,176,'취수기','unit-pump')
 for(let x of [220,352,484,616,748])land+=pos(x,264,flat?'◀':im('buoy',42),'unit',flat?'width:44px;height:44px;background:#156278;color:#fff5b8;font-size:30px':'')
 land+=pos(373,306,im('player-1',61,92))+label(267,402,flat?'바닥 2 × 2　·　서쪽 출고':'여울　·　압축기 앞')+label(625,322,'← 소금 30개 / 분')
 if(flat)land+=pos(0,0,'','unit','inset:0;background-image:linear-gradient(#68482966 1px,transparent 1px),linear-gradient(90deg,#68482966 1px,transparent 1px);background-size:44px 44px')
 }
 return cap(labor?'box':'gear',labor?'흰부두 · 일꾼의 운반':s.v===1?'흰부두 · 공장 시야':'흰부두 · 현장 점검',badge('비교 시안')+(labor?btn(plan?'창고 적재안':'위탁 판매안','go:'+(plan?190:193)):btn(s.v===1?'현장 점검':'평면 전환','go:'+(s.v===1?192:191))))+body(
 `<div class="field fill" style="background:url(${arts.bg}) center/cover">${land}</div>`+
 col(labor?'<h2>'+ (plan?'권장안 · 현장 위탁':'추가안 · 창고 적재')+'</h2>'+stat('일꾼 3마리','자동 탐색')+stat('창고','48개')+stat('일꾼이 운반 중','3개')+stat('이번 정산',plan?'3개 × 2원 = 6원':'0원')+hint(plan?'정기 판매를 열면 일꾼이 맡긴 소금만 별도 정산합니다. 잠긴 재고와 공장 창고는 보호합니다.':'창고에 넣은 소금은 개인 정기 판매로 팔 수 없습니다. 선적대로 보내거나 직접 꺼냅니다.')+'<div class="fill"></div>'+next(plan?'창고 적재와 비교':'위탁 판매와 비교','go:'+(plan?190:193)):
 s.v===1?'<h2>설비와 수로</h2>'+stat('보기',flat?'평면':'입체')+stat('수로 방향','서쪽')+stat('간선 한도','초당 2개')+hint('H로 건물 지붕을 접고 설비 밑면과 부표만 봅니다. 설치 위치와 생산 속도는 유지됩니다.')+'<div class="fill"></div>'+btn('<kbd>H</kbd>시야 전환','normal','green primary'):
 '<h2>압축기　·　1호</h2>'+stat('정격　/　분',s.boost?'25장':'20장')+stat('실제　/　분','15장')+stat('전력','3 kW')+hint('원료가 부족합니다. 점검으로 작업 속도가 25% 올라가도 현재 생산량은 늘지 않습니다.')+hint(s.boost?'가속 60초　·　재사용 180초':'게임에서는 E를 1초간 유지합니다. 이 시안에서는 버튼으로 전후를 비교합니다.')+'<div class="fill"></div>'+next(s.boost?'점검 전 보기':'점검 후 보기','boost'),439))
}
