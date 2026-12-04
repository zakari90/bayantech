export const TELEMETRY_EVENTS = [
  "ADMIN_REGISTERED",
  "SCHEDULE_FIRST_USE",
  "SCHEDULE_TAB_USED",
  "ATTENDANCE_FIRST_USE",
  "SCHEDULE_TUTORIAL_OPENED",
  "WATER_ASSOCIATION_REGISTERED",
  "WATER_DEMO_STARTED",
  "WATER_MANAGER_FIRST_USE",
] as const;

export type TelemetryEvent = (typeof TELEMETRY_EVENTS)[number];

/**
 * Fire-and-forget client telemetry helper.
 * Requires explicit opt-in consent (`bayyane_tracking_consent === "accepted"`).
 * Never throws or blocks UI when offline.
 * When `onceKey` is provided, only dispatches once per browser via localStorage.
 */
export function trackTelemetry(event: TelemetryEvent, onceKey?: string): void {
  if (typeof window === "undefined") return;

  try {
    if (window.localStorage.getItem("bayyane_tracking_consent") !== "accepted") {
      return;
    }
  } catch {
    return;
  }

  if (onceKey) {
    try {
      if (window.localStorage.getItem(onceKey)) return;
      window.localStorage.setItem(onceKey, "1");
    } catch {
      // Ignore storage errors in restricted browsing modes
    }
  }

  fetch("/api/telemetry", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ event }),
  }).catch(() => {});
}
