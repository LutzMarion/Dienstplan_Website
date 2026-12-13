import html from './plan.html?raw'
import { pbkdf2Sync, timingSafeEqual } from 'node:crypto'
import { Buffer } from 'node:buffer'
const berlinClock=new Intl.DateTimeFormat('sv-SE',{
 timeZone:'Europe/Berlin',year:'numeric',month:'2-digit',day:'2-digit',
 hour:'2-digit',minute:'2-digit',hourCycle:'h23'
})
const cutoff=6*60
function workClock(now=new Date()){
 const parts=Object.fromEntries(berlinClock.formatToParts(now).map(p=>[p.type,p.value]))
 const minute=Number(parts.hour)*60+Number(parts.minute)
 // Subtract a calendar day before 06:00, even on daylight-saving transition days.
 const stamp=Date.UTC(Number(parts.year),Number(parts.month)-1,Number(parts.day)-(minute<cutoff?1:0))
 return {day:new Date(stamp).toISOString().slice(0,10),minute}
}
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}
const json=(v:unknown,status=200,cookie='')=>Response.json(v,{status,headers:cookie?{...headers,'Set-Cookie':cookie}:headers})
const fail=(error:string,status=400)=>json({error},status)
const clean=(s:unknown)=>typeof s==='string'?s.normalize('NFKC').trim().replace(/\s+/g,' '):''
const random=()=>crypto.randomUUID()+crypto.randomUUID()
const digest=async(s:string)=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex')
const equal=(a:string,b:string)=>Buffer.byteLength(a)===Buffer.byteLength(b)&&timingSafeEqual(Buffer.from(a),Buffer.from(b))
const lifetime=7*86400
const cookie=(token:string)=>'__Host-schichtzeit='+token+'; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age='+(token?lifetime:0)
type Profile={user_id:string,login:string,name:string,salt:string,hash:string}
export default {
 async fetch(req:Request,env:Cloudflare.Env & {TEAM_CODE?:string}){
 const u=new URL(req.url),path=u.pathname
 if(path==='/')return new Response(html,{headers:{...headers,'Content-Type':'text/html;charset=utf-8','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"}})
 if(!['/api','/api/register','/api/login','/api/logout'].includes(path))return new Response('',{status:404})
 const db=env.DB!,now=Date.now()
 if(req.method!=='GET'&&(req.method!=='POST'||req.headers.get('Content-Type')!=='application/json'||req.headers.get('Origin')!==u.origin))return json(false,403)
 const token=await digest(req.headers.get('cookie')?.match(/(?:^|; *)__Host-schichtzeit=([a-f0-9-]{72})(?:;|$)/)?.[1]||'')
 if(req.method==='POST'&&path==='/api/logout'){
  await db.prepare('DELETE FROM sessions WHERE token=?').bind(token).run()
  return json(true,200,cookie(''))
 }
 const body=req.method==='POST'?await req.json<any>().catch(()=>null):{}
 if(!body||typeof body!=='object')return json(false,400)
 if(req.method==='POST'&&(path==='/api/register'||path==='/api/login')){
  const login=clean(body.login).toLowerCase(),name=clean(body.name),password=body.password
  if(!/^[\p{L}\p{N}._-]{3,40}$/u.test(login)||typeof password!=='string'||password.length>128)return fail('Bitte prüfe deine Anmeldedaten.')
  const ip=req.headers.get('CF-Connecting-IP')||'shared'
  for(const [key,limit] of [['user:'+login,12],['ip:'+ip,100]] as const){
   const bucket=await digest(key+':'+Math.floor(now/600000))
   const hits=await db.prepare('INSERT INTO attempts VALUES(?,1,?) ON CONFLICT(bucket) DO UPDATE SET count=count+1 RETURNING count').bind(bucket,now+600000).first<{count:number}>()
   if(!hits||hits.count>limit)return fail('Zu viele Versuche. Bitte in 10 Minuten erneut versuchen.',429)
  }
  const register=path==='/api/register'
  if(register){
   if(!env.TEAM_CODE||typeof body.code!=='string'||!equal(body.code,env.TEAM_CODE))return fail('Der Teamcode stimmt nicht.',403)
   if(name.length<2||name.length>60||password.length<12)return fail('Bitte Name und Passwort prüfen.')
  }
  const existing=register?null:await db.prepare('SELECT * FROM profiles WHERE login=?').bind(login).first<Profile>()
  const salt=existing?.salt||random()
  let material = Buffer.from(password)
  for(let round=0;round<6;round++)material=pbkdf2Sync(material,salt+':'+round,100000,32,'sha256')
  const hash=material.toString('hex')
  const user=existing||{user_id:crypto.randomUUID(),login,name,salt,hash}
  if(register){
   const created=await db.prepare('INSERT OR IGNORE INTO profiles(user_id,login,name,normalized,salt,hash) VALUES(?,?,?,?,?,?)').bind(user.user_id,login,name,name.toLowerCase(),salt,hash).run()
   if(!created.meta.changes)return fail('Benutzername oder Anzeigename ist bereits vergeben.',409)
  }else if(!existing||!equal(hash,existing.hash))return fail('Benutzername oder Passwort stimmt nicht.',401)
  const raw=random()
  await db.batch([db.prepare('DELETE FROM attempts WHERE expires<?').bind(now),db.prepare('DELETE FROM sessions WHERE expires<? OR token=?').bind(now,token),db.prepare('INSERT INTO sessions VALUES(?,?,?)').bind(await digest(raw),user.user_id,now+lifetime*1000)])
  return json({login,name:user.name},200,cookie(raw))
 }
 const user=await db.prepare('SELECT p.user_id,p.login,p.name FROM profiles p JOIN sessions s ON p.user_id=s.user_id WHERE s.token=? AND s.expires>?').bind(token,now).first<Profile>()
 if(!user)return fail('Bitte anmelden.',401)
 if(path!=='/api')return json(false,405)
 if(req.method==='GET'){
  const {results}=await db.prepare('SELECT * FROM shifts').all<{id:string,payload:string,rev:number,owner:string|null}>()
  return json({user:{login:user.login,name:user.name},rows:results.map(r=>{
   const entry=JSON.parse(r.payload)
   const editable=r.owner===user.user_id
   if(!editable&&entry.kind==='sick'){
    entry.note=''
   }
   return {...entry,id:r.id,rev:r.rev,editable}
  })})
 }
 const {id,rev,remove,day,start,end,pause,note,kind='work'}=body
 if(!remove&&!['work','sick','vacation','seminar'].includes(kind))return json(false,400)
 if(body.login!==user.login||typeof id!=='string'||!/^[a-f0-9-]{36}$/.test(id)||!Number.isInteger(rev))return json(false,400)
 const time=/^([01]\d|2[0-3]):[0-5]\d$/
 const mins=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3))
 const allDay=kind==='sick'||kind==='vacation'||kind==='seminar'
 if(!remove&&(typeof day!=='string'||typeof note!=='string'||note.length>200||!/^\d{4}-\d\d-\d\d$/.test(day)))return json(false,400)
 if(!remove){
  const date=new Date(day+'T12:00:00Z')
  if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==day)return json(false,400)
  const today=workClock().day
  if(day>today&&kind!=='seminar')return fail('Für zukünftige Tage sind nur Seminare möglich.')
 }
 if(!remove&&!allDay&&(typeof start!=='string'||typeof end!=='string'||!time.test(start)||!time.test(end)||!Number.isInteger(pause)||pause<0||pause>=(mins(end)-mins(start)+1440)%1440))return json(false,400)
 const data=JSON.stringify({name:user.name,kind,day,note,...(allDay?{start:'',end:'',pause:0}:{start,end,pause})})
 const result=await (remove?db.prepare('DELETE FROM shifts WHERE id=? AND rev=? AND owner=?').bind(id,rev,user.user_id):
 rev?db.prepare('UPDATE shifts SET payload=?,rev=rev+1 WHERE id=? AND rev=? AND owner=?').bind(data,id,rev,user.user_id):
 db.prepare('INSERT OR IGNORE INTO shifts(id,payload,rev,owner) VALUES(?,?,1,?)').bind(id,data,user.user_id)).run()
 return json(true,result.meta.changes?200:409)
 }}
