
-- ============================================================
-- 1. Role enum & user_roles table
-- ============================================================
CREATE TYPE public.app_role AS ENUM ('admin', 'manager', 'viewer');

CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  role app_role NOT NULL,
  UNIQUE (user_id, role)
);
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

-- Security definer function to check roles (avoids RLS recursion)
CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role app_role)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role = _role
  )
$$;

-- Helper: check if user is admin or manager
CREATE OR REPLACE FUNCTION public.is_admin_or_manager(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles
    WHERE user_id = _user_id AND role IN ('admin', 'manager')
  )
$$;

-- RLS on user_roles: everyone authenticated can read, only admins can modify
CREATE POLICY "Authenticated can read roles" ON public.user_roles
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage roles" ON public.user_roles
  FOR ALL TO authenticated USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ============================================================
-- 2. Profiles table
-- ============================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  name TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can read profiles" ON public.profiles
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated USING (auth.uid() = id);
CREATE POLICY "Users can insert own profile" ON public.profiles
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = id);

-- Trigger to auto-create profile + default viewer role on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'name', NEW.email));
  
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'viewer');
  
  RETURN NEW;
END;
$$;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- 3. Product Types
-- ============================================================
CREATE TABLE public.product_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  base_shelf_life_hours NUMERIC NOT NULL,
  recommended_temp_min NUMERIC NOT NULL,
  recommended_temp_max NUMERIC NOT NULL,
  recommended_humidity_min NUMERIC,
  recommended_humidity_max NUMERIC,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.product_types ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read product_types" ON public.product_types
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin/Manager can manage product_types" ON public.product_types
  FOR ALL TO authenticated
  USING (public.is_admin_or_manager(auth.uid()))
  WITH CHECK (public.is_admin_or_manager(auth.uid()));

-- ============================================================
-- 4. Shipments
-- ============================================================
CREATE TABLE public.shipments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_code TEXT NOT NULL UNIQUE,
  product_type_id UUID NOT NULL REFERENCES public.product_types(id),
  quantity_kg NUMERIC NOT NULL,
  vendor_name TEXT NOT NULL,
  origin TEXT NOT NULL,
  destination TEXT NOT NULL,
  vehicle_id TEXT,
  driver_name TEXT,
  start_time TIMESTAMP WITH TIME ZONE NOT NULL,
  expected_delivery_time TIMESTAMP WITH TIME ZONE NOT NULL,
  status TEXT NOT NULL DEFAULT 'Planned',
  created_by UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.shipments ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read shipments" ON public.shipments
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin/Manager can manage all shipments" ON public.shipments
  FOR ALL TO authenticated
  USING (public.is_admin_or_manager(auth.uid()))
  WITH CHECK (public.is_admin_or_manager(auth.uid()));
CREATE POLICY "Owner can manage own shipments" ON public.shipments
  FOR ALL TO authenticated
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

-- ============================================================
-- 5. Sensor Readings
-- ============================================================
CREATE TABLE public.sensor_readings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  temperature_c NUMERIC NOT NULL,
  humidity_percent NUMERIC NOT NULL,
  door_status TEXT NOT NULL DEFAULT 'Closed',
  gps_lat NUMERIC,
  gps_lng NUMERIC,
  battery_percent NUMERIC,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.sensor_readings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read sensor_readings" ON public.sensor_readings
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin/Manager can manage sensor_readings" ON public.sensor_readings
  FOR ALL TO authenticated
  USING (public.is_admin_or_manager(auth.uid()))
  WITH CHECK (public.is_admin_or_manager(auth.uid()));
CREATE POLICY "Owner can manage own shipment readings" ON public.sensor_readings
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.shipments WHERE id = shipment_id AND created_by = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.shipments WHERE id = shipment_id AND created_by = auth.uid()));

-- ============================================================
-- 6. Freshness Snapshots
-- ============================================================
CREATE TABLE public.freshness_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  timestamp TIMESTAMP WITH TIME ZONE NOT NULL,
  effective_time_consumed_hours NUMERIC NOT NULL,
  remaining_shelf_life_hours NUMERIC NOT NULL,
  freshness_score NUMERIC NOT NULL,
  risk_level TEXT NOT NULL DEFAULT 'Low',
  last_temp_c NUMERIC NOT NULL,
  last_humidity_percent NUMERIC NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.freshness_snapshots ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read freshness_snapshots" ON public.freshness_snapshots
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin/Manager can manage freshness_snapshots" ON public.freshness_snapshots
  FOR ALL TO authenticated
  USING (public.is_admin_or_manager(auth.uid()))
  WITH CHECK (public.is_admin_or_manager(auth.uid()));
CREATE POLICY "Owner can manage own shipment snapshots" ON public.freshness_snapshots
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.shipments WHERE id = shipment_id AND created_by = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.shipments WHERE id = shipment_id AND created_by = auth.uid()));

-- ============================================================
-- 7. Alerts
-- ============================================================
CREATE TABLE public.alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID NOT NULL REFERENCES public.shipments(id) ON DELETE CASCADE,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  severity TEXT NOT NULL DEFAULT 'Info',
  type TEXT NOT NULL,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'Open',
  acknowledged_by UUID REFERENCES auth.users(id),
  acknowledged_at TIMESTAMP WITH TIME ZONE,
  resolved_at TIMESTAMP WITH TIME ZONE
);
ALTER TABLE public.alerts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read alerts" ON public.alerts
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin/Manager can manage alerts" ON public.alerts
  FOR ALL TO authenticated
  USING (public.is_admin_or_manager(auth.uid()))
  WITH CHECK (public.is_admin_or_manager(auth.uid()));
CREATE POLICY "Owner can manage own shipment alerts" ON public.alerts
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.shipments WHERE id = shipment_id AND created_by = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.shipments WHERE id = shipment_id AND created_by = auth.uid()));

-- ============================================================
-- 8. Audit Events
-- ============================================================
CREATE TABLE public.audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id UUID REFERENCES public.shipments(id) ON DELETE CASCADE,
  event_time TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  event_type TEXT NOT NULL,
  details JSONB,
  actor_user_id UUID REFERENCES auth.users(id),
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read audit_events" ON public.audit_events
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admin/Manager can manage audit_events" ON public.audit_events
  FOR ALL TO authenticated
  USING (public.is_admin_or_manager(auth.uid()))
  WITH CHECK (public.is_admin_or_manager(auth.uid()));
CREATE POLICY "Owner can manage own shipment audit_events" ON public.audit_events
  FOR ALL TO authenticated
  USING (EXISTS (SELECT 1 FROM public.shipments WHERE id = shipment_id AND created_by = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.shipments WHERE id = shipment_id AND created_by = auth.uid()));

-- ============================================================
-- 9. Settings
-- ============================================================
CREATE TABLE public.settings (
  key TEXT PRIMARY KEY,
  value JSONB NOT NULL
);
ALTER TABLE public.settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Authenticated can read settings" ON public.settings
  FOR SELECT TO authenticated USING (true);
CREATE POLICY "Admins can manage settings" ON public.settings
  FOR ALL TO authenticated
  USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
