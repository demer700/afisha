import {$,esc,icon,img,when,year,place,places,cat,dialog,show,problem,api,read,save,submit} from './common.js'
export function detail(e){
  show(`<img class="detail-img cover-${esc(e.image)}" src="${img(e.image)}" alt="">
    <div class="pad detail">
      <div class="sub">${cat(e)} · ${esc(e.genre)} · ${e.duration} мин · ${e.age}+</div>
      <h2 id="dialog-title">${esc(e.title)}</h2>
      <p>${esc(e.description)}</p>
      <div class="address">${icon('pin')}<div><strong>${esc(e.venue)}</strong><small>Уфа, ${esc(e.address)}</small></div></div>
      <h3>Выберите сеанс</h3>
      <div class="sessions">${e.sessions.map((s,i)=>`<button class="secondary" data-i="${i}">${icon('calendar')}${year(s.starts)}${icon('right')}</button>`).join('')}</div>
      <small>Время уфимское · Учебная афиша</small>
    </div>`)
  $('.sessions').onclick=ev=>{
    const button=ev.target.closest('button')
    if(button)hall(e,e.sessions[button.dataset.i])
  }
}
const summary=(e,s)=>`<div class="sub">${esc(e.title)} · ${when(s.starts)} · ${esc(e.venue)}</div>`
async function hall(e,s,selection=[],notice='',draft={}){
  show(`<div class="pad top"><h2 id="dialog-title">Выбор мест</h2>${summary(e,s)}
    <div id="hall">Загружаем схему зала…</div></div>`,()=>detail(e),'wide')
  const zone=$('#hall')
  try{
    const occupied=await api('seats?session='+encodeURIComponent(s.id))
    if(!zone.isConnected||!dialog.open)return
    const picked=new Set(selection.filter(n=>!occupied.includes(n)))
    const draw=()=>{
      const seats=[...picked].sort((a,b)=>a-b)
      zone.innerHTML=`<div class="stage">Сцена</div>
        <div class="chairs">${Array.from({length:8},(_,row)=>
          `<div><span>${row+1}</span>${Array.from({length:10},(_,col)=>{
            const n=row*10+col+1
            return `<button data-n="${n}" aria-label="${place(n)}" aria-pressed="${picked.has(n)}" ${occupied.includes(n)?'disabled':''}>${col+1}</button>`
          }).join('')}<span>${row+1}</span></div>`).join('')}</div>
        <div class="legend"><span>Свободно</span><span>Выбрано</span><span>Занято</span></div>
        <div class="selection" aria-live="polite">${seats.length?places(seats):occupied.length===80?'Свободных мест нет. Выберите другой сеанс.':'Можно выбрать до 5 мест'}</div>
        <button class="primary full" id="continue" ${!seats.length?'disabled':''}>Продолжить${seats.length?' · '+seats.length+' из 5':''}</button>`
      $('.chairs').onclick=ev=>{
        const n=Number(ev.target.dataset.n)
        if(!n)return
        $('#error').textContent=''
        if(picked.has(n))picked.delete(n)
        else if(picked.size<5)picked.add(n)
        else return problem(new Error('В одной брони может быть не более пяти мест.'))
        draw()
        $('[data-n="'+n+'"]').focus({preventScroll:true})
      }
      $('#continue').onclick=()=>checkout(e,s,seats,draft)
    }
    draw()
    if(notice)problem(new Error(notice))
  }catch(err){if(zone.isConnected){zone.textContent='';problem(err)}}
}
function checkout(e,s,seats,draft){
  show(`<form class="pad top stack" id="order">
    <h2 id="dialog-title">Оформление брони</h2>${summary(e,s)}
    <div class="box">${places(seats)}</div>
    <label>Имя<input name="name" value="${esc(draft.name)}" placeholder="Алексей" required minlength="2" maxlength="80" autocomplete="off"></label>
    <label>Электронная почта или телефон<input name="contact" value="${esc(draft.contact)}" required placeholder="name@example.com" maxlength="150" autocomplete="off"></label>
    <small>Учебное бронирование. Укажите вымышленные данные. Имя и контакт видит только администратор.</small>
    <button type="submit" class="primary full">Забронировать</button>
    </form>`,()=>hall(e,s,seats,'',Object.fromEntries(new FormData($('#order')))))
  submit('#order',async (fields,form)=>{
    try{
      const ticket=await api('book','POST',{...fields,seats,session:s.id,starts:s.starts})
      remember(ticket)
      if(dialog.open&&form.isConnected)receipt(ticket,true)
    }catch(err){
      if(err.status===409&&form.isConnected&&dialog.open)hall(e,s,seats,err.message,fields)
      else throw err
    }
  })
}
function remember(t){
  save('tickets',[t.code,...read('tickets').filter(c=>c!==t.code)].slice(0,30))
}
function receipt(t,fresh=false){
  show(`<div class="pad top stack receipt">
    <div class="status ${t.cancelled?'off':''}">${icon(t.cancelled?'close':'check')}</div>
    <h2 id="dialog-title">${t.cancelled?'Бронь отменена':fresh?'Бронь оформлена':'Бронирование'}</h2>
    <div class="box"><strong>${esc(t.title)}</strong><p>${year(t.starts)} · ${esc(t.venue)}</p>${places(t.seats)}</div>
    <small>Код брони</small>
    <button id="copy" title="Скопировать код">${esc(t.code)} ${icon('copy')}</button>
    <small id="copied" aria-live="polite">Сохраните код для проверки брони. Это учебный билет.</small>
    <button class="primary full" id="done">Готово</button></div>`,fresh?null:mine)
  $('#done').onclick=()=>dialog.close()
  $('#copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(t.code);$('#copied').textContent='Код скопирован'}
    catch{$('#copied').textContent='Скопируйте код вручную'}
  }
}
export async function mine(){
  show(`<div class="pad stack"><h2 id="dialog-title">Мои брони</h2>
    <form id="lookup" class="inline"><input aria-label="Код брони" placeholder="Код брони" name="code" required maxlength="32"><button type="submit" class="primary">Найти</button></form>
    <div id="saved" class="stack"></div></div>`)
  submit('#lookup',async ({code},form)=>{
    const t=await api('ticket?code='+encodeURIComponent(code.trim()))
    if(!form.isConnected||!dialog.open)return
    remember(t)
    receipt(t)
  })
  const list=$('#saved'),codes=read('tickets')
  if(!codes.length){
    list.innerHTML='<p>Здесь появятся брони с этого устройства. Если вы бронировали в другом браузере, введите код.</p>'
    return
  }
  list.textContent='Проверяем брони…'
  const tickets=await Promise.all(codes.map(code=>api('ticket?code='+encodeURIComponent(code)).catch(()=>null)))
  list.innerHTML=tickets.map((t,i)=>t?`<button class="box ticket" data-t="${i}"><strong>${esc(t.title)}</strong><small>${year(t.starts)} · ${t.cancelled?'Отменена':places(t.seats)}</small>${esc(t.code)}</button>`:'').join('')||'<p>Сохранённые брони недоступны.</p>'
  list.onclick=ev=>{
    const b=ev.target.closest('button')
    if(b)receipt(tickets[b.dataset.t])
  }
}
