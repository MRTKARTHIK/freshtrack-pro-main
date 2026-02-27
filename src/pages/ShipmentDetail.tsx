import { useEffect, useState, useRef, useCallback } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useRole } from "@/hooks/useRole";
import { useAuth } from "@/contexts/AuthContext";
import { recalculateShipment } from "@/lib/recalculate";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from "recharts";
import { Thermometer, Droplets, DoorOpen, Battery, Play, Square, Plus, Pencil, Trash2, Check, CheckCheck, Download, Printer } from "lucide-react";
import { format } from "date-fns";

interface ReadingForm {
  timestamp: string;
  temperature_c: number;
  humidity_percent: number;
  door_status: string;
  gps_lat: string;
  gps_lng: string;
  battery_percent: string;
  notes: string;
}

const emptyReadingForm: ReadingForm = {
  timestamp: "",
  temperature_c: 3,
  humidity_percent: 70,
  door_status: "Closed",
  gps_lat: "",
  gps_lng: "",
  battery_percent: "100",
  notes: "",
};

const ShipmentDetail = () => {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const { canEditShipment } = useRole();
  const { user } = useAuth();
  const [shipment, setShipment] = useState<any>(null);
  const [readings, setReadings] = useState<any[]>([]);
  const [snapshots, setSnapshots] = useState<any[]>([]);
  const [alerts, setAlerts] = useState<any[]>([]);
  const [auditEvents, setAuditEvents] = useState<any[]>([]);

  // Reading dialog
  const [readingDialogOpen, setReadingDialogOpen] = useState(false);
  const [editingReadingId, setEditingReadingId] = useState<string | null>(null);
  const [readingForm, setReadingForm] = useState<ReadingForm>(emptyReadingForm);
  const [deleteReadingId, setDeleteReadingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  // Simulation
  const simRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [simulating, setSimulating] = useState(false);
  const simBatteryRef = useRef(100);

  const loadAll = useCallback(async () => {
    if (!id) return;
    const [{ data: s }, { data: r }, { data: sn }, { data: a }, { data: ae }] = await Promise.all([
      supabase.from("shipments").select("*, product_types(*)").eq("id", id).single(),
      supabase.from("sensor_readings").select("*").eq("shipment_id", id).order("timestamp", { ascending: true }),
      supabase.from("freshness_snapshots").select("*").eq("shipment_id", id).order("timestamp", { ascending: true }),
      supabase.from("alerts").select("*").eq("shipment_id", id).order("created_at", { ascending: false }),
      supabase.from("audit_events").select("*").eq("shipment_id", id).order("event_time", { ascending: false }).limit(50),
    ]);
    setShipment(s);
    setReadings(r ?? []);
    setSnapshots(sn ?? []);
    setAlerts(a ?? []);
    setAuditEvents(ae ?? []);
  }, [id]);

  useEffect(() => { loadAll(); }, [loadAll]);

  const latestSnap = snapshots[snapshots.length - 1];
  const latestReading = readings[readings.length - 1];

  // Export helpers
  const exportReadingsCsv = () => {
    if (!shipment) return;
    const header = [
      "timestamp",
      "temperature_c",
      "humidity_percent",
      "door_status",
      "gps_lat",
      "gps_lng",
      "battery_percent",
      "notes",
    ];
    const rows = readings.map((r) => [
      r.timestamp,
      r.temperature_c,
      r.humidity_percent,
      r.door_status,
      r.gps_lat ?? "",
      r.gps_lng ?? "",
      r.battery_percent ?? "",
      (r.notes ?? "").toString().replaceAll("\n", " ").replaceAll(",", " "),
    ]);
    const csv = [header.join(","), ...rows.map((row) => row.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${shipment.shipment_code}_sensor_readings.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const printReport = () => {
    if (!shipment) return;
    const win = window.open("", "_blank");
    if (!win) return;

    // Fallbacks: a shipment can exist before the first sensor reading arrives.
    // In that case show a sensible default freshness instead of N/A.
    const baseShelfLife = Number(shipment.product_types?.base_shelf_life_hours ?? NaN);
    const reportReading = latestReading;
    const reportSnap = latestSnap ?? (
      Number.isFinite(baseShelfLife)
        ? { freshness_score: 100, remaining_shelf_life_hours: baseShelfLife, risk_level: "Low" }
        : null
    );
    const noReadingsNote = !reportReading
      ? `<p class="muted" style="margin: 8px 0 0;">No sensor readings recorded yet. Add a reading or run simulation, then generate the report again.</p>`
      : "";

    const esc = (s: any) => String(s ?? "").replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
    const alertsHtml = (alerts ?? []).slice(0, 20).map((a) =>
      `<tr><td>${esc(format(new Date(a.created_at), "MMM d HH:mm"))}</td><td>${esc(a.severity)}</td><td>${esc(a.type)}</td><td>${esc(a.status)}</td><td>${esc(a.message)}</td></tr>`
    ).join("");

    const html = `
      <html>
        <head>
          <title>${esc(shipment.shipment_code)} - Report</title>
          <style>
            body { font-family: Arial, sans-serif; padding: 24px; }
            h1 { margin: 0 0 8px; }
            .muted { color: #666; margin: 0 0 16px; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 16px 0; }
            .card { border: 1px solid #ddd; border-radius: 8px; padding: 12px; }
            table { width: 100%; border-collapse: collapse; margin-top: 8px; }
            th, td { border: 1px solid #ddd; padding: 6px 8px; font-size: 12px; }
            th { background: #f6f6f6; text-align: left; }
          </style>
        </head>
        <body>
          <h1>FreshTwin Shipment Report</h1>
          <p class="muted">Generated on ${esc(new Date().toLocaleString())}</p>

          <div class="card">
            <strong>Shipment:</strong> ${esc(shipment.shipment_code)}<br/>
            <strong>Product:</strong> ${esc(shipment.product_types?.name)}<br/>
            <strong>Route:</strong> ${esc(shipment.origin)} → ${esc(shipment.destination)}<br/>
            <strong>Status:</strong> ${esc(shipment.status)}<br/>
            <strong>Vendor:</strong> ${esc(shipment.vendor_name)}
          </div>

          <div class="grid">
            <div class="card">
              <strong>Latest Reading</strong><br/>
              Time: ${esc(reportReading ? format(new Date(reportReading.timestamp), "MMM d HH:mm") : "N/A")}<br/>
              Temp: ${esc(reportReading?.temperature_c ?? "N/A")} °C<br/>
              Humidity: ${esc(reportReading?.humidity_percent ?? "N/A")} %<br/>
              Door: ${esc(reportReading?.door_status ?? "N/A")}<br/>
              Battery: ${esc(reportReading?.battery_percent ?? "N/A")} %
              ${noReadingsNote}
            </div>
            <div class="card">
              <strong>Latest Freshness</strong><br/>
              Score: ${esc(reportSnap?.freshness_score?.toFixed?.(2) ?? "N/A")} %<br/>
              Remaining: ${esc(reportSnap?.remaining_shelf_life_hours?.toFixed?.(2) ?? "N/A")} hours<br/>
              Risk: ${esc(reportSnap?.risk_level ?? "N/A")}
            </div>
          </div>

          <div class="card">
            <strong>Recent Alerts (max 20)</strong>
            <table>
              <thead><tr><th>Time</th><th>Severity</th><th>Type</th><th>Status</th><th>Message</th></tr></thead>
              <tbody>${alertsHtml || '<tr><td colspan="5">No alerts</td></tr>'}</tbody>
            </table>
          </div>

          <p class="muted" style="margin-top:16px;">Tip: Use your browser's Print dialog to save as PDF.</p>
        </body>
      </html>
    `;

    win.document.open();
    win.document.write(html);
    win.document.close();
    win.focus();
    win.print();
  };

  // Status update
  const updateStatus = async (status: string) => {
    const { error } = await supabase.from("shipments").update({ status }).eq("id", id!);
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    else {
      toast({ title: `Status updated to ${status}` });
      await supabase.from("audit_events").insert({ shipment_id: id, event_type: "StatusChange", details: { status }, actor_user_id: user?.id });
      loadAll();
    }
  };

  // Reading CRUD
  const openAddReading = () => {
    setEditingReadingId(null);
    setReadingForm({ ...emptyReadingForm, timestamp: new Date().toISOString().slice(0, 16) });
    setReadingDialogOpen(true);
  };

  const openEditReading = (r: any) => {
    setEditingReadingId(r.id);
    setReadingForm({
      timestamp: r.timestamp?.slice(0, 16) ?? "",
      temperature_c: r.temperature_c,
      humidity_percent: r.humidity_percent,
      door_status: r.door_status,
      gps_lat: r.gps_lat?.toString() ?? "",
      gps_lng: r.gps_lng?.toString() ?? "",
      battery_percent: r.battery_percent?.toString() ?? "",
      notes: r.notes ?? "",
    });
    setReadingDialogOpen(true);
  };

  const saveReading = async () => {
    // Basic validation to avoid runtime errors that keep the UI in "Saving" state.
    if (!readingForm.timestamp || Number.isNaN(new Date(readingForm.timestamp).getTime())) {
      toast({ title: "Invalid time", description: "Please select a valid timestamp.", variant: "destructive" });
      return;
    }
    if (readingForm.temperature_c === "" || Number.isNaN(Number(readingForm.temperature_c))) {
      toast({ title: "Invalid temperature", description: "Please enter a valid temperature.", variant: "destructive" });
      return;
    }
    if (readingForm.humidity_percent === "" || Number.isNaN(Number(readingForm.humidity_percent))) {
      toast({ title: "Invalid humidity", description: "Please enter a valid humidity percentage.", variant: "destructive" });
      return;
    }

    setSaving(true);
    try {
      const payload = {
        shipment_id: id!,
        timestamp: new Date(readingForm.timestamp).toISOString(),
        temperature_c: Number(readingForm.temperature_c),
        humidity_percent: Number(readingForm.humidity_percent),
        door_status: readingForm.door_status,
        gps_lat: readingForm.gps_lat ? Number(readingForm.gps_lat) : null,
        gps_lng: readingForm.gps_lng ? Number(readingForm.gps_lng) : null,
        battery_percent: readingForm.battery_percent ? Number(readingForm.battery_percent) : null,
        notes: readingForm.notes || null,
      };

      let error;
      if (editingReadingId) {
        ({ error } = await supabase.from("sensor_readings").update(payload).eq("id", editingReadingId));
      } else {
        ({ error } = await supabase.from("sensor_readings").insert(payload));
      }

      if (error) {
        toast({ title: "Save failed", description: error.message, variant: "destructive" });
      } else {
        toast({ title: editingReadingId ? "Reading updated" : "Reading added" });
        setReadingDialogOpen(false);
        await recalculateShipment(id!);
        loadAll();
      }
    } catch (e: any) {
      const msg = e?.name === "AbortError"
        ? "Request timed out. Check your Supabase URL/key and internet connection."
        : (e?.message || String(e));
      toast({ title: "Save failed", description: msg, variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const deleteReading = async () => {
    if (!deleteReadingId) return;
    const { error } = await supabase.from("sensor_readings").delete().eq("id", deleteReadingId);
    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Reading deleted" });
      setDeleteReadingId(null);
      await recalculateShipment(id!);
      loadAll();
    }
  };

  // Alert actions
  const acknowledgeAlert = async (alertId: string) => {
    const { error } = await supabase.from("alerts").update({ status: "Acknowledged", acknowledged_by: user?.id, acknowledged_at: new Date().toISOString() }).eq("id", alertId);
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    else loadAll();
  };

  const resolveAlert = async (alertId: string) => {
    const { error } = await supabase.from("alerts").update({ status: "Resolved", resolved_at: new Date().toISOString() }).eq("id", alertId);
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    else loadAll();
  };

  // Simulation
  const startSim = async () => {
    setSimulating(true);
    simBatteryRef.current = latestReading?.battery_percent ?? 100;
    await supabase.from("audit_events").insert({ shipment_id: id, event_type: "SimulationStart", details: {}, actor_user_id: user?.id });

    simRef.current = setInterval(async () => {
      const isSpike = Math.random() < 0.15;
      const temp = isSpike ? 8 + Math.random() * 4 : 2 + Math.random() * 4;
      const hum = 60 + Math.random() * 25;
      const doorOpen = Math.random() < 0.1;
      simBatteryRef.current = Math.max(0, simBatteryRef.current - 0.1 - Math.random() * 0.3);

      const { error } = await supabase.from("sensor_readings").insert({
        shipment_id: id!,
        timestamp: new Date().toISOString(),
        temperature_c: Number(temp.toFixed(2)),
        humidity_percent: Number(hum.toFixed(1)),
        door_status: doorOpen ? "Open" : "Closed",
        battery_percent: Number(simBatteryRef.current.toFixed(1)),
      });
      if (!error) {
        await recalculateShipment(id!);
        loadAll();
      }
    }, 10000);
  };

  const stopSim = async () => {
    if (simRef.current) clearInterval(simRef.current);
    simRef.current = null;
    setSimulating(false);
    await supabase.from("audit_events").insert({ shipment_id: id, event_type: "SimulationStop", details: {}, actor_user_id: user?.id });
    loadAll();
  };

  useEffect(() => {
    return () => { if (simRef.current) clearInterval(simRef.current); };
  }, []);

  const chartData = snapshots.map((s) => ({
    time: format(new Date(s.timestamp), "HH:mm"),
    temp: s.last_temp_c,
    freshness: s.freshness_score,
    humidity: s.last_humidity_percent,
  }));

  if (!shipment) return <div className="p-8 text-center text-muted-foreground">Loading...</div>;

  // Follow DB rules: Admin/Manager can edit all, others can edit only their own shipment.
  const canEditThisShipment = canEditShipment(shipment.created_by);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">{shipment.shipment_code}</h1>
          <p className="text-muted-foreground">{shipment.origin} → {shipment.destination} · {shipment.product_types?.name}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={exportReadingsCsv}>
            <Download className="mr-2 h-4 w-4" />Export CSV
          </Button>
          <Button variant="outline" onClick={printReport}>
            <Printer className="mr-2 h-4 w-4" />Print / PDF
          </Button>
          {canEditThisShipment && (
            <>
              <Button variant="outline" onClick={openAddReading}><Plus className="mr-2 h-4 w-4" />Add Reading</Button>
              <Select value={shipment.status} onValueChange={updateStatus}>
                <SelectTrigger className="w-[160px]"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Planned", "In-Transit", "Delivered", "Cancelled"].map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!simulating ? (
                <Button onClick={startSim}><Play className="mr-2 h-4 w-4" />Simulate</Button>
              ) : (
                <Button variant="destructive" onClick={stopSim}><Square className="mr-2 h-4 w-4" />Stop</Button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Twin State */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Thermometer className="h-6 w-6 text-primary" />
            <div>
              <p className="text-xs text-muted-foreground">Temperature</p>
              <p className="text-lg font-bold">{latestReading?.temperature_c?.toFixed(1) ?? "–"}°C</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Droplets className="h-6 w-6 text-[hsl(var(--info))]" />
            <div>
              <p className="text-xs text-muted-foreground">Humidity</p>
              <p className="text-lg font-bold">{latestReading?.humidity_percent?.toFixed(1) ?? "–"}%</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <DoorOpen className="h-6 w-6 text-[hsl(var(--warning))]" />
            <div>
              <p className="text-xs text-muted-foreground">Door</p>
              <p className="text-lg font-bold">{latestReading?.door_status ?? "–"}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center gap-3 p-4">
            <Battery className="h-6 w-6 text-[hsl(var(--success))]" />
            <div>
              <p className="text-xs text-muted-foreground">Battery</p>
              <p className="text-lg font-bold">{latestReading?.battery_percent?.toFixed(0) ?? "–"}%</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Freshness</p>
            <p className="text-lg font-bold">{latestSnap?.freshness_score?.toFixed(1) ?? "–"}%</p>
            <Badge variant={latestSnap?.risk_level === "High" ? "destructive" : latestSnap?.risk_level === "Medium" ? "secondary" : "outline"}>
              {latestSnap?.risk_level ?? "N/A"} · {latestSnap?.remaining_shelf_life_hours?.toFixed(1) ?? "–"}h left
            </Badge>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid gap-4 lg:grid-cols-3">
        {[
          { key: "temp", label: "Temperature (°C)", color: "hsl(var(--destructive))" },
          { key: "humidity", label: "Humidity (%)", color: "hsl(var(--info))" },
          { key: "freshness", label: "Freshness (%)", color: "hsl(var(--success))" },
        ].map(({ key, label, color }) => (
          <Card key={key}>
            <CardHeader className="pb-2"><CardTitle className="text-sm">{label}</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="time" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey={key} stroke={color} dot={false} strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Alerts */}
      <Card>
        <CardHeader><CardTitle className="text-base">Alerts</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Severity</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Message</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {alerts.map((a) => (
                <TableRow key={a.id}>
                  <TableCell>
                    <Badge variant={a.severity === "Critical" ? "destructive" : a.severity === "Warning" ? "secondary" : "outline"}>
                      {a.severity}
                    </Badge>
                  </TableCell>
                  <TableCell>{a.type}</TableCell>
                  <TableCell className="max-w-xs truncate">{a.message}</TableCell>
                  <TableCell>{a.status}</TableCell>
                  <TableCell className="text-right">
                    {canEditThisShipment && a.status === "Open" && (
                      <Button variant="ghost" size="sm" onClick={() => acknowledgeAlert(a.id)}>
                        <Check className="mr-1 h-3 w-3" />Ack
                      </Button>
                    )}
                    {canEditThisShipment && a.status === "Acknowledged" && (
                      <Button variant="ghost" size="sm" onClick={() => resolveAlert(a.id)}>
                        <CheckCheck className="mr-1 h-3 w-3" />Resolve
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {alerts.length === 0 && (
                <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground py-6">No alerts</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Sensor Readings */}
      <Card>
        <CardHeader><CardTitle className="text-base">Sensor Readings</CardTitle></CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Temp (°C)</TableHead>
                <TableHead>Humidity (%)</TableHead>
                <TableHead>Door</TableHead>
                <TableHead>Battery</TableHead>
                {canEditThisShipment && <TableHead className="text-right">Actions</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {readings.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="text-xs">{format(new Date(r.timestamp), "MMM d HH:mm")}</TableCell>
                  <TableCell>{r.temperature_c}</TableCell>
                  <TableCell>{r.humidity_percent}</TableCell>
                  <TableCell>{r.door_status}</TableCell>
                  <TableCell>{r.battery_percent ?? "–"}</TableCell>
                  {canEditThisShipment && (
                    <TableCell className="text-right">
                      <Button variant="ghost" size="icon" onClick={() => openEditReading(r)}>
                        <Pencil className="h-3 w-3" />
                      </Button>
                      <Button variant="ghost" size="icon" onClick={() => setDeleteReadingId(r.id)}>
                        <Trash2 className="h-3 w-3 text-destructive" />
                      </Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
              {readings.length === 0 && (
                <TableRow><TableCell colSpan={canEditThisShipment ? 6 : 5} className="text-center text-muted-foreground py-6">No readings</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Audit Timeline */}
      <Card>
        <CardHeader><CardTitle className="text-base">Audit Log</CardTitle></CardHeader>
        <CardContent>
          <div className="space-y-2">
            {auditEvents.map((e) => (
              <div key={e.id} className="flex items-start gap-3 rounded-lg border p-3 text-sm">
                <div className="text-xs text-muted-foreground whitespace-nowrap">
                  {format(new Date(e.event_time), "MMM d HH:mm")}
                </div>
                <div>
                  <span className="font-medium">{e.event_type}</span>
                  {e.details && <span className="ml-2 text-muted-foreground">{JSON.stringify(e.details)}</span>}
                </div>
              </div>
            ))}
            {auditEvents.length === 0 && <p className="text-center text-muted-foreground">No audit events</p>}
          </div>
        </CardContent>
      </Card>

      {/* Reading Dialog */}
      <Dialog open={readingDialogOpen} onOpenChange={setReadingDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingReadingId ? "Edit Reading" : "Add Reading"}</DialogTitle>
            <DialogDescription>Enter sensor reading data.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label>Timestamp</Label>
              <Input type="datetime-local" value={readingForm.timestamp} onChange={(e) => setReadingForm({ ...readingForm, timestamp: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Temperature (°C)</Label>
                <Input type="number" step="0.1" value={readingForm.temperature_c} onChange={(e) => setReadingForm({ ...readingForm, temperature_c: Number(e.target.value) })} />
              </div>
              <div className="space-y-2">
                <Label>Humidity (%)</Label>
                <Input type="number" step="0.1" value={readingForm.humidity_percent} onChange={(e) => setReadingForm({ ...readingForm, humidity_percent: Number(e.target.value) })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Door Status</Label>
                <Select value={readingForm.door_status} onValueChange={(v) => setReadingForm({ ...readingForm, door_status: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Closed">Closed</SelectItem>
                    <SelectItem value="Open">Open</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Battery (%)</Label>
                <Input type="number" value={readingForm.battery_percent} onChange={(e) => setReadingForm({ ...readingForm, battery_percent: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Notes</Label>
              <Input value={readingForm.notes} onChange={(e) => setReadingForm({ ...readingForm, notes: e.target.value })} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReadingDialogOpen(false)}>Cancel</Button>
            <Button onClick={saveReading} disabled={saving}>{saving ? "Saving..." : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Reading Confirm */}
      <AlertDialog open={!!deleteReadingId} onOpenChange={() => setDeleteReadingId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Reading?</AlertDialogTitle>
            <AlertDialogDescription>This will delete this sensor reading and trigger freshness recalculation.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={deleteReading}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ShipmentDetail;
