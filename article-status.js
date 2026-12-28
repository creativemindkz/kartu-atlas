'use strict'
// Crossref can corroborate bibliographic metadata, never membership in commercial indexes.
const ArticleStatus=(()=>{
 const results=new Map(Object.entries(globalThis.ATLAS_EVIDENCE||{}))
 const key=p=>p.doi?.toLowerCase()
 const safe=x=>String(x||'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
 const row=(state,label,url)=>'<div class="result '+state+'">'+(url?'<a rel="noopener noreferrer" target="_blank" href="'+safe(url)+'">'+safe(label)+'</a>':safe(label))+'</div>'
 function facts(p){
  const m=results.get(key(p)),v=p.checks||{}
  const diffs=Crossref.compare(p,m)
  const doiOk=!!(m&&p.doi&&m.doi===key(p)&&!diffs.includes('название')&&!diffs.includes('вид публикации'))
  const retract=v.retraction||(m?.notice?'https://doi.org/'+m.notice:null)
  const codes=AtlasIndex.codes(p)
  const needs=v.flag||diffs.length||!v.author||!!(p.doi&&!doiOk)||
    (codes.includes('S')&&!v.scopus)||(codes.includes('W')&&!v.wos)||!!(p.doi&&m?.notice==null&&!retract)
  return {m,v,diffs,doiOk,retract,needs}
 }
 function summary(p){
  const {retract,needs,doiOk}=facts(p)
  return retract?'Статья отозвана издателем':(doiOk?'DOI подтверждён · ':'')+(needs?'Требуется дополнительная проверка':'Сведения проверены')
 }
 function details(p){
  const {m,v,diffs,doiOk,retract,needs}=facts(p)
  const doiLabel=!p.doi?'DOI не указан':doiOk?'DOI подтверждён':m?'DOI · проверьте соответствие':'DOI не проверен'
  return '<div class="resultGrid">'+
   row(doiOk?'yes':p.doi?'wait':'',doiLabel,p.doi&&Crossref.url(p.doi))+
   row(v.author?'yes':'',v.author?'Авторство подтверждено':'Авторство не подтверждено',v.author)+
   row(v.scopus?'yes':'',v.scopus?'Индексация Scopus подтверждена':'Scopus · нет подтверждения',v.scopus)+
   row(v.wos?'yes':'',v.wos?'Индексация WoS подтверждена':'WoS · нет подтверждения',v.wos)+
   row(needs?'wait':'',needs?'Требуется дополнительная проверка':'Дополнительная проверка не требуется')+
   row(retract?'stop':'',retract?'Статья отозвана издателем':m?.notice===false?'Отзыв в Crossref не найден':'Отзыв не проверен',retract)+'</div>'+
   (diffs.length?'<p>Требуют сверки с Crossref — '+safe(diffs.join(', '))+'.</p>':'')+
   '<small>'+(m?'Crossref · '+safe(m.checked)+' ':'')+(v.date?'Проверка администратора · '+safe(v.date):'')+'</small>'+
   (p.doi?'<button type="button" class="link refreshDOI">Проверить в Crossref</button>':'')
 }
 const render=p=>'<details class="verification'+(facts(p).retract?' withdrawn':'')+'"><summary>'+summary(p)+'</summary><div class="report">'+details(p)+'</div></details>'
 function bind(parent,p){
   const block=parent.querySelector('.verification')
   if(!block||!p.doi)return
   const report=block.querySelector('.report')
   const refresh=async()=>{
     const button=report.querySelector('button')
     if(!button||button.disabled)return
     button.disabled=true;button.textContent='Проверяем DOI…'
     try{
       const m=await Crossref.lookup(p.doi,true)
       const today=new Date().toISOString().slice(0,10)
       const notice=await Crossref.retracted(m.doi).catch(()=>null)
       const old=results.get(m.doi)
       results.set(m.doi,{...m,checked:today,notice:old?.notice||notice})
       block.querySelector('summary').textContent=summary(p)
       block.classList.toggle('withdrawn',!!facts(p).retract)
       report.innerHTML=details(p)
       if(notice===null)report.insertAdjacentHTML('beforeend','<small>Сведения об отзыве получить не удалось.</small>')
     }catch(e){
       button.textContent='Повторить проверку'
       button.disabled=false
       let note=report.querySelector('.lookupError')
       if(!note){note=document.createElement('small');note.className='lookupError';report.append(note)}
       note.textContent=e.message.includes('Crossref')?e.message:'Crossref не ответил. Повторите позже.'
     }
   }
   report.addEventListener('click',e=>{if(e.target.matches('.refreshDOI'))refresh()})
   block.addEventListener('toggle',()=>{
     if(!block.open)return
     const m=results.get(key(p))
     report.innerHTML=details(p)
     block.querySelector('summary').textContent=summary(p)
     if(!m||Date.now()-Date.parse(m.checked)>7*86400000)refresh()
   })
 }
 return {render,bind,facts}
})()
