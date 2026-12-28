import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {db,init,as,rpc,seed,account} from './access.mjs'
const change=(op,payload)=>rpc('atlas_change',{op,payload})
const desk=()=>rpc('atlas_desk')
try {
 await init()
 // Replace scheduled invocation and network transport only. All business logic runs in PostgreSQL.
 await db.exec(`create schema net;
 create table net._http_response(id bigint,status_code int,content text);
 create function net.http_get(url text,params jsonb,headers jsonb,timeout_milliseconds int) returns bigint language sql as $$select 77::bigint$$;
 create schema cron;
 create function cron.schedule(text,text,text) returns int language sql as $$select 1$$;`)
 await db.exec(readFileSync('db/crossref-cron.sql','utf8').replace(/^create extension .*$/gm,''))
 await as(1)
 await change('init',seed)
 await account(2,'teacher','Aitymov')
 await account(3,'master',null,2)
 const profile={orcid:'0000-0002-1825-0097'}
 await as(3);await assert.rejects(()=>change('watch',profile),/преподавателей/)
 await as(2);await change('watch',profile)
 assert.equal((await desk()).watch.orcid,profile.orcid)
 await db.exec('reset role;select atlas.poll_crossref()')
 await db.query('insert into net._http_response values (77,200,$1)',[JSON.stringify({message:{items:[
  {DOI:seed.records[0].doi,title:['Existing DOI']},
  {DOI:'10.1234/TEST',title:['New']},{DOI:'10.1234/test',title:['New']}]}})])
 await db.exec('select atlas.poll_crossref()')
 await as(2)
 const d=await desk()
 assert.equal(d.suggestions.length,1)
 assert.equal(d.suggestions[0].doi,'10.1234/test')
 const id=d.suggestions[0].id
 await as(1)
 assert.equal((await desk()).suggestions.length,0)
 await assert.rejects(()=>change('dismiss',{id}),/доступа/)
 await as(2)
 await change('dismiss',{id})
 assert.equal((await desk()).suggestions.length,0)
 await change('watch',{orcid:''})
 assert.equal((await desk()).watch,null)
 console.log('Crossref queue checks OK')
} catch(e){console.error(e.message,e.where,e.detail);process.exitCode=1}finally{await db.close()}
