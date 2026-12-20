import {test} from 'node:test'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {start} from './server.mjs'

test('Фильтры, управление сеансами и одновременная бронь',async t=>{
  const key=crypto.randomUUID()
  const server=start(0,':memory:',key)
  t.after(()=>server.close())
  await once(server,'listening')
  const get=(path,method='GET',data,admin=path.startsWith('admin/'))=>fetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
    method,headers:admin?{'x-admin-key':key}:{},body:JSON.stringify(data)
  })
  const read=async path=>(await get(path)).json()
  assert.equal((await get('admin/bookings','GET',undefined,false)).status,401)
  const first=(await read('admin/events'))[0]
  const date=new Date(Date.now()+86400000).toISOString().slice(0,10)
  const next=date+'T21:00'
  const e={...first,title:'Проверка',genre:'Тест',sessions:[{starts:date+'T17:00'}]}
  const {id}=await (await get('admin/events','POST',e)).json()
  const path='admin/events/'+id
  const [event]=await read('events?date='+date+'&age='+e.age+'&genre=Тест&q=ПРОВЕРКА')
  assert.equal(event.id,id)
  assert.equal((await read('events?genre=Тест&age=6')).length,0)
  const {id:session,starts}=event.sessions[0]
  const book=(seats,time=starts)=>get('book','POST',{name:'Тест',contact:'test@example.org',session,seats,starts:time})
  const places=()=>read('seats?session='+session)
  for(const invalid of [[0],[81],[1,1],[],[1,2,3,4,5,6]])assert.equal((await book(invalid)).status,400)
  const race=await Promise.all([book([1,2]),book([2,3])])
  assert.deepEqual(race.map(r=>r.status).sort(),[201,409])
  const ticket=await race.find(r=>r.status===201).json()
  assert.deepEqual(await places(),ticket.seats)
  assert.ok(Date.parse(ticket.created))
  const publicPath='ticket?code='+ticket.code
  assert.ok(!('contact' in await read(publicPath)))
  const bookings=await read('admin/bookings?event='+id+'&date='+date+'&session='+session)
  assert.equal(bookings.length,1)
  assert.equal(bookings[0].contact,'test@example.org')
  assert.equal((await get(path,'DELETE')).status,409)
  assert.equal((await get(path,'PUT',{...e,sessions:[{id:session,starts:next},{starts}]})).status,200)
  assert.equal((await read(publicPath)).starts,next)
  assert.equal((await book([7])).status,409)
  const cancel=code=>get('admin/bookings/'+code,'DELETE')
  assert.equal((await cancel(ticket.code)).status,200)
  assert.ok((await read(publicPath)).cancelled)
  assert.deepEqual(await places(),[])
  const second=await (await book([1,2,3,4,5],next)).json()
  assert.ok(second.code&&second.code!==ticket.code)
  await cancel(second.code)
  assert.equal((await get(path,'DELETE')).status,200)
  assert.equal((await read('events?genre=Тест')).length,0)
})
