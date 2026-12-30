'use strict';
function runAtlas(){
const safeValue=x=>String(x).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const $ = id => document.getElementById(id)
const paths={
 bookmark:'<path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4.5L5 21V4a1 1 0 0 1 1-1Z"/>',
 search:'<circle cx="10.5" cy="10.5" r="7.6"/><path d="m16 16 5 5"/>',
 file:'<path d="M13 2H5a1 1 0 0 0-1 1v18a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1V9zM13 2v7h7M8 13h8M8 17h6M8 9h1"/>',
 users:'<circle cx="9" cy="8" r="3.6"/><path d="M2 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M16 4.6a3.6 3.6 0 0 1 0 6.8M18.5 14.5Q22 15 22 20"/>',
 book:'<path d="M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15"/>',
 sliders:'<path d="M3 6h4m4 0h10M3 12h11m4 0h3M3 18h3m4 0h11"/><circle cx="9" cy="6" r="2"/><circle cx="16" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
 sort:'<path d="M4 5h16M4 12h11M4 19h6"/>',
 list:'<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1" stroke-width="2.3"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
 link:'<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07L11.8 5.1M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.65-1.65"/>',
 quote:'<path d="M3 6h7v7q0 5-6 6v-3q3-1 3-3H3zM14 6h7v7q0 5-6 6v-3q3-1 3-3h-4z"/>',
 x:'<path d="m6 6 12 12M6 18 18 6"/>',
 copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M15 5V4q0-1-2-1H5q-2 0-2 2v8q0 2 2 2"/>'
}
const icon=k=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[k]+'</svg>'
document.querySelectorAll('[data-icon]').forEach(i=>i.outerHTML=icon(i.dataset.icon))
const types={all:'Все',papers:'Статьи',patents:'Патенты',sis:'СИС',events:'Конференции'}
const labels={papers:'Статья',patents:'Патент РК',sis:'СИС',events:'Конференция'}
const scopeNotes={all:'Подборка работ и выступлений ППС. Метки баз служат для отбора статей. Результаты проверки доступны в каждой карточке.',papers:'Фильтры показывают журналы по базам. В каждой карточке отдельно указан статус проверки статьи.',patents:'Патенты на изобретения и полезные модели. Указан год публикации.',sis:'Свидетельства о регистрации прав на объекты авторского права.',events:'Каждая работа показана отдельно. Публикация и научное руководство сами по себе не подтверждают выступление.'}
for(const id of ['brand','unit','scope','short','checked']) $(id).textContent=unit[id]
$('aboutTitle').textContent=unit.unit
$('footUnit').textContent=unit.short
$('aboutLink').textContent=unit.about
document.title=unit.brand+' · '+unit.unit
$('logo').src=$('favicon').href=unit.logo
document.documentElement.style.setProperty('--banner','url('+unit.banner+')')
document.querySelectorAll('.roster').forEach(a=>a.href=unit.roster)
$('contacts').textContent=[unit.address,unit.email,unit.phone].filter(Boolean).join(' · ')
$('unitLink').innerHTML=outside(unit.homepage,'Страница на сайте КарТУ')
const records=[...papers.map(p=>({...p,type:'papers',key:p.doi||'url-'+p.source})),...activity.map(p=>({...p,key:p.type+'-'+(p.number||p.id)}))].sort((a,b)=>b.year-a.year)
const members=key=>records.filter(p=>p.staff.includes(key))
const names=Object.keys(people).sort((a,b)=>people[a][0].localeCompare(people[b][0],'ru'))
const short=k=>{const [s,...ns]=people[k][0].split(' ');return s+' '+ns.map(x=>x[0]+'.').join(' ')}
const normalize=s=>s.toLowerCase().replaceAll('ё','е').replace(/[^а-яa-z0-9әіөғқұүһңπ]+/gi,' ').trim()
const unique=key=>[...new Set(papers.map(p=>p[key]))]
const journals=unique('journal').sort((a,b)=>a.localeCompare(b,'ru'))
const plural=(n,forms)=>forms[n%100>10&&n%100<20?2:n%10===1?0:n%10>1&&n%10<5?1:2]
const dbNames={S:'Scopus',W:'WoS',K:'КОКСНВО',O:'Другие'}
let base=''
const dbCodes=AtlasIndex.codes
const tags=p=>dbCodes(p).map(k=>'<span class="tag tag'+k+'">'+safeValue(k==='O'?p.otherIndex:dbNames[k])+'</span>').join('')
const paperLink=p=>p.doi?'https://doi.org/'+p.doi:p.source
function outside(url,label){return '<a href="'+url+'" rel="noopener" target="_blank">'+label+'</a>'}
function journalInfo(p){
 if(p.indexes){
  const links=dbCodes(p).map(k=>outside(safeValue(p['proof'+k]),safeValue(AtlasIndex.label(p,k))))
  return '<div class="evidence">'+(links.length?'Разделы по данным автора · '+links.join(' · '):'Без отметок по базам')+'<p>Статус конкретной статьи смотрите в разделе проверки.</p></div>'
 }
 if(!Object.hasOwn(sources,p.journal))return '<div class="evidence">'+p.journal+' · Индексация не проверена</div>'
 const [codes,url,sub,list,wosSource]=sources[p.journal]
 const journalLabels=dbCodes(p).map(k=>dbNames[k]+(k==='W'&&sub?' ('+sub+')':'')).join(', ')||'Индексация не установлена'
 const coverage=p.journal==='Biology and Medicine'?'Scopus охватывал журнал в 2009–2016 годах. ':p.journal==='Open Access Macedonian Journal of Medical Sciences'?'Scopus охватывал журнал в 2014–2022 годах. ':''
 const articleSource=p.doi&&p.source?' · '+outside(safeValue(p.source),'Запись статьи'):''
 const note=p.checks?.scopus||p.checks?.wos?'Результаты проверки статьи приведены выше.':p.ouci?'В указателе OUCI для этой статьи отмечены Scopus и WoS. '+outside(p.ouci,'Проверить в OUCI')+(p.ouci.match(/4gzKXGm7|4zkgaXQl|4zdp5na9/)?' — найдите DOI в списке цитирующих работ.':''):'Отдельную запись статьи в Scopus или WoS пока не сверяли.'
 return '<div class="evidence"><b>Журнал</b> · '+journalLabels+'<br>'+outside(url,'Источник по журналу')+articleSource+(wosSource?' · '+outside(wosSource,'Источник по WoS'):'')+(list?' · '+outside(list,'Перечень КОКСНВО'):'')+'<p>'+coverage+note+'</p>'+(codes.includes('K')?'Принадлежность выпуска к перечню КОКСНВО нужно сверить по году и научному направлению.':'')+'</div>'
}
$('sourceTable').innerHTML=journals.filter(j=>Object.hasOwn(sources,j)).map(j=>'<div>'+outside(sources[j][1],j)+'<div class="marks">'+tags({journal:j})+'</div></div>').join('')
function baseBar(pool){
 $('bases').innerHTML=['','S','W','K',...(papers.some(p=>dbCodes(p).includes('O'))?['O']:[])].map(k=>'<button data-base="'+k+'" aria-pressed="'+(k===base)+'">'+(dbNames[k]||'Все')+' <b>'+pool.filter(p=>!k||dbCodes(p).includes(k)).length+'</b></button>').join('')
}
function method(){
 $('bodyModal').innerHTML='<button class="close" aria-label="Закрыть">'+icon('x')+'</button><h2 id="paperTitle">Откуда данные</h2>'+$('method').innerHTML+'<a href="#about" id="allSources">Все источники по журналам</a>'
 $('bodyModal').querySelector('.close').onclick=$('allSources').onclick=()=>$('paperModal').close()
 $('paperModal').showModal();$('paperModal').scrollTop=0
}
const index=records.map(p=>normalize([p.ru,p.title,p.authors,p.ouci?'OUCI':'',...dbCodes(p).flatMap(k=>[dbNames[k],AtlasIndex.label(p,k)]),p.journal,p.doi,p.year,p.topic,p.number,p.location,p.date,p.note,labels[p.type],...p.staff.flatMap(k=>[people[k][0],short(k),k,unit.aliases?.[k]])].join(' ')))
const option=(value,label)=>'<option value="'+safeValue(value)+'">'+safeValue(label)+'</option>'
$('author').innerHTML=option('','Все преподаватели')+names.map(k=>option(k,short(k))).join('')
$('journal').innerHTML=option('','Все журналы')+journals.map(j=>option(j,j)).join('')
function checks(id,field,values,items){
 $(id).innerHTML=values.map(v=>'<label class="check"><input type="checkbox" value="'+safeValue(v)+'">'+safeValue(v)+'<span>'+items.filter(p=>p[field]===v).length+'</span></label>').join('')
}
let favorites=new Set(),mode,limit=12,timer
try{favorites=new Set(JSON.parse(localStorage.getItem(unit.favorites)||'[]').filter(d=>records.some(p=>p.key===d)))}catch{}
function savedCount(){$('savedNum').hidden=!favorites.size;$('savedNum').textContent=favorites.size}
function notice(s){clearTimeout(timer);$('alert').textContent=s;timer=setTimeout(()=>$('alert').textContent='',2100)}
function syncAuthor(){
 if(types[mode])history.replaceState(null,'','#'+mode+($('author').value?'/'+$('author').value:''))
}
function reset(){
 base=""
 $('q').value=$('author').value=$('journal').value=''
 document.querySelectorAll('aside input').forEach(el=>el.checked=false)
 limit=12
}
function mobileFilters(visible){
 $('filterPane').classList.toggle('open',visible)
 $('filterToggle').setAttribute('aria-expanded',visible)
}
function route(){
 const hash=location.hash.slice(1).split('/')
 const query=types[mode]&&types[hash[0]]&&hash[0]!==mode?$('q').value:''
 mode=[...Object.keys(types),'authors','saved','about'].includes(hash[0])?hash[0]:'all'
 const selected=Object.hasOwn(people,hash[1])?hash[1]:''
 document.querySelectorAll('header a').forEach(a=>{
 const active=a.hash==='#'+(types[mode]?'all':mode)
 a.classList.toggle('active',active)
 if(active)a.setAttribute('aria-current','page');else a.removeAttribute('aria-current')
 })
 const isCatalog=!!types[mode]
 $('catalog').hidden=mode==='authors'||mode==='about'
 $('directory').hidden=mode!=='authors'
 $('aboutPanel').hidden=mode!=='about'
 $('controls').hidden=mode==='about'
 $('bases').hidden=mode!=='papers'
 $('journal').parentElement.hidden=mode!=='papers'
 $('categories').parentElement.hidden=!isCatalog
 $('explainer').textContent=scopeNotes[mode]||'Закладки сохраняются в этом браузере.'
 $('topicLabel').textContent=({events:'Участие',sis:'Вид объекта',patents:'Вид патента'})[mode]||'Тематика'
 const set=records.filter(p=>mode==='all'||mode==='saved'||p.type===mode)
 const values=key=>[...new Set(set.map(p=>p[key]))]
 checks('years','year',values('year').sort((a,b)=>b-a),set)
 checks('topics','topic',values('topic').sort(),set)
 reset()
 $('q').value=query
 $('author').value=selected
 mobileFilters(false);placeholder();render();window.scrollTo(0,0)
}
function placeholder(){
 const compact=window.innerWidth<620
 $('q').placeholder=mode==='authors'?'Поиск по имени или фамилии':mode==='papers'?(compact?'Название, автор или DOI':'Название, автор, журнал или DOI'):compact?'Поиск в каталоге':mode==='events'?'Конференция, город или участник':'Название, фамилия, DOI или номер документа'
}
const metadata=p=>p.type!=='papers'?'<div class="meta"><span class="year">'+(p.date||p.year)+'</span><span class="kind '+p.type+'">'+labels[p.type]+(p.number?' № '+p.number:'')+'</span><span>'+p.topic+'</span></div>':'<div class="meta"><span class="year">'+p.year+'</span>'+(mode==='papers'?'':'<span class="kind papers">Статья</span>')+'<span class="jname">'+p.journal+'</span><span class="marks">'+tags(p)+(p.ouci?'<span class="ouci">Статья в OUCI</span>':'')+'</span></div>'
const authorButtons=p=>!p.staff.length?(p.authors||''):p.staff.map(k=>'<button data-person="'+k+'" title="Все материалы преподавателя">'+short(k)+'</button>').join('<span>,</span>')
function card(p){
 const i=records.indexOf(p),saved=favorites.has(p.key),action=saved?'Убрать из избранного':'В избранное'
 return '<article class="paper">'+metadata(p)+'<button class="bookmark" data-save="'+i+'" aria-pressed="'+saved+'" aria-label="'+action+'" title="'+action+'">'+icon('bookmark')+'</button>'+
 (p.type==='events'&&p.note&&/^(saginov-|youth-)/.test(p.id)?'<small>'+(p.id.startsWith('youth-')?'Вклад молодежной науки · Казахстан-2050':'Сагиновские чтения')+'</small>':'')+'<h3><button data-read="'+i+'">'+p.ru+'</button></h3>'+(p.type==='papers'?ArticleStatus.render(p):'')+'<div class="bottom"><div class="by" aria-label="Преподаватели">'+icon('users')+authorButtons(p)+'</div>'+
 (p.type!=='papers'?'<div class="tools">'+outside(p.source,'Источник')+'<button class="cite" data-read="'+i+'">Подробнее</button></div></div></article>':'<div class="tools"><a class="doi" title="Открыть публикацию" target="_blank" rel="noopener" href="'+safeValue(paperLink(p))+'">'+icon('link')+(p.doi?'DOI':'Источник')+'</a><button class="cite" data-cite="'+i+'">'+icon('quote')+'Цитировать</button></div></div></article>')
}
function empty(fav=false){
 return '<div class="empty"><h3>'+(fav?'В избранном пока нет материалов':'Ничего не найдено')+'</h3><p>'+(fav?'Нажмите на значок закладки рядом с названием.':'Попробуйте другую фамилию или часть названия.')+'</p>'+(fav?'<a href="#all">Все материалы</a>':'<button class="link" data-clear>Сбросить поиск</button>')+'</div>'
}
function render(){
 savedCount()
 const words=normalize($('q').value.replace(/https?:\/\/(dx\.)?doi\.org\//i,'')).split(' ')
 if(mode==='about')return
 if(mode==='authors'){
 const peopleShown=names.filter(k=>words.every(w=>normalize(k+' '+people[k][0]+' '+short(k)+' '+(unit.aliases?.[k]||'')).includes(w)))
 $('dirCount').textContent='ППС · '+unit.short+' · '+peopleShown.length
 $('authorsList').innerHTML=peopleShown.map(k=>{
 const items=members(k)
 const links=Object.entries(types).slice(1).map(([kind,label])=>{
 const count=items.filter(p=>p.type===kind).length
 return count?'<a href="#'+kind+'/'+k+'">'+label+' '+count+'</a>':''
 }).join('')
 return '<article class="person">'+(items.length?'<button data-person="'+k+'">'+people[k][0]+'</button>':'<span>'+people[k][0]+'</span>')+'<div class="perType">'+(links||'<span>Нет в каталоге</span>')+'</div>'+outside(people[k][1],'Профиль КарТУ')+'</article>'
 }).join('')||empty()
 return
 }
 const checked=id=>[...document.querySelectorAll('#'+id+' :checked')].map(el=>el.value)
 const years=checked('years'),topics=checked('topics'),a=$('author').value,j=$('journal').value,fav=mode==='saved'
 const subset=records.filter((p,i)=>(!fav||favorites.has(p.key))&&(!a||p.staff.includes(a))&&(!j||p.journal===j)&&(!years.length||years.includes(String(p.year)))&&(!topics.length||topics.includes(p.topic))&&words.every(w=>index[i].includes(w)))
 $('categories').innerHTML=Object.entries(types).map(([kind,label])=>{
 const n=records.filter((p,i)=>(kind==='all'||p.type===kind)&&(!a||p.staff.includes(a))&&words.every(w=>index[i].includes(w))).length
 return '<a href="#'+kind+(a?'/'+a:'')+'" '+(kind===mode?'aria-current="page"':'')+'>'+label+'<b>'+n+'</b></a>'
 }).join('')
 const pool=subset.filter(p=>mode==='all'||fav||p.type===mode)
 if(mode==='papers')baseBar(pool)
 const result=pool.filter(p=>!base||dbCodes(p).includes(base))
 if($('sort').value==='old')result.reverse()
 if($('sort').value==='name')result.sort((p,q)=>p.ru.localeCompare(q.ru,'ru'))
 const chips=[...years,...topics,a&&short(a),j].filter(Boolean)
 $('chips').innerHTML=chips.map((s,i)=>'<button data-remove="'+i+'">'+safeValue(s)+' ×</button>').join('')
 $('chips').querySelectorAll('button').forEach((button,i)=>button.onclick=()=>{
 if(chips[i]===j)$('journal').value=''
 else if(a&&short(a)===chips[i])$('author').value=''
 else [...document.querySelectorAll('aside input')].find(x=>x.value===chips[i]).checked=false
 refresh()
 })
 $('sectionTitle').innerHTML=(fav?'Избранное':base||chips.length||$('q').value.trim()?'Найдено':mode==='all'?'Все материалы':types[mode])+' <span>'+result.length+'</span>'
 $('items').innerHTML=result.slice(0,limit).map(card).join('')||empty(fav&&!favorites.size)
 ;[...$('items').querySelectorAll('article.paper')].forEach((node,i)=>ArticleStatus.bind(node,result[i]))
 $('more').hidden=result.length<=limit
 $('showResults').textContent='Показать ('+result.length+')'
}
function refresh(){syncAuthor();limit=12;render()}
function detail(i,cite){
 const p=records[i]
 if(p.type!=='papers'){
 const role=p.type==='events'&&p.topic==='Научное руководство'?'Научный руководитель':p.type==='events'&&p.topic!=='Публикация в сборнике'?'Участники из числа ППС':'Авторы из числа ППС'
 $('bodyModal').innerHTML='<button class="close" aria-label="Закрыть">'+icon('x')+'</button>'+metadata(p)+'<h2 id="paperTitle">'+p.ru+'</h2>'+(p.location?'<p>'+p.location+'</p>':'')+(p.note?'<p>'+p.note+'</p>':'')+(p.authors && p.staff.length?'<h3>Все участники</h3><p>'+p.authors+'</p>':'')+'<h3>'+(p.staff.length?role:'Участники')+'</h3><div class="by">'+authorButtons(p)+'</div><h3>Источник</h3>'+outside(p.source,p.sourceLabel)+(p.type==='patents'?'<p>Название сокращено. Год указан по публикации в источнике. Сведения о правообладателе и действии патента не проверялись.</p>':'')
 $('bodyModal').querySelector('.close').onclick=()=>$('paperModal').close()
 $('paperModal').showModal();$('paperModal').scrollTop=0
 return
 }
 const doi=paperLink(p)
 const citation=p.authors+' ('+p.year+'). '+p.title.replace(/[.]$/,'')+'. '+p.journal+', '+p.issue+'. '+doi
 $('bodyModal').innerHTML='<button class="close" aria-label="Закрыть">'+icon('x')+'</button>'+metadata(p)+'<h2 id="paperTitle">'+(cite?'Цитирование':p.ru)+'</h2>'+
 ArticleStatus.render(p)+(cite?'':(p.title===p.ru?'':'<p>'+p.title+'</p>')+journalInfo(p)+(p.staff.length?'<h3>Преподаватели</h3><div class="by">'+authorButtons(p)+'</div>':'')+'<h3>Все авторы</h3><p>'+p.authors+'</p><h3>Тематика</h3><p>'+p.topic+'</p><h3>Библиографическая ссылка</h3>')+
 '<p class="citation">'+citation+'</p><div class="dialogActions"><button class="blue" id="copy">'+icon('copy')+'Копировать запись</button><a target="_blank" class="outline" rel="noopener" href="'+doi+'">Открыть статью</a></div>'
 $('bodyModal').querySelector('.close').onclick=()=>$('paperModal').close()
 ArticleStatus.bind($('bodyModal'),p)
 $('copy').onclick=async()=>{
 try{await navigator.clipboard.writeText(citation);$('copy').textContent='Скопировано'}
 catch{const range=document.createRange();range.selectNodeContents(document.querySelector('.citation'));const sel=getSelection();sel.removeAllRanges();sel.addRange(range);$('copy').textContent=document.execCommand('copy')?'Скопировано':'Выделено для копирования'}
 }
 $('paperModal').showModal();$('paperModal').scrollTop=0
}
$('paperModal').onclick=e=>{if(e.target===$('paperModal'))$('paperModal').close()}
function jump(){window.scrollTo({top:Math.max(0,$('search').getBoundingClientRect().top+window.scrollY-20)})}
document.addEventListener('click',e=>{
 const b=e.target.closest('button')
 if(!b)return
 const d=b.dataset
 if('method' in d){method();return}
 if('base' in d){base=d.base;refresh();$('bases').querySelector('[data-base="'+base+'"]').focus({preventScroll:true});return}
 if('clear' in d){reset();refresh()}
 if('person' in d){
 $('paperModal').close()
 $('q').value='';history.pushState(null,'','#all/'+d.person);route()
 }
 if('read' in d||'cite' in d)detail(d.read??d.cite,'cite' in d)
 if('save' in d){
 const doi=records[d.save].key,was=favorites.has(doi)
 if(was)favorites.delete(doi);else favorites.add(doi)
 try{localStorage.setItem(unit.favorites,JSON.stringify([...favorites]));notice(was?'Удалено из избранного':'Добавлено в избранное')}catch{notice('Изменение сохранено до перезагрузки страницы')}
 render();document.querySelector('[data-save="'+d.save+'"]')?.focus({preventScroll:true})
 }
})
$('filterToggle').onclick=()=>{mobileFilters(true);$('filterPane').scrollIntoView({block:'start'})}
$('showResults').onclick=()=>{mobileFilters(false);jump()}
$('reset').onclick=()=>{reset();refresh()}
$('sort').onchange=refresh
$('filterPane').onchange=refresh
$('q').oninput=refresh
$('search').onsubmit=e=>{e.preventDefault();refresh();mobileFilters(false);$('q').blur();jump()}
$('more').onclick=()=>{limit+=12;render()}
for(const id of ['list','grid'])$(id).onclick=()=>{
 $('items').classList.toggle('grid',id==='grid')
 for(const k of ['list','grid'])$(k).setAttribute('aria-pressed',id===k)
}
document.querySelector('header').addEventListener('click',e=>{
 const link=e.target.closest('a')
 if(link?.hash==='#all')$('q').value=''
 if(link&&link.hash===location.hash)route()
})
window.addEventListener('hashchange',route)
window.addEventListener('resize',placeholder)
route()

}
