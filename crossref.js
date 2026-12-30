'use strict'
const Crossref=(()=>{
 const cache=new Map(), normalize=x=>String(x||'').replace(/&amp;/gi,'&').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')
 const text=x=>String(x||'').replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim()
 const url=doi=>'https://api.crossref.org/works/'+doi.split('/').map(encodeURIComponent).join('/')
 async function query(endpoint){
  const r=await fetch(endpoint,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(12000)})
  if(!r.ok)throw Error(r.status===404?'DOI не найден в Crossref. Проверьте его или продолжите вручную.':r.status===429?'Crossref ограничил частоту запросов. Повторите позже.':'Crossref временно недоступен.')
  const data=await r.json()
  if(data.status!=='ok'||!data.message)throw Error('Нет данных Crossref.')
  return data.message
 }
 function parse(m){
  const authors=(m.author||[]).map(a=>text(a.name||[a.family,a.given].filter(Boolean).join(' '))).filter(Boolean).join(', ')
  const year=(m['journal-issue']?.['published-print']||m['journal-issue']?.['published-online']||m['published-print']||m.published||m.issued||m['published-online'])?.['date-parts']?.[0]?.[0]
  const issue=[(m.volume||'')+(m.issue?'('+m.issue+')':''),m.page||m['article-number']].filter(Boolean).join(', ')
  return {doi:m.DOI.toLowerCase(),title:text(m.title?.[0]),journal:text(m['container-title']?.[0]),authors,year,issue:text(issue),type:m.type}
 }
 async function lookup(raw,force=false){
  const doi=AtlasIndex.doi(raw).toLowerCase()
  if(!/^10\.\d{4,9}\/[^\s"<>?#]+$/.test(doi))throw Error('Введите DOI, например 10.3390/molecules31172958.')
  if(!force&&cache.has(doi))return cache.get(doi)
  const data=parse(await query(url(doi)))
  if(data.doi!==doi)throw Error('Crossref вернул другой DOI. Проверьте запись вручную.')
  cache.set(doi,data)
  return data
 }
 async function retracted(doi){
  const q=new URLSearchParams({filter:'updates:'+doi+',update-type:retraction',rows:3})
  const res=await query('https://api.crossref.org/works?'+q)
  if(res['total-results']===0)return false
  const item=res.items?.find(m=>m['update-to']?.some(u=>u.type==='retraction'&&u.DOI?.toLowerCase()===doi.toLowerCase()))
  return item?.DOI||null
 }
 function compare(p,m){
  if(!m)return []
  const diffs=[]
  if(!m.title||![p.title,p.ru].some(t=>normalize(m.title)===normalize(t)))diffs.push('название')
  if(Number(m.year)!==Number(p.year))diffs.push('год')
  const journal=typeof AtlasIndex==='undefined'?m.journal:AtlasIndex.journal(m.journal)||m.journal
  if(normalize(journal)!==normalize(p.journal))diffs.push('журнал')
  if(m.type!=='journal-article')diffs.push('вид публикации')
  return diffs
 }
 return {parse,lookup,retracted,compare,url}
})()
if(typeof module!=='undefined')module.exports=Crossref
