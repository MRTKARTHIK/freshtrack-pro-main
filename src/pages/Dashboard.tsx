import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Truck, AlertTriangle, Activity, ThermometerSun } from "lucide-react";
import { Link } from "react-router-dom";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, PieChart, Pie, Cell } from "recharts";
import { useRole } from "@/hooks/useRole";

const RISK_COLORS: Record<string, string> = {
  Low: "hsl(142, 71%, 45%)",
  Medium: "hsl(38, 92%, 50%)",
  High: "hsl(0, 72%, 51%)",
};

const Dashboard = () => {
  const { canManageAll, userId } = useRole();
  const [stats, setStats] = useState({ active: 0, avgFreshness: 0, highRisk: 0, criticalAlerts: 0 });
  const [shipments, setShipments] = useState<any[]>([]);
  const [freshnessDistro, setFreshnessDistro] = useState<any[]>([]);
  const [alertsByType, setAlertsByType] = useState<any[]>([]);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    // Active shipments
    let activeQuery = supabase
      .from("shipments")
      .select("id, shipment_code, status, vendor_name, origin, destination, created_by, product_types(name)")
      .in("status", ["In-Transit", "Planned"]);

    if (!canManageAll && userId) {
      activeQuery = activeQuery.eq("created_by", userId);
    }

    const { data: activeShips } = await activeQuery;

    const visibleShipmentIds = (activeShips ?? []).map((s: any) => s.id);

    // Latest snapshots per shipment
    const { data: snapshots } = visibleShipmentIds.length
      ? await supabase
          .from("freshness_snapshots")
          .select("shipment_id, freshness_score, risk_level, remaining_shelf_life_hours")
          .in("shipment_id", visibleShipmentIds)
          .order("timestamp", { ascending: false })
      : { data: [] as any[] };

    // Group snapshots by shipment (latest first)
    const latestByShipment: Record<string, any> = {};
    snapshots?.forEach((s) => {
      if (!latestByShipment[s.shipment_id]) latestByShipment[s.shipment_id] = s;
    });

    // Settings (for offline thresholds)
    const { data: settingsRows } = await supabase.from("settings").select("*");
    const settings: Record<string, any> = {};
    settingsRows?.forEach((s: any) => {
      settings[s.key] = s.value;
    });

    // Alerts
    const { data: alerts } = visibleShipmentIds.length
      ? await supabase
          .from("alerts")
          .select("shipment_id, severity, type, status")
          .eq("status", "Open")
          .in("shipment_id", visibleShipmentIds)
      : { data: [] as any[] };

    const criticalCount = alerts?.filter((a) => a.severity === "Critical").length ?? 0;

    // Freshness distribution
    const distro = { Low: 0, Medium: 0, High: 0 };
    let totalScore = 0;
    let highRisk = 0;
    Object.values(latestByShipment).forEach((s: any) => {
      distro[s.risk_level as keyof typeof distro]++;
      totalScore += s.freshness_score;
      if (s.risk_level === "High") highRisk++;
    });

    const count = Object.values(latestByShipment).length || 1;
    setStats({
      active: activeShips?.length ?? 0,
      avgFreshness: Math.round(totalScore / count),
      highRisk,
      criticalAlerts: criticalCount,
    });

    setFreshnessDistro(Object.entries(distro).map(([name, value]) => ({ name, value })));

    // Alert type aggregation
    const typeMap: Record<string, number> = {};
    alerts?.forEach((a) => { typeMap[a.type] = (typeMap[a.type] || 0) + 1; });
    setAlertsByType(Object.entries(typeMap).map(([name, value]) => ({ name, value })));

    // Sensor offline check (best-effort): if an In-Transit shipment has no recent readings,
    // create a single open SensorOffline alert.
    const offlineMinutes = Number(settings.sensor_offline_minutes ?? 30);
    if (offlineMinutes > 0 && (activeShips?.length ?? 0) > 0) {
      const { data: latestReadings } = visibleShipmentIds.length
        ? await supabase
            .from("sensor_readings")
            .select("shipment_id, timestamp")
            .in("shipment_id", visibleShipmentIds)
            .order("timestamp", { ascending: false })
        : { data: [] as any[] };

      const latestByShipment: Record<string, string> = {};
      latestReadings?.forEach((r: any) => {
        if (!latestByShipment[r.shipment_id]) latestByShipment[r.shipment_id] = r.timestamp;
      });

      const now = Date.now();
      const hasOpenOffline = (shipmentId: string) =>
        (alerts ?? []).some((a: any) => a.shipment_id === shipmentId && a.type === "SensorOffline" && a.status !== "Resolved");

      const offlineTargets = (activeShips ?? []).filter((s: any) => s.status === "In-Transit");

      for (const s of offlineTargets) {
        const lastTs = latestByShipment[s.id];
        const minutesSince = lastTs ? (now - new Date(lastTs).getTime()) / 60000 : Infinity;
        if (minutesSince >= offlineMinutes && !hasOpenOffline(s.id)) {
          await supabase.from("alerts").insert({
            shipment_id: s.id,
            severity: "Warning",
            type: "SensorOffline",
            message: lastTs
              ? `No sensor updates for ${Math.round(minutesSince)} minutes (threshold ${offlineMinutes}m).`
              : `No sensor readings received yet (threshold ${offlineMinutes}m).`,
          });
        }
      }
    }

    // Enrich shipments
    const enriched = (activeShips ?? []).slice(0, 10).map((s: any) => {
      const snap = latestByShipment[s.id];
      return {
        ...s,
        freshness: snap?.freshness_score?.toFixed(1) ?? "N/A",
        remaining: snap?.remaining_shelf_life_hours?.toFixed(1) ?? "N/A",
        risk: snap?.risk_level ?? "N/A",
      };
    });
    setShipments(enriched);
  };

  const kpis = [
    { label: "Active Shipments", value: stats.active, icon: Truck, color: "text-primary" },
    { label: "Avg Freshness", value: `${stats.avgFreshness}%`, icon: Activity, color: "text-[hsl(var(--success))]" },
    { label: "High Risk", value: stats.highRisk, icon: ThermometerSun, color: "text-[hsl(var(--warning))]" },
    { label: "Critical Alerts", value: stats.criticalAlerts, icon: AlertTriangle, color: "text-destructive" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Dashboard</h1>
        <p className="text-muted-foreground">Meat supply chain freshness overview</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {kpis.map((kpi) => (
          <Card key={kpi.label}>
            <CardContent className="flex items-center gap-4 p-6">
              <kpi.icon className={`h-8 w-8 ${kpi.color}`} />
              <div>
                <p className="text-sm text-muted-foreground">{kpi.label}</p>
                <p className="text-2xl font-bold">{kpi.value}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle className="text-base">Risk Distribution</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={freshnessDistro} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} label>
                  {freshnessDistro.map((entry) => (
                    <Cell key={entry.name} fill={RISK_COLORS[entry.name] ?? "#888"} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader><CardTitle className="text-base">Open Alerts by Type</CardTitle></CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={alertsByType}>
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} />
                <Tooltip />
                <Bar dataKey="value" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Active Shipments</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Route</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Freshness</TableHead>
                <TableHead>Risk</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shipments.map((s) => (
                <TableRow key={s.id}>
                  <TableCell>
                    <Link to={`/shipments/${s.id}`} className="font-medium text-primary hover:underline">
                      {s.shipment_code}
                    </Link>
                  </TableCell>
                  <TableCell>{s.product_types?.name}</TableCell>
                  <TableCell>{s.origin} → {s.destination}</TableCell>
                  <TableCell><Badge variant="outline">{s.status}</Badge></TableCell>
                  <TableCell>{s.freshness}%</TableCell>
                  <TableCell>
                    <Badge variant={s.risk === "High" ? "destructive" : s.risk === "Medium" ? "secondary" : "outline"}>
                      {s.risk}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
              {shipments.length === 0 && (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">No active shipments</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};

export default Dashboard;
