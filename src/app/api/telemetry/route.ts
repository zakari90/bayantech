import db from "@/lib/db";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { getSession } from "@/lib/server-auth";
import { TELEMETRY_EVENTS, type TelemetryEvent } from "@/lib/telemetry";
import { NextResponse } from "next/server";

const ALLOWED_EVENTS = new Set<string>(TELEMETRY_EVENTS);

function extractCountry(request: Request): string | null {
  // 1. Vercel
  const vercelCountry = request.headers.get("x-vercel-ip-country");
  if (vercelCountry) return vercelCountry;

  // 2. Netlify
  const netlifyCountry = request.headers.get("x-country");
  if (netlifyCountry) return netlifyCountry;

  const netlifyGeo = request.headers.get("x-nf-geo");
  if (netlifyGeo) {
    try {
      const parsed = JSON.parse(netlifyGeo);
      if (parsed?.country?.code) return parsed.country.code;
    } catch {
      // ignore parse errors
    }
  }

  // 3. Cloudflare / general proxies
  const cfCountry = request.headers.get("cf-ipcountry");
  if (cfCountry) return cfCountry;

  return null;
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    const rate = checkRateLimit(`telemetry:${ip}`, {
      limit: 30,
      windowMs: 15 * 60 * 1000,
    });
    if (!rate.allowed) {
      return NextResponse.json(
        { success: false, error: "Too many requests" },
        {
          status: 429,
          headers: { "Retry-After": String(rate.retryAfterSeconds) },
        },
      );
    }

    const body = await request.json().catch(() => ({}));
    const rawEvent = typeof body?.event === "string" ? body.event.trim() : "";

    if (!ALLOWED_EVENTS.has(rawEvent)) {
      return NextResponse.json(
        { success: false, error: "Invalid telemetry event" },
        { status: 400 },
      );
    }

    const event = rawEvent as TelemetryEvent;
    const country = extractCountry(request);

    const record = await db.freeVersionTelemetry.create({
      data: { event, country },
    });

    return NextResponse.json({ success: true, id: record.id });
  } catch (error) {
    console.error("[Telemetry] Failed to record event:", error);
    // Return 500 but don't break frontend
    return NextResponse.json({ success: false }, { status: 500 });
  }
}

export async function GET() {
  try {
    const session = (await getSession()) as { user?: { role?: string } } | null;
    if (!session?.user || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [
      total,
      adminRegistered,
      scheduleFirstUse,
      scheduleTabUsed,
      attendanceFirstUse,
      scheduleTutorialOpened,
      waterRegistered,
      waterDemoStarted,
      waterManagerFirstUse,
      recent,
    ] = await Promise.all([
      db.freeVersionTelemetry.count(),
      db.freeVersionTelemetry.count({ where: { event: "ADMIN_REGISTERED" } }),
      db.freeVersionTelemetry.count({ where: { event: "SCHEDULE_FIRST_USE" } }),
      db.freeVersionTelemetry.count({ where: { event: "SCHEDULE_TAB_USED" } }),
      db.freeVersionTelemetry.count({
        where: { event: "ATTENDANCE_FIRST_USE" },
      }),
      db.freeVersionTelemetry.count({
        where: { event: "SCHEDULE_TUTORIAL_OPENED" },
      }),
      db.freeVersionTelemetry.count({
        where: { event: "WATER_ASSOCIATION_REGISTERED" },
      }),
      db.freeVersionTelemetry.count({ where: { event: "WATER_DEMO_STARTED" } }),
      db.freeVersionTelemetry.count({
        where: { event: "WATER_MANAGER_FIRST_USE" },
      }),
      db.freeVersionTelemetry.findMany({
        take: 20,
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({
      total,
      byService: {
        centerManagement: adminRegistered,
        scheduleTools:
          scheduleFirstUse +
          scheduleTabUsed +
          attendanceFirstUse +
          scheduleTutorialOpened,
        waterAssociation:
          waterRegistered + waterDemoStarted + waterManagerFirstUse,
      },
      byEvent: {
        ADMIN_REGISTERED: adminRegistered,
        SCHEDULE_FIRST_USE: scheduleFirstUse,
        SCHEDULE_TAB_USED: scheduleTabUsed,
        ATTENDANCE_FIRST_USE: attendanceFirstUse,
        SCHEDULE_TUTORIAL_OPENED: scheduleTutorialOpened,
        WATER_ASSOCIATION_REGISTERED: waterRegistered,
        WATER_DEMO_STARTED: waterDemoStarted,
        WATER_MANAGER_FIRST_USE: waterManagerFirstUse,
      },
      recent,
    });
  } catch (error) {
    console.error("[Telemetry] Failed to fetch telemetry:", error);
    return NextResponse.json(
      { error: "Failed to fetch telemetry" },
      { status: 500 }
    );
  }
}
