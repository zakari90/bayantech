import { beforeEach, describe, expect, it } from "vitest";
import { waterDb } from "@/waterdexiedb/db";
import {
  downloadWaterDatabaseBackup,
  exportDatabaseToJSON,
  importDatabaseFromJSON,
} from "@/waterdexiedb/repositories/backupRepo";
import { updateSettings } from "@/waterdexiedb/repositories/settingsRepo";

describe("Water Association backup repository", () => {
  beforeEach(async () => {
    await waterDb.delete();
    await waterDb.open();
  });

  it("skips automatic download when onboarding is not completed", async () => {
    const didDownload = await downloadWaterDatabaseBackup();
    expect(didDownload).toBe(false);
  });

  it("exports and re-imports database records cleanly", async () => {
    await updateSettings({
      associationName: "Test Village Water",
      onboardingCompleted: true,
    });

    await waterDb.members.add({
      id: "m1",
      name: "Hassan",
      meterNumber: "M-101",
      neighborhood: "North",
      phone: "0611111111",
      active: true,
      createdAt: "2026-01-01T00:00:00.000Z",
    });

    const { blob, filename } = await exportDatabaseToJSON();
    expect(filename).toMatch(/^water_association_backup_\d{4}-\d{2}-\d{2}\.json$/);

    const jsonText = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });

    // Clear DB and restore from JSON
    await waterDb.members.clear();
    expect(await waterDb.members.count()).toBe(0);

    const result = await importDatabaseFromJSON(jsonText);
    expect(result.success).toBe(true);
    expect(result.counts.members).toBe(1);
    expect(await waterDb.members.count()).toBe(1);
  });
});
