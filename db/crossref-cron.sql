-- Optional weekly job for Supabase. Install after atlas.sql. Cron runs in UTC.
begin;
create extension if not exists pg_cron;
create extension if not exists pg_net;
create or replace function atlas.poll_crossref() returns void language plpgsql set search_path='' as $$
declare
 watch atlas.watchlist;
 reply record;
 hit jsonb;
 results jsonb;
begin
 if not pg_try_advisory_xact_lock(88372910) then return; end if;
 for watch in select * from atlas.watchlist where pending is not null for update loop
  select status_code,content into reply from net._http_response where id=watch.pending;
  if not found and watch.started>now()-interval '5 minutes' then continue; end if;
  update atlas.watchlist set pending=null,failed=true where member=watch.member;
  if reply.status_code is distinct from 200 then continue; end if;
  begin
   results:=reply.content::jsonb->'message'->'items';
   if jsonb_typeof(results) is distinct from 'array' then continue; end if;
   for hit in select value from jsonb_array_elements(results) loop
    if hit->>'DOI' ~ '^10\.[0-9]{4,9}/[^[:space:]"<>?#]+$' and length(hit->>'DOI')<=500 and hit#>>'{title,0}' is not null then
     insert into atlas.suggestions(member,doi,title)
     values(watch.member,lower(hit->>'DOI'),left(hit#>>'{title,0}',500))
     on conflict(member,doi) do update set title=excluded.title;
    end if;
   end loop;
   update atlas.watchlist set checked=now(),failed=false where member=watch.member;
  exception when others then
    raise warning 'Crossref response could not be processed';
  end;
 end loop;
 -- One author per minute. Do not send names, emails or unpublished work to Crossref.
 select w.* into watch from atlas.watchlist w join atlas.accounts a on a.id=w.member
 where a.enabled and a.level in ('teacher','admin') and w.pending is null
 and (w.started is null or w.started < date_trunc('week',now()))
 order by w.started nulls first,w.member limit 1 for update of w;
 if found then
   update atlas.watchlist set started=now(),pending=net.http_get(
     url:='https://api.crossref.org/works',
     params:=jsonb_build_object('filter','type:journal-article,orcid:'||watch.orcid,
        'rows','100','select','DOI,title','sort','indexed','order','desc'),
     headers:='{"User-Agent":"KarTU-Atlas/1.0 (https://kartu-atlas.onrender.com/)"}'::jsonb,
     timeout_milliseconds:=20000) where member=watch.member;
 end if;
end $$;
revoke all on function atlas.poll_crossref() from public,anon,authenticated;
select cron.schedule('kartu-atlas-crossref','* 3-4 * * 1','select atlas.poll_crossref()');
select cron.schedule('kartu-atlas-results','5 5 * * 1','select atlas.poll_crossref()');
commit;
