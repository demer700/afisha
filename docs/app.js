import {$,esc,icon,img,day,when,cat,api,read,save,dialog} from './common.js'
import {detail,mine} from './booking.js'
import {events as example} from './program.js'

document.querySelectorAll('[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon))
const grid=$('#grid'),hero=$('#hero'),query=$('#query'),dateButton=$('#dateButton'),dates=$('#dates')
const favs=new Set(read('favorites'))
let all=[],results=[],slides=[],slide=0,liked=false,date='',timer,version=0
const filters={kind:'Категория',genre:'Жанр',age:'Возраст'}
const dateLabel=t=>day(t)+' · '+new Date(t+'Z').toLocaleDateString('ru-RU',{weekday:'short',timeZone:'UTC'})
const option=(v,s)=>`<option value="${esc(v)}">${esc(s)}</option>`
function choices(){
  for(const id of ['age','genre']){
    const node=$('#'+id),prev=node.value
    const values=[...new Set(all.map(e=>e[id]))].sort((a,b)=>id==='age'?a-b:a.localeCompare(b,'ru'))
    node.length=1
    node.insertAdjacentHTML('beforeend',values.map(v=>option(v,v+(id==='age'?'+':''))).join(''))
    node.value=values.map(String).includes(prev)?prev:''
  }
  const times=[...new Set(all.flatMap(e=>e.sessions.map(s=>s.starts.slice(0,10))))].sort()
  dates.innerHTML='<button data-date="">Все даты</button>'+times.map(t=>`<button data-date="${t}">${dateLabel(t+'T12:00')}</button>`).join('')
}
function renderHero(){
  const event=slides[slide]
  if(!event){hero.hidden=true;return}
  $('#feature').innerHTML=`<img class="hero-img cover-${esc(event.image)}" src="${img(event.image)}" alt="" fetchpriority="high">
    <div class="hero-info">
      <div class="badges"><span>${cat(event)}</span><span>${event.age}+</span></div>
      <h2 class="${event.title.length>15?'long':''}">${esc(event.title)}</h2>
      <div class="info"><span>${icon('calendar')}${when(event.sessions[0].starts)}</span><span>${icon('pin')}${esc(event.venue)}</span></div>
      <button class="primary" id="pick">${icon('ticket')}Выбрать места</button>
    </div>`
  $('#pick').onclick=()=>detail(event)
  $('.controls').hidden=slides.length<2
  $('#dots').innerHTML=slides.map((e,i)=>`<button data-to="${i}" aria-label="${esc(e.title)}" aria-pressed="${i===slide}"></button>`).join('')
}
$('.controls').onclick=ev=>{
  const btn=ev.target.closest('button')
  if(!btn)return
  slide=btn.dataset.to!==undefined?Number(btn.dataset.to):(slide+Number(btn.dataset.step)+slides.length)%slides.length
  renderHero()
}
function renderGrid(){
  const list=results.filter(e=>!liked||favs.has(e.id))
  grid.innerHTML=list.map((e,i)=>{
    const session=e.sessions[0],added=favs.has(e.id)
    return `<article>
      <button class="card" data-open="${i}">
        <span class="cover"><img class="cover-${esc(e.image)}" src="${img(e.image)}" alt="" loading="${i<4?'eager':'lazy'}"><span class="rating">${e.age}+</span></span>
        <span class="meta">${cat(e)}<b>·</b>${when(session.starts)}</span>
        <strong>${esc(e.title)}</strong><span class="venue">${esc(e.venue)}</span>
      </button>
      <button class="round like" data-like="${i}" aria-label="${added?'Убрать из избранного':'В избранное'} · ${esc(e.title)}" aria-pressed="${added}">${icon('heart')}</button>
    </article>`
  }).join('')||`<div class="empty"><h2>${liked&&!favs.size?'В избранном пока пусто':'Событий не найдено'}</h2>
    <p>${liked&&!favs.size?'Нажмите сердечко на обложке, чтобы сохранить событие.':'Попробуйте изменить запрос или выбрать другую дату.'}</p><button class="secondary" id="clear">Показать все события</button></div>`
  if($('#clear'))$('#clear').onclick=reset
  grid.onclick=ev=>{
    const btn=ev.target.closest('button')
    if(!btn)return
    if(btn.dataset.open!==undefined)detail(list[btn.dataset.open])
    if(btn.dataset.like!==undefined){
      const {id}=list[btn.dataset.like]
      if(favs.has(id))favs.delete(id)
      else favs.add(id)
      save('favorites',[...favs])
      renderGrid()
    }
  }
}
function preview(params){
  const q=(params.get('q')||'').toLowerCase()
  return example.filter(e=>Object.keys(filters).every(k=>!params.has(k)||String(e[k])===params.get(k)))
    .filter(e=>[e.title,e.venue,e.genre,e.description].join(' ').toLowerCase().includes(q))
    .map(e=>({...e,sessions:e.sessions.filter(s=>!date||s.starts.startsWith(date))}))
    .filter(e=>e.sessions.length>0)
}
async function filter(){
  const id=++version,params=new URLSearchParams()
  if(query.value.trim())params.set('q',query.value.trim())
  if(date)params.set('date',date)
  for(const [k,label] of Object.entries(filters)){
    const select=$('#'+k)
    if(select.value)params.set(k,select.value)
    $('#'+k+'-label').textContent=select.value?select.selectedOptions[0].text:label
    select.parentElement.classList.toggle('active',!!select.value)
  }
  $('#dateButton span').textContent=date?day(date):'Все даты'
  dateButton.classList.toggle('active',!!date)
  $('#favorites').setAttribute('aria-pressed',liked)
  $('#heading').textContent=liked?'Избранное':params.has('q')?'Результаты поиска':'Все события'
  $('#reset').hidden=!params.size
  hero.hidden=liked||!!params.size||!slides.length
  try{
    const next=!$('#connection').hidden?preview(params):params.size?await api('events?'+params):all
    if(id!==version)return
    results=next
    renderGrid()
  }catch{if(id===version)catalog(example,false)}
}
function reset(){
  date=query.value=''
  liked=false
  for(const id in filters)$('#'+id).value=''
  filter()
}
function openDates(open){
  dates.hidden=!open
  dateButton.setAttribute('aria-expanded',open)
  if(open)for(const b of dates.children)b.classList.toggle('active',b.dataset.date===date)
}
dateButton.onclick=()=>openDates(dates.hidden)
dates.onclick=ev=>{
  if(!ev.target.matches('button'))return
  date=ev.target.dataset.date
  openDates(false)
  dateButton.focus()
  filter()
}
document.addEventListener('click',ev=>{if(!ev.target.closest('.drop'))openDates(false)})
document.addEventListener('keydown',ev=>{if(ev.key==='Escape')openDates(false)})
$('#reset').onclick=reset
$('#favorites').onclick=()=>{liked=!liked;filter()}
$('#mine').onclick=mine
query.oninput=()=>{clearTimeout(timer);timer=setTimeout(filter,210)}
for(const k in filters)$('#'+k).onchange=filter
function catalog(items,online){
  all=items
  $('#connection').hidden=online
  const picks=['jpeg','dota','kanye'].map(k=>all.find(e=>e.id===k)).filter(Boolean)
  slides=[...new Set([...picks,...all])].slice(0,3)
  slide=0
  choices()
  renderHero()
  filter()
}
async function init(){
  $('#retry').disabled=true
  $('#retry').textContent='Подключение…'
  try{catalog(await api('events'),true)}
  catch{catalog(example,false)}
  finally{
    $('#retry').disabled=false
    $('#retry').textContent='Повторить'
  }
}
$('#retry').onclick=init
window.addEventListener('online',()=>{if(!$('#connection').hidden)init()})
async function manage(){
  if(location.hash!=='#admin')return
  const {admin}=await import('./admin.js')
  dialog.addEventListener('close',()=>{
    history.replaceState(null,'',location.pathname+location.search)
    init()
  },{once:true})
  admin()
}
window.addEventListener('hashchange',()=>{
  if(location.hash==='#admin')manage()
  else if(dialog.open)dialog.close()
})
init()
manage()
