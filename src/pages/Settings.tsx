import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Plus, Pencil, Trash2 } from "lucide-react";
import type { Json } from "@/integrations/supabase/types";

interface ProductForm {
  name: string;
  base_shelf_life_hours: number;
  recommended_temp_min: number;
  recommended_temp_max: number;
  recommended_humidity_min: string;
  recommended_humidity_max: string;
}

const emptyProductForm: ProductForm = {
  name: "",
  base_shelf_life_hours: 72,
  recommended_temp_min: 0,
  recommended_temp_max: 4,
  recommended_humidity_min: "",
  recommended_humidity_max: "",
};

const SettingsPage = () => {
  const [productTypes, setProductTypes] = useState<any[]>([]);
  const [settings, setSettings] = useState<Record<string, any>>({});
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState<ProductForm>(emptyProductForm);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const { toast } = useToast();

  useEffect(() => { loadData(); }, []);

  const loadData = async () => {
    const [{ data: pts }, { data: sets }] = await Promise.all([
      supabase.from("product_types").select("*").order("name"),
      supabase.from("settings").select("*"),
    ]);
    setProductTypes(pts ?? []);
    const s: Record<string, any> = {};
    sets?.forEach((row) => { s[row.key] = row.value; });
    setSettings(s);
  };

  // Product Type CRUD
  const openCreate = () => { setEditingId(null); setForm(emptyProductForm); setDialogOpen(true); };
  const openEdit = (pt: any) => {
    setEditingId(pt.id);
    setForm({
      name: pt.name,
      base_shelf_life_hours: pt.base_shelf_life_hours,
      recommended_temp_min: pt.recommended_temp_min,
      recommended_temp_max: pt.recommended_temp_max,
      recommended_humidity_min: pt.recommended_humidity_min?.toString() ?? "",
      recommended_humidity_max: pt.recommended_humidity_max?.toString() ?? "",
    });
    setDialogOpen(true);
  };

  const saveProduct = async () => {
    setSaving(true);
    const payload = {
      name: form.name,
      base_shelf_life_hours: Number(form.base_shelf_life_hours),
      recommended_temp_min: Number(form.recommended_temp_min),
      recommended_temp_max: Number(form.recommended_temp_max),
      recommended_humidity_min: form.recommended_humidity_min ? Number(form.recommended_humidity_min) : null,
      recommended_humidity_max: form.recommended_humidity_max ? Number(form.recommended_humidity_max) : null,
    };

    let error;
    if (editingId) {
      ({ error } = await supabase.from("product_types").update(payload).eq("id", editingId));
    } else {
      ({ error } = await supabase.from("product_types").insert(payload));
    }

    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    else {
      toast({ title: editingId ? "Product type updated" : "Product type created" });
      setDialogOpen(false);
      loadData();
    }
    setSaving(false);
  };

  const deleteProduct = async () => {
    if (!deleteId) return;
    const { error } = await supabase.from("product_types").delete().eq("id", deleteId);
    if (error) toast({ title: "Delete failed", description: error.message, variant: "destructive" });
    else { toast({ title: "Product type deleted" }); loadData(); }
    setDeleteId(null);
  };

  // Settings update
  const updateSetting = async (key: string, value: any) => {
    const { error } = await supabase.from("settings").update({ value: value as Json }).eq("key", key);
    if (error) toast({ title: "Error", description: error.message, variant: "destructive" });
    else toast({ title: `Setting '${key}' updated` });
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-muted-foreground">Manage product types and system thresholds</p>
      </div>

      {/* Product Types */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <CardTitle className="text-base">Product Types</CardTitle>
          <Button size="sm" onClick={openCreate}><Plus className="mr-2 h-3 w-3" />Add</Button>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Shelf Life (h)</TableHead>
                <TableHead>Temp Range (°C)</TableHead>
                <TableHead>Humidity Range (%)</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {productTypes.map((pt) => (
                <TableRow key={pt.id}>
                  <TableCell className="font-medium">{pt.name}</TableCell>
                  <TableCell>{pt.base_shelf_life_hours}</TableCell>
                  <TableCell>{pt.recommended_temp_min} – {pt.recommended_temp_max}</TableCell>
                  <TableCell>{pt.recommended_humidity_min ?? "–"} – {pt.recommended_humidity_max ?? "–"}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" onClick={() => openEdit(pt)}>
                      <Pencil className="h-3 w-3" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => setDeleteId(pt.id)}>
                      <Trash2 className="h-3 w-3 text-destructive" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Thresholds */}
      <Card>
        <CardHeader><CardTitle className="text-base">Alert Thresholds</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Shelf Life Alert Hours</Label>
              <Input
                value={JSON.stringify(settings.shelf_life_alert_hours ?? [48, 24, 12])}
                onBlur={(e) => {
                  try {
                    updateSetting("shelf_life_alert_hours", JSON.parse(e.target.value));
                  } catch {
                    /* ignore invalid JSON */
                  }
                }}
                onChange={(e) => setSettings({ ...settings, shelf_life_alert_hours: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Door Open Alert (minutes)</Label>
              <Input
                type="number"
                value={settings.door_open_alert_minutes ?? 5}
                onBlur={(e) => updateSetting("door_open_alert_minutes", Number(e.target.value))}
                onChange={(e) => setSettings({ ...settings, door_open_alert_minutes: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Sensor Offline (minutes)</Label>
              <Input
                type="number"
                value={settings.sensor_offline_minutes ?? 30}
                onBlur={(e) => updateSetting("sensor_offline_minutes", Number(e.target.value))}
                onChange={(e) => setSettings({ ...settings, sensor_offline_minutes: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Battery Low Threshold (%)</Label>
              <Input
                type="number"
                value={settings.battery_low_threshold ?? 20}
                onBlur={(e) => updateSetting("battery_low_threshold", Number(e.target.value))}
                onChange={(e) => setSettings({ ...settings, battery_low_threshold: e.target.value })}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Product Type Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingId ? "Edit Product Type" : "Add Product Type"}</DialogTitle>
            <DialogDescription>Define meat product specifications.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label>Name</Label>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="space-y-2">
              <Label>Base Shelf Life (hours)</Label>
              <Input type="number" value={form.base_shelf_life_hours} onChange={(e) => setForm({ ...form, base_shelf_life_hours: Number(e.target.value) })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Temp Min (°C)</Label>
                <Input type="number" step="0.1" value={form.recommended_temp_min} onChange={(e) => setForm({ ...form, recommended_temp_min: Number(e.target.value) })} />
              </div>
              <div className="space-y-2">
                <Label>Temp Max (°C)</Label>
                <Input type="number" step="0.1" value={form.recommended_temp_max} onChange={(e) => setForm({ ...form, recommended_temp_max: Number(e.target.value) })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Humidity Min (%)</Label>
                <Input type="number" value={form.recommended_humidity_min} onChange={(e) => setForm({ ...form, recommended_humidity_min: e.target.value })} />
              </div>
              <div className="space-y-2">
                <Label>Humidity Max (%)</Label>
                <Input type="number" value={form.recommended_humidity_max} onChange={(e) => setForm({ ...form, recommended_humidity_max: e.target.value })} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button onClick={saveProduct} disabled={saving}>{saving ? "Saving..." : "Save"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={() => setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Product Type?</AlertDialogTitle>
            <AlertDialogDescription>This cannot be undone.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={deleteProduct}>Delete</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default SettingsPage;
