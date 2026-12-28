async function startAtlas(){
  if(atlasAPI.configured){
    document.getElementById('officeLink').hidden=false
    const status=document.getElementById('loadCatalog')
    status.hidden=false
    try {
      const rows=await atlasAPI.rpc('catalog')
      if(rows!==null){
        if(!Array.isArray(rows))throw Error()
        const clean=rows.map(r=>{
          if(!['papers','events','patents','sis'].includes(r.type)||!Array.isArray(r.staff)||
             !r.staff.every(k=>Object.hasOwn(people,k))||!Number.isInteger(r.year)||!r.ru||
             (r.type==='papers'&&r.doi?!/^10\.\d{4,9}\/[^\s"<>?#]+$/.test(r.doi):!/^https:\/\//.test(r.source)))throw Error()
          for (const [field,x] of Object.entries(r)){
            if(field==='staff'||field==='year')continue
            if(field==='checks'){
              if(!x||typeof x!=='object'||Array.isArray(x))throw Error()
              for(const k of ['author','scopus','wos','retraction'])if(x[k]&&!/^https:\/\/[^\s"<>]+$/.test(x[k]))throw Error()
              continue
            }
            if(field.startsWith('proof')&&!/^https:\/\/[^\s"<>]+$/.test(x))throw Error()
            if(field==='indexes'&&!/^(-|S?W?K?O?)$/.test(x))throw Error()
            if(typeof x!=='string'||/[<>]/.test(x)||(['source','ouci','journal','topic','doi'].includes(field)&&x.includes('"')))throw Error()
          }
          return r
        })
        papers.splice(0,papers.length,...clean.filter(r=>r.type==='papers'))
        activity.splice(0,activity.length,...clean.filter(r=>r.type!=='papers'))
      }
      status.hidden=true
    }catch{
      status.textContent='Не удалось загрузить каталог. '
      const retry=document.createElement('button')
      retry.className='link';retry.textContent='Повторить';retry.onclick=()=>location.reload()
      status.append(retry)
      return
    }
  }
  runAtlas()
}
startAtlas()
