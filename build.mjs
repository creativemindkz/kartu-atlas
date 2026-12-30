import {writeFileSync,readFileSync, mkdirSync, copyFileSync, existsSync, readdirSync, rmSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'

import {join} from 'node:path'

const shared = ['index.html','style.css','app.js','connection.js','classification.js','entry-form.js','crossref.js','check-data.js','article-status.js','catalog.js','admin.html','admin.js','admin.css','config.js']
const datasets = ['unit.js','activity.js','staff.js','papers.js','journals.js']
const storageKeys = new Set()
const planned = []
function plan(folder, output) {
  function data(filename, name) {
    const file = join(folder,filename)
    const raw = readFileSync(file,'utf8').trim()
    const prefix = 'const ' + name + ' = '
    assert(raw.startsWith(prefix), file + ' должен начинаться с ' + prefix)
    execFileSync(process.execPath,['--check', file])
    try { return JSON.parse(raw.slice(prefix.length)) }
    catch (err) { throw Error(file + ' — ' + err.message) }
  }
  const unit = data('unit.js','unit')
  const activity = data('activity.js','activity')
  const people = data('staff.js', 'people')
  const sources = data('journals.js', 'sources')
  const papers = data('papers.js', 'papers')
  const nonempty = (v, id) => assert(typeof v === 'string' && v.trim() && !/[<>]/.test(v), 'Проверьте поле ' + id)
  function url(s, id) {
    nonempty(s, id)
    const u = new URL(s)
    assert(u.protocol==='https:' && !u.username && !u.password && !/["\s]/.test(s), 'Проверьте ссылку ' + id)
  }
  for (const [key, entry] of Object.entries(people)) {
    assert(/^[A-Za-z][\w-]*$/.test(key) && entry.length===2, 'Проверьте код автора ' + key)
    nonempty(entry[0],key)
    url(entry[1],key)
  }
  for (const [journal, rec] of Object.entries(sources)) {
    nonempty(journal,'название журнала')
    const [codes,link,edition,list,wosSource] = rec
    assert(!journal.includes('"') && /^[SWK]*$/.test(codes) && new Set(codes).size===codes.length, 'Проверьте журнал ' + journal)
    url(link, journal)
    if(edition) nonempty(edition,journal)
    if(list) url(list,journal)
    if(wosSource) url(wosSource,journal)
  }
  const paperKeys = new Set()
  assert(Array.isArray(papers), 'Пустой каталог')
  for (const [i,p] of papers.entries()) {
    const where = 'Статья № ' + (i+1) + ' — '
    for(const key of ['ru','title','authors','journal','issue','topic']) nonempty(p[key],where+key)
    assert(!p.topic.includes('"'), where+'используйте «ёлочки» в названии темы')
    assert(Number.isInteger(p.year) && p.year>1800 && p.year<=new Date().getFullYear()+1,where+'неверный год')
    if(p.source) url(p.source,where+'источник')
    if(p.doi!==undefined) {
      nonempty(p.doi,where+'DOI')
      assert(/^10\.\d{4,9}\/[^\s"<>?#]+$/i.test(p.doi),where+'некорректный DOI')
    } else assert(p.source,where+'нужен DOI или ссылка на публикацию')
    const key=(p.doi||p.source).toLowerCase()
    assert(!paperKeys.has(key),where+'повтор DOI или ссылки '+key)
    paperKeys.add(key)
    assert(Object.hasOwn(sources,p.journal),where+'журнал не найден в journals.js')
    assert(Array.isArray(p.staff) && p.staff.length && p.staff.length===new Set(p.staff).size,where+'укажите авторов без повторов')
    for(const k of p.staff) assert(Object.hasOwn(people,k),where+'нет профиля '+k+' в staff.js')
    if(p.ouci) {
      url(p.ouci,where+'ouci')
      assert(new URL(p.ouci).hostname==='ouci.dntb.gov.ua',where+'ожидается ссылка OUCI')
    }
  }

  for (const key of ['brand','short','unit','about','checked','scope','favorites']) nonempty(unit[key],key)
  for (const key of ['roster','homepage']) url(unit[key],key)
  assert(!storageKeys.has(unit.favorites),'Ключ избранного должен быть уникальным')
  storageKeys.add(unit.favorites)
  for (const key of Object.keys(unit.aliases || {})) assert(Object.hasOwn(people,key),'Нет автора '+key)
  const ids = new Set()
  assert(Array.isArray(activity))
  for(const [i,p] of activity.entries()) {
    const where = 'Материал № '+(i+1)+' — '
    assert(['patents','sis','events'].includes(p.type),where+'неизвестный раздел')
    for(const key of ['ru','topic','sourceLabel']) nonempty(p[key],where+key)
    for(const key of ['date','location','note']) if(p[key]) nonempty(p[key],where+key)
    assert(!p.topic.includes('"') && !p.journal,where+'проверьте тему и тип материала')
    url(p.source,where+'источник')
    assert(Number.isInteger(p.year) && p.year>1800 && p.year<=new Date().getFullYear()+1,where+'год')
    if(p.date) {
      const date = p.date.split('.').reverse().join('-')
      assert(date.startsWith(p.year+'-') && new Date(date).toISOString().slice(0,10)===date,where+'дата')
    }
    const id = p.type==='events'?p.id:p.number
    nonempty(id,where+'id или номер')
    assert(/^[a-zA-Z0-9-]+$/.test(id) && (p.type!=='events'||!p.number),where+'проверьте id или номер')
    assert(!ids.has(p.type+'-'+id),where+'повтор '+id)
    ids.add(p.type+'-'+id)
    assert(Array.isArray(p.staff) && p.staff.length && p.staff.length===new Set(p.staff).size,where+'проверьте участников')
    for(const k of p.staff) assert(Object.hasOwn(people,k),where+'нет профиля '+k)
  }
  for(const name of [unit.logo,unit.banner]) assert(/^[a-zA-Z0-9_-]+[.](png|webp|jpe?g)$/i.test(name),'Проверьте имя изображения')
  const local=[...datasets,unit.logo,unit.banner]
  for(const file of local) assert(existsSync(join(folder,file)),'Не найден '+join(folder,file))
  console.log(unit.short, '· ППС',Object.keys(people).length,'· журналов',Object.keys(sources).length,'· статей',papers.length,'· прочих записей',activity.length)
  planned.push({folder,output,local})
}

const url=(process.env.ATLAS_URL||'').trim().replace(/\/$/,'')
const key=(process.env.ATLAS_PUBLIC_KEY||'').trim()
if (url||key){
  assert(/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(url) && /^sb_publishable_[a-zA-Z0-9_-]+$/.test(key),
   'Укажите ATLAS_URL и только публикуемый ключ sb_publishable_…')
}
for(const file of shared.filter(x=>x.endsWith('.js'))) execFileSync(process.execPath,['--check',file])
const html=readFileSync('index.html','utf8')
for(const [,ref] of html.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if(!ref.startsWith('#')&&!ref.includes(':')) assert([...shared,...datasets].includes(ref),'Неизвестный файл '+ref)
}
plan('.', 'public')
if(existsSync('units')) {
  for(const dir of readdirSync('units',{withFileTypes:true})) {
    if(!dir.isDirectory()) continue
    assert(/^[a-z0-9][a-z0-9-]*$/.test(dir.name),'Неверный адрес '+dir.name)
    plan(join('units',dir.name),join('public',dir.name))
  }
}
if (!process.argv.includes('--check')) {
  rmSync('public',{recursive:true,force:true})
  for(const {folder,output,local} of planned) {
    mkdirSync(output,{recursive:true})
    for(const file of shared) copyFileSync(file,join(output,file))
    if(url && folder==='.') writeFileSync(join(output,'config.js'),'globalThis.ATLAS_CONFIG='+JSON.stringify({url,key})+';\n')
    for(const file of local) copyFileSync(join(folder,file),join(output,file))
  }
}
