-- وصل: إعداد قاعدة البيانات
-- الصق هذا الملف كاملًا في SQL Editor داخل مشروع Supabase ثم اضغط Run.
-- في نهايته يظهر رمزا الدخول: واحد لك وواحد لها. إعادة تشغيله آمنة ولا تحذف شيئًا.

create extension if not exists pg_net;
create extension if not exists pg_cron;

create schema if not exists private;
revoke all on schema private from public;

-- ---------- الجداول (لا يصل إليها التطبيق مباشرة، بل عبر الدوال أدناه فقط) ----------

create table if not exists public.members (
  slot smallint primary key check (slot in (1, 2)),
  uid uuid unique,
  name text not null default '',
  quiet_from time,
  quiet_to time
);
create table if not exists public.shots (
  slot smallint not null references public.members (slot),
  day date not null,
  rest boolean not null default false,
  path text,
  thumb text,
  note text,
  blur boolean not null default false,
  hidden boolean not null default false,
  at timestamptz not null default now(),
  primary key (slot, day),
  check (rest = (path is null))
);
create table if not exists public.reacts (
  slot smallint not null references public.members (slot),
  day date not null,
  r text not null check (r in ('love', 'rose', 'miss')),
  primary key (slot, day)
);
create table if not exists public.breezes (
  id bigint generated always as identity primary key,
  slot smallint not null references public.members (slot),
  body text not null check (char_length(body) between 1 and 80),
  reply boolean not null default false,
  at timestamptz not null default now(),
  seen boolean not null default false
);
create table if not exists private.codes (slot smallint primary key, code text not null unique);
create table if not exists private.config (key text primary key, value text not null);
create table if not exists private.tries (at timestamptz not null default now());
create table if not exists private.subs (
  endpoint text primary key,
  slot smallint not null,
  p256dh text not null,
  auth text not null
);
create table if not exists private.outbox (
  id bigint generated always as identity primary key,
  slot smallint not null,
  kind text not null,
  send_after timestamptz not null,
  sent_at timestamptz,
  request_id bigint
);
create table if not exists private.reminded (day date primary key);
create table if not exists private.reminded2 (day date, hr smallint, primary key (day, hr));

alter table public.shots add column if not exists mem_path text;
alter table public.shots add column if not exists mem_thumb text;

alter table public.members enable row level security;
alter table public.shots enable row level security;
alter table public.reacts enable row level security;
alter table public.breezes enable row level security;
revoke all on public.members, public.shots, public.reacts, public.breezes from anon, authenticated;

insert into public.members (slot) values (1), (2) on conflict do nothing;
insert into private.codes (slot, code)
select s, upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8) || substr(replace(gen_random_uuid()::text, '-', ''), 1, 4))
from generate_series(1, 2) s
on conflict do nothing;

-- ---------- دوال داخلية ----------

create or replace function private.clock() returns timestamptz
language sql stable set search_path = '' as $$ select now() $$;

create or replace function private.today() returns date
language sql stable set search_path = '' as $$ select (private.clock() at time zone 'Asia/Riyadh')::date $$;

create or replace function private.my_slot() returns smallint
language sql stable security definer set search_path = '' as
$$ select slot from public.members where uid = auth.uid() $$;

-- هل أرسل الطرفان صورتيهما في هذا اليوم؟
create or replace function private.met(d date) returns boolean
language sql stable security definer set search_path = '' as
$$ select count(*) = 2 from public.shots where day = d and path is not null $$;

create or replace function private.need_slot() returns smallint
language plpgsql stable security definer set search_path = '' as $$
declare s smallint := private.my_slot();
begin
  if s is null then raise exception 'not_member'; end if;
  return s;
end $$;

-- متى يصل التنبيه: الآن، أو عند انتهاء ساعات الهدوء
create or replace function private.due(p_slot smallint) returns timestamptz
language plpgsql stable security definer set search_path = '' as $$
declare m public.members; l timestamp := private.clock() at time zone 'Asia/Riyadh'; t time := l::time; e timestamp;
begin
  select * into m from public.members where slot = p_slot;
  if m.quiet_from is null or m.quiet_to is null or m.quiet_from = m.quiet_to then return private.clock(); end if;
  if m.quiet_from < m.quiet_to then
    if t < m.quiet_from or t >= m.quiet_to then return private.clock(); end if;
    e := l::date + m.quiet_to;
  else
    if t < m.quiet_from and t >= m.quiet_to then return private.clock(); end if;
    e := l::date + m.quiet_to + case when t >= m.quiet_from then interval '1 day' else interval '0' end;
  end if;
  return e at time zone 'Asia/Riyadh';
end $$;

create or replace function private.words(k text) returns text
language sql immutable set search_path = '' as $$
  select case k
    when 'shot' then 'وصلت صورة خلف الضباب'
    when 'both' then 'اكتملت الصورتان، والضباب ينتظر لمستك'
    when 'breeze' then 'نسمة وصلت لك 🍃'
    when 'remind' then 'وَصْل اليوم ما زال ينتظر صورة'
    when 'test' then 'هذا تنبيه تجريبي من وصل'
    else 'وصل' end $$;

-- إرسال التنبيهات المستحقة عبر دالة push
create or replace function private.flush() returns void
language plpgsql security definer set search_path = '' as $$
declare u text; pub text; prv text; msgs jsonb; ids bigint[]; req bigint;
begin
  select value into u from private.config where key = 'url';
  select value into pub from private.config where key = 'vapid_pub';
  select value into prv from private.config where key = 'vapid_prv';
  if u is null or pub is null or prv is null then return; end if;
  select array_agg(id) into ids from (
    select id from private.outbox where sent_at is null and send_after <= private.clock()
    order by id limit 20 for update skip locked) q;
  if ids is null then return; end if;
  select jsonb_agg(jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
      'data', jsonb_build_object('title', private.words(o.kind), 'tag', o.kind)))
    into msgs
    from (select distinct slot, kind from private.outbox where id = any (ids)) o
    join private.subs s on s.slot = o.slot;
  if msgs is not null then
    select net.http_post(url := u || '/functions/v1/push', headers := '{"Content-Type":"application/json"}'::jsonb,
      body := jsonb_build_object('vapid', jsonb_build_object('pub', pub, 'prv', prv, 'sub', u), 'messages', msgs),
      timeout_milliseconds := 15000) into req;
  end if;
  update private.outbox set sent_at = private.clock(), request_id = req where id = any (ids);
end $$;

create or replace function private.notify(p_slot smallint, p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into private.outbox (slot, kind, send_after) values (p_slot, p_kind, private.due(p_slot));
  perform private.flush();
end $$;

-- تعمل كل خمس دقائق: تذكير الثانية عشرة ظهرًا والسادسة مساءً، وما تأجّل بسبب ساعات الهدوء، وتنظيف الأجهزة القديمة
create or replace function private.tick() returns void
language plpgsql security definer set search_path = '' as $$
declare d date := private.today(); t time := (private.clock() at time zone 'Asia/Riyadh')::time;
begin
  if extract(hour from t) in (12, 18)
     and (select count(*) from public.members where uid is not null) = 2
     and not exists (select 1 from public.shots where day = d and rest)
     and not private.met(d)
     and not exists (select 1 from private.reminded2 where day = d and hr = extract(hour from t)) then
    insert into private.reminded2 values (d, extract(hour from t));
    insert into private.outbox (slot, kind, send_after) select s, 'remind', private.due(s::smallint) from generate_series(1, 2) s;
  end if;
  perform private.flush();
  -- كل رد يُقرأ مرة واحدة فقط، ثم يُفصل عن التنبيه حتى لا يُحذف جهاز أعيد تسجيله
  delete from private.subs where endpoint in (
    select jsonb_array_elements_text((r.content::jsonb) -> 'gone')
    from net._http_response r join private.outbox o on o.request_id = r.id
    where r.status_code = 200 and r.content like '{%');
  update private.outbox o set request_id = null
    where request_id is not null and exists (select 1 from net._http_response r where r.id = o.request_id);
  delete from private.outbox where sent_at < private.clock() - interval '2 days';
  delete from private.tries where at < private.clock() - interval '1 day';
end $$;

-- ---------- ما يستدعيه التطبيق ----------

create or replace function public.enter(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s smallint; c text := upper(regexp_replace(coalesce(p_code, ''), '[^0-9A-Za-z]', '', 'g'));
begin
  if auth.uid() is null then raise exception 'no_session'; end if;
  if (select count(*) from private.tries where at > private.clock() - interval '1 hour') >= 30 then
    return '{"error":"wait"}'::jsonb;
  end if;
  select slot into s from private.codes where code = c;
  if s is null then
    insert into private.tries values (private.clock());
    return '{"error":"code"}'::jsonb;
  end if;
  update public.members set uid = null where uid = auth.uid() and slot <> s;
  update public.members set uid = auth.uid(),
    name = coalesce(nullif(left(trim(coalesce(p_name, '')), 24), ''), name) where slot = s;
  delete from private.subs where slot = s;
  return jsonb_build_object('slot', s);
end $$;

-- مفتاحا التنبيهات يُنشآن مرة واحدة في جوال أول من يدخل
create or replace function public.init_push(p_url text, p_pub text, p_prv text) returns text
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_slot();
  if p_pub !~ '^[A-Za-z0-9_-]{87}$' or p_prv !~ '^[A-Za-z0-9_-]{43}$' or p_url !~ '^https://[a-z0-9]+\.supabase\.co$' then raise exception 'bad_key'; end if;
  perform pg_advisory_xact_lock(7293);
  if not exists (select 1 from private.config where key = 'vapid_pub') then
    insert into private.config values ('url', p_url), ('vapid_pub', p_pub), ('vapid_prv', p_prv);
  end if;
  return (select value from private.config where key = 'vapid_pub');
end $$;

create or replace function public.get_state() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me smallint := private.need_slot(); t smallint := 3 - me; d date := private.today(); a public.members; b public.members;
begin
  select * into a from public.members where slot = me;
  select * into b from public.members where slot = t;
  return jsonb_build_object(
    'slot', me, 'day', d,
    'me', jsonb_build_object('name', a.name, 'quiet_from', to_char(a.quiet_from, 'HH24:MI'), 'quiet_to', to_char(a.quiet_to, 'HH24:MI')),
    'them', case when b.uid is null then null else jsonb_build_object('name', b.name) end,
    'vapid', (select value from private.config where key = 'vapid_pub'),
    'mine', coalesce((select jsonb_object_agg(day, case when rest then '{"rest":true}'::jsonb else
        jsonb_build_object('img', path, 'th', thumb, 'note', note, 'blur', blur, 'hidden', hidden, 'mem', mem_path, 'mem_th', mem_thumb) end)
      from public.shots where slot = me), '{}'),
    -- صورة الطرف الآخر وهمسته لا تخرجان من هنا قبل أن يرسل الطرفان
    'theirs', coalesce((select jsonb_object_agg(s.day, case
        when s.rest then '{"rest":true}'::jsonb
        when not private.met(s.day) then jsonb_build_object('sealed', true, 'has_mem', s.mem_path is not null)
        when s.hidden then '{"sealed":true,"hidden":true}'::jsonb
        else jsonb_build_object('img', s.path, 'th', s.thumb, 'note', s.note, 'blur', s.blur, 'mem', s.mem_path, 'mem_th', s.mem_thumb) end)
      from public.shots s where s.slot = t), '{}'),
    'my_reacts', coalesce((select jsonb_object_agg(day, r) from public.reacts where slot = me), '{}'),
    'their_reacts', coalesce((select jsonb_object_agg(day, r) from public.reacts where slot = t), '{}'),
    'breezes', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'body', body, 'reply', reply) order by id)
      from public.breezes where slot = t and not seen), '[]'),
    'breezes_left', greatest(0, 5 - (select count(*) from public.breezes
      where slot = me and not reply and (at at time zone 'Asia/Riyadh')::date = d)));
end $$;

create or replace function public.send_shot(p_path text, p_thumb text, p_note text, p_blur boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me smallint := private.need_slot(); d date := private.today(); pre text := me || '/' || d || '/'; had boolean;
begin
  perform pg_advisory_xact_lock(7291);
  if private.met(d) then raise exception 'already_met'; end if;
  if p_path !~ ('^' || pre || '[0-9a-f-]{36}\.jpg$') or p_thumb !~ ('^' || pre || '[0-9a-f-]{36}_t\.jpg$')
     or (select count(*) from storage.objects where bucket_id = 'photos' and name in (p_path, p_thumb)) <> 2 then
    raise exception 'bad_path';
  end if;
  had := exists (select 1 from public.shots where slot = me and day = d and path is not null);
  insert into public.shots (slot, day, path, thumb, note, blur, at)
  values (me, d, p_path, p_thumb, nullif(left(trim(coalesce(p_note, '')), 90), ''), coalesce(p_blur, false), private.clock())
  on conflict (slot, day) do update set rest = false, path = excluded.path, thumb = excluded.thumb,
    note = excluded.note, blur = excluded.blur, at = excluded.at;
  -- تغيير الصورة لا يكرر التنبيه
  if private.met(d) or not had then
    perform private.notify((3 - me)::smallint, case when private.met(d) then 'both' else 'shot' end);
  end if;
end $$;

create or replace function public.withdraw() returns void
language plpgsql security definer set search_path = '' as $$
declare me smallint := private.need_slot(); d date := private.today();
begin
  perform pg_advisory_xact_lock(7291);
  if private.met(d) then raise exception 'already_met'; end if;
  delete from public.shots where slot = me and day = d;
  delete from private.outbox where slot = 3 - me and kind = 'shot' and sent_at is null;
end $$;

create or replace function public.rest_today() returns void
language plpgsql security definer set search_path = '' as $$
declare me smallint := private.need_slot(); d date := private.today();
begin
  if exists (select 1 from public.shots where slot = me and day = d) then raise exception 'has_shot'; end if;
  if (select count(*) from public.shots where slot = me and rest and day >= d - extract(dow from d)::int and day <= d) >= 2 then
    raise exception 'rest_limit';
  end if;
  insert into public.shots (slot, day, rest, at) values (me, d, true, private.clock());
end $$;

create or replace function public.react(p_day date, p_r text) returns void
language plpgsql security definer set search_path = '' as $$
declare me smallint := private.need_slot();
begin
  if not private.met(p_day) then raise exception 'not_met'; end if;
  if p_r is null then delete from public.reacts where slot = me and day = p_day; return; end if;
  insert into public.reacts values (me, p_day, p_r) on conflict (slot, day) do update set r = excluded.r;
end $$;

create or replace function public.set_hidden(p_day date, p_hidden boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare me smallint := private.need_slot();
begin
  if not private.met(p_day) then raise exception 'not_met'; end if;
  update public.shots set hidden = p_hidden where slot = me and day = p_day;
end $$;

create or replace function public.send_breeze(p_body text, p_reply boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare me smallint := private.need_slot(); d date := private.today(); n int;
begin
  perform pg_advisory_xact_lock(7292);
  select count(*) into n from public.breezes
    where slot = me and reply = coalesce(p_reply, false) and (at at time zone 'Asia/Riyadh')::date = d;
  if n >= 5 then raise exception 'breeze_limit'; end if;
  insert into public.breezes (slot, body, reply, at) values (me, left(trim(p_body), 80), coalesce(p_reply, false), private.clock());
  perform private.notify((3 - me)::smallint, 'breeze');
end $$;

-- سجل آخر سبعة أيام من النسمات بين الطرفين، مع حالة القراءة
create or replace function public.breeze_log() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me smallint := private.need_slot();
begin
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'mine', slot = me, 'body', body, 'reply', reply,
      'at', to_char(at at time zone 'Asia/Riyadh', 'YYYY-MM-DD"T"HH24:MI'), 'seen', seen) order by id)
    from public.breezes where at > private.clock() - interval '7 days'), '[]');
end $$;

create or replace function public.seen_breezes(p_last bigint) returns void
language plpgsql security definer set search_path = '' as $$
declare me smallint := private.need_slot();
begin
  update public.breezes set seen = true where slot = 3 - me and id <= p_last;
end $$;

create or replace function public.save_sub(p_endpoint text, p_p256dh text, p_auth text) returns void
language plpgsql security definer set search_path = '' as $$
declare me smallint := private.need_slot();
begin
  if p_endpoint !~ '^https://([a-z0-9-]+\.)*(push\.apple\.com|googleapis\.com|mozilla\.com|windows\.com)/' then raise exception 'bad_endpoint'; end if;
  insert into private.subs values (p_endpoint, me, p_p256dh, p_auth)
  on conflict (endpoint) do update set slot = excluded.slot, p256dh = excluded.p256dh, auth = excluded.auth;
end $$;

create or replace function public.set_prefs(p_name text, p_from text, p_to text) returns void
language plpgsql security definer set search_path = '' as $$
declare me smallint := private.need_slot();
begin
  update public.members set name = coalesce(nullif(left(trim(coalesce(p_name, '')), 24), ''), name),
    quiet_from = nullif(p_from, '')::time, quiet_to = nullif(p_to, '')::time where slot = me;
end $$;

-- صورة «الذكرى»: اختيارية، من المعرض، تُرفق بصورة اليوم وتنقشع معها
create or replace function public.set_memory(p_path text, p_thumb text) returns void
language plpgsql security definer set search_path = '' as $$
declare me smallint := private.need_slot(); d date := private.today(); pre text := me || '/' || d || '/';
begin
  if p_path is null then
    update public.shots set mem_path = null, mem_thumb = null where slot = me and day = d;
    return;
  end if;
  if not exists (select 1 from public.shots where slot = me and day = d and path is not null) then raise exception 'no_shot'; end if;
  if p_path !~ ('^' || pre || '[0-9a-f-]{36}_m\.jpg$') or p_thumb !~ ('^' || pre || '[0-9a-f-]{36}_mt\.jpg$')
     or (select count(*) from storage.objects where bucket_id = 'photos' and name in (p_path, p_thumb)) <> 2 then
    raise exception 'bad_path';
  end if;
  update public.shots set mem_path = p_path, mem_thumb = p_thumb where slot = me and day = d;
end $$;

-- تنبيه تجريبي يصل إلى جوال من طلبه فقط
create or replace function public.test_push() returns void
language plpgsql security definer set search_path = '' as $$
declare me smallint := private.need_slot();
begin
  insert into private.outbox (slot, kind, send_after) values (me, 'test', private.clock());
  perform private.flush();
end $$;

-- تشخيص التنبيهات: حالة الجوال فقط (دعم التنبيهات والإذن)، تُحفظ آخر 40 حالة
create table if not exists private.diag (id bigint generated always as identity primary key, slot smallint, at timestamptz not null default now(), info jsonb);
create or replace function public.diag(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare me smallint := private.need_slot();
begin
  if length(p::text) > 2000 then return; end if;
  insert into private.diag (slot, info) values (me, p);
  delete from private.diag where id < (select min(id) from (select id from private.diag order by id desc limit 40) q);
end $$;

-- ---------- الصور: مكان خاص، ولا تُقرأ صورة الآخر إلا بعد اللقاء ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 3145728, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function private.can_put(n text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(n like private.my_slot() || '/' || private.today() || '/%', false) $$;

create or replace function private.can_see(n text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(n like private.my_slot() || '/%', false) or exists (
    select 1 from public.shots s where n in (s.path, s.thumb, s.mem_path, s.mem_thumb)
      and s.slot = 3 - private.my_slot() and not s.hidden and private.met(s.day)) $$;

-- يُحذف فقط ما لم تعد أي ذكرى تستخدمه (صورة استُبدلت أو سُحبت قبل اللقاء)
create or replace function private.can_drop(n text) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(n like private.my_slot() || '/%', false)
    and not exists (select 1 from public.shots s where n in (s.path, s.thumb, s.mem_path, s.mem_thumb)) $$;

drop policy if exists wasl_put on storage.objects;
drop policy if exists wasl_see on storage.objects;
drop policy if exists wasl_drop on storage.objects;
create policy wasl_put on storage.objects for insert to authenticated with check (bucket_id = 'photos' and private.can_put(name));
create policy wasl_see on storage.objects for select to authenticated using (bucket_id = 'photos' and private.can_see(name));
create policy wasl_drop on storage.objects for delete to authenticated using (bucket_id = 'photos' and private.can_drop(name));

-- ---------- الصلاحيات ----------

revoke all on all functions in schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
grant execute on function private.can_put(text), private.can_see(text), private.can_drop(text) to authenticated;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace
    and p.proname in ('enter','init_push','get_state','send_shot','withdraw','rest_today','react','set_hidden','send_breeze','seen_breezes','save_sub','set_prefs','test_push','diag','set_memory','breeze_log')
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end $$;

select cron.schedule('wasl-tick', '*/5 * * * *', 'select private.tick()');

-- رمزا الدخول: الأول لك، والثاني لها. لا ترسلهما لغيركما.
select case slot when 1 then 'رمزك' else 'رمزها' end as "لمن",
       substr(code, 1, 4) || '-' || substr(code, 5, 4) || '-' || substr(code, 9, 4) as "الرمز"
from private.codes order by slot;
