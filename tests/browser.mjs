import chromium from '@sparticuz/chromium'
import {chromium as engine} from 'playwright-core'
import {init,as,rpc,db,seed} from './access.mjs'
import {existsSync} from 'node:fs'
import assert from 'node:assert/strict'
await init()
const browser=await engine.launch({args:[...chromium.args,'--disable-gpu'],executablePath:await chromium.executablePath(),headless:true})
const page=await browser.newPage({viewport:{width:1360,height:830}})
const err=[]
page.on('pageerror',e=>{err.push(e.message);console.error(e.message)})
page.on('console',e=>{if(e.type()==='error')console.log('console',e.text())})
page.setDefaultTimeout(12000)
const headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'apikey,authorization,content-type','Access-Control-Allow-Methods':'POST, OPTIONS'}
const root='https://test.local/'
let enabled=true
await page.route('**/*',async route=>{
 const r=route.request(),url=new URL(r.url())
 if(url.hostname==='test.local'){
  const file='public'+(url.pathname==='/'?'/index.html':url.pathname)
  if(enabled&&url.pathname==='/config.js')return route.fulfill({contentType:'text/javascript',body:'globalThis.ATLAS_CONFIG={url:"https://test.supabase.co",key:"test"}'})
  return existsSync(file)?route.fulfill({path:file}):route.fulfill({status:404,body:'not found'})
 }
 if(url.hostname==='api.crossref.org'){
  const message=url.searchParams.has('filter')?{'total-results':0,items:[]}:{DOI:'10.5555/demo',type:'journal-article',title:['Sample Article'],published:{'date-parts':[[2024]]},volume:'12',author:[{family:'Test',given:'A.'}],'container-title':['Molecules']}
  return route.fulfill({headers,json:{status:'ok',message}})
 }
 if(url.hostname!=='test.supabase.co')return route.abort()
 if(r.method()==='OPTIONS')return route.fulfill({headers,status:204})
 const payload=r.postDataJSON()
 let data=null
 try{
  if(url.pathname.includes('/token'))data={access_token:'account-'+payload.email.match(/\d/)[0],expires_in:3600}
  if(url.pathname.includes('/rpc/')){
   await as(Number(r.headers().authorization?.slice(-1)||0))
   data=await rpc(url.pathname.split('/').at(-1),payload)
  }
 }catch(e){console.error('SQL:',e.message);return route.fulfill({headers,status:400,json:{code:'P0001',message:e.message}})}
 return route.fulfill({headers,contentType:'application/json',body:JSON.stringify(data)})
})
const loc=s=>page.locator(s)
const click=async s=>loc(s).click()
const fill=(s,v)=>loc(s).fill(v)
const verify=async s=>loc(s).waitFor({state:'visible'})
const login=async i=>{
 await page.goto(root+'admin.html')
 await fill('[name=email]','user'+i+'@example.org')
 await fill('[name=password]','dummy')
 await click('#login button')
 await verify('#workspace')
}
const confirm=async()=>{await click('#confirm');await verify('#flash:not(:empty)');assert(!(await loc('#flash').getAttribute('class')))}
const screen=async name=>{console.log(name);assert(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth))}
try {
 enabled=false
 await page.goto(root)
 await verify('#items article:first-child')
 assert(await loc('#officeLink').isHidden())
 await screen('original')
 await page.goto(root+'#papers/Kinayatov')
 await verify('#bases [data-base=K]')
 const byKinayatov=seed.records.filter(p=>p.type==='papers'&&p.staff.includes('Kinayatov'))
 while(await loc('#more').isVisible())await click('#more')
 assert.equal(await loc('#items article').count(),byKinayatov.length)
 for(const [code,title] of [['K','криоконсервации'],['S','Нарушения сперматогенеза']]){
  await click('#bases [data-base='+code+']')
  await verify('#items h3:has-text("'+title+'")')
 }
 await click('#items h3 button:has-text("Нарушения сперматогенеза")')
 await verify('#bodyModal a[href*="eurekamag.com"]')
 assert(!(await loc('#bodyModal').innerText()).includes('undefined'))
 await page.keyboard.press('Escape')
 enabled=true
 await page.goto(root+'admin.html')
 await screen('login')
 await login(1)
 await click('[data-action=init]');await confirm()
 await screen('dashboard')
 assert.equal(await loc('#list article').count(),seed.records.length)
 await click('[data-tab=accounts]')
 await click('#add')
 await fill('#fields [name=email]','user2@example.org')
 await fill('#fields [name=label]','Научный руководитель')
 await loc('#fields [name=level]').selectOption('teacher')
 await loc('#fields [name=staff_code]').selectOption('Aitymov')
 await confirm()
 await click('#add')
 await fill('#fields [name=email]','user3@example.org')
 await fill('#fields [name=label]','Магистрант кафедры')
 await loc('#fields [name=supervisor]').selectOption({label:'Научный руководитель'})
 await confirm()
 await click('#logout')
 await page.setViewportSize({width:375,height:812})
 await login(3)
 await click('#add')
 await screen('form')
 await loc('#fields [name=type]').selectOption('patents')
 for(const [k,v] of Object.entries({ru:'Название тестового патента',topic:'Изобретение',number:'98765',authors:'Тестовый автор',source:'https://example.org/',sourceLabel:'Бюллетень'}))await fill('#fields [name='+k+']',v)
 await confirm()
 await screen('phone')
 await click('[data-action=submit]');await confirm()
 await click('#logout')
 await login(2)
 await click('[data-tab=review]')
 await click('[data-action=view]')
 await click('[data-action=return]')
 await fill('[name=note]','Уточните название')
 await confirm()
 await login(3)
 await verify('.note')
 await click('[data-action=edit]');await fill('[name=ru]','Исправленный тестовый патент');await confirm()
 await click('[data-action=submit]');await confirm()
 await login(1)
 await click('[data-tab=review]')
 await click('[data-action=publish]');await confirm()
 await page.goto(root)
 await verify('#items article:first-child')
 await screen('catalog')
 await fill('#q','98765')
 await verify('#items h3:has-text("Исправленный")')
 await click('#items h3 button')
 await verify('#paperTitle')
 await page.keyboard.press('Escape')
 await page.setViewportSize({width:845,height:768})
 await screen('tablet')
 await login(2)
 await click('#add')
 await fill('[name=doi]','https://doi.org/10.5555/demo')
 await click('#fetchDoi')
 await verify('#doiResult:has-text("Sample Article")')
 assert.equal(await loc('[name=journal]').inputValue(),'Molecules')
 assert(await loc('[name=baseCode][value=S]').isChecked())
 assert(await loc('[name=baseCode][value=W]').isChecked())
 await fill('[name=ru]','Тестовая статья')
 await fill('[name=topic]','Тест')
 await fill('[name=journal]','Новый журнал')
 for(const k of ['S','K','O'])await loc('[name=baseCode][value='+k+']').check()
 for(const k of ['S','K','O'])await fill('[name=proof'+k+']','https://example.org/'+k)
 await fill('[name=otherIndex]','Новая база')
 await confirm()
 await click('[data-action=publish]');await confirm()
 for(const [kind,title] of [['sis','Тестовое свидетельство'],['events','Тестовая конференция'],['papers','Статья без идентификатора']]){
   await click('#add')
   await loc('#fields [name=type]').selectOption(kind)
   const info={ru:title,topic:'Тест',source:'https://example.org/'+kind,authors:'Тестовый автор'}
   if(kind==='papers')Object.assign(info,{journal:'Molecules',issue:'7'})
   else info.sourceLabel='Источник'
   if(kind==='sis')info.number='67890'
   for(const [k,v] of Object.entries(info))await fill('#fields [name='+k+']',v)
   await confirm()
   await click('[data-action=publish]');await confirm()
 }
 await login(1)
 await fill('#query','Тестовая статья')
 await click('[data-action=view]');await click('[data-action=verify]')
 await fill('[name=author]','https://example.org/paper')
 await fill('[name=scopus]','https://www.scopus.com/record/display.uri?eid=123')
 await confirm()
 await page.goto(root+'#papers')
 await verify('[data-base=O]')
 await fill('#q','10.5555/demo')
 for(const k of ['S','K','O']){
  await click('[data-base='+k+']')
  await verify('#items h3:has-text("Тестовая статья")')
 }
 await click('summary:has-text("Требуется дополнительная проверка")')
 await verify('.verification:has-text("DOI подтверждён")')
 assert.equal(await loc('.resultGrid .result').count(),6)
 await verify('.result:has-text("Авторство подтверждено")')
 await verify('.result:has-text("Индексация Scopus подтверждена")')
 await click('[data-base="W"]')
 await verify('.empty')
 await fill('#q','Статья без идентификатора')
 await verify('#items .tools a:has-text("Источник")')
 await click('#items .cite');await verify('.citation')
 assert(!(await loc('.citation').innerText()).includes('undefined'))
 await page.keyboard.press('Escape')
 await screen('manual categories')
 assert.equal(err.length,0)
 console.log('UI checks passed')
}catch(e){
 console.error(e.message,(await page.locator('body').innerText()).slice(-1200));process.exitCode=1
}finally{await browser.close();await db.close()}
