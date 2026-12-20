// Local Node.js 24 server. Uses the same API and schema as the hosted Worker.
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {randomBytes} from 'node:crypto'
import {api} from './api.mjs'

export function start(port=3000,filename='afisha.sqlite',key=process.env.ADMIN_KEY||randomBytes(20).toString('hex')){
  const db=new DatabaseSync(filename)
  db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000;')
  db.exec(readFileSync(new URL('drizzle/0000_tables.sql',import.meta.url),'utf8'))
  const DB={
    prepare(sql) {
      const stmt=db.prepare(sql)
      return {
        args:[],bind(...args){this.args=args;return this},
        first(){return stmt.get(...this.args)},
        all(){return {results:stmt.all(...this.args)}},
        run(){return {meta:stmt.run(...this.args)}}
      }
    },
    batch(commands){
      db.exec('BEGIN IMMEDIATE')
      try{const result=commands.map(q=>q.run());db.exec('COMMIT');return result}
      catch(err){db.exec('ROLLBACK');throw err}
    }
  }
  const server=createServer(async(req,res)=>{
    try{
      const url=new URL(req.url,'http://localhost')
      if(url.pathname.startsWith('/api/')){
        let bytes=0,parts=[]
        for await(const chunk of req){
          if((bytes+=chunk.length)>24000){res.writeHead(413);res.end();return}
          parts.push(chunk)
        }
        const request=new Request(url,{method:req.method,headers:req.headers,body:bytes?Buffer.concat(parts):undefined})
        const response=await api(request,{DB,ADMIN_KEY:key})
        res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()))
        return
      }
      const path=url.pathname==='/'?'index.html':url.pathname.slice(1)
      if(!/^(?:img\/)?[\w.-]+\.(?:html|css|js|woff2|jpg|png|webp|svg)$/.test(path))throw Error()
      const file=readFileSync(new URL('docs/'+path,import.meta.url))
      res.setHeader('Content-Type',({html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',woff2:'font/woff2',jpg:'image/jpeg',png:'image/png',webp:'image/webp',svg:'image/svg+xml'})[path.split('.').pop()])
      res.end(file)
    }catch{res.writeHead(404);res.end('Not found')}
  })
  server.on('close',()=>db.close())
  server.listen(port,'127.0.0.1')
  return server
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||3000)
  const key=process.env.ADMIN_KEY||randomBytes(20).toString('hex')
  start(port,process.env.DB_FILE||'afisha.sqlite',key)
  console.log('http://127.0.0.1:'+port+'/')
  if(!process.env.ADMIN_KEY)console.log('Локальный ключ администратора на время запуска:',key)
}
