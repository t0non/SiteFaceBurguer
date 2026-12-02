-- Métricas do site Face Burguer (painel /admin).
-- Rode uma vez no Supabase: SQL Editor -> New query -> colar tudo -> Run.
-- Nada aqui guarda IP ou dado pessoal: só contadores por dia e um código de visitante que muda todo dia/mês.

create table if not exists public.metric_counts (
  day   date   not null,
  field text   not null,
  total bigint not null default 0,
  primary key (day, field)
);

create table if not exists public.metric_visitors (
  period  text not null,  -- 'd:2026-12-02' (dia) ou 'm:2026-12' (mês)
  visitor text not null,  -- hash embaralhado, troca a cada dia/mês
  primary key (period, visitor)
);

-- Segurança: com RLS ligado e sem políticas, a chave pública (anon) não lê nem grava nada.
alter table public.metric_counts   enable row level security;
alter table public.metric_visitors enable row level security;
revoke all on table public.metric_counts, public.metric_visitors from anon, authenticated;

-- Soma os contadores de um evento e registra o visitante do dia/mês.
create or replace function public.track_metrics(
  p_day date,
  p_fields text[],
  p_amounts integer[],
  p_periods text[] default '{}',
  p_visitors text[] default '{}'
) returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into metric_counts (day, field, total)
  select p_day, f, sum(a) from unnest(p_fields, p_amounts) as t(f, a) group by f
  on conflict (day, field) do update set total = metric_counts.total + excluded.total;

  insert into metric_visitors (period, visitor)
  select p, v from unnest(p_periods, p_visitors) as t(p, v)
  on conflict do nothing;
end;
$$;

-- Relatório do painel: série diária, rankings do período e visitantes únicos por dia/mês.
create or replace function public.metrics_report(p_from date, p_to date, p_months text[])
returns json
language sql
stable
security definer
set search_path = public
as $$
  select json_build_object(
    'daily', coalesce((
      select json_agg(json_build_object('day', day, 'field', field, 'total', total))
      from metric_counts
      where day between p_from and p_to and (position(':' in field) = 0 or field like 'ev:%')
    ), '[]'::json),
    'breakdown', coalesce((
      select json_agg(json_build_object('field', field, 'total', s))
      from (
        select field, sum(total) as s
        from metric_counts
        where day between p_from and p_to and position(':' in field) > 0 and field not like 'ev:%'
        group by field
      ) b
    ), '[]'::json),
    'visitors_by_day', coalesce((
      select json_object_agg(substr(period, 3), n)
      from (
        select period, count(*) as n from metric_visitors
        where period >= 'd:' || p_from::text and period <= 'd:' || p_to::text
        group by period
      ) v
    ), '{}'::json),
    'visitors_by_month', coalesce((
      select json_object_agg(substr(period, 3), n)
      from (
        select period, count(*) as n from metric_visitors
        where period in (select 'm:' || m from unnest(p_months) as m)
        group by period
      ) w
    ), '{}'::json)
  );
$$;

-- Só o servidor (chave service_role, que fica no Vercel) pode chamar as funções.
revoke all on function public.track_metrics(date, text[], integer[], text[], text[]) from public, anon, authenticated;
revoke all on function public.metrics_report(date, date, text[]) from public, anon, authenticated;
grant execute on function public.track_metrics(date, text[], integer[], text[], text[]) to service_role;
grant execute on function public.metrics_report(date, date, text[]) to service_role;
