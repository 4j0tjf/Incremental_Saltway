const $ = id => document.getElementById(id);
const pic = (key,w,h=w) => `<img src="art/${key}.svg" width="${w}" height="${h}" alt="">`;
const prop = (key,x,y,w,h) => `<div class="obj" style="left:${x}px;top:${y}px">${pic(key,w,h)}</div>`;
$('scene').innerHTML = pic('channel-port',1536,864)
  + prop('unit-press',574,435,82,123) + prop('unit-wheel',1050,435,82,123)
  + prop('unit-pump',1230,435,82,123) + prop('unit-dock',296,435,82,123)
  + prop('player-1',642,628,58,87)
  + `<div class="frame row" style="left:20px;top:18px">${pic('anchor',30)}<b>흰부두</b><small>혼자 하기</small></div>
    <div class="frame status" style="left:20px;top:80px">■　납품 우선</div>
    <div class="frame shop" style="left:20px;top:130px">상점 열기</div>
    <div id="resources" class="frame">
      <div class="row">${pic('coin',28)} 보유 자금 <b>1,620원</b><em></em>${pic('box',28)} 내 짐 <b>7 / 40</b></div>
      <div class="row sub">분당 소금층 18칸 · 분당 +72원 <span>소금 7 · 벽돌 0</span></div>
    </div>
    <div class="sale">다음 판매 12초 · 예상 +14원</div>
    <div class="frame row" style="right:20px;top:144px">${pic('post-stamp',29)} 소인 <b>1 / 36</b></div>`;
const keys = [['WASD','이동'],['F','긁기','rake'],['V','한 칸'],['E','상호작용'],['J','수첩'],['U','현장 상점','coin'],['B','건설','hammer'],['Q','공장','factory'],['Tab','해도','chart'],['C','원정대'],['Space','정지']];
$('strip').innerHTML = keys.map(([k,t,ic]) => `<span><kbd>${k}</kbd>${ic ? pic(ic,21) : ''}${t}</span>`).join('');

const still = new URLSearchParams(location.search).has('still');
document.body.classList.toggle('still',still);
function fit(){
  const ratio = still ? 1 : Math.min(1,innerWidth*.98/1536,Math.max(340,innerHeight-136)/864);
  $('game').style.transform = 'scale('+ratio+')';
  $('game').style.setProperty('--pad',-Math.max(0,Math.ceil((44/ratio-46)/2))+'px');
  const main = document.querySelector('main');
  main.style.width = 1536*ratio+'px';
  main.style.height = 864*ratio+'px';
}
addEventListener('resize',fit);
fit();
const storeKey = 'saltway.prototype.hud.v1';
const defaults = {quest:true,guide:true,enabled:true};
let state = {...defaults};
let advanced = false, unread = false;
function preset(id){
  state = {quest:[208,210].includes(id), guide:[208,209].includes(id), enabled:id!==213};
  advanced = unread = id===212;
  draw();
}
function draw(){
  const {quest,guide,enabled} = state;
  if(quest) unread=false;
  $('cards').hidden = !quest;
  $('strip').hidden = !guide;
  $('bottom').hidden = !enabled;
  $('hint').textContent = advanced ? '웅덩이에서 E로 종이배를 띄우세요.' : '해안길 옆 웅덩이 사이, 표시된 소금 4칸을 F로 긁어 물길을 이으세요.';
  $('progress').innerHTML = advanced ? '종이배 띄우기 <b>0 / 1</b>' : '표시된 소금 긁기 <b>3 / 4</b>';
  $('meter').style.width = advanced ? '0%' : '75%';
  const arrow = '<i class="arrow" aria-hidden="true"></i>';
  for(const [id,title,key,icon] of [['quest','퀘스트','[','flag'],['guide','키 안내',']','keyboard']]){
    const open = state[id];
    const b=$(id);
    const label = title+(open?' 접기':' 펼치기')+'　'+key;
    b.setAttribute('aria-expanded',String(open));
    b.setAttribute('aria-label',label+(id==='quest' && unread?'　의뢰 갱신':''));
    b.title=label;
    b.innerHTML = arrow+(open?'':(icon==='keyboard'?'<i class="keyboard" aria-hidden="true"></i>':pic(icon,25))+title+(id==='quest' && unread?'<span class="update">갱신</span>':''));
  }
  $('advance').textContent = advanced ? '이전 의뢰 단계' : '의뢰 한 단계 진행';
  $('enable').textContent = '하단 조작 안내　'+(enabled?'켜짐':'꺼짐');
  $('enable').setAttribute('aria-pressed',String(enabled));
  $('report').textContent = (quest?'퀘스트 펼침':unread?'퀘스트 접힘 · 의뢰 갱신':'퀘스트 접힘')+'　/　'+(!enabled?'안내 꺼짐':guide?'안내 펼침':'안내 접힘');
  const current = !enabled?213:unread?212:208+Number(!quest)+2*Number(!guide);
  document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.id===current)));
}
function save(){
  draw();
  if(still) return;
  try{localStorage.setItem(storeKey,JSON.stringify(state))}catch{}
  if(location.hash) history.replaceState(null,'',location.href.split('#')[0]);
}
function toggle(id){
  if(id==='guide' && !state.enabled) return;
  state[id]=!state[id];
  save();
}
for(const id of ['quest','guide']) $(id).onclick=()=>toggle(id);
$('enable').onclick=()=>{state.enabled=!state.enabled;save()};
$('advance').onclick=()=>{advanced=!advanced;unread=advanced&&!state.quest;draw()};
$('reset').onclick=()=>{preset(208);save()};
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{preset(+b.dataset.id);save()});
addEventListener('keydown',e=>{
  if(e.repeat||e.isComposing||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.target.matches('input,textarea,select,[contenteditable]')) return;
  if(e.code==='BracketLeft') toggle('quest');
  if(e.code==='BracketRight') toggle('guide');
});
function start(){
  const n=Number(location.hash.slice(1));
  if(Number.isInteger(n)&&n>=208&&n<=213) return preset(n);
  try{
    const saved=JSON.parse(localStorage.getItem(storeKey));
    if(saved && Object.keys(defaults).every(k=>typeof saved[k]==='boolean')) state=saved;
  }catch{}
  draw();
}
addEventListener('hashchange',start);
start();
