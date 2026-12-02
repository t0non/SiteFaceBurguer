-- Painel Face Burguer v2: visitantes com código, visitas (sessões), eventos e relatório completo.
-- Rode uma vez no Supabase: SQL Editor -> New query -> colar tudo -> Run.
-- Não guarda IP, nome, e-mail ou telefone: o visitante é só um código aleatório criado no aparelho.

create table if not exists public.fb_visitors (
  id           text primary key,              -- código do visitante, ex.: BB2BA9
  first_seen   timestamptz not null default now(),
  last_seen    timestamptz not null default now(),
  visits       integer not null default 0,
  total_time   integer not null default 0,    -- segundos
  wa_clicks    integer not null default 0,
  city         text,
  region       text,
  first_source text,
  is_test      boolean not null default false
);

create table if not exists public.fb_sessions (
  id           text primary key,
  visitor_id   text not null references public.fb_visitors(id) on delete cascade,
  started_at   timestamptz not null default now(),
  last_seen_at timestamptz not null default now(),
  duration_s   integer not null default 0,
  pages        integer not null default 0,
  source       text not null default 'Direto',
  utm_source   text,
  utm_medium   text,
  utm_campaign text,
  utm_term     text,
  referrer     text,
  landing      text,
  device       text,
  browser      text,
  os           text,
  city         text,
  region       text,
  wa_clicks    integer not null default 0,
  tel_clicks   integer not null default 0,
  is_test      boolean not null default false
);
create index if not exists fb_sessions_started on public.fb_sessions (started_at);
create index if not exists fb_sessions_visitor on public.fb_sessions (visitor_id);
create index if not exists fb_sessions_last on public.fb_sessions (last_seen_at);

create table if not exists public.fb_events (
  id         bigint generated always as identity primary key,
  uid        text,
  session_id text not null references public.fb_sessions(id) on delete cascade,
  visitor_id text not null,
  at         timestamptz not null default now(),
  type       text not null,
  page       text,
  label      text,
  value      integer not null default 0,
  meta       jsonb
);
create index if not exists fb_events_session on public.fb_events (session_id);
create index if not exists fb_events_type_at on public.fb_events (type, at);
create unique index if not exists fb_events_uid on public.fb_events (uid);

-- Segurança: RLS ligado e sem políticas; a chave pública não lê nem grava nada.
alter table public.fb_visitors enable row level security;
alter table public.fb_sessions enable row level security;
alter table public.fb_events   enable row level security;
revoke all on table public.fb_visitors, public.fb_sessions, public.fb_events from anon, authenticated;

-- Grava um evento vindo do site (chamada só pelo servidor).
create or replace function public.fb_track(p jsonb) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_vid  text    := left(p->>'vid', 12);
  v_sid  text    := left(p->>'sid', 24);
  v_type text    := left(p->>'t', 10);
  v_test boolean := coalesce((p->>'test')::boolean, false);
  v_sec  integer := least(greatest(coalesce((p->>'sec')::integer, 0), 0), 60);
begin
  if v_vid is null or v_sid is null or v_type is null then
    return;
  end if;

  insert into fb_visitors (id, city, region, first_source, is_test)
  values (v_vid, p->>'city', p->>'region', coalesce(p->>'src', 'Direto'), v_test)
  on conflict (id) do update set
    last_seen = now(),
    city      = coalesce(fb_visitors.city, excluded.city),
    region    = coalesce(fb_visitors.region, excluded.region),
    is_test   = fb_visitors.is_test or excluded.is_test;

  insert into fb_sessions (id, visitor_id, source, utm_source, utm_medium, utm_campaign, utm_term,
                           referrer, landing, device, browser, os, city, region, is_test)
  values (v_sid, v_vid, coalesce(p->>'src', 'Direto'), p->>'us', p->>'um', p->>'uc', p->>'ut',
          p->>'ref', p->>'p', p->>'dev', p->>'br', p->>'os', p->>'city', p->>'region', v_test)
  on conflict (id) do nothing;
  if found then
    update fb_visitors set visits = visits + 1 where id = v_vid;
  end if;

  if v_type = 'start' then
    update fb_sessions set last_seen_at = now(), is_test = is_test or v_test where id = v_sid;
    return;
  end if;

  if v_type = 'ping' then
    update fb_sessions set last_seen_at = now(), duration_s = duration_s + v_sec where id = v_sid;
    update fb_visitors set total_time = total_time + v_sec where id = v_vid;
    if p ? 'pvid' then
      update fb_events
      set value = greatest(value, least(greatest(coalesce((p->>'scroll')::integer, 0), 0), 100))
      where uid = p->>'pvid' and type = 'pv';
    end if;
    return;
  end if;

  -- O mesmo evento reenviado pelo navegador (mesmo uid) não conta duas vezes.
  insert into fb_events (uid, session_id, visitor_id, type, page, label, value, meta)
  values (p->>'uid', v_sid, v_vid, v_type, left(p->>'p', 160), left(p->>'k', 120),
          coalesce((p->>'n')::integer, 0), p->'meta')
  on conflict (uid) do nothing;
  if not found then
    return;
  end if;

  update fb_sessions set
    last_seen_at = now(),
    pages        = pages + case when v_type = 'pv' then 1 else 0 end,
    wa_clicks    = wa_clicks + case when v_type = 'wa' then 1 else 0 end,
    tel_clicks   = tel_clicks + case when v_type = 'tel' then 1 else 0 end
  where id = v_sid;
  if v_type = 'wa' then
    update fb_visitors set wa_clicks = wa_clicks + 1 where id = v_vid;
  end if;
end;
$$;

-- Números principais de um período (usado para o período atual e o anterior).
create or replace function public.fb_kpis(p_from timestamptz, p_to timestamptz, p_tests boolean)
returns json
language sql
stable
security definer
set search_path = public
as $$
  with s as (
    select * from fb_sessions
    where started_at >= p_from and started_at < p_to and (p_tests or not is_test)
  ),
  e as (
    select ev.type, ev.session_id, ev.value
    from fb_events ev join s on s.id = ev.session_id
    where ev.type in ('pv', 'add', 'cart', 'order')
  )
  select json_build_object(
    'visits',         (select count(*) from s),
    'people',         (select count(distinct visitor_id) from s),
    'returning',      (select count(distinct s.visitor_id) from s join fb_visitors v on v.id = s.visitor_id where v.visits > 1),
    'wa_sessions',    (select count(*) from s where wa_clicks > 0),
    'wa_clicks',      (select coalesce(sum(wa_clicks), 0) from s),
    'tel_clicks',     (select coalesce(sum(tel_clicks), 0) from s),
    'avg_time',       (select coalesce(round(avg(duration_s)), 0) from s),
    'median_time',    (select coalesce(round(percentile_cont(0.5) within group (order by duration_s)), 0) from s),
    'bounce',         (select count(*) from s where duration_s < 10),
    'pageviews',      (select count(*) from e where type = 'pv'),
    'avg_scroll',     (select coalesce(round(avg(value)), 0) from e where type = 'pv' and value > 0),
    'adds',           (select count(*) from e where type = 'add'),
    'add_sessions',   (select count(distinct session_id) from e where type = 'add'),
    'cart_sessions',  (select count(distinct session_id) from e where type = 'cart'),
    'order_sessions', (select count(distinct session_id) from e where type = 'order'),
    'orders',         (select count(*) from e where type = 'order')
  );
$$;

-- Relatório completo do painel.
create or replace function public.fb_report(p_from timestamptz, p_to timestamptz, p_prev_from timestamptz, p_tests boolean)
returns json
language sql
stable
security definer
set search_path = public
as $$
  with s as (
    select *, (started_at at time zone 'America/Sao_Paulo') as local
    from fb_sessions
    where started_at >= p_from and started_at < p_to and (p_tests or not is_test)
  ),
  e as (
    select ev.*, (ev.at at time zone 'America/Sao_Paulo') as local
    from fb_events ev join s on s.id = ev.session_id
  ),
  ordered as (select distinct session_id from e where type = 'order')
  select json_build_object(
    'kpis', fb_kpis(p_from, p_to, p_tests),
    'prev', fb_kpis(p_prev_from, p_from, p_tests),
    'live', (select count(*) from fb_sessions where last_seen_at > now() - interval '2 minutes' and (p_tests or not is_test)),
    'daily', (select coalesce(json_agg(d order by d.day), '[]') from (
      select to_char(local, 'YYYY-MM-DD') as day, count(*) as visits, count(distinct visitor_id) as people,
             count(*) filter (where wa_clicks > 0) as wa
      from s group by 1) d),
    'hours', (select coalesce(json_object_agg(h, n), '{}') from (
      select extract(hour from local)::int as h, count(*) as n from s group by 1) x),
    'weekdays', (select coalesce(json_object_agg(d, n), '{}') from (
      select extract(dow from local)::int as d, count(*) as n from s group by 1) x),
    'durations', (select json_build_array(
      count(*) filter (where duration_s < 10),
      count(*) filter (where duration_s >= 10 and duration_s < 30),
      count(*) filter (where duration_s >= 30 and duration_s < 60),
      count(*) filter (where duration_s >= 60 and duration_s < 180),
      count(*) filter (where duration_s >= 180 and duration_s < 600),
      count(*) filter (where duration_s >= 600)) from s),
    'scrolls', (select json_build_array(
      count(*) filter (where value < 25),
      count(*) filter (where value >= 25 and value < 50),
      count(*) filter (where value >= 50 and value < 75),
      count(*) filter (where value >= 75 and value < 100),
      count(*) filter (where value >= 100)) from e where type = 'pv'),
    'devices', (select coalesce(json_agg(x order by x.visits desc), '[]') from (
      select coalesce(device, 'Outro') as name, count(*) as visits, round(avg(duration_s)) as avg_time,
             count(*) filter (where wa_clicks > 0) as wa, count(*) filter (where id in (select session_id from ordered)) as orders
      from s group by 1) x),
    'browsers', (select coalesce(json_agg(x order by x.visits desc), '[]') from (
      select coalesce(browser, 'Outro') as name, count(*) as visits from s group by 1) x),
    'systems', (select coalesce(json_agg(x order by x.visits desc), '[]') from (
      select coalesce(os, 'Outro') as name, count(*) as visits from s group by 1) x),
    'sources', (select coalesce(json_agg(x order by x.visits desc), '[]') from (
      select source as name, count(*) as visits, round(avg(duration_s)) as avg_time,
             count(*) filter (where wa_clicks > 0) as wa, count(*) filter (where id in (select session_id from ordered)) as orders
      from s group by 1) x),
    'campaigns', (select coalesce(json_agg(x order by x.visits desc), '[]') from (
      select coalesce(utm_campaign, '-') as name, utm_source || ' / ' || coalesce(utm_medium, '-') as via, count(*) as visits,
             round(avg(duration_s)) as avg_time, count(*) filter (where wa_clicks > 0) as wa,
             count(*) filter (where id in (select session_id from ordered)) as orders
      from s where utm_source is not null group by 1, 2 order by 3 desc limit 50) x),
    'keywords', (select coalesce(json_agg(x order by x.visits desc), '[]') from (
      select utm_term as name, coalesce(utm_campaign, '-') as campaign, count(*) as visits, round(avg(duration_s)) as avg_time,
             count(*) filter (where wa_clicks > 0) as wa, count(*) filter (where id in (select session_id from ordered)) as orders
      from s where utm_term is not null group by 1, 2 order by 3 desc limit 50) x),
    'cities', (select coalesce(json_agg(x order by x.visits desc), '[]') from (
      select city as name, coalesce(region, '') as region, count(*) as visits,
             count(*) filter (where wa_clicks > 0) as wa, count(*) filter (where id in (select session_id from ordered)) as orders
      from s where city is not null group by 1, 2 order by 3 desc limit 50) x),
    'pages', (select coalesce(json_agg(x order by x.views desc), '[]') from (
      select page as name, count(*) as views, round(avg(value) filter (where value > 0)) as scroll
      from e where type = 'pv' group by 1 order by 2 desc limit 50) x),
    'wa_buttons', (select coalesce(json_agg(x order by x.n desc), '[]') from (
      select coalesce(label, 'Outro') as name, count(*) as n,
             mode() within group (order by extract(hour from local)::int) as peak
      from e where type = 'wa' group by 1) x),
    'wa_pages', (select coalesce(json_agg(x order by x.n desc), '[]') from (
      select page as name, count(*) as n from e where type = 'wa' group by 1 order by 2 desc limit 30) x),
    'clicks', (select coalesce(json_agg(x order by x.n desc), '[]') from (
      select label as name, coalesce(meta->>'where', '') as place, count(*) as n
      from e where type = 'click' and label is not null group by 1, 2 order by 3 desc limit 40) x),
    'categories', (select coalesce(json_agg(x order by x.n desc), '[]') from (
      select label as name, count(*) as n from e where type = 'cat' and label is not null group by 1) x),
    'products', (select coalesce(json_agg(x order by x.n desc), '[]') from (
      select label as name, count(*) as n, count(distinct visitor_id) as people
      from e where type = 'add' and label is not null group by 1 order by 2 desc limit 50) x),
    'searches', (select coalesce(json_agg(x order by x.n desc), '[]') from (
      select lower(label) as name, count(*) as n from e where type = 'search' and label is not null group by 1 order by 2 desc limit 50) x),
    'not_found', (select coalesce(json_agg(x order by x.n desc), '[]') from (
      select page as name, count(*) as n from e where type = 'nf' group by 1 order by 2 desc limit 30) x),
    'orders', (select coalesce(json_agg(o order by o.at desc), '[]') from (
      select e.at, e.visitor_id as code, e.value as units, e.meta->'items' as items, s.city, s.region, s.source, s.device
      from e join s on s.id = e.session_id where e.type = 'order' order by e.at desc limit 200) o),
    'visitors', (select coalesce(json_agg(v order by v.last desc), '[]') from (
      select s.visitor_id as code, count(*) as visits_period, max(vi.visits) as visits_total,
             min(vi.first_seen) as first, max(s.last_seen_at) as last, sum(s.duration_s) as time,
             sum(s.wa_clicks) as wa, sum(s.tel_clicks) as tel,
             (select count(*) from e where e.visitor_id = s.visitor_id and e.type = 'order') as orders,
             (select count(*) from e where e.visitor_id = s.visitor_id and e.type = 'add') as adds,
             max(vi.city) as city, max(vi.region) as region,
             (array_agg(s.source order by s.started_at))[1] as source,
             (array_agg(s.device order by s.started_at desc))[1] as device
      from s join fb_visitors vi on vi.id = s.visitor_id
      group by s.visitor_id order by max(s.last_seen_at) desc limit 300) v)
  );
$$;

-- Só o servidor (chave service_role, que fica no Vercel) pode chamar as funções.
revoke all on function public.fb_track(jsonb) from public, anon, authenticated;
revoke all on function public.fb_kpis(timestamptz, timestamptz, boolean) from public, anon, authenticated;
revoke all on function public.fb_report(timestamptz, timestamptz, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.fb_track(jsonb) to service_role;
grant execute on function public.fb_kpis(timestamptz, timestamptz, boolean) to service_role;
grant execute on function public.fb_report(timestamptz, timestamptz, timestamptz, boolean) to service_role;
