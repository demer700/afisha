import { events as seed } from './docs/program.js'

const columns=['title','kind','genre','age','duration','description','venue','address','image']
const insertEvent='INSERT INTO events(id,'+columns.join(',')+') VALUES(?,?,?,?,?,?,?,?,?,?)'
const insertSession='INSERT INTO sessions(id,event_id,starts) VALUES(?,?,?)'
const json=(data,status=200)=>Response.json(data,{status})
const id=()=>crypto.randomUUID()
function check(ok,message,status=400) {
  if(!ok) throw Object.assign(new Error(message),{status})
}
function field(v,label,max=100,min=1) {
  check(typeof v==='string' && v.trim().length>=min && v.trim().length<=max, 'Проверьте поле «'+label+'»')
  return v.trim()
}
function ufaNow() {return new Date(Date.now()+5*3600000).toISOString().slice(0,16)}
function eventData(x) {
  const e={title:field(x.title,'Название',90),kind:x.kind,genre:field(x.genre,'Жанр',40),
    age:x.age,duration:x.duration,venue:field(x.venue,'Площадка'),address:field(x.address,'Адрес',180),
    description:field(x.description,'Описание',1800),image:x.image}
  check(['Концерты','Турниры','Шоу'].includes(e.kind),'Укажите категорию')
  check([0,6,12,16,18].includes(e.age),'Укажите возраст')
  check(Number.isInteger(e.duration)&&e.duration>0&&e.duration<=1440,'Продолжительность от 1 до 1440 минут')
  check(seed.some(s=>s.image===e.image),'Выберите обложку')
  check(Array.isArray(x.sessions)&&x.sessions.length>0&&x.sessions.length<=20,'Добавьте от 1 до 20 сеансов')
  const times=new Set()
  e.sessions=x.sessions.map(s=>{
    const time=field(s?.starts,'Дата сеанса',16,16)
    const date=new Date(time+'Z')
    check(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(time) && !isNaN(+date) && date.toISOString().slice(0,16)===time,'Некорректная дата')
    check(!times.has(time),'Время сеансов совпадает')
    times.add(time)
    return {starts:time,id:s.id||null}
  })
  return e
}
function publicTicket(r){
  return {code:r.code,title:r.current_title||r.title,starts:r.current_starts||r.starts,venue:r.current_venue||r.venue,
    seats:JSON.parse(r.seats),created:r.created_at,cancelled:r.cancelled_at,session:r.session_id,event:r.event_id}
}
const reservations=`SELECT r.*,e.title current_title,e.venue current_venue,s.starts current_starts
  FROM reservations r LEFT JOIN sessions s ON r.session_id=s.id LEFT JOIN events e ON s.event_id=e.id`

async function route(req,env){
  const db=env.DB
  const q=(sql,...args)=>args.length?db.prepare(sql).bind(...args):db.prepare(sql)
  const all=async (sql,...args)=>(await q(sql,...args).all()).results
  const url=new URL(req.url), path=url.pathname.slice(4), method=req.method
  const param=k=>url.searchParams.get(k)||''
  const admin=path.startsWith('/admin/')
  if(admin) check(env.ADMIN_KEY && req.headers.get('x-admin-key')===env.ADMIN_KEY,'Неверный ключ администратора',401)
  let body={}
  if(method==='POST'||method==='PUT'){
    check(Number(req.headers.get('content-length'))<=24000,'Слишком большой запрос',413)
    const data=await req.text()
    check(data.length<=24000,'Слишком большой запрос',413)
    try{body=JSON.parse(data)}catch{check(false,'Некорректный запрос')}
    check(body&&typeof body==='object','Нужны данные')
  }
  // Seeding is one transaction. A second first request can only lose the marker race.
  if(!await q('SELECT id FROM app_meta WHERE id=1').first()){
    const init=[q('INSERT INTO app_meta VALUES(1)')]
    for(const e of seed){
      init.push(q(insertEvent,e.id,...columns.map(k=>e[k])))
      for(const s of e.sessions)init.push(q(insertSession,s.id,e.id,s.starts))
    }
    try {await db.batch(init)} catch(err){if(!await q('SELECT id FROM app_meta WHERE id=1').first())throw err}
  }
  if(method==='GET'&&(path==='/events'||path==='/admin/events')){
    const filter=[],args=[]
    for(const key of ['kind','genre','age'])if(param(key)){filter.push('e.'+key+'=?');args.push(param(key))}
    if(param('date')){filter.push('substr(s.starts,1,10)=?');args.push(param('date'))}
    if(!admin){filter.push('s.starts>?');args.push(ufaNow())}
    const rows=await all(`SELECT e.*,s.id sid,s.starts,
      80-(SELECT count(*) FROM occupied o WHERE o.session_id=s.id) free
      FROM events e JOIN sessions s ON s.event_id=e.id `+
      (filter.length?' WHERE '+filter.join(' AND '):'')+' ORDER BY s.starts',...args)
    const map=new Map()
    for(const {sid,starts,free,...e} of rows) {
      if(![e.title,e.venue,e.genre,e.description].join(' ').toLowerCase().includes(param('q').trim().toLowerCase()))continue
      if(!map.has(e.id))map.set(e.id,{...e,sessions:[]})
      map.get(e.id).sessions.push({id:sid,starts,free})
    }
    return json([...map.values()])
  }
  if(method==='GET'&&path==='/seats'){
    const sid=param('session')
    check(await q('SELECT id FROM sessions WHERE id=? AND starts>?',sid,ufaNow()).first(),'Сеанс недоступен',404)
    return json((await all('SELECT place FROM occupied WHERE session_id=?',sid)).map(x=>x.place))
  }
  if(method==='POST'&&path==='/book'){
    const sid=field(body.session,'Сеанс'),customer=field(body.name,'Имя',80,2),contact=field(body.contact,'Почта или телефон',150)
    check(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact)||/^\+?\d{10,15}$/.test(contact.replace(/[ ()-]/g,'')),'Укажите электронную почту или телефон с кодом города')
    const seats=body.seats
    check(Array.isArray(seats)&&seats.length>=1&&seats.length<=5&&new Set(seats).size===seats.length&&
      seats.every(n=>Number.isInteger(n)&&n>=1&&n<=80),'Выберите от 1 до 5 разных мест')
    seats.sort((a,b)=>a-b)
    const code=id().replaceAll('-','').slice(0,16).toUpperCase()
    const created=new Date().toISOString()
    // A failed UNIQUE(session_id, place) cancels the complete batch, including the order.
    const save=q(`INSERT INTO reservations
      (code,session_id,event_id,title,starts,venue,customer,contact,seats,created_at)
      SELECT ?,s.id,e.id,e.title,s.starts,e.venue,?,?,?,? FROM sessions s
      JOIN events e ON e.id=s.event_id WHERE s.id=? AND s.starts=? AND s.starts>?`,
      code,customer,contact,JSON.stringify(seats),created,sid,field(body.starts,'Время'),ufaNow())
    try {
      await db.batch([save,...seats.map(n=>q('INSERT INTO occupied VALUES(?,?,?)',sid,n,code))])
    }catch(err){
      if(/constraint|unique/i.test(err.message))check(false,'Место уже занято или сеанс изменился. Проверьте схему зала.',409)
      throw err
    }
    return json(publicTicket(await q('SELECT * FROM reservations WHERE code=?',code).first()),201)
  }
  if(method==='GET'&&path==='/ticket'){
    const ticket=await q(reservations+' WHERE r.code=?',param('code').toUpperCase()).first()
    check(ticket,'Бронь с таким кодом не найдена',404)
    return json(publicTicket(ticket))
  }
  if(method==='GET'&&path==='/admin/bookings'){
    const where=[],args=[]
    if(param('event')) {where.push('r.event_id=?');args.push(param('event'))}
    if(param('session')) {where.push('r.session_id=?');args.push(param('session'))}
    if(param('date')) {where.push('substr(COALESCE(s.starts,r.starts),1,10)=?');args.push(param('date'))}
    const rows=await all(reservations+(where.length?' WHERE '+where.join(' AND '):'')+' ORDER BY r.created_at DESC',...args)
    return json(rows.map(r=>({...publicTicket(r),name:r.customer,contact:r.contact})))
  }
  if(method==='DELETE'&&path.startsWith('/admin/bookings/')){
    const code=path.split('/').pop()
    const [result]=await db.batch([
      q('UPDATE reservations SET cancelled_at=? WHERE code=? AND cancelled_at IS NULL',new Date().toISOString(),code),
      q('DELETE FROM occupied WHERE code=?',code)
    ])
    check(result.meta.changes,'Бронь уже отменена или не найдена',404)
    return json({ok:true})
  }
  if(path==='/admin/events'&&method==='POST'){
    const e=eventData(body),eid=id()
    await db.batch([q(insertEvent,eid,...columns.map(k=>e[k])),...e.sessions.map(s=>q(insertSession,id(),eid,s.starts))])
    return json({id:eid},201)
  }
  if(path.startsWith('/admin/events/')&&['PUT','DELETE'].includes(method)){
    const eid=path.split('/').pop()
    const old=await all('SELECT * FROM sessions WHERE event_id=?',eid)
    check(old.length,'Событие не найдено',404)
    const commands=[]
    if(method==='DELETE')commands.push(q('DELETE FROM events WHERE id=?',eid))
    else {
      const e=eventData(body)
      const kept=e.sessions.filter(s=>s.id).map(s=>s.id)
      check(new Set(kept).size===kept.length&&kept.every(k=>old.some(s=>s.id===k)),'Обновите расписание',409)
      commands.push(q('UPDATE events SET '+columns.map(k=>k+'=?').join(',')+' WHERE id=?',...columns.map(k=>e[k]),eid))
      for(const s of old) {
        if(!kept.includes(s.id))commands.push(q('DELETE FROM sessions WHERE id=? AND event_id=?',s.id,eid))
        else commands.push(q('UPDATE sessions SET starts=id WHERE id=? AND event_id=?',s.id,eid))
      }
      for(const s of e.sessions)commands.push(s.id?q('UPDATE sessions SET starts=? WHERE id=? AND event_id=?',s.starts,s.id,eid):q(insertSession,id(),eid,s.starts))
    }
    try{await db.batch(commands)}catch(err){
      if(/constraint/i.test(err.message))check(false,'Сначала отмените активные брони удаляемых сеансов.',409)
      throw err
    }
    return json({ok:true})
  }
  check(false,'Страница не найдена',404)
}

export async function api(req,env) {
  const headers={'Access-Control-Allow-Origin':'https://demer700.github.io','Access-Control-Allow-Methods':'GET, POST, PUT, DELETE, OPTIONS',
    'Access-Control-Allow-Headers':'Content-Type, X-Admin-Key','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers})
  let res
  try {res=await route(req,env)}catch(e) {
    res=json({error:e.status?e.message:'Не удалось выполнить запрос. Попробуйте ещё раз.'},e.status||500)
  }
  for(const [k,v] of Object.entries(headers))res.headers.set(k,v)
  return res
}
