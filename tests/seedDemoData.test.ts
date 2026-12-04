import { beforeEach, describe, expect, it } from "vitest";
import Cookies from "js-cookie";
import { decrypt } from "@/freelib/authentication";
import { loginWithRole } from "@/freelib/actionsClient";
import { getDb, Role } from "@/freelib/dexie/dbSchema";
import { getScheduleDb } from "@/freelib/dexie/scheduleDb";
import {
  isHashedLocalPassword,
  verifyLocalPassword,
} from "@/freelib/utils/localPassword";
import {
  DEMO_ADMIN_USER,
  hasCenterData,
  hasScheduleData,
  seedCenterDemoData,
  seedScheduleDemoData,
} from "@/freelib/seedDemoData";

describe("seedDemoData", () => {
  beforeEach(async () => {
    window.localStorage.clear();
    Cookies.remove("session", { path: "/" });

    const centerDb = getDb();
    await centerDb.open();
    await Promise.all([
      centerDb.users.clear(),
      centerDb.centers.clear(),
      centerDb.teachers.clear(),
      centerDb.students.clear(),
      centerDb.subjects.clear(),
      centerDb.teacherSubjects.clear(),
      centerDb.studentSubjects.clear(),
      centerDb.receipts.clear(),
      centerDb.schedules.clear(),
    ]);

    const scheduleDb = getScheduleDb();
    await scheduleDb.open();
    await Promise.all([
      scheduleDb.timetables.clear(),
      scheduleDb.sessions.clear(),
      scheduleDb.records.clear(),
      scheduleDb.registerMembers.clear(),
    ]);
  });

  it("seeds Free Center demo data, sets auth session, and replaces cleanly on re-run", async () => {
    expect(await hasCenterData()).toBe(false);

    const { admin } = await seedCenterDemoData();
    expect(admin.email).toBe(DEMO_ADMIN_USER.email);
    expect(admin.role).toBe(Role.ADMIN);
    expect(await hasCenterData()).toBe(true);

    const centerDb = getDb();
    expect(await centerDb.users.count()).toBe(1);
    expect(await centerDb.centers.count()).toBe(1);
    expect(await centerDb.teachers.count()).toBe(4);
    expect(await centerDb.students.count()).toBe(8);
    expect(await centerDb.subjects.count()).toBe(5);
    expect(await centerDb.teacherSubjects.count()).toBe(5);
    expect(await centerDb.studentSubjects.count()).toBe(9);
    expect(await centerDb.receipts.count()).toBe(8);
    expect(await centerDb.schedules.count()).toBe(5);

    const storedUser = JSON.parse(
      window.localStorage.getItem("last-auth-user") || "null",
    );
    expect(storedUser?.email).toBe(DEMO_ADMIN_USER.email);

    const sessionToken = Cookies.get("session");
    expect(sessionToken).toBeTruthy();
    const decoded = await decrypt(sessionToken!);
    expect((decoded as { user?: { id?: string } }).user?.id).toBe(
      DEMO_ADMIN_USER.id,
    );

    // Re-running replaces cleanly with no duplicate records
    await seedCenterDemoData();
    expect(await centerDb.users.count()).toBe(1);
    expect(await centerDb.receipts.count()).toBe(8);
  });

  it("seeds Schedule & Attendance demo data and replaces cleanly on re-run", async () => {
    expect(await hasScheduleData()).toBe(false);

    await seedScheduleDemoData();
    expect(await hasScheduleData()).toBe(true);

    const scheduleDb = getScheduleDb();
    const timetables = await scheduleDb.timetables.toArray();
    const sessions = await scheduleDb.sessions.toArray();
    const records = await scheduleDb.records.toArray();
    const members = await scheduleDb.registerMembers.toArray();

    expect(timetables).toHaveLength(7);
    expect(sessions).toHaveLength(3);
    expect(records).toHaveLength(18);
    expect(members).toHaveLength(42);

    const timetableIds = new Set(timetables.map((t) => t.id));
    for (const session of sessions) {
      expect(timetableIds.has(session.scheduleId || "")).toBe(true);
    }

    const validStatuses = new Set(["P", "A", "L", "LV"]);
    for (const record of records) {
      expect(validStatuses.has(record.status)).toBe(true);
    }

    // Re-running replaces cleanly with no duplicate records
    await seedScheduleDemoData();
    expect(await scheduleDb.timetables.count()).toBe(7);
    expect(await scheduleDb.sessions.count()).toBe(3);
  });

  it("localizes demo data for ar, fr, and en", async () => {
    const centerDb = getDb();
    const scheduleDb = getScheduleDb();

    await seedCenterDemoData("ar");
    const arCenter = await centerDb.centers.get("demo_center_1");
    const arSubject = await centerDb.subjects.get("demo_subject_1");
    expect(arCenter?.name).toBe("مركز بيان للتكوين");
    expect(arSubject?.name).toBe("الرياضيات");

    await seedScheduleDemoData("ar");
    const arSlot = await scheduleDb.timetables.get("demo_tt_mon");
    expect(arSlot?.name).toBe("مجموعة الرياضيات أ");

    await seedCenterDemoData("fr");
    const frCenter = await centerDb.centers.get("demo_center_1");
    const frSubject = await centerDb.subjects.get("demo_subject_1");
    expect(frCenter?.name).toBe("Centre de Formation Bayyane");
    expect(frSubject?.name).toBe("Mathématiques");

    await seedScheduleDemoData("fr");
    const frSlot = await scheduleDb.timetables.get("demo_tt_mon");
    expect(frSlot?.name).toBe("Groupe Maths A");
  });

  it("hashes demo admin password and verifies loginWithRole", async () => {
    await seedCenterDemoData("en");
    const centerDb = getDb();
    const storedAdmin = await centerDb.users.get(DEMO_ADMIN_USER.id);
    expect(storedAdmin).toBeDefined();
    expect(isHashedLocalPassword(storedAdmin!.password)).toBe(true);
    expect(storedAdmin!.password).not.toBe(DEMO_ADMIN_USER.password);
    expect(
      await verifyLocalPassword(DEMO_ADMIN_USER.password, storedAdmin!.password),
    ).toBe(true);

    const formData = new FormData();
    formData.append("email", DEMO_ADMIN_USER.email);
    formData.append("password", DEMO_ADMIN_USER.password);
    const loginResult = await loginWithRole(null, formData);
    expect(loginResult.success).toBe(true);
  });
});
