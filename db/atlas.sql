-- Run once in the SQL Editor of a dedicated Supabase project.
begin;
create schema atlas;
revoke all on schema atlas from public, anon, authenticated;
create table atlas.accounts (
  id uuid primary key references auth.users(id) on delete restrict,
  label text not null check (length(trim(label)) between 2 and 140),
  level text not null check (level in ('admin','teacher','master','phd')),
  staff_code text,
  supervisor uuid references atlas.accounts(id),
  enabled boolean not null default true,
  revision int not null default 1,
  check (supervisor is distinct from id),
  check (case when level in ('master','phd') then staff_code is null
              else supervisor is null end),
  check (level <> 'teacher' or staff_code is not null)
);
create unique index staff_one_account on atlas.accounts(staff_code) where enabled;
create table atlas.watchlist (
  member uuid primary key references atlas.accounts(id),
  orcid text not null check (orcid ~ '^[0-9]{4}-[0-9]{4}-[0-9]{4}-[0-9]{3}[0-9X]$'),
  started timestamptz, checked timestamptz, pending bigint, failed boolean not null default false
);
create table atlas.suggestions (
  id uuid primary key default gen_random_uuid(),
  member uuid not null references atlas.watchlist(member) on delete cascade,
  doi text not null, title text not null, dismissed boolean not null default false,
  unique(member,doi)
);
alter table atlas.watchlist enable row level security;
alter table atlas.suggestions enable row level security;
create table atlas.config (
  singleton boolean primary key default true check(singleton),
  initialized boolean not null default false,
  teachers_publish boolean not null default true,
  staff jsonb not null default '[]'
);
insert into atlas.config default values;
create table atlas.entries (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references atlas.accounts(id),
  stage text not null check(stage in ('draft','review','returned','published','archived')),
  work jsonb not null,
  live jsonb,
  note text not null default '',
  revision int not null default 1,
  changed timestamptz not null default now(),
  check (stage <> 'published' or live is not null),
  check (stage <> 'archived' or live is null)
);
create unique index unique_live_key on atlas.entries
  ((live->>'type'), lower(coalesce(live->>'doi',live->>'number',live->>'id',live->>'source'))) where live is not null;
create table atlas.audit (
  n bigint generated always as identity primary key,
  actor uuid not null,
  action text not null,
  target uuid,
  summary text not null,
  at timestamptz not null default now()
);
alter table atlas.accounts enable row level security;
alter table atlas.entries enable row level security;
alter table atlas.config enable row level security;
alter table atlas.audit enable row level security;
revoke all on all tables in schema atlas from public, anon, authenticated;

-- Accept only the catalogue fields. Nothing from an account or a review goes into live.
create function atlas.clean(p jsonb, staff_list jsonb) returns jsonb
language plpgsql set search_path='' as $$
declare
  k text; v jsonb; kind text:=p->>'type'; needed text[]:=array['type','ru','topic','year','staff'];
  allowed text[]; code text; result jsonb:='{}'; dt date;
begin
  if jsonb_typeof(p) is distinct from 'object' or octet_length(p::text)>32000 then
    raise exception 'Проверьте размер и формат записи'; end if;
  case kind
    when 'papers' then
      needed:=needed||array['journal','issue','authors','title'];
      if not (p ? 'doi' or p ? 'source') then raise exception 'Укажите DOI или ссылку на статью'; end if;
      allowed:=needed||array['doi','source','ouci','indexes'];
      if p ? 'indexes' then
        if p->>'indexes' !~ '^(-|S?W?K?O?)$' then raise exception 'Проверьте категории статьи'; end if;
        foreach code in array array['S','W','K','O'] loop
          if strpos(p->>'indexes',code)>0 then
            if not p ? ('proof'||code) then raise exception 'Укажите ссылку для каждой выбранной категории'; end if;
            allowed:=array_append(allowed,'proof'||code);
          end if;
        end loop;
        if strpos(p->>'indexes','O')>0 then
          if not p ? 'otherIndex' or length(p->>'otherIndex')>60 then raise exception 'Укажите название другой базы'; end if;
          allowed:=array_append(allowed,'otherIndex');
        end if;
      end if;
      if (p->>'doi') !~ '^10\.[0-9]{4,9}/[^[:space:]"<>?#]+$'
         or (p ? 'ouci' and p->>'ouci' !~ '^https://ouci\.dntb\.gov\.ua/') then
        raise exception 'Проверьте DOI или ссылку OUCI'; end if;
    when 'patents','sis','events' then
      needed:=needed||array['source','sourceLabel',case when kind='events' then 'id' else 'number' end];
      allowed:=needed||array['location','date','note','authors'];
      if coalesce(p->>'number',p->>'id') !~ '^[a-zA-Z0-9-]+$'
        or p->>'source' !~ '^https://[a-zA-Z0-9.-]+(:[0-9]+)?(/[^[:space:]"<>]*)?$' then
        raise exception 'Проверьте номер и ссылку HTTPS'; end if;
      if p ? 'date' then
        dt:=to_date(p->>'date','DD.MM.YYYY');
        if to_char(dt,'DD.MM.YYYY')<>p->>'date' or extract(year from dt)::int <> (p->>'year')::int then
          raise exception 'Проверьте дату и год'; end if;
      end if;
    else raise exception 'Неизвестный вид материала';
  end case;
  if not (p ?& needed) or jsonb_typeof(p->'year')<>'number' or (p->>'year') !~ '^[0-9]{4}$'
    or (p->>'year')::int not between 1801 and extract(year from now())+1 then
    raise exception 'Заполните обязательные поля и проверьте год'; end if;
  if jsonb_typeof(p->'staff')<>'array' or jsonb_array_length(p->'staff')>100
    or (select count(distinct s) from jsonb_array_elements_text(p->'staff') s)<>jsonb_array_length(p->'staff')
    or exists(select from jsonb_array_elements(p->'staff') s where jsonb_typeof(s)<>'string' or not (staff_list ? (s#>>'{}'))) then
    raise exception 'Проверьте состав ППС'; end if;
  if jsonb_array_length(p->'staff')=0 and nullif(trim(p->>'authors'),'') is null then
    raise exception 'Укажите авторов или участников'; end if;
  foreach k in array allowed loop
    if not p ? k then continue; end if;
    v:=p->k;
    if (k='source' or k like 'proof%') and (p->>k) !~ '^https://[a-zA-Z0-9.-]+(:[0-9]+)?(/[^[:space:]"<>]*)?$' then
      raise exception 'Нужна полная ссылка HTTPS на источник'; end if;
    if k not in ('year','staff') and (jsonb_typeof(v)<>'string' or length(trim(p->>k)) not between 1 and 3500
       or (p->>k) ~ '[<>[:cntrl:]]' or (k in ('topic','journal','ouci','source','doi') and (p->>k) like '%"%')) then
      raise exception 'Недопустимое или пустое поле %',k; end if;
    result:=result||jsonb_build_object(k,v);
  end loop;
  return result;
end $$;

create function public.atlas_catalog() returns jsonb language sql stable security definer set search_path='' as $$
 select case when initialized then coalesce((select jsonb_agg(live order by (live->>'year')::int desc,changed desc,id)
   from atlas.entries where live is not null),'[]'::jsonb) else null end from atlas.config
$$;

create function public.atlas_desk() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare me atlas.accounts; result jsonb;
begin
 select * into me from atlas.accounts where id=auth.uid() and enabled;
 if not found then raise exception 'Нет доступа к кабинету. Обратитесь к администратору кафедры.'; end if;
 select jsonb_build_object(
   'me',to_jsonb(me),'initialized',initialized,'teachers_publish',teachers_publish,
   'watch',(select jsonb_build_object('orcid',orcid,'checked',checked,'failed',failed) from atlas.watchlist where member=me.id),
   'suggestions',coalesce((select jsonb_agg(jsonb_build_object('id',s.id,'doi',s.doi,'title',s.title) order by s.title)
      from atlas.suggestions s where s.member=me.id and not s.dismissed and me.level in ('teacher','admin')
      and not exists(select from atlas.entries e where lower(e.live->>'doi')=s.doi or (e.owner_id=me.id and lower(e.work->>'doi')=s.doi))),'[]'::jsonb),
   'mentor',(select label from atlas.accounts where id=me.supervisor and enabled),
   'items',coalesce((select jsonb_agg((to_jsonb(e)-'live')||jsonb_build_object('visible',e.live is not null,'by',coalesce(a.label,'Архив кафедры')) order by e.changed desc,(e.work->>'year')::int desc,e.id)
     from atlas.entries e left join atlas.accounts a on a.id=e.owner_id
     where me.level='admin' or e.owner_id=me.id or
       (me.level='teacher' and a.supervisor=me.id and a.enabled and a.level in ('master','phd') and e.stage='review')),'[]'::jsonb)
 ) into result from atlas.config;
 if me.level='admin' then
   result:=result||jsonb_build_object('accounts',(select jsonb_agg(to_jsonb(a)||jsonb_build_object('email',u.email) order by a.label)
    from atlas.accounts a join auth.users u on u.id=a.id),
    'history',coalesce((select jsonb_agg(to_jsonb(x) order by x.n desc) from
     (select l.n,l.at,l.action,l.summary,a.label from atlas.audit l join atlas.accounts a on a.id=l.actor order by l.n desc limit 100) x),'[]'::jsonb));
 end if;
 return result;
end $$;

create function public.atlas_change(op text, payload jsonb default '{}') returns uuid
language plpgsql security definer set search_path='' as $$
declare
  me atlas.accounts; acct atlas.accounts; cfg atlas.config; e atlas.entries;
  target_id uuid; details text; is_admin boolean; own boolean; reviewer boolean;
  rec jsonb; v_key text; v_url text; supervisor_id uuid; staff_key text; next_level text; active boolean;
begin
  if auth.uid() is null then raise exception 'Войдите в кабинет'; end if;
  if jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>1000000 then raise exception 'Недопустимый запрос'; end if;
  -- Serialize mutations, including changes of roles during a review.
  select * into cfg from atlas.config for update;
  select * into me from atlas.accounts where id=auth.uid() and enabled;
  if not found then raise exception 'Доступ закрыт'; end if;
  is_admin:=me.level='admin';
  if not cfg.initialized and op is distinct from 'init' then raise exception 'Сначала импортируйте каталог'; end if;
  if op in ('init','policy','account') and not is_admin then raise exception 'Нужны права администратора'; end if;
  if op='init' then
    if cfg.initialized then raise exception 'Импорт уже выполнен'; end if;
    if jsonb_typeof(payload->'staff') is distinct from 'array' or jsonb_array_length(payload->'staff')=0
      or jsonb_typeof(payload->'records') is distinct from 'array' or jsonb_array_length(payload->'records')=0
      or exists(select from jsonb_array_elements_text(payload->'staff') s where s !~ '^[a-zA-Z][a-zA-Z0-9_-]*$') then
      raise exception 'Не удалось прочитать каталог'; end if;
    update atlas.config set initialized=true,staff=payload->'staff';
    for rec in select value from jsonb_array_elements(payload->'records') loop
      rec:=atlas.clean(rec,payload->'staff');
      insert into atlas.entries(stage,work,live) values ('published',rec,rec);
    end loop;
    details:='Материалов • '||jsonb_array_length(payload->'records');
  elsif op='watch' then
    if me.level not in ('admin','teacher') then raise exception 'Только для преподавателей'; end if;
    target_id:=me.id;
    delete from atlas.watchlist where member=me.id and orcid is distinct from nullif(payload->>'orcid','');
    if nullif(payload->>'orcid','') is not null then
      insert into atlas.watchlist(member,orcid) values (me.id,payload->>'orcid') on conflict do nothing;
    end if;
    details:='Настройка поиска по ORCID';
  elsif op='dismiss' then
    target_id:=(payload->>'id')::uuid;
    update atlas.suggestions set dismissed=true where member=me.id and id=target_id;
    if not found then raise exception 'Нет доступа'; end if;
    details:='Рекомендация скрыта';
  elsif op='policy' then
    update atlas.config set teachers_publish=(payload->>'allow')::boolean;
    details:=case when (payload->>'allow')::boolean then 'Публикуют также преподаватели' else 'Публикуют только администраторы' end;
  elsif op='account' then
    select id into target_id from auth.users where email_confirmed_at is not null
       and lower(email)=lower(trim(payload->>'email')) and deleted_at is null;
    if target_id is null then raise exception 'Сначала создайте подтверждённую учётную запись в Supabase Auth'; end if;
    if me.id=target_id then raise exception 'Нельзя изменить свой доступ'; end if;
    select * into acct from atlas.accounts where id=target_id;
    if coalesce(acct.revision,0) is distinct from (payload->>'revision')::int
      or acct.id is distinct from (payload->>'id')::uuid then raise exception 'Обновите список пользователей'; end if;
    next_level:=payload->>'level';
    active:=(payload->>'enabled')::boolean;
    staff_key:=nullif(payload->>'staff_code','');
    supervisor_id:=nullif(payload->>'supervisor','')::uuid;
    if staff_key is not null and not(cfg.staff ? staff_key) then raise exception 'Неизвестный преподаватель'; end if;
    if active and next_level in ('master','phd') and not exists
      (select from atlas.accounts where id=supervisor_id and level in ('teacher','admin') and enabled) then
      raise exception 'Выберите действующего научного руководителя'; end if;
    if (not active or next_level not in ('teacher','admin')) and exists
      (select from atlas.accounts where enabled and supervisor=target_id) then
      raise exception 'Сначала назначьте подопечным другого руководителя'; end if;
    insert into atlas.accounts(id,label,level,staff_code,supervisor,enabled)
      values(target_id,trim(payload->>'label'),next_level,staff_key,supervisor_id,active)
      on conflict(id) do update set label=excluded.label,level=excluded.level,staff_code=excluded.staff_code,
      supervisor=excluded.supervisor,enabled=excluded.enabled,revision=atlas.accounts.revision+1;
    details:=trim(payload->>'label')||' · '||next_level||case when active then '' else ' · доступ закрыт' end;
  else
    target_id:=(payload->>'id')::uuid;
    if target_id is null and op='save' then
      e.id:=gen_random_uuid(); e.owner_id:=me.id; e.stage:='draft'; e.revision:=0;
      target_id:=e.id;
    else
      select * into e from atlas.entries where id=target_id;
      if not found then raise exception 'Запись недоступна'; end if;
    end if;
    own:=e.owner_id is not distinct from me.id;
    reviewer:=me.level='teacher' and e.stage='review' and exists
      (select from atlas.accounts where id=e.owner_id and enabled and supervisor=me.id and level in ('master','phd'));
    if not (is_admin or own or reviewer) then raise exception 'Запись недоступна'; end if;
    if e.revision is distinct from (payload->>'revision')::int then raise exception 'Запись изменилась. Обновите кабинет.'; end if;
    case op
      when 'verify' then
        if not is_admin or e.stage<>'published' or e.work->>'type'<>'papers' then
          raise exception 'Только администратор может подтвердить опубликованную статью'; end if;
        rec:=jsonb_build_object('date',current_date,'flag',coalesce((payload->'checks'->>'flag')::boolean,false));
        foreach v_key in array array['author','scopus','wos','retraction'] loop
          v_url:=trim(payload->'checks'->>v_key);
          if coalesce(v_url,'')='' then continue; end if;
          if length(v_url)>1800 or v_url !~ '^https://[a-zA-Z0-9.-]+/[^[:space:]"<>]+$' or
             (v_key='scopus' and v_url !~* '^https://([a-z0-9-]+\.)*scopus\.com/(record/|pages/publications/|inward/|results/record/)') or
             (v_key='wos' and v_url !~* '^https://([a-z0-9-]+\.)*webofscience\.com/[^[:space:]]*/full-record/') then
            raise exception 'Укажите ссылку на запись статьи или уведомление издателя (%)',v_key; end if;
          rec:=rec||jsonb_build_object(v_key,v_url);
        end loop;
        e.live:=e.live||jsonb_build_object('checks',rec); e.work:=e.live;
      when 'save' then
        if not is_admin and (e.live->'checks' ? 'retraction') then
          raise exception 'Отозванную статью может изменить только администратор'; end if;
        if not is_admin and (not own or e.stage not in ('draft','returned','published')) then raise exception 'Редактирование закрыто'; end if;
        e.work:=atlas.clean(payload->'data',cfg.staff);
        if e.live->'checks' ? 'retraction' then
          e.work:=e.work||jsonb_build_object('checks',jsonb_build_object('retraction',e.live->'checks'->>'retraction','date',e.live->'checks'->>'date'));
        end if;
        if not is_admin and me.level='teacher' and not (e.work->'staff' ? me.staff_code) then
          raise exception 'Укажите себя среди преподавателей'; end if;
        e.stage:='draft'; e.note:='';
      when 'submit' then
        if not own or e.stage not in ('draft','returned') then raise exception 'Нельзя отправить на проверку'; end if;
        e.stage:='review'; e.note:='';
      when 'return' then
        if e.stage<>'review' or not(is_admin or reviewer) then raise exception 'Нельзя вернуть эту работу'; end if;
        e.note:=trim(payload->>'note');
        if e.note is null or length(e.note) not between 1 and 1500 then raise exception 'Укажите причину возврата'; end if;
        e.stage:='returned';
      when 'publish' then
        if e.stage not in ('draft','review','returned') or not (is_admin or
          (cfg.teachers_publish and me.level='teacher' and (reviewer or (own and e.work->'staff' ? me.staff_code)))) then
          raise exception 'Нет права на публикацию'; end if;
        e.live:=e.work; e.stage:='published'; e.note:='';
      when 'assign' then
        if not is_admin or e.stage<>'published' then raise exception 'Передать можно только опубликованную запись'; end if;
        select * into acct from atlas.accounts where id=(payload->>'responsible')::uuid and enabled and level='teacher';
        if not found or not (e.work->'staff' ? acct.staff_code) then raise exception 'Выберите преподавателя из числа авторов'; end if;
        e.owner_id:=acct.id;
      when 'archive' then
        if not is_admin then raise exception 'Архив доступен только администратору'; end if;
        e.live:=null; e.stage:='archived';
      when 'restore' then
        if not is_admin or e.stage<>'archived' then raise exception 'Восстановление недоступно'; end if;
        e.stage:='draft'; e.note:='';
      else raise exception 'Неизвестное действие';
    end case;
    if e.revision=0 then
      insert into atlas.entries(id,owner_id,stage,work) values(e.id,e.owner_id,e.stage,e.work);
    else
      update atlas.entries set owner_id=e.owner_id,stage=e.stage,work=e.work,live=e.live,note=e.note,revision=e.revision+1,changed=now() where id=e.id;
    end if;
    details:=left(e.work->>'ru',250)||case when op='assign' then ' · '||acct.label else '' end;
  end if;
  insert into atlas.audit(actor,action,target,summary) values(me.id,op,target_id,details);
  return target_id;
exception when unique_violation then raise exception 'Этот DOI, адрес статьи, номер материала или профиль преподавателя уже используется';
end $$;

revoke all on function atlas.clean(jsonb,jsonb) from public, anon, authenticated;
revoke all on function public.atlas_desk(), public.atlas_change(text,jsonb), public.atlas_catalog() from public, anon, authenticated;
grant execute on function public.atlas_catalog() to anon, authenticated;
grant execute on function public.atlas_desk(),public.atlas_change(text,jsonb) to authenticated;
commit;
