import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useRole } from "@/hooks/useRole";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Link } from "react-router-dom";
import { Plus, Pencil, Trash2, Eye } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

interface ShipmentForm {
  shipment_code: string;
  product_type_id: string;
  quantity_kg: number;
  vendor_name: string;
  origin: string;
  destination: string;
  vehicle_id: string;
  driver_name: string;
  start_time: string;
  expected_delivery_time: string;
  status: string;
}

const emptyForm: ShipmentForm = {
  shipment_code: "",
  product_type_id: "",
  quantity_kg: 0,
  vendor_name: "",
  origin: "",
  destination: "",
  vehicle_id: "",
  driver_name: "",
  start_time: "",
  expected_delivery_time: "",
  status: "Planned",
};

const Shipments = () => {
  const [shipments, setShipments] = useState<any[]>([]);
  const [productTypes, setProductTypes] = useState<any[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ShipmentForm>(emptyForm);
  const [loading, setLoading] = useState(false);
  const { toast } = useToast();
  const { canCreate, canEditShipment, canManageAll, userId } = useRole();

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    let shipmentsQuery = supabase
      .from("shipments")
      .select("*, product_types(name)")
      .order("created_at", { ascending: false });

    // Viewers should only see their own shipments.
    if (!canManageAll && userId) {
      shipmentsQuery = shipmentsQuery.eq("created_by", userId);
    }

    const [{ data: ships }, { data: pts }] = await Promise.all([
      shipmentsQuery,
      supabase.from("product_types").select("*"),
    ]);
    setShipments(ships ?? []);
    setProductTypes(pts ?? []);
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm);
    setDialogOpen(true);
  };

  const openEdit = (s: any) => {
    setEditingId(s.id);
    setForm({
      shipment_code: s.shipment_code,
      product_type_id: s.product_type_id,
      quantity_kg: s.quantity_kg,
      vendor_name: s.vendor_name,
      origin: s.origin,
      destination: s.destination,
      vehicle_id: s.vehicle_id ?? "",
      driver_name: s.driver_name ?? "",
      start_time: s.start_time?.slice(0, 16) ?? "",
      expected_delivery_time: s.expected_delivery_time?.slice(0, 16) ?? "",
      status: s.status,
    });
    setDialogOpen(true);
  };

  const handleSave = async () => {
    // Client-side validation to avoid crashes that leave the button stuck on "Saving..."
    const required = (v: string) => v?.trim().length > 0;
    if (!required(form.shipment_code)) {
      toast({ title: "Missing shipment code", description: "Please enter a shipment code.", variant: "destructive" });
      return;
    }
    if (!required(form.product_type_id)) {
      toast({ title: "Missing product type", description: "Please select a product type.", variant: "destructive" });
      return;
    }
    if (!required(form.vendor_name) || !required(form.origin) || !required(form.destination)) {
      toast({ title: "Missing details", description: "Vendor, origin and destination are required.", variant: "destructive" });
      return;
    }
    if (!form.start_time || Number.isNaN(new Date(form.start_time).getTime())) {
      toast({ title: "Invalid start time", description: "Please select a valid start time.", variant: "destructive" });
      return;
    }
    if (!form.expected_delivery_time || Number.isNaN(new Date(form.expected_delivery_time).getTime())) {
      toast({ title: "Invalid expected delivery", description: "Please select a valid expected delivery time.", variant: "destructive" });
      return;
    }

    setLoading(true);
    try {
      const payload = {
        ...form,
        quantity_kg: Number(form.quantity_kg),
        start_time: new Date(form.start_time).toISOString(),
        expected_delivery_time: new Date(form.expected_delivery_time).toISOString(),
      };

      if (editingId) {
        const { error } = await supabase.from("shipments").update(payload).eq("id", editingId);
        if (error) {
          toast({ title: "Update failed", description: error.message, variant: "destructive" });
        } else {
          toast({ title: "Shipment updated" });
          setDialogOpen(false);
          loadData();
        }
      } else {
        const { error } = await supabase.from("shipments").insert(payload);
        if (error) {
          toast({ title: "Create failed", description: error.message, variant: "destructive" });
        } else {
          toast({ title: "Shipment created" });
          setDialogOpen(false);
          loadData();
        }
      }
    } catch (e: any) {
      const msg = e?.name === "AbortError"
        ? "Request timed out. Check your Supabase URL/key and internet connection."
        : (e?.message || String(e));
      toast({ title: "Save failed", description: msg, variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteId) return;
    const { error } = await supabase.from("shipments").delete().eq("id", deleteId);
    if (error) {
      toast({ title: "Delete failed", description: error.message, variant: "destructive" });
    } else {
      toast({ title: "Shipment deleted" });
      loadData();
    }
    setDeleteId(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Shipments</h1>
          <p className="text-muted-foreground">Manage meat shipments</p>
        </div>
        {canCreate && (
          <Button onClick={openCreate}><Plus className="mr-2 h-4 w-4" />Create Shipment</Button>
        )}
      </div>

      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Code</TableHead>
                <TableHead>Product</TableHead>
                <TableHead>Route</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Vendor</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shipments.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.shipment_code}</TableCell>
                  <TableCell>{s.product_types?.name}</TableCell>
                  <TableCell>{s.origin} → {s.destination}</TableCell>
                  <TableCell><Badge variant="outline">{s.status}</Badge></TableCell>
                  <TableCell>{s.vendor_name}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="icon" asChild>
                        <Link to={`/shipments/${s.id}`}><Eye className="h-4 w-4" /></Link>
                      </Button>
                      {canEditShipment(s.created_by) && (
                        <>
                          <Button variant="ghost" size="icon" onClick={() => openEdit(s)}>
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button variant="ghost" size="icon" onClick={() => setDeleteId(s.id)}>
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
              {shipments.length === 0 && (
                <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground py-8">No shipments found</TableCell></TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Create/Edit Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Shipment" : "Create Shipment"}</DialogTitle>
            <DialogDescription>Fill in shipment details below.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Shipment Code</Label>
                <Input
                  value={form.shipment_code}
                  onChange={(e) => setForm({ ...form, shipment_code: e.target.value })}
                  disabled={!!editingId}
                />
              </div>
              <div className="space-y-2">
                <Label>Product Type</Label>
                <Select value={form.product_type_id} onValueChange={(v) => setForm({ ...form, product_type_id: v })}>
                  <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
                  <SelectContent>
                    {productTypes.map((pt) => (
                      <SelectItem key={pt.id} value={pt.id}>{pt.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Quantity (kg)</Label>
                <Input type="number" value={form.quantity_kg} onChange={(e) => setForm({ ...form, quantity_kg: Number(e.target.value) })} />
              </div>
              <div className="space-y-2">
                <Label>Vendor</Label>
                <Input value={form.vendor_name} onChange={(e) => setForm({ ...form, vendor_name: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Origin</Label>
                <Input value={form.origin} onChange={(e) => setForm({ ...form, origin: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Destination</Label>
                <Input value={form.destination} onChange={(e) => setForm({ ...form, destination: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Vehicle ID</Label>
                <Input value={form.vehicle_id} onChange={(e) => setForm({ ...form, vehicle_id: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Driver Name</Label>
                <Input value={form.driver_name} onChange={(e) => setForm({ ...form, driver_name: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Start Time</Label>
                <Input type="datetime-local" value={form.start_time} onChange={(e) => setForm({ ...form, start_time: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Expected Delivery</Label>
                <Input type="datetime-local" value={form.expected_delivery_time} onChange={(e) => setForm({ ...form, expected_delivery_time: e.target.value })} />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["Planned", "In-Transit", "Delivered", "Cancelled"].map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSave} disabled={loading}>{loading ? "Saving..." : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirm */}
      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Shipment?</AlertDialogTitle>
            <AlertDialogDescription>This will permanently delete this shipment and all its readings, snapshots, and alerts.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Shipments;
