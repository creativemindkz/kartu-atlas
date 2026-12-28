'use strict'
function paperFields(d){
 const names=AtlasIndex.names
 return '<section class="lookup">'+input('doi','DOI или ссылка doi.org',d.doi,'text',false,'placeholder="10.3390/molecules31172958"')+
  '<button type="button" id="fetchDoi">Заполнить по DOI</button><p id="doiResult" class="hint" role="status">Crossref заполнит пустые поля. Можно заполнить всё вручную.</p></section>'+
  input('source','Ссылка на публикацию (обязательна без DOI)',d.source,'url',false,'placeholder="https://…"')+
  input('title','Оригинальное название (если отличается)',d.title,'text',false)+input('authors','Все авторы',d.authors)+
  input('journal','Журнал',d.journal,'text',true,'list="journals" placeholder="Выберите из списка или введите название"')+
  '<datalist id="journals">'+Object.keys(sources).map(k=>'<option value="'+esc(k)+'"></option>').join('')+'</datalist>'+
  input('issue','Том, выпуск, страницы или номер статьи',d.issue)+
  '<fieldset class="categories"><legend>Разделы статьи</legend><p id="journalHint" class="hint"></p><div class="choices">'+
  Object.entries(names).map(([k,label])=>'<label class="tick"><input type="checkbox" value="'+k+'" name="baseCode">'+label+'</label>').join('')+
  '</div><div id="proofs" class="stack"></div><p class="hint">Можно выбрать несколько разделов. Без отметок статья останется в общем списке. Ссылки будут открыты посетителям.</p></fieldset>'+
  input('ouci','Ссылка OUCI (необязательно)',d.ouci,'url',false)
}
function wirePaper(d){
 const form=el('editor').elements, journal=form.journal
 const boxes=[...el('specific').querySelectorAll('[name=baseCode]')]
 const selected=()=>boxes.filter(b=>b.checked).map(b=>b.value).join('')
 const initial=AtlasIndex.journal(d.journal)||d.journal||''
 const saved={...d}
 function proofFields(){
  for(const field of el('proofs').querySelectorAll('input'))saved[field.name]=field.value
  const j=AtlasIndex.journal(journal.value)
  const standard=AtlasIndex.defaults(j)
  const codes=selected()
  const differs=codes!==standard
  el('journalHint').textContent=(j?'По справочнику журнала — '+[...standard].map(k=>AtlasIndex.names[k]).join(', ')+'. ':'Журнал можно добавить вручную. ')+(differs?'Укажите источники для этой статьи.':'Проверьте охват журнала за выбранный год.')
  el('proofs').innerHTML=differs?[...codes].map(k=>{
   const fallback=standard.includes(k)?(k==='K'&&sources[j][3]||sources[j][1]):''
   return (k==='O'?input('otherIndex','Название базы',saved.otherIndex,'text',true,'maxlength="60"'):'')+
    input('proof'+k,'Источник · '+AtlasIndex.names[k],saved['proof'+k]??fallback,'url',true,'placeholder="https://…"')
  }).join(''):''
 }
 function choose(codes){for(const box of boxes)box.checked=codes.includes(box.value);proofFields()}
 choose(AtlasIndex.codes(d))
 for(const b of boxes)b.onchange=proofFields
 let last=AtlasIndex.journal(journal.value)
 journal.oninput=()=>{
  const next=AtlasIndex.journal(journal.value)
  if(next!==last){
   last=next
   el('proofs').replaceChildren()
   for(const k of Object.keys(AtlasIndex.names))saved['proof'+k]=undefined
   choose(next===initial?AtlasIndex.codes(d):AtlasIndex.defaults(next))
  }else proofFields()
 }
 const button=el('fetchDoi'),result=el('doiResult')
 button.onclick=async()=>{
   button.disabled=true;result.textContent='Ищем запись в Crossref…'
   const doi=AtlasIndex.doi(form.doi.value)
   try{
     const m=await Crossref.lookup(doi)
     if(!button.isConnected||AtlasIndex.doi(form.doi.value)!==doi)return
     if(m.type!=='journal-article')throw Error('Crossref не относит эту запись к журнальным статьям. Сверьте тип публикации.')
     for(const k of ['title','journal','issue','authors','year']){
       if(m[k]&&(!form[k].value.trim()||(k==='year'&&!d.ru&&!form.year.dataset.changed)))form[k].value=m[k]
     }
     if(!form.ru.value.trim()&&/[а-яё]/i.test(m.title))form.ru.value=m.title
     journal.oninput()
     const diff=Crossref.compare(Object.fromEntries(new FormData(el('editor'))),m)
     result.textContent='Crossref · '+m.title+' · '+m.year+'. '+(diff.length?'Сверьте поля — '+diff.join(', ')+'. ':'')+'Проверьте авторов, перевод названия и разделы.'
   }catch(e){result.textContent=e instanceof TypeError||e.name==='TimeoutError'?'Crossref не ответил. Данные можно внести вручную.':e.message}
   finally{button.disabled=false}
 }
}
function preparePaper(data,f){
 data.doi=AtlasIndex.doi(data.doi)
 if(!data.doi){
  delete data.doi
  if(!data.source)throw Error('Для статьи укажите DOI или ссылку на публикацию.')
 }
 data.title=data.title||data.ru
 data.journal=AtlasIndex.journal(data.journal)||data.journal
 const codes=f.getAll('baseCode').join('')
 delete data.baseCode
 if(codes!==AtlasIndex.defaults(data.journal))data.indexes=codes||'-'
}
function verifyArticle(r){
 const v=r.work.checks||{}
 const links=[['author','Авторство · источник со списком авторов'],['scopus','Scopus · запись конкретной статьи'],['wos','Web of Science · запись конкретной статьи'],['retraction','Отзыв · уведомление издателя']]
 dialog('Проверка статьи','<h3>'+esc(r.work.ru)+'</h3><p class="hint">Укажите только те ссылки, по которым вы проверили именно эту статью. Пустое поле снимает подтверждение. Сведения об отзыве появятся в открытом каталоге.</p>'+
  links.map(([k,title])=>input(k,title,v[k],'url',false,'placeholder="https://…"')).join('')+
  '<label class="tick"><input type="checkbox" name="flag" '+(v.flag?'checked':'')+'> Требуется дополнительная проверка</label>',
  'Сохранить результаты',f=>['verify',{id:r.id,revision:r.revision,checks:{...Object.fromEntries([...f].filter(([,value])=>value.trim())),flag:f.has('flag')}}])
}
