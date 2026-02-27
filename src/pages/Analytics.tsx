import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, LabelList } from "recharts";
import { useRole } from "@/hooks/useRole";

const Analytics = () => {
  const { canManageAll, userId } = useRole();
  const [readings, setReadings] = useState<any[]>([]);
  const [shipments, setShipments] = useState<any[]>([]);
  const [productTypes, setProductTypes] = useState<any[]>([]);
  const [productFilter, setProductFilter] = useState("all");
  const [vendorFilter, setVendorFilter] = useState("all");

  useEffect(() => {
    loadData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadData = async () => {
    let shipmentsQuery = supabase.from("shipments").select("*");
    if (!canManageAll && userId) {
      shipmentsQuery = shipmentsQuery.eq("created_by", userId);
    }

    const [{ data: r }, { data: s }, { data: pt }] = await Promise.all([
      supabase
        .from("sensor_readings")
        .select("*, shipments(shipment_code, origin, destination, vendor_name, product_type_id, created_by)")
        .order("timestamp"),
      shipmentsQuery,
      supabase.from("product_types").select("*"),
    ]);

    const allReadings = r ?? [];
    const visibleReadings = !canManageAll && userId ? allReadings.filter((x) => x.shipments?.created_by === userId) : allReadings;

    setReadings(visibleReadings);
    setShipments(s ?? []);
    setProductTypes(pt ?? []);
  };

  // Filter readings
  const filteredReadings = readings.filter((r) => {
    if (productFilter !== "all" && r.shipments?.product_type_id !== productFilter) return false;
    if (vendorFilter !== "all" && r.shipments?.vendor_name !== vendorFilter) return false;
    return true;
  });

  // Build product type map for threshold lookups
  const productTypeById = new Map<string, any>(productTypes.map((pt) => [pt.id, pt]));

  // Route excursion analysis (robust)
  // - Uses each product type's recommended max temp if available (fallback 4°C)
  // - Computes excursion events (segments) + duration from timestamps
  type RouteAgg = { events: number; totalMinutes: number; routesReadings: number };
  const routeAgg: Record<string, RouteAgg> = {};

  const readingsByShipment: Record<string, any[]> = {};
  for (const r of filteredReadings) {
    const sid = r.shipment_id;
    if (!sid) continue;
    (readingsByShipment[sid] ||= []).push(r);
  }

  for (const sid of Object.keys(readingsByShipment)) {
    const list = readingsByShipment[sid]
      .filter((x) => x.shipments)
      .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());
    if (list.length === 0) continue;

    const routeFull = `${list[0].shipments.origin} → ${list[0].shipments.destination}`;
    if (!routeAgg[routeFull]) routeAgg[routeFull] = { events: 0, totalMinutes: 0, routesReadings: 0 };

    const ptId = list[0].shipments.product_type_id as string | undefined;
    const pt = ptId ? productTypeById.get(ptId) : null;
    const maxTemp = typeof pt?.recommended_temp_max === "number" ? pt.recommended_temp_max : 4;

    let inExcursion = false;

    for (let i = 0; i < list.length; i++) {
      const cur = list[i];
      routeAgg[routeFull].routesReadings++;

      const curTemp = Number(cur.temperature_c);
      const isExc = Number.isFinite(curTemp) && curTemp > maxTemp;

      // Start of a new excursion event
      if (isExc && !inExcursion) {
        routeAgg[routeFull].events++;
        inExcursion = true;
      }
      if (!isExc) inExcursion = false;

      // Interval minutes = time to next reading (fallback 15)
      const next = list[i + 1];
      const minutes = next ? Math.max(0, (new Date(next.timestamp).getTime() - new Date(cur.timestamp).getTime()) / 60000) : 15;
      const safeMinutes = Math.min(minutes, 120); // cap large gaps

      if (isExc) {
        routeAgg[routeFull].totalMinutes += safeMinutes;
      }
    }
  }

  const routeData = Object.entries(routeAgg)
    .map(([route, data]) => ({
      route: route.length > 25 ? route.slice(0, 25) + "…" : route,
      excursions: data.events,
      avgDuration: data.events > 0 ? Math.round(data.totalMinutes / data.events) : 0,
    }))
    .sort((a, b) => b.excursions - a.excursions)
    .slice(0, 10);

  const vendors = [...new Set(shipments.map((s) => s.vendor_name).filter(Boolean))];

  const hasAnyReadings = filteredReadings.length > 0;
  const hasAnyExcursions = routeData.some((d) => d.excursions > 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Analytics</h1>
        <p className="text-muted-foreground">Supply chain performance analysis</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Select value={productFilter} onValueChange={setProductFilter}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Product" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Products</SelectItem>
            {productTypes.map((pt) => (
              <SelectItem key={pt.id} value={pt.id}>{pt.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={vendorFilter} onValueChange={setVendorFilter}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Vendor" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Vendors</SelectItem>
            {vendors.map((v) => (
              <SelectItem key={v} value={v}>{v}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top Routes by Temperature Excursions</CardTitle>
          </CardHeader>
          <CardContent>
            {!hasAnyReadings ? (
              <div className="h-[280px] flex items-center justify-center text-sm text-muted-foreground">
                No sensor readings yet. Add readings or run Simulation to see analytics.
              </div>
            ) : !hasAnyExcursions ? (
              <div className="h-[280px] flex items-center justify-center text-sm text-muted-foreground">
                No temperature excursions detected for the selected filters.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={routeData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="route" width={140} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="excursions" fill="hsl(var(--destructive))" radius={[0, 4, 4, 0]}>
                    <LabelList dataKey="excursions" position="right" fontSize={11} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Avg Excursion Duration (min)</CardTitle>
          </CardHeader>
          <CardContent>
            {!hasAnyReadings ? (
              <div className="h-[280px] flex items-center justify-center text-sm text-muted-foreground">
                No sensor readings yet. Add readings or run Simulation to see analytics.
              </div>
            ) : !hasAnyExcursions ? (
              <div className="h-[280px] flex items-center justify-center text-sm text-muted-foreground">
                No excursions available, so average duration is 0.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height={280}>
                <BarChart data={routeData} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" />
                  <YAxis type="category" dataKey="route" width={140} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  {/* Use a guaranteed theme variable (primary). --warning isn't defined in the theme. */}
                  <Bar dataKey="avgDuration" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]}>
                    <LabelList dataKey="avgDuration" position="right" fontSize={11} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default Analytics;
