import type { Tables } from "@/integrations/supabase/types";

type SensorReading = Tables<"sensor_readings">;
type ProductType = Tables<"product_types">;

export interface FreshnessResult {
  timestamp: string;
  effective_time_consumed_hours: number;
  remaining_shelf_life_hours: number;
  freshness_score: number;
  risk_level: "Low" | "Medium" | "High";
  last_temp_c: number;
  last_humidity_percent: number;
}

export function computeFreshnessSnapshots(
  readings: SensorReading[],
  productType: ProductType
): FreshnessResult[] {
  if (readings.length === 0) return [];

  const sorted = [...readings].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );

  const base = productType.base_shelf_life_hours;
  const tempMin = productType.recommended_temp_min;
  const tempMax = productType.recommended_temp_max;

  let effectiveConsumed = 0;
  let overheatMinutes = 0; // cumulative minutes above max
  let criticalOverheatMinutes = 0; // cumulative minutes above max+3

  const results: FreshnessResult[] = [];

  for (let i = 0; i < sorted.length; i++) {
    const reading = sorted[i];
    const temp = reading.temperature_c;

    if (i > 0) {
      const prev = sorted[i - 1];
      const dtHours =
        (new Date(reading.timestamp).getTime() -
          new Date(prev.timestamp).getTime()) /
        (1000 * 60 * 60);

      let decayRate = 1.0;
      if (temp > tempMax) {
        decayRate = 1.0 + 0.25 * (temp - tempMax);
      } else if (temp < tempMin) {
        decayRate = 1.0 + 0.10 * (tempMin - temp);
      }

      effectiveConsumed += dtHours * decayRate;

      if (temp > tempMax) overheatMinutes += dtHours * 60;
      if (temp > tempMax + 3) criticalOverheatMinutes += dtHours * 60;
    }

    const remaining = Math.max(0, base - effectiveConsumed);
    const score = Math.min(100, Math.max(0, (remaining / base) * 100));
    const ratio = remaining / base;

    let risk: "Low" | "Medium" | "High" = "Low";
    if (ratio < 0.2 || criticalOverheatMinutes > 30) {
      risk = "High";
    } else if (ratio < 0.5 || overheatMinutes > 15) {
      risk = "Medium";
    }

    results.push({
      timestamp: reading.timestamp,
      effective_time_consumed_hours: Number(effectiveConsumed.toFixed(4)),
      remaining_shelf_life_hours: Number(remaining.toFixed(4)),
      freshness_score: Number(score.toFixed(2)),
      risk_level: risk,
      last_temp_c: temp,
      last_humidity_percent: reading.humidity_percent,
    });
  }

  return results;
}

export interface AlertGenResult {
  severity: string;
  type: string;
  message: string;
}

export function generateAlerts(
  readings: SensorReading[],
  productType: ProductType,
  snapshots: FreshnessResult[],
  settings: Record<string, any>,
  existingOpenAlerts: { type: string; status: string }[]
): AlertGenResult[] {
  const alerts: AlertGenResult[] = [];
  const tempMax = productType.recommended_temp_max;
  const tempMin = productType.recommended_temp_min;
  const humMax = productType.recommended_humidity_max;
  const humMin = productType.recommended_humidity_min;
  const doorThreshold = Number(settings.door_open_alert_minutes ?? 5);
  const batteryThreshold = Number(settings.battery_low_threshold ?? 20);
  const shelfLifeHours: number[] = settings.shelf_life_alert_hours ?? [48, 24, 12];

  const hasOpenAlert = (type: string) =>
    existingOpenAlerts.some((a) => a.type === type && a.status !== "Resolved");

  const sorted = [...readings].sort(
    (a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime()
  );
  const latest = sorted[sorted.length - 1];
  if (!latest) return alerts;

  // Temp alerts
  if (latest.temperature_c > tempMax + 3) {
    if (!hasOpenAlert("TempHigh"))
      alerts.push({ severity: "Critical", type: "TempHigh", message: `Critical: Temperature ${latest.temperature_c}°C exceeds max+3 (${tempMax + 3}°C)` });
  } else if (latest.temperature_c > tempMax) {
    if (!hasOpenAlert("TempHigh"))
      alerts.push({ severity: "Warning", type: "TempHigh", message: `Warning: Temperature ${latest.temperature_c}°C exceeds max (${tempMax}°C)` });
  }

  if (latest.temperature_c < tempMin) {
    if (!hasOpenAlert("TempLow"))
      alerts.push({ severity: "Warning", type: "TempLow", message: `Temperature ${latest.temperature_c}°C below min (${tempMin}°C)` });
  }

  // Humidity alerts
  if (humMax != null && latest.humidity_percent > humMax) {
    if (!hasOpenAlert("HumidityHigh"))
      alerts.push({ severity: "Warning", type: "HumidityHigh", message: `Humidity ${latest.humidity_percent}% exceeds max (${humMax}%)` });
  }
  if (humMin != null && latest.humidity_percent < humMin) {
    if (!hasOpenAlert("HumidityLow"))
      alerts.push({ severity: "Warning", type: "HumidityLow", message: `Humidity ${latest.humidity_percent}% below min (${humMin}%)` });
  }

  // Door open
  let consecutiveDoorOpenMin = 0;
  for (let i = sorted.length - 1; i >= 0; i--) {
    if (sorted[i].door_status === "Open") {
      if (i > 0) {
        const dt = (new Date(sorted[i].timestamp).getTime() - new Date(sorted[i - 1].timestamp).getTime()) / 60000;
        consecutiveDoorOpenMin += dt;
      }
    } else break;
  }
  if (consecutiveDoorOpenMin >= doorThreshold && !hasOpenAlert("DoorOpen")) {
    alerts.push({ severity: "Warning", type: "DoorOpen", message: `Door open for ${Math.round(consecutiveDoorOpenMin)} minutes` });
  }

  // Battery
  if (latest.battery_percent != null && latest.battery_percent <= batteryThreshold && !hasOpenAlert("BatteryLow")) {
    alerts.push({ severity: "Warning", type: "BatteryLow", message: `Battery at ${latest.battery_percent}%` });
  }

  // Shelf life alerts (one per threshold)
  const latestSnapshot = snapshots[snapshots.length - 1];
  if (latestSnapshot) {
    const thresholds = [...shelfLifeHours].sort((a, b) => b - a); // 48,24,12

    for (const threshold of thresholds) {
      const type = `ShelfLifeLow_${threshold}`;
      const remaining = latestSnapshot.remaining_shelf_life_hours;
      if (remaining <= threshold && !hasOpenAlert(type)) {
        const severity = threshold >= 48 ? "Info" : threshold >= 24 ? "Warning" : "Critical";
        alerts.push({
          severity,
          type,
          message: `Remaining shelf life ≤ ${threshold}h (${remaining.toFixed(1)}h remaining)`,
        });
      }
    }
  }

  return alerts;
}
