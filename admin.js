'use strict'
const el=id=>document.getElementById(id)
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const roles={admin:'Администратор',teacher:'Преподаватель',master:'Магистрант',phd:'Докторант'}
const kinds={papers:'Статья',patents:'Патент',sis:'Свидетельство СИС',events:'Конференция'}
const stages={draft:'Черновик',review:'На проверке',returned:'На доработке',published:'Опубликовано',archived:'В архиве'}
const acts={assign:'Назначить ответственного',save:'Сохранить черновик',submit:'На проверку',publish:'Опубликовать',return:'Вернуть на доработку',archive:'Снять с публикации и убрать в архив',restore:'Вернуть в черновики',init:'Импортировать каталог',account:'Сохранить доступ',policy:'Сохранить порядок публикации'}
const past={watch:"Настройки Crossref сохранены",dismiss:"Рекомендация скрыта",verify:"Обновлены результаты проверки",assign:'Назначен ответственный',save:'Сохранён черновик',submit:'Отправлено на проверку',publish:'Опубликовано',return:'Возвращено на доработку',archive:'Перенесено в архив',restore:'Восстановлено',init:'Каталог загружен',account:'Доступ обновлён',policy:'Порядок публикации изменён'}
const options=(obj,value)=>Object.entries(obj).map(([k,v])=>'<option value="'+esc(k)+'"'+(value===k?' selected':'')+'>'+esc(v)+'</option>').join('')
const btn=(act,label,primary=false)=>'<button type="button" data-action="'+act+'" class="'+(primary?'primary':'')+'">'+esc(label)+'</button>'
const staff=Object.fromEntries(Object.entries(people).sort((a,b)=>a[1][0].localeCompare(b[1][0],'ru')).map(([id,[name]])=>[id,name]))
const senior=role=>['admin','teacher'].includes(role)
let state,token,expiry,tab='items',onSubmit,busy=false
const admin=()=>state.me.level==='admin'
const change=(op,payload)=>atlasAPI.rpc('change',{op,payload},token)
el('department').textContent=unit.unit
el('status').innerHTML=options({'':'Все статусы',...stages})
if(atlasAPI.configured)el('login').hidden=false
else el('instructions').textContent='Кафедра ещё не подключила базу учётных записей. Публичный каталог доступен без входа.'
function flash(text='',error=false){
 el('flash').className=error?'error':''
 el('flash').textContent=text
}
function leave(reason=''){
 const old=token
 clearTimeout(expiry)
 token=state=onSubmit=null
 if(el('dialog').open)el('dialog').close()
 for(const id of ['person','role','info','tabs','list','fields','flash','formError'])el(id).replaceChildren()
 el('workspace').hidden=el('logout').hidden=true
 el('gate').hidden=false
 el('login').reset()
 el('query').value=el('status').value=''
 el('authError').textContent=reason
 if(old)atlasAPI.request('/auth/v1/logout?scope=local',{},old).catch(()=>{})
}
el('logout').onclick=()=>leave()
window.addEventListener('pagehide',()=>{if(token)leave()})
async function execute(work){
 if(busy)return
 busy=true
 flash()
 el('authError').textContent=el('formError').textContent=''
 for(const b of document.querySelectorAll('button'))b.disabled=true
 try{await work()}
 catch(e){
   if(e.expired)leave('Сеанс завершён. Войдите повторно или уточните права у администратора.')
   else if(el('dialog').open)el('formError').textContent=e.message
   else if(!state)el('authError').textContent=e.message
   else flash(e.message,true)
 }finally{busy=false;for(const b of document.querySelectorAll('button'))b.disabled=false}
}
el('login').onsubmit=e=>{
 e.preventDefault()
 execute(async()=>{
  const body=Object.fromEntries(new FormData(el('login')))
  el('login').reset()
  const auth=await atlasAPI.request('/auth/v1/token?grant_type=password',body)
  token=auth.access_token
  expiry=setTimeout(()=>leave('Время сеанса истекло. Войдите снова.'),auth.expires_in*1000)
  tab='items'
  try{await refresh()}catch(err){leave(err.message)}
 })
}
el('refresh').onclick=()=>execute(refresh)
async function refresh(){
 const current=token
 const data=await atlasAPI.rpc('desk',{},current)
 if(current!==token)return
 state=data
 const m=state.me
 el('gate').hidden=true
 el('workspace').hidden=el('logout').hidden=false
 el('role').textContent=roles[m.level]+' · '+unit.short
 el('person').textContent=m.label
 el('info').textContent=admin()?'Материалы кафедры, проверка заявок и управление доступом.':
  m.level==='teacher'?(state.teachers_publish?'Вы можете публиковать свои работы и утверждать заявки подопечных.':'Публикацию утверждает администратор. Вы можете вернуть работу с замечанием.'):
  'Научный руководитель — '+(state.mentor||'не назначен')+'. Отправляйте готовые материалы на проверку.'
 const tabs={items:admin()?'Все материалы':'Мои материалы'}
 if(senior(m.level))tabs.review='На проверке · '+reviews().length
 if(admin())Object.assign(tabs,{accounts:'Пользователи',history:'История',policy:'Настройки'})
 if(senior(m.level))tabs.crossref='Crossref · '+state.suggestions.length
 tabs.profile='Мой аккаунт'
 if(!Object.hasOwn(tabs,tab))tab='items'
 el('tabs').innerHTML=Object.entries(tabs).map(([id,name])=>'<button data-tab="'+id+'">'+name+'</button>').join('')
 draw()
}
const reviews=()=>state.items.filter(r=>r.stage==='review'&&(admin()||r.owner_id!==state.me.id))
el('tabs').onclick=e=>{
 if(!e.target.dataset.tab)return
 tab=e.target.dataset.tab
 el('query').value=el('status').value=''
 flash();draw()
}
el('query').oninput=el('status').onchange=draw
function draw(){
 const listing=tab==='items'||tab==='review'
 for(const b of el('tabs').children)b.setAttribute('aria-current',String(tab===b.dataset.tab))
 el('add').hidden=!state.initialized||!['items','accounts'].includes(tab)
 el('add').textContent=tab==='accounts'?'＋ Пользователь':'＋ Добавить материал'
 el('filters').hidden=!state.initialized||!(listing||tab==='accounts')
 el('status').hidden=tab!=='items'
 el('query').placeholder=tab==='accounts'?'Фамилия или почта':'Название, автор или номер'
 const q=el('query').value.trim().toLowerCase()
 const list=el('list')
 if(!state.initialized){
  list.innerHTML='<div class="block"><h3>Первый запуск</h3>'+(admin()?'<p>Перенесите из открытого каталога все материалы ('+(papers.length+activity.length)+'). После этого редактируйте их здесь. Импорт выполняется один раз.</p>'+btn('init',acts.init,true):'<p>Администратор ещё не загрузил каталог.</p>')+'</div>'
  return
 }
 if(listing){
  const rows=tab==='review'?reviews():state.items.filter(r=>(admin()||r.owner_id===state.me.id)&&(!el('status').value||r.stage===el('status').value))
  list.innerHTML=rows.filter(r=>[r.by,...Object.values(r.work),...r.work.staff.map(k=>staff[k])].join(' ').toLowerCase().includes(q)).map(r=>{
   const d=r.work
   const edit=admin()||(r.owner_id===state.me.id&&!['archived','review'].includes(r.stage))
   const publish=['draft','review','returned'].includes(r.stage)&&(admin()||(state.teachers_publish&&state.me.level==='teacher'))
   return '<article data-id="'+r.id+'"><div><div class="badges"><span class="tag '+r.stage+'">'+stages[r.stage]+'</span>'+kinds[d.type]+' · '+d.year+(r.visible&&r.stage!=='published'?' · На сайте предыдущая версия':'')+'</div><h3>'+esc(d.ru)+'</h3><div class="sub">'+esc(r.by)+' · '+esc(d.doi||d.number||d.topic)+'</div>'+(r.note?'<p class="note">'+esc(r.note)+'</p>':'')+'</div><div class="actions">'+btn('view','Открыть')+(edit&&r.stage!=='archived'?btn('edit','Изменить'):'')+
    (r.owner_id===state.me.id&&['draft','returned'].includes(r.stage)&&!publish?btn('submit','На проверку',true):'')+
    (publish?btn('publish','Опубликовать',true):'')+'</div></article>'
  }).join('')
 }else if(tab==='accounts'){
  list.innerHTML=state.accounts.filter(a=>(a.label+' '+a.email).toLowerCase().includes(q)).map(a=>'<article data-id="'+a.id+'"><div><div class="badges"><span class="tag '+(a.enabled?'published':'returned')+'">'+(a.enabled?'Активен':'Доступ закрыт')+'</span>'+roles[a.level]+'</div><h3>'+esc(a.label)+'</h3><div class="sub">'+esc(a.email)+(a.supervisor?' · Руководитель — '+esc(state.accounts.find(x=>x.id===a.supervisor)?.label):'')+'</div></div>'+(a.id===state.me.id?'<small>Ваш аккаунт</small>':btn('account','Изменить доступ'))+'</article>').join('')
 }else if(tab==='history'){
  list.innerHTML=state.history.map(x=>'<div class="block"><div class="sub">'+new Date(x.at).toLocaleString('ru-RU')+' · '+esc(x.label)+'</div><strong>'+past[x.action]+'</strong> · '+esc(x.summary)+'</div>').join('')
 }else if(tab==='crossref'){
  const w=state.watch
  list.innerHTML='<div class="block"><h3>Новые статьи по ORCID</h3><p class="hint">'+
   (w?'ORCID '+esc(w.orcid)+(w.checked?' · Последняя проверка '+new Date(w.checked).toLocaleString('ru-RU'):' · Первая проверка ещё не выполнялась.')+
    (w.failed?' Не удалось получить обновления.':''):'Укажите свой ORCID для поиска статей. Найденные работы публикуются только после вашего подтверждения.')+
   '</p>'+btn('watch',w?'Настроить поиск':'Указать ORCID')+'</div>'+
   state.suggestions.map(x=>'<article data-id="'+x.id+'"><div><h3>'+esc(x.title)+'</h3><small>'+esc(x.doi)+'</small></div><div class="actions">'+btn('dismiss','Не моя работа')+btn('importDoi','В черновик',true)+'</div></article>').join('')
 }else if(tab==='profile'){
  list.innerHTML='<div class="block"><h3>'+esc(state.me.label)+'</h3><p>'+roles[state.me.level]+'</p>'+btn('password','Сменить пароль')+'</div>'
 }else if(tab==='policy'){
  list.innerHTML='<div class="block"><h3>Кто публикует материалы</h3><p>Сейчас '+(state.teachers_publish?'преподаватели могут публиковать свои работы и одобрять заявки подопечных.':'все публикации утверждают администраторы.')+'</p><p>Магистранты и докторанты всегда направляют работы на проверку. Черновики остаются в кабинете.</p>'+btn('policy','Изменить порядок')+'</div>'
 }
 if(!list.innerHTML)list.innerHTML='<div class="block">'+(q||(!el('status').hidden&&el('status').value)?'По вашему запросу ничего не найдено.':tab==='review'?'Сейчас нет заявок на проверку.':'Пока нет записей.')+'</div>'
}
function dialog(title,html,submit,handler){
 el('dialogTitle').textContent=title
 el('fields').innerHTML=html
 el('formError').textContent=''
 el('confirm').hidden=!submit
 el('confirm').textContent=submit||''
 onSubmit=handler
 if(!el('dialog').open)el('dialog').showModal()
 el('dialog').scrollTop=0
}
el('dialog').onclose=()=>{el('fields').replaceChildren();onSubmit=null}
el('cancel').onclick=()=>el('dialog').close()
el('dialog').oncancel=e=>{if(busy)e.preventDefault()}
el('editor').onsubmit=e=>{
 e.preventDefault()
 if(!onSubmit)return
 const form=new FormData(e.target)
 execute(async()=>{
  const [op,payload]=onSubmit(form)
  if(op==='password'){
   await atlasAPI.request('/auth/v1/user',payload,token,18000,'PUT')
   leave('Пароль изменён. Войдите с новым паролем.')
   return
  }
  await change(op,payload)
  el('dialog').close()
  if(op==='save'){tab='items';el('query').value=el('status').value=''}
  await refresh()
  flash(past[op])
  window.scrollTo(0,0)
 })
}
const input=(key,title,value='',type='text',required=true,extra='')=>'<label>'+title+'<input name="'+key+'" type="'+type+'" value="'+esc(value)+'" '+(required?'required':'')+' '+extra+'></label>'
const select=(key,title,values,value,extra='')=>'<label>'+title+'<select name="'+key+'" '+extra+'>'+options(values,value)+'</select></label>'
const pair=(a,b)=>'<div class="pair">'+a+b+'</div>'
function accountForm(a={}){
 const mentors=Object.fromEntries(state.accounts.filter(x=>x.enabled&&senior(x.level)&&x.id!==a.id).map(x=>[x.id,x.label]))
 dialog(a.id?'Права пользователя':'Добавить пользователя',
   '<p class="hint">Укажите подтверждённый адрес учётной записи Supabase Auth. Пароли в кабинете не хранятся.</p>'+
   input('email','Электронная почта',a.email,'email',true,a.id?'readonly':'')+
   input('label','Фамилия, имя и отчество',a.label,'text',true,'minlength="2" maxlength="140"')+
   select('level','Уровень доступа',roles,a.level||'master')+'<div id="binding"></div>'+
   '<label class="tick"><input name="enabled" type="checkbox" '+(a.enabled!==false?'checked':'')+'>Разрешить доступ</label>',
   acts.account,f=>['account',{...Object.fromEntries(f),enabled:f.has('enabled'),revision:a.revision||0,id:a.id||null}])
 const level=el('editor').elements.level
 level.onchange=()=>{
   el('binding').innerHTML=senior(level.value)?
    select('staff_code','Профиль ППС',{'':'Без привязки',...staff},a.staff_code,level.value==='teacher'?'required':'')+
    (level.value==='admin'?'<p class="note">Администратор получает доступ ко всем материалам, включая черновики, и может менять права других пользователей.</p>':''):
    select('supervisor','Научный руководитель',{'':'Выберите руководителя',...mentors},a.supervisor,'required')
 }
 level.onchange()
}
const titles={ru:'Название',year:'Год',topic:'Тематика или вид участия',title:'Название на языке оригинала',authors:'Все авторы или участники',journal:'Журнал',issue:'Том, выпуск, страницы',doi:'DOI',source:'Ссылка на источник',sourceLabel:'Название источника',number:'Номер',date:'Дата',location:'Место проведения',note:'Примечание',ouci:'Ссылка OUCI'}
function fields(type,d){
 const field=(k,required=true,kind='text',extra='')=>input(k,titles[k]+(required?'':' (необязательно)'),d[k],kind,required,extra)
 if(type==='papers')return paperFields(d)
 const date=d.date?.split('.').reverse().join('-')
 return pair(type==='events'?field('location',false):field('number'),input('date','Дата (необязательно)',date,'date',false))+
  field('authors',false)+field('source',true,'url','placeholder="https://…"')+field('sourceLabel')+field('note',false)
}
function material(r={}){
 const d=r.work||{type:'papers',year:new Date().getFullYear(),staff:state.me.staff_code?[state.me.staff_code]:[]}
 dialog(r.id?'Изменить материал':'Новый материал',
  (r.visible?'<p class="note">До подтверждения правок в каталоге останется прежняя версия.</p>':'')+
  pair(select('type','Вид материала',kinds,d.type),input('year','Год',d.year,'number',true,'min="1801" max="'+(new Date().getFullYear()+1)+'"'))+
  input('ru','Название на русском языке',d.ru)+input('topic','Тематика или вид участия',d.topic)+
  '<details><summary id="totalStaff">Преподаватели кафедры</summary><div class="checklist">'+
  Object.entries(staff).map(([key,name])=>'<label><input type="checkbox" name="staff" value="'+key+'" '+(d.staff.includes(key)?'checked':'')+'>'+esc(name)+'</label>').join('')+'</div></details>'+
  '<div class="stack" id="specific">'+fields(d.type,d)+'</div>',acts.save,f=>{
    const data=Object.fromEntries([...f].map(([k,v])=>[k,v.trim()]).filter(([,v])=>v))
    data.staff=f.getAll('staff')
    data.year=Number(data.year)
    if(data.type==='events')data.id=d.id||crypto.randomUUID()
    if(data.date)data.date=data.date.split('-').reverse().join('.')
    if(data.type==='papers')preparePaper(data,f)
    return ['save',{id:r.id,revision:r.revision||0,data}]
  })
 const countStaff=()=>el('totalStaff').textContent='Преподаватели кафедры · '+el('editor').querySelectorAll('[name=staff]:checked').length
 el('fields').querySelector('details').onchange=countStaff;countStaff()
 const kind=el('editor').elements.type
 const year=el('editor').elements.year
 year.oninput=()=>year.dataset.changed='yes'
 const variants=new Map()
 let lastKind=d.type
 const wire=()=>{
  if(kind.value==='papers')wirePaper(variants.get('papers')||d)
  const topic=el('editor').elements.topic
  topic.placeholder=({papers:'Например, биотехнология',patents:'Изобретение или полезная модель',sis:'Например, электронный учебник',events:'Например, устный доклад'})[kind.value]
 }
 wire()
 kind.onchange=()=>{
  const values=Object.fromEntries(new FormData(el('editor')))
  values.indexes=[...el('specific').querySelectorAll('[name=baseCode]:checked')].map(x=>x.value).join('')||'-'
  if(values.date)values.date=values.date.split('-').reverse().join('.')
  variants.set(lastKind,values)
  lastKind=kind.value
  el('specific').innerHTML=fields(lastKind,variants.get(lastKind)||{})
  wire()
 }
}
function preview(r,actions=true){
 const d=r.work
 const details=Object.entries(titles).filter(([k])=>d[k]).map(([k,label])=>{
  const value=esc(d[k])
  let href=['source','ouci'].includes(k)?d[k]:k==='doi'?'https://doi.org/'+d[k]:null
  return '<dt>'+label+'</dt><dd>'+(href&&href.startsWith('https://')?'<a href="'+esc(href)+'" target="_blank" rel="noopener noreferrer">'+value+'</a>':value)+'</dd>'
 }).join('')
 const categories=d.type==='papers'?'<dt>Разделы статьи</dt><dd>'+ (AtlasIndex.codes(d).map(k=>{
    const name=esc(AtlasIndex.label(d,k))
    return d['proof'+k]?'<a href="'+esc(d['proof'+k])+'" target="_blank" rel="noopener noreferrer">'+name+'</a>':name
 }).join(' · ')||'Без отметок')+'</dd>':''
 const controls=(admin()&&r.stage==='published'&&d.type==='papers'?btn('verify','Проверить статью'):'')+(admin()&&r.stage==='published'&&teachersFor(r).length?btn('assign',acts.assign):'')+
  (r.stage==='review'&&(admin()||r.owner_id!==state.me.id)?btn('return',acts.return):'')+
  (admin()?r.stage==='archived'?btn('restore',acts.restore):btn('archive','В архив'):'')
 return '<div class="sub">'+kinds[d.type]+' · '+esc(r.by)+'</div><dl>'+details+categories+
  (d.staff.length?'<dt>Преподаватели</dt><dd>'+esc(d.staff.map(k=>staff[k]).join(', '))+'</dd>':'')+'</dl>'+
  (r.note?'<div class="note">'+esc(r.note)+'</div>':'')+(actions?'<div class="actions" data-id="'+r.id+'">'+controls+'</div>':'')
}
const teachersFor=r=>state.accounts.filter(a=>a.enabled&&a.level==='teacher'&&r.work.staff.includes(a.staff_code))
function action(op,id){
 if(!state||busy)return
 if(op==='password')return dialog('Сменить пароль',
  input('pass','Новый пароль','','password',true,'autocomplete="new-password" minlength="12"')+
  input('repeat','Повторите пароль','','password',true,'autocomplete="new-password" minlength="12"'),'Изменить пароль',f=>{
    if(f.get('pass')!==f.get('repeat'))throw Error('Пароли не совпадают')
    return ['password',{password:f.get('pass')}]
  })
 if(op==='watch')return dialog('Поиск в Crossref','<p class="hint">После активации расписания раз в неделю в Crossref передаётся ваш публичный ORCID. Отображаются до 100 недавно обновлённых статей. Очистите поле, чтобы отключить поиск и удалить рекомендации.</p>'+input('orcid','ORCID',state.watch?.orcid,'text',false,'placeholder="0000-0000-0000-000X"'),'Сохранить',f=>{
   const orcid=f.get('orcid').trim().replace(/^https?:\/\/orcid.org\//i,'').toUpperCase()
   if(orcid){
    if(!/^\d{4}-\d{4}-\d{4}-\d{3}[0-9X]$/.test(orcid))throw Error('Проверьте формат ORCID')
    const digits=orcid.replaceAll('-','')
    const check=(12-[...digits.slice(0,-1)].reduce((sum,d)=>(sum+Number(d))*2,0)%11)%11
    if((check===10?'X':String(check))!==digits.at(-1))throw Error('Проверьте цифры ORCID')
   }
   return ['watch',{orcid}]
  })
 if(op==='dismiss')return dialog('Скрыть рекомендацию','<p>Статья больше не будет предложена вам. Каталог не изменится.</p>','Скрыть',()=>['dismiss',{id}])
 if(op==='importDoi'){
   const suggestion=state.suggestions.find(x=>x.id===id)
   material()
   el('editor').elements.doi.value=suggestion.doi
   el('fetchDoi').click()
   return
 }
 if(op==='account')return accountForm(state.accounts.find(a=>a.id===id))
 if(op==='policy')return dialog('Публикация материалов',select('allow','Кто может публиковать',{false:'Только администраторы',true:'Администраторы и преподаватели'},String(state.teachers_publish)),acts.policy,f=>['policy',{allow:f.get('allow')==='true'}])
 if(op==='init')return dialog('Импорт каталога','<p>В базу будут добавлены открытые материалы и коды преподавателей. Повторный импорт отключён.</p>',acts.init,()=>['init',{staff:Object.keys(people),records:[...papers.map(x=>({...x,type:'papers'})),...activity]}])
 const r=state.items.find(x=>x.id===id)
 if(!r)return
 if(op==='assign')return dialog(acts.assign,'<p class="hint">Преподаватель получит право редактировать эту публикацию. Остальные работы останутся без изменений.</p>'+select('responsible','Преподаватель из числа авторов',Object.fromEntries(teachersFor(r).map(a=>[a.id,a.label])),r.owner_id),acts.assign,f=>[op,{id,revision:r.revision,responsible:f.get('responsible')}])
 if(op==='verify')return verifyArticle(r)
 if(op==='edit')return material(r)
 if(op==='view')return dialog('Карточка материала',preview(r))
 const note=op==='return'?'<label>Что исправить<textarea name="note" required maxlength="1500" rows="4"></textarea></label>':''
 const explanation={publish:'Эти сведения станут видны всем посетителям каталога.',submit:'До решения проверяющего редактирование будет закрыто.',archive:'Запись исчезнет из каталога. Её можно восстановить в черновики.',restore:'Запись останется скрытой до публикации.'}
 dialog(acts[op],'<p class="hint">'+(explanation[op]||'')+'</p>'+(op==='publish'?preview(r,false):'<h3>'+esc(r.work.ru)+'</h3>')+note,
  acts[op],f=>[op,{id,revision:r.revision,note:f.get('note')}])
}
el('add').onclick=()=>tab==='accounts'?accountForm():material()
for(const id of ['list','fields'])el(id).addEventListener('click',e=>{
 const button=e.target.closest('[data-action]')
 if(button)action(button.dataset.action,button.closest('[data-id]')?.dataset.id)
})
