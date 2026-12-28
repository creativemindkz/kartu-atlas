'use strict'
const AtlasIndex=(()=>{
 const names={S:'Scopus',W:'Web of Science',K:'КОКСНВО (ККСОН)',O:'Другая база'}
 const key=s=>String(s||'').trim().replace(/\s+/g,' ').toLowerCase()
 const aliases={
   'trudy universiteta':'Труды Университета',
   'bulletin of the karaganda university “biology medicine geography series”':'Вестник Карагандинского университета. Серия «Биология. Медицина. География»'
 }
 const journal=name=>Object.keys(sources).find(x=>key(x)===key(name)||x===aliases[key(name)])
 const defaults=name=>sources[journal(name)]?.[0]||''
 const codes=p=>p.journal?[...(p.indexes==='-'?'':p.indexes||defaults(p.journal))]:[]
 const label=(p,k)=>k==='O'?p.otherIndex:names[k]
 const doi=s=>String(s||'').trim().replace(/^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)/i,'')
 return {names,journal,defaults,codes,label,doi}
})()
