export const $=(s,root=document)=>root.querySelector(s)
export const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
const symbols={
  pin:'<path d="M20 10c0 5.5-8 12-8 12S4 15.5 4 10a8 8 0 1 1 16 0Z"/><circle cx="12" cy="10" r="2.8"/>',
  search:'<circle cx="10.6" cy="10.6" r="7.6"/><path d="m16.4 16.4 5 5"/>',
  ticket:'<path d="M2 6a1 1 0 0 1 1-1h18a1 1 0 0 1 1 1v3a3 3 0 0 0 0 6v3a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1v-3a3 3 0 0 0 0-6Z"/><path d="M15 5v2m0 4v2m0 4v2"/>',
  heart:'<path d="M20.2 5.3a5.8 5.8 0 0 0-8.2 0 5.8 5.8 0 0 0-8.2 8.2l8.2 7.8 8.2-7.8a5.8 5.8 0 0 0 0-8.2Z"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7.5 3v4m9-4v4M3 10h18"/>',
  left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',down:'<path d="m6 9 6 6 6-6"/>',
  close:'<path d="m6 6 12 12M18 6 6 18"/>',back:'<path d="M4 12h16M11 5l-7 7 7 7"/>',
  check:'<path d="m4 12 5 5L20 6"/>',copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 4V3H4a1 1 0 0 0-1 1v11h1"/>',
  plus:'<path d="M4 12h16M12 4v16"/>'
}
export const icon=id=>`<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${symbols[id]}</svg>`
export const img=id=>'img/'+esc(id)+'.'+(['dota','beer'].includes(id)?'png':id==='explorers'?'webp':'jpg')
export const day=t=>new Date(t.slice(0,10)+'T12:00:00Z').toLocaleDateString('ru-RU',{day:'numeric',month:'long',timeZone:'UTC'})
export const when=t=>day(t)+', '+t.slice(11,16)
export const year=t=>day(t)+' '+t.slice(0,4)+', '+t.slice(11,16)
export const place=n=>`Ряд ${Math.ceil(n/10)}, место ${(n-1)%10+1}`
export const places=seats=>seats.map(place).join(' · ')
export const cat=e=>({Концерты:'Концерт',Турниры:'Турнир',Шоу:'Шоу'})[e.kind]
export const dialog=$('#window')
export function show(body,back=null,size='') {
  dialog.className=size
  $('#content').innerHTML=`<button class="round close" type="button" aria-label="Закрыть">${icon('close')}</button>${back?'<button class="round back" type="button" aria-label="Назад">'+icon('back')+'</button>':''}${body}<div id="error" role="alert"></div>`
  $('.close').onclick=()=>dialog.close()
  if(back)$('.back').onclick=back
  if(!dialog.open)dialog.showModal()
  else dialog.focus({preventScroll:true})
  dialog.scrollTop=0
}
dialog.addEventListener('click',ev=>{
  if(ev.target===dialog)dialog.close()
})
export function problem(error) {
  const el=$('#error')
  el.textContent=error.message
  el.scrollIntoView({block:'nearest'})
}
export function submit(sel,run){
  $(sel).onsubmit=async ev=>{
    ev.preventDefault()
    const form=ev.currentTarget,btn=$('button[type=submit]',form)
    if(btn.disabled)return
    btn.disabled=true
    $('#error').textContent=''
    try{await run(Object.fromEntries(new FormData(form)),form)}
    catch(e){if(form.isConnected)problem(e)}
    finally{btn.disabled=false}
  }
}
const root=location.hostname==='demer700.github.io'?'https://ufa-afisha-d700.spiffyaisle8.chatgpt.site/api':'/api'
export async function api(path,method='GET',body,key){
  const headers={}
  if(key)headers['X-Admin-Key']=key
  if(body)headers['Content-Type']='application/json'
  let res,data
  try{
    res=await fetch(root+'/'+path,{method,headers,body:JSON.stringify(body),cache:'no-store',signal:AbortSignal.timeout(15000)})
    data=await res.json()
  }catch{
    throw new Error(method==='GET'?'Не удалось связаться с сервером. Попробуйте обновить страницу.':'Нет ответа сервера. Проверьте результат перед повторной отправкой.')
  }
  if(!res.ok)throw Object.assign(new Error(data.error||'Ошибка сервера'),{status:res.status})
  return data
}
export function read(key) {
  try{const data=JSON.parse(localStorage.getItem('ufa:'+key));if(Array.isArray(data))return data.filter(x=>typeof x==='string')}catch{}
  return []
}
export function save(key,data) {
  try{localStorage.setItem('ufa:'+key,JSON.stringify(data));return true}catch{return false}
}
