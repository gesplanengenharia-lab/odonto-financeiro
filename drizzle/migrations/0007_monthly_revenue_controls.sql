CREATE TABLE public.monthly_revenue_controls (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  month date NOT NULL UNIQUE,
  informed_revenue numeric NOT NULL,
  notes text,
  version integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid DEFAULT auth.uid(),
  CONSTRAINT monthly_revenue_controls_month_start CHECK (month = date_trunc('month', month)::date),
  CONSTRAINT monthly_revenue_controls_amount CHECK (informed_revenue >= 0 AND informed_revenue <= 999999999)
);

GRANT SELECT, INSERT, UPDATE ON public.monthly_revenue_controls TO authenticated;
GRANT ALL ON public.monthly_revenue_controls TO service_role;

ALTER TABLE public.monthly_revenue_controls ENABLE ROW LEVEL SECURITY;

CREATE POLICY monthly_revenue_controls_admin_read ON public.monthly_revenue_controls
  FOR SELECT TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY monthly_revenue_controls_admin_insert ON public.monthly_revenue_controls
  FOR INSERT TO authenticated
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY monthly_revenue_controls_admin_update ON public.monthly_revenue_controls
  FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

CREATE FUNCTION finance_private.stamp_monthly_revenue_control() RETURNS trigger
  LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $stamp$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.created_at := clock_timestamp();
    NEW.updated_at := NEW.created_at;
    NEW.updated_by := auth.uid();
    NEW.version := 1;
    RETURN NEW;
  END IF;
  IF (NEW.id, NEW.month, NEW.created_at) IS DISTINCT FROM (OLD.id, OLD.month, OLD.created_at) THEN
    RAISE EXCEPTION 'Identidade e competencia do controle nao podem ser alteradas.';
  END IF;
  NEW.version := OLD.version + 1;
  NEW.updated_at := clock_timestamp();
  NEW.updated_by := auth.uid();
  RETURN NEW;
END;
$stamp$;
REVOKE ALL ON FUNCTION finance_private.stamp_monthly_revenue_control() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER stamp_monthly_revenue_control
  BEFORE INSERT OR UPDATE ON public.monthly_revenue_controls
  FOR EACH ROW EXECUTE FUNCTION finance_private.stamp_monthly_revenue_control();
CREATE TRIGGER audit_monthly_revenue_control
  AFTER INSERT OR UPDATE ON public.monthly_revenue_controls
  FOR EACH ROW EXECUTE FUNCTION finance_private.audit_financial_change();