// Only a publishable key may be used in the static client.
const atlasAPI = (() => {
  const {url,key}=globalThis.ATLAS_CONFIG || {}
  const configured=Boolean(url&&key)
  async function request(path,body,token,timeout=18000,method='POST') {
    if(!configured) throw Error('Доступ к базе ещё не подключён')
    const headers={'Content-Type':'application/json', apikey:key}
    if(token) headers.Authorization='Bearer '+token
    const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),timeout)
    try {
      const r=await fetch(url+path,{method,headers,body:JSON.stringify(body),signal:controller.signal,cache:'no-store',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer'})
      const raw=await r.text()
      let data
      try { data=raw?JSON.parse(raw):null } catch { throw Error('Нет ответа от базы. Проверьте подключение.') }
      if(!r.ok){
        let msg=path.startsWith('/auth/')?'Проверьте почту и пароль.':data?.code==='P0001'?data.message:'Не удалось выполнить запрос. Проверьте данные и доступ.'
        if(r.status===429)msg='Слишком много попыток. Попробуйте позже.'
        const err=Error(msg)
        err.expired=token && (r.status===401 || /доступ закрыт|нет доступа/i.test(msg))
        throw err
      }
      return data
    } catch(e) {
      if(e.name==='AbortError'||e instanceof TypeError)throw Error('Нет связи с базой. Проверьте подключение и обновите список.')
      throw e
    } finally {clearTimeout(timer)}
  }
  return {configured,request,rpc:(fn,body={},token)=>request('/rest/v1/rpc/atlas_'+fn,body,token)}
})()
