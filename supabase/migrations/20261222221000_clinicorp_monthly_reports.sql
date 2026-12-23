create table if not exists public.clinicorp_monthly_reports (
 period date primary key check(extract(day from period)=1), captured_on date not null,
 unit_name text not null, source text not null check(source='Clinicorp · Dashboard Analítico'),
 income numeric(16,2) not null, expenses numeric(16,2) not null, sales numeric(16,2) not null, opportunities numeric(16,2) not null, converted numeric(16,2) not null, forecast numeric(16,2) not null, collected numeric(16,2) not null, overdue numeric(16,2) not null,
 check(forecast-collected=overdue));
alter table public.clinicorp_monthly_reports enable row level security;
revoke all on public.clinicorp_monthly_reports from public,anon,authenticated;
grant select on public.clinicorp_monthly_reports to authenticated;
do $$ begin
if not exists (select 1 from pg_policies where schemaname='public' and tablename='clinicorp_monthly_reports' and policyname='clinicorp_admin_read') then
create policy clinicorp_admin_read on public.clinicorp_monthly_reports for select to authenticated using(exists(select 1 from public.user_roles r where r.user_id=(select auth.uid()) and r.role='admin'));

end if;
end; $$;
