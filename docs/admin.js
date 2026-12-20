import {$,esc,icon,img,year,places,api,dialog,show,submit,problem} from './common.js'

const covers=['jpeg','dota','kanye','neverlose','beer','vodka','explorers','punk','don','shaman']
const option=(v,s,sel)=>`<option value="${esc(v)}" ${v===sel?'selected':''}>${esc(s)}</option>`
const options=(values,current)=>values.map(v=>option(v,v,current)).join('')
let key='',events=[],filter={},requestId=0
const call=(path,method,body)=>api('admin/'+path,method,body,key)
function clear(){
  key=''
  events=[]
  filter={}
  requestId++
  $('#content').replaceChildren()
}
export function admin(){
  dialog.addEventListener('close',clear,{once:true})
  show(`<form class="pad stack" id="login">
    <h2 id="dialog-title">Управление афишей</h2>
    <label>Ключ администратора<input type="password" name="key" required autocomplete="current-password" maxlength="150"></label>
    <button type="submit" class="primary">Войти</button></form>`)
  submit('#login',async fields=>{
    key=fields.key.trim()
    await refresh()
  })
}
async function refresh(tab='events'){
  const id=++requestId
  const data=await call('events')
  if(!dialog.open||requestId!==id)return
  events=data
  dashboard(tab)
}
function dashboard(tab='events'){
  requestId++
  show(`<div class="pad stack">
    <h2 id="dialog-title">Управление афишей</h2>
    <div class="tabs"><button class="${tab==='events'?'primary':'secondary'}" id="events">События</button>
    <button class="${tab==='orders'?'primary':'secondary'}" id="orders">Бронирования</button></div>
    <div id="panel"></div>
    <button id="logout">Выйти</button></div>`,null,'admin')
  $('#events').onclick=()=>dashboard()
  $('#orders').onclick=()=>dashboard('orders')
  $('#logout').onclick=()=>dialog.close()
  if(tab==='orders')return orders()
  $('#panel').innerHTML=`<button class="secondary" id="create">${icon('plus')}Добавить событие</button>
    <p></p>${events.map((e,i)=>`<div class="entry split">
      <div class="inline"><img src="${img(e.image)}" alt=""><div><strong>${esc(e.title)}</strong><small>${e.sessions.map(s=>year(s.starts)).join(' · ')}</small></div></div>
      <button data-edit="${i}" class="secondary">Изменить</button>
      <button data-del="${i}" class="danger">Удалить</button></div>`).join('')}`
  $('#create').onclick=()=>editor()
  $('#panel').onclick=ev=>{
    const b=ev.target.closest('button')
    if(!b)return
    if(b.dataset.edit!==undefined)editor(events[b.dataset.edit])
    if(b.dataset.del!==undefined){
      const e=events[b.dataset.del]
      confirmChange('Удалить событие?',e.title+' и все его сеансы будут удалены.','Удалить','events/'+e.id,'events')
    }
  }
}
function confirmChange(title,info,action,path,tab){
  show(`<form class="pad top stack" id="confirm"><h2 id="dialog-title">${title}</h2>
    <p>${esc(info)}</p><button type="submit" class="danger">${action}</button>
    <button class="secondary" type="button" id="no">Вернуться</button></form>`,()=>dashboard(tab))
  $('#no').onclick=()=>dashboard(tab)
  submit('#confirm',async()=>{
    await call(path,'DELETE')
    if(tab==='events')filter={}
    if(key&&dialog.open)await refresh(tab)
  })
}
function session(s={}){
  return `<div class="inline"><input type="datetime-local" aria-label="Дата и время сеанса" data-id="${esc(s.id)}" value="${esc(s.starts)}" required><button type="button" aria-label="Убрать сеанс">${icon('close')}</button></div>`
}
function editor(e={}){
  const field=(name,label,max=100)=>`<label>${label}<input name="${name}" value="${esc(e[name])}" required maxlength="${max}"></label>`
  show(`<form class="pad top stack" id="event">
    <h2 id="dialog-title">${e.id?'Изменить событие':'Добавить событие'}</h2>
    ${field('title','Название',90)}
    <div class="settings">
      <label>Категория<select name="kind">${options(['Концерты','Турниры','Шоу'],e.kind)}</select></label>
      ${field('genre','Жанр',40)}
      <label>Возраст<select name="age">${[0,6,12,16,18].map(a=>option(a,a+'+',e.age)).join('')}</select></label>
      <label>Длительность в минутах<input name="duration" type="number" required min="1" max="1440" value="${e.duration||90}"></label>
      ${field('venue','Площадка')}${field('address','Адрес в Уфе',180)}
    </div>
    <label>Описание<textarea required rows="3" name="description" maxlength="1800">${esc(e.description)}</textarea></label>
    <h3>Обложка</h3>
    <div class="covers">${covers.map(k=>`<label><input type="radio" name="image" value="${k}" aria-label="${k}" ${(e.image||covers[0])===k?'checked':''}><img src="${img(k)}" alt=""></label>`).join('')}</div>
    <h3>Сеансы по времени Уфы</h3>
    <div id="times" class="stack">${(e.sessions||[{}]).map(session).join('')}</div>
    <button type="button" id="add" class="secondary">${icon('plus')}Добавить сеанс</button>
    <button type="submit" class="primary">Сохранить</button></form>`,()=>dashboard(),'admin')
  const times=$('#times')
  $('#add').onclick=()=>{
    if(times.children.length<20)times.insertAdjacentHTML('beforeend',session())
    else problem(new Error('Максимум 20 сеансов'))
  }
  times.onclick=ev=>{
    const b=ev.target.closest('button')
    if(!b)return
    if(times.children.length>1)b.parentElement.remove()
    else problem(new Error('Нужен хотя бы один сеанс'))
  }
  submit('#event',async fields=>{
    const sessions=[...times.querySelectorAll('input')].map(el=>({id:el.dataset.id||undefined,starts:el.value}))
    const data={...fields,age:Number(fields.age),duration:Number(fields.duration),sessions}
    await call(e.id?'events/'+e.id:'events',e.id?'PUT':'POST',data)
    filter={}
    if(key&&dialog.open)await refresh()
  })
}
function orders(){
  const list=events.filter(e=>!filter.event||e.id===filter.event)
  $('#panel').innerHTML=`<div class="stack">
    <div class="tools">
      <select id="evFilter" aria-label="Событие"><option value="">Все события</option>${events.map(e=>option(e.id,e.title,filter.event)).join('')}</select>
      <select id="sesFilter" aria-label="Сеанс"><option value="">Все сеансы</option>${list.map(e=>e.sessions.map(s=>option(s.id,e.title+' · '+year(s.starts),filter.session)).join('')).join('')}</select>
      <input type="date" id="dayFilter" aria-label="Дата сеанса" value="${esc(filter.date)}">
    </div>
    <div class="split"><button id="clearFilter">Сбросить фильтры</button><button id="reload">Обновить</button></div>
    <div id="records" class="stack" aria-live="polite">Загружаем брони…</div></div>`
  $('#evFilter').onchange=ev=>{filter.event=ev.target.value;filter.session='';orders()}
  $('#sesFilter').onchange=ev=>{filter.session=ev.target.value;orders()}
  $('#dayFilter').onchange=ev=>{filter.date=ev.target.value;orders()}
  $('#clearFilter').onclick=()=>{filter={};orders()}
  $('#reload').onclick=()=>refresh('orders').catch(problem)
  const records=$('#records')
  call('bookings?'+new URLSearchParams(filter)).then(rows=>{
    if(!records.isConnected)return
    records.innerHTML=rows.map((r,i)=>`<div class="box">
      <div class="split"><strong>${esc(r.title)} · ${year(r.starts)}</strong><span>${esc(r.code)}</span></div>
      <div>${esc(r.name)} · ${esc(r.contact)}</div>
      <div>${places(r.seats)}</div>
      <small>Создано ${new Date(r.created).toLocaleString('ru-RU',{timeZone:'Asia/Yekaterinburg'})} по Уфе</small>
      ${r.cancelled?'<strong>Бронь отменена</strong>':`<button class="danger" data-index="${i}">Отменить бронь</button>`}
      </div>`).join('')||'<p>Бронирований нет.</p>'
    records.onclick=ev=>{
      const b=ev.target.closest('button')
      if(!b)return
      const r=rows[b.dataset.index]
      confirmChange('Отменить бронь?',r.title+' · '+year(r.starts)+' · '+places(r.seats)+'. Места снова станут доступны.','Отменить бронь','bookings/'+r.code,'orders')
    }
  }).catch(err=>{records.textContent=err.message})
}
