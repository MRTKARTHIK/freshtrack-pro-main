import { supabase } from "@/integrations/supabase/client";
import { computeFreshnessSnapshots, generateAlerts } from "./freshness";
import type { Tables } from "@/integrations/supabase/types";

export async function recalculateShipment(shipmentId: string) {
  // 1. Fetch shipment + product type
  const { data: shipment } = await supabase
    .from("shipments")
    .select("*, product_types(*)")
    .eq("id", shipmentId)
    .single();

  if (!shipment || !shipment.product_types) return;

  // 2. Fetch all readings
  const { data: readings } = await supabase
    .from("sensor_readings")
    .select("*")
    .eq("shipment_id", shipmentId)
    .order("timestamp", { ascending: true });

  if (!readings) return;

  // 3. Delete existing snapshots
  await supabase
    .from("freshness_snapshots")
    .delete()
    .eq("shipment_id", shipmentId);

  // 4. Compute new snapshots
  const productType = shipment.product_types as Tables<"product_types">;
  const snapshots = computeFreshnessSnapshots(readings, productType);

  // 5. Insert snapshots
  if (snapshots.length > 0) {
    await supabase.from("freshness_snapshots").insert(
      snapshots.map((s) => ({
        shipment_id: shipmentId,
        timestamp: s.timestamp,
        effective_time_consumed_hours: s.effective_time_consumed_hours,
        remaining_shelf_life_hours: s.remaining_shelf_life_hours,
        freshness_score: s.freshness_score,
        risk_level: s.risk_level,
        last_temp_c: s.last_temp_c,
        last_humidity_percent: s.last_humidity_percent,
      }))
    );
  }

  // 6. Re-evaluate alerts
  const { data: existingAlerts } = await supabase
    .from("alerts")
    .select("type, status")
    .eq("shipment_id", shipmentId);

  // Fetch settings
  const { data: settingsRows } = await supabase.from("settings").select("*");
  const settings: Record<string, any> = {};
  settingsRows?.forEach((s) => {
    settings[s.key] = s.value;
  });

  const newAlerts = generateAlerts(
    readings,
    productType,
    snapshots,
    settings,
    existingAlerts ?? []
  );

  if (newAlerts.length > 0) {
    await supabase.from("alerts").insert(
      newAlerts.map((a) => ({
        shipment_id: shipmentId,
        severity: a.severity,
        type: a.type,
        message: a.message,
      }))
    );
  }
}
