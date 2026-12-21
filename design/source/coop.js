// Presentation-only states for GDD 9, 25, 26 and 29. No network or storage.
chapter('두 명의 첫 거래')

const two = {
  focus: 0, offset: [0, 0], step: 0, vertical: [0,0],
  reset() { this.focus = this.step = 0; this.offset = [0, 0]; this.vertical = [0,0] }
}

page(194, '군도 전환 전 저장 실패', () => modal('box','개인 군도를 저장하지 못했어요','이동 보류',
  hero('house-red','보리의 흰부두','내 짐 7 / 40　·　보유 자금 320원')+
  note('협동방에 아직 참가하지 않았습니다. 이 기기의 저장 공간을 확인한 뒤 다시 시도하세요. 지금 하던 작업은 그대로 남아 있어요.')+
  act(go('저장 다시 시도',63),btn('개인 군도 계속하기',205,'alt')),'compact','warn'))

page(195, '방장에게 지도 받기', () => modal('chart','여울의 군도에 참가하는 중','보리 · 참가자',
  pair(box(hero('player-1','여울','방장 · 흰부두')),box(hero('player-2','보리','개인 군도 저장 완료')))+
  box(line('초대 코드 확인','✓ 완료')+line('지도와 채집 기록','✓ 완료')+line('공장 · 공동 자금 · 내 짐','불러오는 중'),'paper space')+
  note('한 시점의 기록을 모두 받으면 이동할 수 있습니다. 기다리는 동안 누른 키는 적용되지 않아요.')+
  act(go('연결 완료 보기',68),btn('지연 예시',196,'alt'),btn('참가 취소',205,'alt'))))

page(196, '참가 지연과 다시 받기', () => modal('clock','지도를 끝까지 받지 못했어요','아직 참가 전',
  hero('flag','여울의 군도','방장은 계속 작업하고 있습니다.')+
  note('다시 시도하면 최신 위치와 소지품을 한 번에 불러옵니다. 돌아가기를 눌러도 보리의 개인 진행은 유지됩니다.')+
  act(go('다시 받기',195),btn('개인 군도로',205,'alt')),'compact','warn'))

// Left and right share scene state. Each HUD is local to its own player.
function viewport(who, n) {
  const fieldTest = n === 197, home = n < 200
  const cash = [0,0,20,20,10,0][n-197]
  const load = fieldTest ? (two.step === 2 && who === 1 ? 1 : 0) : n===198 ? 5 : 0
  const name = nameList[who], owned = who ? n===202 : n>=201
  const sprites = [0,1].map(i=>{
    const x=fieldTest?265+i*181+two.offset[i]:n===198?340+i*153:142+i*85
    const y=fieldTest?249+two.vertical[i]:n===198?242:231
    return `<div class="sprite ${who===i?'local':''}" style="left:${x}px;top:${y}px">${pill((i+1)+' '+nameList[i]+(i===who?' · 나':''),i?'':'gold')}${pic('player-'+(i+1),62,93)}</div>`
  }).join('')
  let area
  if(fieldTest)area=`<div class="dig">${two.step===2?pic('wave',56):pic('crystals',58)}</div><div class="shared">${bar('경도 1',two.step*50+'%',two.step*50)}</div>`
  else area=`<div class="pier">판매 구역</div><div class="sign">${n===198?'← 입장 시 +10원':'✓ 소금 5개　+10원'}</div>`
  const heading=hero(who?'clock':'up-speed',who?'정기 판매 1단계':'채집 속도 1단계',who?'5초마다 내 짐만 정산':'타격 간격 0.60초 → 0.50초')
  const panel=home?`<div class="coast ${fieldTest?'':'west'}">${area+sprites}</div>`:
    `<div class="coast shop">${heading+line('구매 요청자',name)+line('금액','10원')+line('처리 상태',owned?'✓ 구매 확정':'확인 중 · 중복 입력 잠금')}</div>`
  const status=[two.step===0?'기본 갈퀴로 한 칸을 같이 긁으세요.':two.step===1?'여울이 멈춘 자리에서 보리가 이어 긁습니다.':'한 칸 완파　·　보리의 짐에 소금 1개',
    '각자 5개씩 모았습니다. 왼쪽 부두로 들어갑니다.',
    '판매 구역에 머물러도 다시 정산되지 않습니다.',
    '확정 전에는 두 사람 모두 잔액 20원이 보입니다.',
    '채집 속도가 두 사람에게 한 번씩 적용됩니다.',
    who?'정기 판매 켜짐　·　개인 비축 5개':'정기 판매 켜짐　·　개인 비축 0개'][n-197]
  return `<div class="coopview panel"><div class="identity">${pic('player-'+(who+1),32,48)}<b>${name}의 화면</b>${pill(who?'참가자':'방장',who?'':'gold')}<span>흰부두　2 / 4</span></div>
  <div class="money">${pic('coin',29)} 공동 자금 <b>${cash}원</b><i></i>${pic('box',28)} 내 짐 <b>${load} / 40</b></div>
  ${panel}<div class="check">${status}</div></div>`
}

function both(n) {
  const titles=['한 칸을 나눠 긁기','부두 진입 직전','동시 판매 완료','두 건의 구매 요청','첫 번째 구매 확정','정산 완료']
  const marks=['협동 채집','소금 10개','공동 자금 +20원','20원 유지','20 → 10원','10 → 0원']
  const proceed=[
    two.step===0?btn('여울 0.3초','stroke','','F'):two.step===1?btn('보리 0.3초','stroke','','F'):go('각자 5개 모은 뒤',198),
    go('진입 결과 보기',199),btn('현장 상점 열기',200,'','U'),go('첫 확정 보기',201),go('두 번째 확정 보기',202),go('원정대 나가기',203)
  ][n-197]
  const buttons=[
    btn('움직일 사람 · '+nameList[two.focus],'swap','alt','X')+btn('다시 긁기','again','alt'),
    btn('공동 채집으로',197,'alt'),btn('입장 전 보기',198,'alt'),btn('마지막 한도 경합',76,'alt'),
    btn('대기 상태로',200,'alt'),btn('방장 종료',204,'alt')+btn('중복 결제 시험',76,'alt')
  ][n-197]
  const desc=[
    'WASD로 이동합니다. F를 누를 때마다 같은 칸을 0.3초씩 긁는 예시입니다.',
    '실제 게임에서는 걸어서 진입하면 자동 판매됩니다.',
    '여울 10원 + 보리 10원　·　E는 부두 상점만 엽니다.',
    '여울과 보리가 각각 다른 강화를 한 번씩 요청했습니다.',
    '여울의 요청이 먼저 처리된 예입니다. 두 사람의 잔액은 같습니다.',
    '구매 기록 2건　·　기본 강화와 정기 판매 단계는 함께 쓰고 비축량은 각자 정합니다.'
  ][n-197]
  return field(false)+shade+`<div class="duo">
    <div class="twotitle">${pic('flag',46)}<b>${titles[n-197]}</b>${pill(marks[n-197],'gold')}<span>두 화면 비교　/　시안용 조작</span></div>
    <div class="twoview">${viewport(0,n)}${viewport(1,n)}</div>
    <div class="twobottom"><p>${desc}</p><div>${buttons+proceed}</div></div>
  </div>`
}
;['두 시점 · 이동과 채집','두 시점 · 부두 진입 전','두 시점 · 자동 정산','두 시점 · 결제 대기','두 시점 · 속도 구매','두 시점 · 정기 판매 구매'].forEach((t,i)=>page(197+i,t,()=>both(197+i)))

function pairAction(action){
  if(active!==197)return false
  if(action==='stroke'){
    two.step=Math.min(2,two.step+1)
    two.offset=[0,0];two.vertical=[0,0]
    two.focus=1
  }else if(action==='again')two.reset()
  else if(action==='swap')two.focus=1-two.focus
  else return false
  draw(197)
  return true
}
document.addEventListener('keydown',e=>{
  if(active!==197||e.altKey||e.metaKey||e.ctrlKey||e.target.tagName==='SELECT')return
  const k=e.key.toLowerCase()
  if(!['a','d','w','s'].includes(k))return
  const i=two.focus
  const clamp=(v,max)=>Math.min(max,Math.max(-max,v))
  if(k==='a'||k==='d')two.offset[i]=clamp(two.offset[i]+(k==='a'?-20:20),40)
  else two.vertical[i]=clamp(two.vertical[i]+(k==='w'?-16:16),48)
  draw(197)
})

page(203,'참가자가 직접 나가기',()=>modal('box','원정대에서 나갈까요?','보리 · 참가자',
  hero('player-2','내 짐　소금 7개','이후 채집을 마친 예시입니다.')+
  line('공용 창고에 빈칸 4개','소금 4개 이동')+line('공용 회수함','나머지 3개 이동')+
  note('나가면 내 자리는 바로 비워집니다. 개인 군도로 소금이나 공동 자금을 가져갈 수 없습니다.')+
  act(go('짐을 맡기고 나가기',205),btn('계속 함께하기',68,'alt')),'compact'))
page(204,'방장이 직접 종료',()=>modal('flag','저장하고 방을 닫을까요?','여울 · 방장',
  party(2)+note('두 사람에게 종료를 알리고 이 기기에 협동 군도를 저장합니다. 다음에는 저장한 군도를 선택해 다시 열 수 있어요.')+
  act(go('저장 후 종료',207),btn('저장 오류 예시',206,'alt'),btn('취소',68,'alt'))))
page(205,'개인 군도 복귀 확인',()=>field(false)+hudTop('혼자 하기','320','7 / 40')+actor(2,548,591,'보리')+
  banner('개인 군도로 돌아왔어요.','house-red')+side('box','내 흰부두','개인 저장',
  line('전환 전 자금','320원')+line('내 짐','7 / 40')+
  note('전환 전의 개인 지도와 장비를 불러왔습니다. 원정대의 구매 기록은 협동 군도에 남아요.')+
  act(btn('원정대 열기',63,'','C')),'low')+foot(['WASD','이동'],['F','채집'],['C','원정대']))
page(206,'방장 저장 실패와 복구',()=>modal('blocked','협동 군도를 저장할 수 없어요','종료 보류',
  hero('box','직전 정상본을 보존했습니다.','여울의 군도　·　마지막 저장 14시 32분')+
  note('브라우저의 저장 공간을 확인한 뒤 다시 시도하세요. 창을 닫으면 마지막 저장 이후의 작업이 사라질 수 있습니다.')+
  act(go('다시 저장',207),btn('종료 취소',68,'alt')),'compact','warn'))
page(207,'방장 저장본 다시 열기',()=>modal('house-red','여울의 협동 군도','저장 완료',
  hero('flag','흰부두　·　마지막 저장 14시 34분','방을 닫고 초대 코드를 만료했습니다.')+
  line('협동 기록','채집 속도 1 · 정기 판매 1')+line('공동 자금','0원')+
  note('이 군도를 혼자서 이어도 원래 개인 군도는 유지됩니다. 친구와 다시 시작할 때는 새 초대 코드를 보내세요.')+
  act(go('방 만들기로',63),btn('첫 접속 복습',195,'alt'))))
