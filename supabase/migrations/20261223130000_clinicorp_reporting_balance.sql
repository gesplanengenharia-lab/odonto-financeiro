alter table public.clinicorp_monthly_reports
  drop constraint if exists clinicorp_monthly_reports_check,
  drop constraint if exists clinicorp_reporting_balance,
  add constraint clinicorp_reporting_balance check (
    forecast-collected=overdue or (
      captured_on >= period and captured_on < (period+interval '1 month')::date - 1
      and forecast-collected>=overdue and overdue>=0
    )
  );
