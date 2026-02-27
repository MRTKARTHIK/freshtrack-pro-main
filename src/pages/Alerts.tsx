import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useRole } from "@/hooks/useRole";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Check, CheckCheck } from "lucide-react";
import { format } from "date-fns";
import { useAuth } from "@/contexts/AuthContext";

const Alerts = () => {
  const [alerts, setAlerts] = useState<any[]>([]);
  const [severityFilter, setSeverityFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const { toast } = useToast();
  const { canEditShipment, canManageAll, userId } = useRole();
  const { user } = useAuth();

  useEffect(() => { loadAlerts(); }, []);

  const loadAlerts = async () => {
    const { data } = await supabase
      .from("alerts")
      .select("*, shipments(shipment_code, created_by)")
      .order("created_at", { ascending: false });
    const all = data ?? [];
    const visible = !canManageAll && userId
      ? all.filter((a) => a.shipments?.created_by === userId)
      : all;
    setAlerts(visible);
  };

  const acknowledge = async (id: string) => {
    const { error } = await supabase.from("alerts").update({ status: "Acknowledged", acknowledged_by: user?.id, acknowledged_at: new Date().toISOString() }).eq("id", id);
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    else loadAlerts();
  };

  const resolve = async (id: string) => {
    const { error } = await supabase.from("alerts").update({ status: "Resolved", resolved_at: new Date().toISOString() }).eq("id", id);
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    else loadAlerts();
  };

  const filtered = alerts.filter((a) => {
    if (severityFilter !== "all" && a.severity !== severityFilter) return false;
    if (typeFilter !== "all" && a.type !== typeFilter) return false;
    if (statusFilter !== "all" && a.status !== statusFilter) return false;
    return true;
  });

  const types = [...new Set(alerts.map((a) => a.type))];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Alerts</h1>
        <p className="text-muted-foreground">Monitor and manage supply chain alerts</p>
      </div>

      <div className="flex flex-wrap gap-3">
        <Select value={severityFilter} onValueChange={setSeverityFilter}>
          <SelectTrigger className="w-[140px]"><SelectValue placeholder="Severity" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Severity</SelectItem>
            <SelectItem value="Critical">Critical</SelectItem>
            <SelectItem value="Warning">Warning</SelectItem>
            <SelectItem value="Info">Info</SelectItem>
          </SelectContent>
        </Select>
        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="w-[160px]"><SelectValue placeholder="Type" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            {types.map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[150px]"><SelectValue placeholder="Status" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="Open">Open</SelectItem>
            <SelectItem value="Acknowledged">Acknowledged</SelectItem>
            <SelectItem value="Resolved">Resolved</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Time</TableHead>
                <TableHead>Shipment</TableHead>
                <TableHead>Severity</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Message</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="text-xs whitespace-nowrap">{format(new Date(a.created_at), "MMM d HH:mm")}</TableCell>
                  <TableCell className="font-medium">{a.shipments?.shipment_code}</TableCell>
                  <TableCell>
                    <Badge variant={a.severity === "Critical" ? "destructive" : a.severity === "Warning" ? "secondary" : "outline"}>
                      {a.severity}
                    </Badge>
                  </TableCell>
                  <TableCell>{a.type}</TableCell>
                  <TableCell className="max-w-xs truncate">{a.message}</TableCell>
                  <TableCell><Badge variant="outline">{a.status}</Badge></TableCell>
                  <TableCell className="text-right">
                    {canEditShipment(a.shipments?.created_by) && a.status === "Open" && (
                      <Button variant="ghost" size="sm" onClick={() => acknowledge(a.id)}>
                        <Check className="mr-1 h-3 w-3" />Ack
                      </Button>
                    )}
                    {canEditShipment(a.shipments?.created_by) && a.status === "Acknowledged" && (
                      <Button variant="ghost" size="sm" onClick={() => resolve(a.id)}>
                        <CheckCheck className="mr-1 h-3 w-3" />Resolve
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
              {filtered.length === 0 && (
                <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">No alerts found</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
};

export default Alerts;
