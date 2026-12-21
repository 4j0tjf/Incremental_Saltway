'use strict'
// One URL per artboard. Branches describe a local UI prototype.
const sceneRoot=document.getElementById('game'), pages=new Map(), groups=[], stack=[]
let category, active=63
function chapter(label){category=label;groups.push(label)}
function page(id,title,render){pages.set(id,{title,category,render})}
const branches=[["A", "채집", "균열표시", "심층지도"], ["B", "탐험", "나침반", "귀항표식"], ["C", "장비", "교체대", "해일"], ["D", "생산", "예약대", "공동작업"], ["E", "물류", "비율판", "급행선"], ["F", "자동화", "감시판", "일괄명령"], ["G", "에너지", "계량", "교환선"], ["H", "특수", "도감", "잔향"], ["I", "최종", "수문도", "출항허가"]]
let challenge='전력 200 kW'
const art=k=>'art/'+k+'.svg'
const pic=(k,w=40,h=w)=>`<img alt="" src="${art(k)}" width="${w}" height="${h}">`
const at=(x,y,body,cls='obj')=>`<div class="${cls}" style="left:${x}px;top:${y}px">${body}</div>`
const prop=(k,x,y,w=80,h=w)=>at(x,y,pic(k,w,h))
const pill=(t,color='')=>`<span class="pill ${color}">${t}</span>`
const key=t=>`<kbd class="key">${t}</kbd>`
const btn=(t,to,mode='',shortcut='')=>`<button class="btn ${mode}" data-go="${to}" ${shortcut?'data-key="'+shortcut+'"':''}>${shortcut?key(shortcut):''}${t}</button>`
const act=(...bs)=>'<div class="act">'+bs.join('')+'</div>'
const go=(t,to)=>btn(t,to,'','E')
const line=(a,b,red=false)=>`<div class="line"><span>${a}</span><b class="${red?'red':''}">${b}</b></div>`
const bar=(label,txt,n)=>`<div class="meterlabel">${label}<b>${txt}</b></div><div class="meter"><div style="width:${n}%"></div></div>`
const box=(s,cls='paper')=>`<div class="${cls}">${s}</div>`
const note=s=>box(s,'note'),info=s=>box(s,'info'),pair=(...s)=>box(s.join(''),'pair')
const stats=(...s)=>pair(...s.map(([a,b])=>box('<small>'+a+'</small><b>'+b+'</b>','stat')))
const hero=(k,t,d)=>box(pic(k,72,76)+box('<h3>'+t+'</h3><p>'+d+'</p>','subhero'),'hero')
const row=(icon,title,desc,end,id,on=false)=>`<button class="entry ${on?'active':''}" data-go="${id}">${pic(icon,46,50)}<div><b>${title}</b><small>${desc}</small></div><span class="tail">${end}</span></button>`
const title=(k,t,tag='',color='')=>`<h2 class="title"><span class="row">${pic(k,40)}${t}</span>${tag?pill(tag,color):''}</h2>`
const foot=(...s)=>box(s.map(([k,t])=>key(k)+'<span>'+t+'</span>').join(''),'foot')
const board=(k,t,tag,body,cls='',color='')=>box(title(k,t,tag,color)+body,'pane '+cls)
const side=(k,t,tag,body,cls='',color='')=>box(title(k,t,tag,color)+body,'slab '+cls)
const banner=(t,k='flag',warn=false)=>box(pic(k,32)+t,'banner'+(warn?' warn':''))
const actor=(n,x,y,t='')=>prop('player-'+n,x,y,54,81)+(t?at(x,y-127,pill(n+'　'+t,['','gold','','warn','ink'][n]),'tip'):'')
const aim=(x,y,w=64,h=w,mode='')=>`<div class="target ${mode}" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px"></div>`
const tagAt=(x,y,t)=>at(x,y,t,'tip')
const field=(canal=true)=>'<div class="field"></div>'+(canal?pic('channel-port',1536,864):'')
const hudTop=(mode='혼자 하기',cash='1,620',load='7 / 40',loc='흰부두')=>box(box(pic('anchor',32)+loc+pill(mode),'panel')+box(pic('coin',31)+(mode.startsWith('협동')?'공동 자금':'보유 자금')+'<b>'+cash+'원</b><i class="vline"></i>'+pic('box',32)+'내 짐 <b>'+load+'</b>','panel'),'topbar')
const play=()=>field()+prop('unit-press',574,435,82,123)+prop('unit-wheel',1050,435,82,123)+prop('unit-pump',1230,435,82,123)+prop('unit-dock',296,435,82,123)+actor(1,642,628)
const shade='<div class="dim"></div>'
const modal=(...a)=>play()+shade+board(...a)
const nameList=['여울','보리','노을','솔']
function party(n,away=-1){return box(nameList.map((name,i)=>box(i<n?pic('player-'+(i+1),52,78)+name+pill(away===i?'연결 끊김':i===0?'방장':'접속 중',away===i?'warn':i===0?'gold':''):pic('anchor',52,78)+'빈자리'+pill('초대 가능','ink'),'slot '+(i>=n?'empty':''))).join(''),'crew')}
const friends=()=>play()+actor(2,348,434,'보리')+actor(3,1000,631,'노을')+actor(4,1260,650,'솔')
const groupHUD=()=>hudTop('협동 4 / 4','1,496')
const rail=(...items)=>box(items.map(([k,t,s])=>`<div>${pic(k,50,56)}<b>${t}</b>${s}</div>`).join('<i>→</i>'),'rail')
chapter('협동')
page(63,'군도 선택',()=>modal('chart','원정대 · 군도 선택','개인 진행 저장됨',
 row('house-red','내 군도','흰부두 · 혼자 하기','이어하기',86)+row('flag','협동 군도 만들기','새 원정대의 방장이 됩니다.','2~4인',64,true)+row('post-mail','초대 코드로 참가','친구의 군도에 내 캐릭터로 참가합니다.','코드 입력',65)+info('내 군도의 돈과 짐은 그대로 남습니다. 협동 군도는 방장 기기에 저장됩니다.')+act(go('협동 군도 만들기',64),btn('코드로 참가',65,'alt'),btn('저장 실패 예시',194,'alt'))))
page(64,'방 만들기 · 초대장',()=>modal('post-mail','여울의 군도','방장 1 / 4',party(1)+note('친구에게 아래 초대 코드를 알려 주세요. 친구가 로그인한 뒤 원정대에서 참가할 수 있어요.')+box('TIDE24','seal')+act(go('친구 화면에서 입력',65),btn('군도 선택',63,'alt'))))
for(const [n,t,err,code] of [[65,'초대 코드 입력','','TIDE24'],[66,'초대 코드 오류','이 코드를 쓰는 군도가 없어요. 방장에게 다시 확인해 주세요.','TIDE42'],[67,'참가 인원 초과','이미 4명이 접속 중입니다. 빈자리가 생기면 다시 시도하세요.','FULL04']]){
 page(n,t,()=>modal('post-mail','협동 군도 참가',err?'참가 실패':'참가자 · 보리',hero('player-2','방장이 보낸 코드를 입력하세요.','군도를 옮기기 전에 내 진행을 저장했습니다.')+
 box(`<input aria-label="초대 코드" id="code" value="${code}" maxlength="6" spellcheck="false" autocomplete="off">`,'seal')+note(err?'<b class="red">'+err+'</b>':'영문과 숫자 여섯 자리　·　예시 코드 TIDE24')+
 act(go(err?'다시 시도':'참가하기','join'),btn('내 군도로',86,'alt'))+(!err?act(btn('코드 오류 보기',66,'alt'),btn('정원 초과 보기',67,'alt')):''),'compact',err?'warn':''))
}
page(68,'두 명 접속',()=>field()+actor(1,576,655,'여울')+actor(2,735,655,'보리')+hudTop('협동 2 / 4','0','0 / 40')+banner('보리 님이 원정대에 합류했어요.','player-2')+side('flag','원정대','2 / 4',hero('player-1','여울 · 방장','염전에서 수로 개척')+hero('player-2','보리','흰부두 도착')+info('초대 코드　 TIDE24')+act(go('두 화면 비교',197))+act(btn('함께 채집',69,'alt'),btn('도중 합류',71,'alt')))+foot(['WASD','이동'],['F','채집'],['C','원정대'],['G','신호']))
const progress=(x,y,n)=>`<div class="mini" style="width:158px;left:${x}px;top:${y}px">${bar('소금층',n+'%',n)}</div>`
for(const n of [69,70]){
 const done=n===70
 page(n,done?'공동 완파 · 한 번만 지급':'동료가 이어서 긁기',()=>field(false)+hudTop('협동 2 / 4','0',done?'1 / 40':'0 / 40')+
 `<div style="position:absolute;left:134px;top:497px;width:${done?544:480}px;height:69px;background:url(art/sea.svg) repeat;border-top:6px solid #a16445;border-bottom:4px solid #e8ba8a"></div>`+
 actor(1,646,485,'여울')+actor(2,647,671,'보리')+aim(614,500,64,62,done?'ok':'')+(done?prop('salt',648,544,47)+banner('새 수로 1칸　·　팀 수확 소금 +1','wave'):prop('crystals',646,558,55)+progress(347,384,50)+tagAt(852,517,key('F')+' 이어서 긁기'))+
 side(done?'wave':'rake',done?'수로 연결':'같이 긁는 칸','경도 1',bar('두 사람의 진행도',done?'100%':'50%',done?100:50)+line('여울','0.30초')+line('보리',done?'0.30초':'대기')+note(done?'동시에 긁어도 이 칸에서 나온 소금은 한 번만 지급됩니다.':'여울이 놓은 갈퀴 자국이 남아 있어요. 보리가 남은 절반을 마칠 수 있습니다.')+act(go(done?'원정대 열기':'보리가 마저 긁기',done?71:70),done?btn('부두로',198,'alt'):''))+foot(['F','긁기'],['C','원정대'],['G','신호']))
}
page(71,'도중 합류와 원정대',()=>friends()+groupHUD()+banner('노을 · 솔 합류　 /　 운송 중인 소금 6개 동기화 완료','flow')+side('flag','원정대','4 / 4',nameList.map((n,i)=>line((i+1)+'　'+n+(i?'':' · 방장'),['수로 개척','취수기 점검','압축소','선적대'][i])).join('')+info('솔　·　다리 동쪽에 물길을 내 주세요.')+act(go('신호 확인',72))+act(btn('구매 기록',73,'alt','U'),btn('연결 상태',77,'alt'))+act(btn('군도 선택',63,'alt','Tab')))+foot(['C','원정대'],['G','신호'],['Esc','닫기']))
page(72,'신호 위치 확인',()=>friends()+groupHUD()+prop('flag',862,597,77)+aim(828,564,69,49)+tagAt(859,473,'솔　·　여기부터 파요')+side('pin','다리 동쪽','요청 1',hero('player-4','솔의 신호','남쪽 염전 · 수로 개척')+note('황금색 깃발까지 이동한 뒤 F를 길게 누르세요.')+act(go('구매 기록 보기',73)),'low')+foot(['G','신호 보내기'],['C','원정대']))
page(73,'공동 구매 장부',()=>modal('coin','원정대 구매 기록','공동 자금 1,496원',stats(['구매 전','1,576원'],['오늘 지출','80원'],['확인 기준',limit+(limit.endsWith('원')?' 이상':'')])+
 box(line('09:32　여울 · 채집 속도 1단계','−10원')+line('09:34　보리 · 채집 범위 1단계','−20원')+line('09:40　솔 · 장화 1단계','−50원'),'paper space')+note('방장은 지정 금액 이상의 지출을 승인합니다. 기본 강화는 전원에게 한 번씩 적용됩니다.')+act(go('확인 기준 변경',74),btn('구매 요청 보기',75,'alt'),btn('동시 구매',76,'alt'))))
page(74,'방장 지출 기준',()=>modal('gear','지출 확인 기준','방장 전용',hero('coin','한 번에 얼마부터 확인할까요?','묶음 고용은 합산 금액을 적용합니다.')+box(['항상','100원','500원','해제'].map((n,i)=>btn(n,'limit'+i,n===draft?'gold':'alt')).join(''),'act')+note('<span id="limit">'+limitText()+'</span>')+act(go('설정 저장',73),btn('취소',73,'alt')),'compact'))
for(const n of [75,76,81,82]){
 let [name,head,detail,cash,desc,to]=({
 75:['구매 승인','보리의 압축기 건설 요청','흰부두 · 빈 평지 2 × 2칸','1,496원 → 296원','차감 예정　1,200원 · 방장이 승인할 때 한 번만 결제합니다.',81],
 76:['동시 구매 결과','솔이 이미 마지막 단계를 구입했어요.','채집 범위　2 / 2　·　폭 5칸','1,468원 → 1,468원','솔의 구매로 28원이 빠졌습니다. 보리가 다시 보낸 요청에는 금액을 청구하지 않았어요.',71],
 81:['승인 완료','압축기를 설치했어요.','요청자 보리 · 승인자 여울','1,496원 → 296원','구매 기록에 1,200원 한 건을 추가했어요.',71],
 82:['구매 거절','방장이 건설을 보류했어요.','요청자 보리 · 설치 위치 유지','1,496원 → 1,496원','공동 자금에서 빠져나간 돈이 없어요.',71]})[n]
 page(n,name,()=>modal('coin',name,'원정대',hero(n===76?'up-width':'unit-press',head,detail)+line('공동 자금',cash)+note(desc)+act(go(n===75?'승인':'원정대로',to),n===75?btn('거절',82,'alt'):''),'compact'))
}
for(let i=0;i<2;i++){
 let n=77+i
 page(n,i?'방장 연결 끊김':'참가자 연결 끊김',()=>modal('clock',i?'방장이 돌아오길 기다리는 중':'보리의 연결이 끊겼어요',i?'전체 일시정지':'공장 가동 중',party(4,i?0:1)+bar('자리 유지','남은 시간 00:24 / 00:30',80)+note(i?'방장이 돌아오면 마지막으로 확인한 상태에서 다시 시작합니다. 시간이 지나면 방이 닫힙니다.':'보리의 짐 7개와 정기 판매 시간을 보존합니다. 다른 대원들은 계속 작업할 수 있어요.')+act(go('연결 복구',79),btn('시간 초과',i?83:80,'alt'),btn(i?'참가자 이탈':'방장 이탈',i?77:78,'alt')),'','warn'))
}
page(79,'재접속 성공',()=>modal('flag','원정대 복귀','4 / 4',party(4)+note('마지막으로 확인한 지형과 운송 중인 화물, 각자의 짐을 복원했어요.')+stats(['내 짐','7 / 40'],['정기 판매','3초 후'],['공동 자금','1,496원'])+act(go('이어서 하기',71))))
page(80,'참가자 자리 반환',()=>modal('box','보리의 자리가 비었어요','3 / 4',hero('player-2','30초 동안 응답이 없었어요.','보리의 캐릭터가 부두로 돌아갔습니다.')+line('기존 짐','소금 7개')+line('공용 창고로','5개')+line('청크 회수함으로','2개')+act(go('새로 초대하기',64)),'compact'))
page(83,'방 종료와 저장',()=>modal('anchor','협동 군도 연결 종료','시간 초과',hero('post-mail','마지막 저장은 방장에게 남아 있어요.','여울이 군도를 다시 열면 초대 코드로 돌아올 수 있습니다.')+note('혼자 플레이하던 군도와 개인 자금은 그대로입니다.')+act(go('개인 군도 복귀',86),btn('군도 선택',63,'alt')),'compact','warn'))


chapter('흰부두')
page(84,'닉네임 저장 중 단절',()=>modal('post-mail','첫 항해 등록','연결 끊김',hero('player-1','여울　·　저장 결과 확인 중','중복 등록을 막기 위해 입력을 잠시 멈췄어요.')+info('다시 로그인하면 서버에 저장된 닉네임을 확인합니다.')+act(go('저장된 경우',86),btn('저장 전인 경우',96,'alt')),'compact','warn'))
page(85,'세션 만료',()=>modal('clock','다시 로그인해 주세요','세션 만료',hero('post-box','진행 상황을 저장했어요.','연결된 협동방에서 나왔습니다. 다시 로그인하면 내 군도로 돌아갑니다.')+note('다른 계정으로 로그인하면 해당 계정의 군도만 표시됩니다.')+act(go('재인증 후 복귀',86)),'compact'))
const trail=()=>foot(['WASD','이동'],['F','긁기'],['V','폭'],['U','현장 상점'],['Q','공장'],['C','원정대'],['Esc','설정'])
page(86,'개인 군도 복귀',()=>play()+hudTop()+banner('여울 님, 흰부두에 돌아왔어요.','post-mail')+side('flag','다음 목표','6 / 8',bar('소금층 제거','840 / 1,200',70)+bar('벽돌 납품','32 / 60',53)+act(go('계속 채집',87),btn('원정대',63,'alt','C')),'low')+trail())
for(const [i,t,k,load,rec,cash,msg,desc] of [
 [87,'짐이 찬 순간','box','40 / 40',0,'1,620','내 짐 40/40 · 계속 채집 가능','담지 못한 소금은 흡착 반경 안에 있으면 회수함으로 보냅니다.'],
 [88,'초과 수확과 낙하물','salt','40 / 40',3,'1,620','회수함 +3　·　물 위에 소금 1개','흡착 반경 밖의 소금은 제자리에 남아요. 가까이 가거나 일꾼에게 맡기세요.'],
 [89,'정기 판매 후 잔량','coin','0 / 40',3,'1,700','정기 판매　40개 +80원','내 짐에서만 팔았습니다. 회수함의 소금은 부두에 들어가면 판매합니다.'],
 [90,'회수함 정산','anchor','0 / 40',0,'1,706','부두 판매　회수함 3개 +6원','이미 판 소금은 다시 정산하지 않습니다. 부두를 나갔다 돌아오면 새 짐만 팔아요.']]){
 page(i,t,()=>field()+hudTop('혼자 하기',cash,load)+actor(1,i===90?201:635,i===90?389:654)+
 (i===90?aim(167,321,64,96):aim(599,512,66,66)+prop('crystals',632,568,52)+tagAt(629,686,key('F')+' 계속 긁기'))+
 (i===88||i===89?prop('salt',415,476,41)+tagAt(414,377,'바닥 소금 × 1')+at(320,640,'<div style="background:url(art/saltling.svg) 0 0/384px 576px;width:96px;height:96px;image-rendering:pixelated"></div>'):'')+
 banner(msg,k)+side('box','내 짐과 회수함','단가 2원',bar('개인 적재량',load,i<89?100:0)+line('청크 회수함',rec+'개')+line('정기 판매 대상',i<89?'40개':'0개')+note(desc)+act(go(['3개 더 채집','정기 판매','부두 진입','설정 열기'][i-87],i+1)))+trail())
}
function preferences(on){return play()+shade+board('gear','일시정지','혼자 하기',
 row('chart','키 안내','기본 이동과 채집, 공장 단축키','보기',95)+row('flag','하단 조작 안내','E / Enter로 변경 · 계정별로 저장',pill(on?'켜짐':'꺼짐',on?'':'ink'),on?92:91,true)+row('gear','화면과 키 설정','글자 크기 · 흔들림 · 키 변경','설정',93)+row('anchor','저장 후 나가기','저장한 군도는 이 기기에 남습니다.','저장',113)+act(go(on?'안내 끄기':'안내 켜기',on?92:91),btn('계속하기',on?86:97,'alt')),'compact')+(on?foot(['↑ ↓','선택'],['E','변경'],['Esc','계속하기']):'')}
page(91,'하단 안내 켜짐',()=>preferences(true))
page(92,'하단 안내 꺼짐',()=>preferences(false))
page(93,'글자 150%와 접근성',()=>play()+shade+board('gear','화면과 키 설정','150%',hero('up-net','읽기 크기 미리 보기','완파한 소금은 회수함에 보관합니다.')+line('글자 크기','100%　125%　▶ 150%')+line('지도 확대','125%')+line('카메라 흔들림','꺼짐')+line('소리','무음')+act(go('키 바꾸기',94),btn('설정으로',91,'alt')),'wide big'))
page(94,'키 변경과 충돌 안내',()=>modal('gear','조작 키 바꾸기','중복 입력',line('소금 긁기','F → E',true)+line('상호작용','E')+note('<b class="red">E는 상호작용에 쓰고 있어요.</b> 다른 키를 선택하거나 기본 키로 되돌리세요.')+act(go('F로 되돌리기',95),btn('설정으로',93,'alt')),'compact','warn'))
page(95,'키 안내',()=>modal('chart','기본 키 안내','흰부두',pair(box(line('이동','WASD')+line('채집 / 범위','F / V')+line('부두 진입','자동 판매')+line('상점 / 현장','E / U')+line('건설 / 회전','B / R')),box(line('철거','X')+line('공장 / 강화','Q / R')+line('원정대 / 신호','C / G')+line('해도 / 수첩','Tab / J')+line('메뉴','Space / Esc')))+act(go('설정으로',91))))
page(96,'저장 확인 후 닉네임 입력',()=>modal('player-1','첫 항해 등록','재인증 완료',note('저장된 닉네임이 없습니다. 한글, 영문, 숫자 2~12자를 입력하세요.')+box('여울','seal')+act(go('닉네임 저장 후 입장',86)),'compact'))
page(97,'하단 안내를 숨긴 채집',()=>field(false)+hudTop()+actor(1,770,563)+prop('crystals',770,632,56)+aim(737,569)+tagAt(766,408,key('F')+' 이어서 긁기')+progress(883,529,50)+side('flag','갈대만 수문','목표',bar('소금층 제거','840 / 1,200',70)+bar('벽돌 납품','32 / 60',53),'low'))
chapter('공장')
function placement(t,reason,cls,ic,body,next,action){
 return field(false)+box('','gridmap')+hudTop('혼자 하기','3,200')+actor(1,525,654)+aim(576,432,96,96,cls)+prop(ic,624,524,96,144)+tagAt(624,329,reason)+side('hammer',t,cls==='danger'?'설치 불가':'설치 가능',body+act(go(action,next)), '',cls==='danger'?'warn':'')+foot(['B','건설'],['WASD','이동'],['R','회전'],['Esc','취소'])
}
page(98,'우측 염천 · 설치 전',()=>placement('취수기','우측 염천　·　2 × 2','ok','unit-pump',line('건설 비용','800원')+line('설치 후 잔액','2,400원')+line('채취','2초에 1개')+note('<b class="red">채취 가능 · 물길 없음</b><br>30개까지 쌓입니다. 운송하려면 서쪽에서 물길을 이으세요.'),99,'설치 후 60초 보기'))
const factory=(idx,name,focus,ratio,inText,explain,action,next,power='5 / 10 kW')=>modal('factory','생산 라인 점검',name,
 rail(['pump','취수기',idx<=101?'1대 · 분당 30개':'2대 · 분당 60개'],['press','압축기',focus],['dock','선적대',idx===104?'출구 확인':'납품 우선'])+
 bar('압축기 · 최근 60초 가동률',ratio+'%',ratio)+line('전력',power)+line('자재 상태',inText)+note(explain)+act(go(action,next),btn('설비 위치',109,'alt')),'',idx===101||idx===108?'':'warn')
page(99,'물길 없음',()=>factory(99,'물길 없음','원료 대기',0,'취수기 출고칸 30 / 30','<b class="red">옆에 물길이 없어요.</b> 가까운 물길은 서쪽 약 41칸 거리예요. 취수기까지 소금층을 긁어 연결하세요.','연결 경로 보기',110,'0 / 10 kW'))
page(100,'부표 없음',()=>factory(100,'부표 필요','원료 대기',0,'취수기 출고칸 30 / 30','<b>물길을 연결했어요.</b> 취수기 옆 물칸에 방향 부표를 놓고 서쪽 압축기를 향하게 하세요.','부표 배치 후 확인',101,'0 / 10 kW'))
page(101,'정상 출고',()=>factory(101,'정상 가동','정격 20장 / 분',75,'공급 30개 / 분 · 실제 15장 / 분','소금 2개를 3초 동안 누릅니다. 공급량을 모두 처리하고 있어요. 남는 시간에는 밀린 소금을 처리합니다.','취수기 2대 비교',102))
page(102,'속도 부족',()=>modal('factory','압축기 01 · 처리량','속도 부족',stats(['공급 / 분','60개'],['최대 처리 / 분','40개'],['투입칸','12 / 12'],['전력 공급','100%'])+bar('압축기 가동률','100%',100)+note('<b class="red">분당 20개가 밀립니다.</b> 압착축을 4단계로 올리거나 압축기 한 대를 더 놓으세요.')+act(btn('강화 보기',105,'','R'),btn('증설 비교',111,'alt'),btn('다른 원인',103,'alt')),'wide','warn'))
page(103,'전력 부족',()=>factory(103,'전력 부족','전력 50%',100,'분당 최대 소금 20개 처리','<b class="red">발전량이 10kW 부족합니다.</b> 물레 한 대를 추가하세요. 취수기는 전력을 쓰지 않습니다.','출구도 점검',104,'수요 20 / 공급 10 kW'))
page(104,'출구 포화',()=>factory(104,'출구 포화','출력 포화',0,'압축기 배출칸 10 / 10장','<b class="red">벽돌을 내보낼 수 없어요.</b> 선적대로 가는 첫 부표가 반대 방향입니다. 방향을 먼저 고치세요.','부표 위치 확인',109,'0 / 10 kW'))
const costs=[200,300,450,675,1013],caps=[40,46,52,58,64,70]
function shaft(l){
 return modal('gear','압착축 강화',l===5?'최대 단계':l+' / 5단계',
 pair(box(hero('unit-press','기본 소금벽돌 · R1','한 단계마다 작업 빈도 +15%p')+bar('공장 전체에 적용',l+' / 5',20*l)+line('분당 처리량',caps[l]+'개')+line('분당 60개 공급 시',l<4?(60-caps[l])+'개 부족':(caps[l]-60)+'개 여유',l<4)),
 box([1,2,3,4,5].map(j=>line(j+'단계　 '+caps[j]+'개 / 분',j<=l?'✓ 구입 완료':costs[j-1].toLocaleString()+'원')).join('')))+note(l===3?'58 → 64개 / 분　 ·　 강화하면 밀린 소금도 분당 4개씩 처리해요.':l===4?'4단계 적용 완료　·　소금 10개가 밀리면 약 150초 뒤 해소됩니다.':'현재 최대 단계입니다. 추가 비용이 들지 않습니다.')+
 act(go(l===3?'675원에 강화':l===4?'마지막 단계 확인':'공장으로',l===3?106:l===4?112:108),btn('증설과 비교',111,'alt')),'wide')
}
page(105,'압착축 3 → 4단계',()=>shaft(3))
page(106,'압착축 구입 확인',()=>modal('gear','압착축 4단계','구입 확인',hero('press','R1　·　분당 58 → 64개','모든 압축기의 기본 벽돌에 적용합니다.')+line('강화 비용','675원')+line('보유 자금','2,000원 → 1,325원')+note('작업 중인 벽돌의 진행률과 투입한 소금은 유지됩니다.')+act(go('구입 확정',107),btn('취소',105,'alt')),'compact'))
page(107,'압착축 4단계 적용',()=>shaft(4))
page(108,'적체 해소',()=>factory(108,'밀린 소금 처리 중','최대 64개 / 분',100,'투입칸 10 → 6개 · 60초 경과','분당 4개씩 대기량이 줄고 있습니다. 빈칸을 모두 회복한 뒤에는 분당 30장을 생산합니다.','진단 마치기',101))
page(109,'역방향 부표 표시',()=>field()+hudTop()+prop('unit-press',930,434,80,120)+prop('unit-dock',302,434,80,120)+prop('buoy',617,477,52)+aim(590,425,54,58,'danger')+tagAt(620,339,'×　동쪽 → 서쪽으로 회전')+side('buoy','방향 부표','운송 중단',line('방향','동쪽',true)+line('연결 대상','서쪽 선적대')+note('초당 2개 · 한 구간은 최대 8칸입니다.')+act(btn('서쪽으로 돌리기',101,'','R')),'low','warn'))
page(110,'서쪽 수로 연결 경로',()=>field(false)+hudTop()+actor(1,748,645)+prop('unit-pump',976,511,98,147)+aim(150,465,770,48)+tagAt(470,388,'서쪽 바다에서 연결　·　46칸 예시')+at(420,475,'←　←　←　←　←　←','arrow')+side('chart','우측 염천','물길 없음',hero('rake','물과 닿도록 긁기','바다에 연결되면 파낸 칸이 한꺼번에 물길로 바뀝니다.')+act(go('물길 연결 후',100)),'low','warn'))
page(111,'강화와 증설 비교',()=>modal('press','취수기 두 대의 소금 처리','분당 공급 60개',pair(box(hero('gear','압착축 4단계','공간을 아낄 때')+line('기본부터 누적','1,625원')+line('최대 처리','64개 / 분')+line('선적대 포함','5 kW')),box(hero('unit-press','압축기 한 대 추가','경로를 나눌 때')+line('추가 설치비','1,260원')+line('최대 처리','80개 / 분')+line('선적대 포함','8 kW')))+note('증설은 각 취수기에서 별도 경로를 사용합니다. 새로 놓는 부표 비용은 별도입니다.')+act(go('압착축 보기',105),btn('건설로',114,'alt')),'wide'))
page(112,'압착축 최대 단계 확인',()=>modal('gear','마지막 압착축','4 → 5단계',line('분당 처리량','64 → 70개')+line('비용','1,013원')+line('구입 후 잔액','312원')+act(go('구입 확정',117),btn('돌아가기',107,'alt')),'compact'))
page(117,'압착축 최대 단계',()=>shaft(5))


chapter('건설과 저장')
page(113,'저장과 복구 기록',()=>modal('post-box','군도 저장','이 기기',hero('house-blue','흰부두 · 여울','마지막 정상 저장　12:30:00')+line('저장 항목','지형 · 재고 · 진행도 · 개인 설정')+line('다음 자동 저장','30초 후')+act(go('저장 후 복귀',86),btn('저장 오류 예시',121,'alt'),btn('부재 정산 예시',120,'alt'))))
page(114,'부지 부족 · 압축기',()=>placement('압축기','×　지을 수 없는 지형','danger','unit-press',line('필요 면적','평지 2 × 2')+line('건설 비용','1,260원')+line('차감액','0원')+note('소금층이 남았습니다. F로 걷어 내거나 격자를 빈 평지로 옮기세요.'),115,'다른 위치 확인'))
page(115,'물가 부족 · 물레',()=>placement('물레','×　물가에 닿지 않음','danger','unit-wheel',line('물에 닿은 면','0 / 2칸',true)+line('차감액','0원')+note('밑면의 두 칸 이상이 물가에 닿도록 옮기세요.'),116,'겹침 예시'))
page(116,'다른 건물과 겹침',()=>field(false)+prop('unit-store',672,532,104,156)+box('','gridmap')+aim(576,432,96,96,'danger')+hudTop()+actor(1,504,640)+tagAt(590,344,'×　창고와 한 칸 겹침')+side('hammer','건물 겹침','설치 불가',hero('unit-press','압축기 · 2 × 2','오른쪽에 창고가 있습니다.')+note('빈 평지로 옮기면 설치할 수 있습니다. 차감액은 0원입니다.')+act(go('기존 창고 선택',118)),'','warn')+foot(['WASD','위치'],['X','철거'],['Esc','취소']))
page(118,'철거 · 자금과 재고',()=>modal('warehouse','창고 철거','전액 환불',hero('unit-store','흰부두 창고 01','안에 남은 물품은 회수함으로 보냅니다.')+line('실제 설치비 반환','+900원')+line('보유 자금','1,620원 → 2,520원')+line('회수함으로','소금 48개 · 벽돌 6장')+note('운송 중인 소금 2개는 출발한 설비로 돌아갑니다.')+act(go('철거 확정',150),btn('유지하기',116,'alt')),'compact'))
page(119,'범위 복사와 설계도',()=>play()+box('','gridmap')+hudTop()+aim(240,288,864,240,'ok')+tagAt(661,213,'선택 영역　18 × 5칸')+side('chart','범위 건설','내 작업',line('선택','설비 3대 · 부표 2개')+line('최근 작업','8 / 20')+note('다른 대원의 작업은 되돌리지 않습니다.')+act(go('설계도 저장',151))+act(btn('범위 복사',152,'alt'),btn('작업 취소',153,'alt')),'low')+foot(['Shift + WASD','범위'],['드래그','선택'],['Esc','해제']))
page(120,'부재 생산 정산',()=>modal('clock','다시 오신 걸 환영해요','정산 완료',stats(['자리를 비운 시간','1시간'],['기본 효율','50%'],['유효 시간','30분'])+box(line('원료 500개로 만들 수 있는 벽돌','250장')+line('창고 여유 + 판매 여력','80장 + 100장')+line('실제 생산 · 출구 한도','180장')+line('판매액 · 100장 × 6원','+600원'),'paper space')+note('공공 납품과 새 연구는 진행하지 않았습니다. 이미 정산된 기간은 다시 계산하지 않아요.')+act(go('공장 확인',101))))
page(121,'저장 오류와 정상본 복원',()=>modal('post-box','저장을 마치지 못했어요','기록 확인',hero('blocked','저장 데이터 검증 실패','12:30:30에 만든 사본을 읽을 수 없습니다.')+note('12:30:00의 정상본을 보존했습니다. 복원하면 그 뒤 30초의 변경이 사라질 수 있습니다.')+act(go('정상본 열기',154),btn('다시 저장',113,'alt')),'compact','warn'))
chapter('갈대만 설비')
const machines=[
 ['store','창고',2,2,900,0,'혼합 화물 200개를 보관하고 지정한 품목부터 내보냅니다.','소금 80 · 벽돌 30','110 / 200개'],
 ['split','분배기',1,1,1300,0,'분기 비율에 맞춰 보내고 여유 물량은 빈 경로로 넘깁니다.','서쪽 1 · 동쪽 2','초당 2개'],
 ['mine','채집장',2,2,1800,2,'원천을 덮어 지역 재료를 채집합니다.','조개 1개','2초마다'],
 ['wash','세척기',2,2,2200,3,'조개 2개와 해수 1개를 씻어 석회를 만듭니다.','석회 1개','4초마다'],
 ['dry','건조장',3,2,2400,0,'해초 두 묶음을 널어 섬유를 얻습니다.','섬유 1개','6초마다'],
 ['loom','직조기',2,2,3200,4,'섬유로 천이나 밧줄을 만듭니다. 제조법을 선택하세요.','천 1장','6초마다'],
 ['lab','조사실',2,3,3500,5,'조개와 해초로 관측지를 만듭니다. 연구는 한 곳에서만 진행합니다.','관측지 1장','10초마다']]
const sceneSea=()=>'<canvas class="port" width="512" height="288" style="width:1536px;height:864px"></canvas>'
const town=()=>prop('house-red',391,310,216,189)+prop('house-small-blue',615,311,156,182)+prop('house-blue',1174,316,224,196)+prop('post-lamp',249,336,42,52)+prop('post-lamp',727,336,42,52)
function coastal(){return sceneSea()+town()+prop('unit-dock',965,340,106,159)+prop('buoy',932,451,54)+prop('buoy',393,438,52)+prop('post-box',281,582,48,60)}
machines.forEach(([id,t,w,h,cost,power,d,out,time],i)=>page(i+122,'설치 · '+t,()=>{
 const x=i===1?528:576,y=i===1?384:528,ww=w*48,hh=h*48
 const loc=i===1?'물길의 갈림길':i===2?'조개 원천':'비어 있는 평지'
 return coastal()+box('','gridmap')+aim(x,y,ww,hh,'ok')+prop('unit-'+id,x+ww/2,y+hh,ww,Math.max(120,hh+48))+actor(1,348,695)+tagAt(x+ww/2,y-116,loc+'　·　'+w+' × '+h)+hudTop('혼자 하기','6,000','12 / 45','갈대만')+
 side('hammer',t,'설치 가능',box(machines.map(([k],j)=>`<button class="machine ${i===j?'chosen':''}" data-go="${122+j}" aria-label="${machines[j][1]}">${pic('unit-'+k,38,57)}</button>`).join(''),'machines')+line('밑면',w+' × '+h+'칸')+line('사용 전력',power+' kW')+line('건설 비용',cost.toLocaleString()+'원')+line('남는 자금',(6000-cost).toLocaleString()+'원')+note(d)+line(out,time)+act(go(i===6?'연구 보기':i===1?'분기 설정':i===5?'제조법 보기':'다음 설비',i===6?129:i===1?131:i===5?130:123+i)))+foot(['B','건설'],['WASD','위치'],['R','회전'],['E','설치'],['Esc','취소'])
}))
page(129,'조사실 · 연구 트리',()=>coastal()+shade+board('chart','연구 트리','관측지 8장',
 pair(box(row('rake','A　채집','균열표시 → 염천핀','1 / 6',155)+row('up-width','E　물류','비율판 → 일방통행','0 / 6',129,true)+row('gear','F　자동화','감시판 → 표본함','0 / 6',155)+row('post-mail','I　최종','수문도 → 출항허가','잠김',155)),box(hero('unit-split','E1　비율판','분배기에 목표 비율을 지정합니다.')+line('선행 조건','조사실 · 갈대만')+line('소모 관측지','2장 → 잔여 6장')+line('연구 시간','10초')+note('다음 E2 일방통행은 붉은톱에서 E1 완료 후 개방됩니다.')))+act(go('연구 시작',156),btn('전체 9계열 보기',155,'alt')),'wide'))
page(130,'직조기 · 제조법 선택',()=>coastal()+shade+board('gear','제조법 선택','갈대만',
 pair(box(row('unit-press','R1　소금벽돌','소금 2개','3초',101)+row('unit-wash','R2　석회','조개 2개 · 해수 1개','4초',125)+row('unit-dry','R3　섬유','해초 2개','6초',126)),box(row('unit-loom','R4　천','섬유 2개','6초',157,true)+row('unit-loom','R5　밧줄','섬유 3개','6초',127)+row('unit-lab','R6　관측지','조개 1개 · 해초 1개','10초',128)))+note('R4　직조기 1대가 섬유를 분당 20개 받아 천 10장을 만듭니다. 건조장 2대가 필요합니다.')+act(go('천 생산 경로',157),btn('직조기로',127,'alt')),'wide'))
page(131,'분배기 · 비율 설정',()=>coastal()+shade+board('flow','분배기 · 비율판','E1 완료',rail(['unit-mine','조개 합류','분당 90개'],['unit-split','서쪽 1　/　동쪽 2','비율 1 : 2'],['unit-store','창고로','여유분만'])+bar('서쪽 조사실','30개 / 분',33)+bar('동쪽 세척기','60개 / 분',67)+note('부표 한 구간의 최대 유량은 분당 120개입니다. 빈 가지에 남는 화물을 먼저 보냅니다.')+act(go('적용 후 보기',157),btn('다음 설비',124,'alt'))))
page(132,'갈대만 수문 개방',()=>play()+shade+board('chart','새 항구로 출발','Z1 완료',hero('anchor','갈대만으로 가는 길이 열렸어요.','흰부두 자동 공장은 계속 가동됩니다.')+bar('소금층 제거','1,200 / 1,200',100)+bar('소금벽돌 납품','60 / 60장',100)+rail(['anchor','흰부두','첫 수로'],['wave','갈대만','해초와 섬유'],['unit-loom','다음 납품','천 150장'])+act(go('갈대만 입항',133),btn('항구 해도',140,'alt'))))
chapter('일곱 본항')
function boat(x,y){return at(x,y,'<div class="boat"></div>')}
function portField(i){
 const p=ports[i],x=[366,501,425,491,545,440,417][i]
 return sceneSea()+town()+prop('unit-'+p[9],x,370,118,177)+prop('unit-'+p[10],918,570,112,168)+prop('unit-'+p[11],200,630,105,158)+
 (i===5?boat(325,688)+boat(716,439):i===6?boat(588,447)+prop('post-lamp',804,352,52,65):prop('buoy',544,448,57)+prop('buoy',972,452,57))+
 actor(1,620,585)+prop('post-box',294,622,54,63)+tagAt(x,152,p[7])+tagAt(920,602,p[8])
}
ports.forEach(([t,condition,goods,goal,amount,cells,d],i)=>page(133+i,'본항 · '+t,()=>portField(i)+hudTop('혼자 하기','18,750','14 / 55',t)+side('anchor',t,'Z'+(i+2),line('지역 자원',goods)+line('환경',condition)+note(d)+bar('필수층 제거','0 / '+cells+'칸',0)+bar(goal+' 납품','0 / '+amount,0)+(i===6?line('우편선','0 / 1척'):'')+act(go(i===6?'최종 운항 보기':'다음 항구 보기',i===6?141:134+i))+act(btn('해도',140,'alt','Tab'),btn(i===0?'설비 도감':'도감',i===0?122:147,'alt')),'low')+foot(['WASD','이동'],['F','채집'],['B','건설'],['Q','공장'],['Tab','해도'])))


chapter('우편 항로')
function chart(broken=false){
 const xy=[[90,208],[227,106],[440,95],[657,167],[875,97],[842,332],[573,307],[309,345]]
 let parts=xy.map(([x,y],i)=>{
  const [a,b]=xy[(i+1)%8]
  return `<path d="M${x} ${y}L${a} ${b}" stroke="${i===5&&broken?'#ff785a':'#ffdc76'}" stroke-width="6" stroke-dasharray="11 9" fill="none"/>`
 }).join('')
 return `<div class="seaChart"><svg viewBox="0 0 1000 430">${parts}</svg>`+xy.map(([x,y],i)=>`<button class="islandPin" style="left:${x/10}%;top:${y/4.3}%" data-go="${i===0?86:132+i}">${pic(['house-red','unit-dry','unit-mine','unit-store','unit-lab','unit-wheel','unit-dock','post-lamp'][i],65,70)}<span>${i+1}　${i?ports[i-1][0]:'흰부두'}</span></button>`).join('')+(broken?tagAt(701,291,'×  미도착'):'')+'</div>'
}
page(140,'여덟 항구 해도',()=>play()+shade+board('chart','본항 해도','8 / 8 개방',chart()+note('항구를 선택하면 복구 목표를 볼 수 있습니다. 마지막 운항은 흰부두에서 편지바다를 돌아 다시 흰부두로 이어집니다.')+act(go('출항 조건 확인',141),btn('제약 계약',148,'alt')),'wide'))
page(141,'마지막 출항 준비',()=>portField(6)+shade+board('post-mail','마지막 우편선','출항 가능',hero('post-mail','수로 기사에게 보내는 편지','흰부두에서 맡긴 편지를 다시 그곳으로 돌려보냅니다.')+bar('본항 필수 구역','281,000 / 281,000칸',100)+line('공공 납품','8 / 8 완료')+line('I6 출항허가','연구 완료')+line('편지바다','수문핵 2,400개 · 우편선 1척')+act(go('운항 시험',142),btn('해도로',140,'alt'))))
page(142,'미도착 구간 확인',()=>portField(6)+shade+board('blocked','우편선 순환 시험','7 / 8 도착',chart(true)+note('<b class="red">온천섬 → 진주협</b>　북쪽 선착장이 가득 찼습니다. 남쪽 왕복선으로 화물을 나누세요.')+act(go('노선을 나누고 한 구간 재시험',143),btn('진주협 보기',138,'alt')),'wide','warn'))
page(143,'마지막 편지 도착',()=>portField(6)+shade+board('post-stamp','여덟 항구가 이어졌어요','8 / 8 도착',hero('post-mail','여울에게 보낸 첫 편지','마지막 우편선이 흰부두에 도착했습니다.')+bar('순환 운항','8 / 8',100)+note('업적　한 바퀴　·　별도 저장에서 재항해를 시작할 수 있습니다.')+act(go('흰부두로 돌아가기',144))))
page(144,'엔딩 · 우리가 파낸 길',()=>play()+box('','night')+boat(695,453)+prop('post-lamp',302,420,62,78)+prop('post-gull',862,317,71,61)+banner('여덟 항구의 첫 정기선　·　흰부두','post-mail')+box('<h2>여울에게</h2><p>기억나니? 처음 갈퀴로 그었던 짧은 선 말이야. 오늘 그 길로 여덟 항구의 편지가 다 왔어. 마지막 한 통은 네 몫이야.　　― 모래</p>'+act(go('계속 건설하기',86),btn('재항해',145,'alt'),btn('업적 보기',147,'alt')),'panel story'))
page(145,'재항해 · 새 슬롯',()=>modal('chart','두 번째 항해','기존 군도 보존',pair(box(hero('house-red','01　흰부두','8개 항구 · 기존 저장 유지')+line('남기는 것','유산 · 도감 · 키 설정')+line('설계도','선택한 도면만')),box(hero('flag','02　새 군도','새 슬롯 · 돈과 설비 초기화')+line('계약 12건 · 제약 1종','+7 항해인')+line('지역과 기술','처음부터')))+note('새로운 제약을 고르세요. 완주 보상은 한 번만 받습니다.')+act(btn('엇갈린 조류',149,'alt'),go('전력 200 kW',149),btn('부표 절반',149,'alt')),'wide'))
const legacies=[
 ['coin','전수',5,'초기 자금 +100원',1],
 ['box','유품',4,'초기 적재량 +3칸',2],
 ['chart','전승',4,'보존 설계도 +1장',2],
 ['buoy','측량',5,'시작 부표 +2개',2]
]
let legacy=0
page(146,'항해 유산',()=>modal('post-stamp','항해 유산','보유 7 항해인',legacies.map(([icon,name,max,detail,cost],i)=>row(icon,name+'　0 / '+max,detail,cost+' 항해인','legacy'+i,i===legacy)).join('')+act(go(legacies[legacy][1]+' 구입',159),btn('업적 보기',147,'alt'))))
page(147,'업적과 도감',()=>modal('post-stamp','수로 기사의 기록','업적 5 / 7',
 pair(box(hero('post-stamp','도감','여덟 항구의 기록')+line('본항','8 / 8')+line('봉인 편지','6 / 8')+line('선택 계약','12 / 24')+line('희귀 유물','기록 보기')),box(['첫 물소리','혼자 도는 부두','역류 설계사','작은 공장','무정전','답장 수집가','한 바퀴'].map((s,i)=>line(s,i===4?'정수기 74 / 100':i===5?'편지 6 / 8':'✓ 달성')).join('')))+act(go('계약 보기',148),btn('재항해',145,'alt')),'wide'))
page(148,'선택 계약 · 사본',()=>modal('flag','제약 계약','공장 사본',hero('unit-press','작은 공장','한 지역의 64칸 안에서 펌프 20개를 만드세요.')+bar('공간 사용','54 / 64칸',84)+bar('펌프 생산','16 / 20개',80)+note('계약 시험은 공장 사본에서 진행합니다. 기존 설비와 원본 저장은 변경되지 않습니다.')+act(go('설계도 보기',151),btn('도감으로',147,'alt'))))
page(149,'재항해 시작 확인',()=>modal('post-mail','새 군도로 출발','슬롯 02',line('선택한 제약','<span id="challenge">'+challenge+'</span>')+line('원래 군도','슬롯 01에 보존')+line('항해인','7 보유')+note('이번 항해의 돈과 건물, 지역, 기술은 초기화됩니다. 이전 군도로 언제든 돌아갈 수 있습니다.')+act(go('새 군도 · 유산 선택',146),btn('취소',145,'alt')),'compact'))
chapter('작업 결과')
page(150,'철거 완료',()=>field(false)+hudTop('혼자 하기','2,520')+actor(1,509,630)+banner('창고 철거 완료　·　+900원','coin')+side('box','반환 내역','처리 완료',line('회수함','소금 48개 · 벽돌 6장')+line('출발지 복귀','소금 2개')+act(go('건설 도구',119)),'low'))
page(151,'설계도 보관함',()=>modal('chart','설계도 보관함','저장 완료',rail(['unit-dock','선적대','1대'],['buoy','부표','2개'],['unit-press','압축기','1대'],['unit-wheel','물레','1대'])+line('도면 이름','흰부두 · 첫 가공선')+line('크기','18 × 5칸')+note('도면은 배치만 기억합니다. 재고와 운송 중인 화물은 복사하지 않습니다.')+act(go('범위 붙여넣기',152),btn('닫기',119,'alt'))))
page(152,'범위 붙여넣기',()=>field()+box('','gridmap')+hudTop('혼자 하기','6,000')+aim(192,288,864,240,'ok')+box(prop('unit-dock',310,435,91,136)+prop('unit-press',530,435,91,136)+prop('unit-wheel',960,435,91,136)+prop('buoy',426,480,55)+prop('buoy',783,480,55),'ghost')+side('chart','첫 가공선','복사',line('기본 건설비','4,000원')+line('예상 잔액','2,000원')+note('같은 설비를 보유하지 않은 지역의 예시입니다. 기존 화물은 그대로 남습니다.')+act(go('배치 확인',119),btn('취소',151,'alt'))))
page(153,'직전 작업 취소',()=>modal('hammer','부표 배치 취소','내 작업 8 / 20',hero('buoy','여울 · 서쪽 방향 부표','운송 중인 소금은 출발지로 돌려보냅니다.')+line('반환 금액','100원')+note('보리가 방금 설치한 물레는 유지됩니다.')+act(go('내 작업 취소',119),btn('유지',151,'alt')),'compact'))
page(154,'정상본 복구 완료',()=>modal('house-red','정상본 복구 완료','12:30:00',stats(['내 짐','7 / 40'],['소금층','840칸'],['납품','32장'])+note('저장된 시각의 보유량과 수로를 불러왔습니다. 이미 받은 보상은 다시 지급하지 않습니다.')+act(go('흰부두로',86)),'compact'))
page(155,'기술 계열과 잠금',()=>coastal()+shade+board('chart','연구 9계열','54개 기술',
 box(branches.map((s,i)=>`<button class="branch ${i===4?'chosen':''}" data-go="${i===4?129:i===8?158:'branch'+i}"><b>${s[0]}</b> ${s[1]}<small>${s[2]} → ${s[3]}</small><span class="dots">${'◆'.repeat(i===0?1:0)}${'◇'.repeat(i===0?5:6)}</span></button>`).join(''),'branches')+note('<span id="branchInfo">I6 출항허가　·　I5, E4, F4 완료 필요　 /　 관측지 240장 · 300초</span>')+act(go('E 물류 연구',129),btn('선행 조건',158,'alt')),'wide'))
page(156,'연구 진행',()=>modal('unit-lab','비율판 연구 중','관측지 6장',bar('E1 비율판','7 / 10초',70)+note('다른 조사실은 관측지를 계속 만듭니다. 연구가 끝나면 분배기에서 비율을 정할 수 있습니다.')+act(go('연구 완료 후 설정',131)),'compact'))
page(157,'천 생산 경로',()=>coastal()+shade+board('flow','갈대만 직조 라인','정상 가동',rail(['unit-dry','건조장 × 2','섬유 20개 / 분'],['unit-loom','직조기 × 1','천 10장 / 분'],['unit-dock','공공 납품','갈대만'])+bar('천 납품','60 / 150장',40)+line('가동 전력 · 선적대 포함','6 kW')+note('지금 속도를 유지하면 9분 뒤에 납품이 끝납니다.')+act(go('갈대만으로',133),btn('제조법 변경',130,'alt'))))
page(158,'연구 선행 조건',()=>modal('chart','최종 연구 경로','잠김',line('I5 동기화','미완료')+line('E4 · 물류','미완료')+line('F4 · 자동화','미완료')+note('세 연구를 마치고 여덟 번째 항구를 열면 I6 출항허가를 시작할 수 있습니다.')+act(go('계열 보기',155)),'compact'))
page(159,'유산 구입 결과',()=>modal('post-stamp','항해 유산 적용','새 군도',hero(legacies[legacy][0],legacies[legacy][1]+' 1단계',legacies[legacy][3])+line('항해인','7 → '+(7-legacies[legacy][4]))+line('기존 저장','변경 없음')+act(go('새 흰부두 보기',160)),'compact'))
page(160,'두 번째 항해',()=>field(false)+hudTop('혼자 하기',legacy===0?'100':'0',legacy===1?'0 / 43':'0 / 40')+actor(1,716,567,'여울')+banner('두 번째 항해　·　'+challenge,'post-stamp')+side('rake','첫 강화','새 군도',bar('소금 모으기','0 / 10',0)+note('부두의 판매 구역에 들어가면 자동으로 정산합니다.')+act(go('군도 선택',63)),'low')+trail())
