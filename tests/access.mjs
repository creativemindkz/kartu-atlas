import {PGlite} from '@electric-sql/pglite'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const read=p=>readFileSync(p,'utf8')
const data=p=>JSON.parse(read(p+'.js').split(/^const \w+ = /)[1])
export const db=new PGlite()
const uid=i=>'00000000-0000-4000-8000-00000000000'+i
export async function init(){
 await db.exec(`create role authenticated; create role anon; create schema auth;
 create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,deleted_at timestamptz);
 create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$;
 ${[1,2,3,4,5,6].map(i=>"insert into auth.users values('"+uid(i)+"','user"+i+"@example.org',now(),null);").join('')}`)
 await db.exec(read('db/atlas.sql'))
 await db.exec(read('db/first-admin.sql').replace('ВСТАВЬТЕ_UUID',uid(1)))
}
export async function as(i){
 await db.exec("reset role;set test.uid='"+(i?uid(i):'')+"'; set role "+(i?'authenticated':'anon'))
}
export async function rpc(name,body={}){
 const result=await (name==='atlas_change'?db.query('select public.atlas_change($1,$2::jsonb) as x',[body.op,body.payload||{}]):
  db.query('select public.'+({'atlas_desk':'atlas_desk','atlas_catalog':'atlas_catalog'}[name])+'() as x'))
 return result.rows[0].x
}
const desk=()=>rpc('atlas_desk'), live=()=>rpc('atlas_catalog'), change=(op,payload)=>rpc('atlas_change',{op,payload})
export const seed={staff:Object.keys(data('staff')),records:[...data('papers').map(p=>({...p,type:'papers'})),...data('activity')]}
export function account(i,level,code,mentor){
 return change('account',{email:'user'+i+'@example.org',label:'Пользователь '+i,level,staff_code:code,supervisor:mentor?uid(mentor):null,enabled:true,revision:0})
}
async function test(){
 await init()
 await as(0)
 assert.equal(await live(),null)
 await assert.rejects(desk,/denied/)
 await assert.rejects(()=>change('init',seed),/denied/)
 await as(1)
 await change('init',seed)
 await assert.rejects(()=>change('init',seed),/уже/)
 assert.equal((await live()).length,seed.records.length)
 await account(2,'teacher','Aitymov');await account(3,'master',null,2)
 await account(4,'phd',null,2);await account(5,'teacher','Demets')
 await account(6,'admin','Tuleuov')
 assert.equal((await desk()).teachers_publish,true)
 const assigned=(await desk()).items.find(x=>x.work.staff.includes('Aitymov'))
 if(assigned){
   await change('assign',{id:assigned.id,revision:1,responsible:uid(2)})
   await as(2); assert.equal((await desk()).items[0].owner_id,uid(2)); await as(1)
 }
 await change('policy',{allow:false})
 const original=(await desk()).items[0]
 await assert.rejects(()=>change('account',{email:'user1@example.org'}),/свой доступ/)
 await as(3)
 await assert.rejects(()=>db.query('select * from atlas.entries'),/denied/)
 assert.equal((await desk()).accounts,undefined)
 await assert.rejects(()=>change('policy',{allow:true}),/администратора/)
 await assert.rejects(()=>account(3,'admin'),/администратора/)
 const work={...seed.records[0],staff:[],doi:'10.1234/private',ru:'Тест',extra:'не выводить'}
 await assert.rejects(()=>change('save',{revision:0,data:{...work,ru:'<b>тест</b>'}}),/Недопустимое/)
 const id=await change('save',{revision:0,data:work,owner_id:uid(1)})
 const rev=revision=>({id,revision})
 await assert.rejects(()=>change('publish',rev(1)),/права/)
 await assert.rejects(()=>change('save',{...original,data:work}),/недоступна/)
 await as(2);assert.equal((await desk()).items.filter(x=>x.stage==='review').length,0)
 await as(3);await change('submit',rev(1))
 await assert.rejects(()=>change('save',{...rev(2),data:work}),/закрыто/)
 for (const i of [4,5]){
  await as(i);assert.equal((await desk()).items.length,0)
  await assert.rejects(()=>change('publish',rev(2)),/недоступна/)
 }
 await as(2);assert.equal((await desk()).items.filter(x=>x.stage==='review').length,1)
 await assert.rejects(()=>change('publish',rev(2)),/права/)
 await change('return',{...rev(2),note:'Проверить год'})
 await as(3);assert.equal((await desk()).items[0].note,'Проверить год')
 await change('save',{...rev(3),data:work})
 await change('submit',rev(4))
 await as(6);await change('policy',{allow:true})
 await as(2);await change('publish',rev(5))
 await as(3);await change('save',{...rev(6),data:{...work,ru:'Исправление'}})
 await assert.rejects(()=>change('submit',rev(6)),/изменилась/)
 await as(0);let pub=await live()
 assert.equal(pub.length,seed.records.length+1)
 assert.equal(pub.find(p=>p.doi===work.doi).ru,'Тест')
 assert(!JSON.stringify(pub).match(/owner_id|не выводить|Исправление|example.org/))
 await as(1);await change('archive',rev(7));assert.equal((await live()).length,seed.records.length)
 await change('restore',rev(8));assert.equal((await live()).length,seed.records.length)
 await as(2);await assert.rejects(()=>change('save',{revision:0,data:work}),/себя/)
 const mine=await change('save',{revision:0,data:{...work,staff:['Aitymov']}})
 await change('publish',{id:mine,revision:1})
 await assert.rejects(()=>change('verify',{id:mine,revision:2,checks:{author:'https://example.org/test'}}),/администратор/)
 await assert.rejects(()=>change('save',{revision:0,data:{...work,staff:['Aitymov'],indexes:'SK'}}),/ссылку/)
 await as(1)
 await assert.rejects(()=>change('verify',{id:mine,revision:2,checks:{scopus:'https://example.org/record/123'}}),/ссылку/)
 await change('verify',{id:mine,revision:2,checks:{wos:'https://www.webofscience.com/wos/woscc/full-record/WOS:123',retraction:'https://example.org/withdrawn'}})
 assert.equal((await live()).find(p=>p.doi===work.doi).checks.retraction,'https://example.org/withdrawn')
 await as(2)
 await assert.rejects(()=>change('save',{id:mine,revision:3,data:work}),/Отозванную/)
 await as(1);await assert.rejects(()=>change('publish',rev(9)),/уже используется/)
 const student=(await desk()).accounts.find(x=>x.id===uid(3))
 await change('account',{...student,enabled:false})
 await as(3);await assert.rejects(desk,/доступа/)
 await assert.rejects(()=>change('submit',rev(9)),/закрыт/)
 console.log('Access checks OK')
 await db.close()
}
if(process.argv[1].endsWith('access.mjs'))test().catch(e=>{console.error(e.message,e.where,e.detail,e.position);process.exit(1)})
