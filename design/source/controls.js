// Local artboard navigation. History supports returning from decision branches.
const $=k=>document.getElementById(k)
const ordered=[...pages.keys()].sort((a,b)=>a-b)
window.indexData=ordered.map(i=>[String(i),pages.get(i).title,pages.get(i).category])
const params=new URLSearchParams(location.search)
const still=params.has('still')
let limit='100원',draft=limit
function limitText(){
 return draft==='해제'?'모든 대원이 확인 없이 구매합니다.':draft==='항상'?'구매할 때마다 방장에게 요청합니다.':draft+' 이상이면 방장에게 요청합니다.'
}
function draw(id,remember=false){
 const n=Number(id)
 if(!pages.has(n))return
 if(remember&&active!==n)stack.push(active)
 if(n===74)draft=limit
 if(n===197&&active!==197)two.reset()
 active=n
 const scene=pages.get(n)
 sceneRoot.innerHTML=scene.render()
 if(sceneRoot.querySelector('canvas'))paintPort(sceneRoot.querySelector('canvas'),n)
 $('cur').textContent=n+'　'+scene.title
 $('pick').value=n
 document.querySelectorAll('#sections button').forEach(b=>b.classList.toggle('on',b.textContent===scene.category))
 if(!still){history.replaceState(null,'','#'+n);sceneRoot.focus({preventScroll:true})}
}
window.draw=draw
function jump(to){
 if(pairAction(to))return
 if(to==='join'){
  const code=$('code').value.trim().toUpperCase()
  to=code==='TIDE24'?195:code==='FULL04'?67:66
 }
 if(String(to).startsWith('legacy')){
  legacy=+to.slice(6)
  draw(146)
  return
 }
 if(String(to).startsWith('branch')){
  const branch=branches[+to.slice(6)]
  sceneRoot.querySelectorAll('.branch').forEach(b=>b.classList.toggle('chosen',b.dataset.go===to))
  $('branchInfo').textContent=branch[0]+'　'+branch[1]+'　·　첫 기술 '+branch[2]+'　 /　마지막 기술 '+branch[3]+'　·　총 6단계'
  return
 }
 if(String(to).startsWith('limit')){
  draft=['항상','100원','500원','해제'][+to.slice(5)]
  $('limit').textContent=limitText()
  sceneRoot.querySelectorAll('[data-go^=limit]').forEach(b=>{b.classList.toggle('gold',b.dataset.go===to);b.classList.toggle('alt',b.dataset.go!==to)})
  return
 }
 draw(+to,true)
}
const cycle=d=>draw(ordered[(ordered.indexOf(active)+d+ordered.length)%ordered.length],true)
$('prev').onclick=()=>cycle(-1)
$('next').onclick=()=>cycle(1)
$('pick').innerHTML=groups.map((label)=>'<optgroup label="'+label+'">'+ordered.filter(k=>pages.get(k).category===label).map(k=>'<option value="'+k+'">'+k+'　'+pages.get(k).title+'</option>').join('')+'</optgroup>').join('')
$('pick').onchange=e=>draw(+e.target.value,true)
for(const label of groups){
 const start=ordered.find(k=>pages.get(k).category===label)
 const b=document.createElement('button');b.textContent=label;b.onclick=()=>draw(start,true);$('sections').append(b)
}
$('expand').onclick=()=>document.fullscreenElement?document.exitFullscreen():$('view').requestFullscreen()
sceneRoot.onclick=e=>{let b=e.target.closest('[data-go]');if(b){if(active===74&&b.dataset.key==='E')limit=draft;if(b.dataset.go==='149')challenge=b.textContent.replace(/^E/,'');jump(b.dataset.go)}}
function fit(){
 const full=!!document.fullscreenElement
 const ratio=still?1:Math.min($('view').clientWidth/1536,full?innerHeight/864:1)
 $('view').style.height=(full?innerHeight:864*ratio)+'px'
 sceneRoot.style.transform='scale('+ratio+')'
 if(full){sceneRoot.style.position='absolute';sceneRoot.style.left=(innerWidth-1536)/2+'px';sceneRoot.style.top=(innerHeight-864)/2+'px'}
 else{sceneRoot.style.position='relative';sceneRoot.style.left='';sceneRoot.style.top=''}
}
document.addEventListener('keydown',e=>{
 if(e.target.tagName==='SELECT'||e.altKey||e.ctrlKey||e.metaKey||e.repeat)return
 if(e.target.tagName==='INPUT'&&!['Enter','Escape'].includes(e.key))return
 if(e.key==='Escape'){if(!document.fullscreenElement)draw(stack.pop()||63);return}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft'){cycle(e.key==='ArrowRight'?1:-1);return}
 if(e.key==='Enter'&&e.target.tagName==='BUTTON')return
 const k=e.key.length===1?e.key.toUpperCase():e.key
 const b=[...sceneRoot.querySelectorAll('[data-key]')].find(b=>b.dataset.key===k)
 if(b){e.preventDefault();b.click()}
 else if(k==='Enter'||k==='E'){
  const primary=sceneRoot.querySelector('.twobottom button:last-child,.act button')
  primary?.click()
 }
 else if(k==='C')draw(63,true)
 else if(k==='Q')draw(102,true)
})
if(still){document.body.className='still';$('view').style.width='1536px'}
addEventListener('resize',fit);document.addEventListener('fullscreenchange',fit)
fit()
Promise.all([document.fonts.ready,...['white-wharf.png','channel-port.svg'].map(n=>{let im=new Image();im.src='art/'+n;return im.decode()})]).then(()=>{
 const n=+(location.hash.slice(1)||params.get('board'))
 draw(pages.has(n)?n:63)
 window.ready=true
})
