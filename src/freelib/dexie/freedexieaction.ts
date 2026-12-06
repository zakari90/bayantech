/* eslint-disable @typescript-eslint/no-explicit-any */
import { Table } from "dexie";
import { buildBackup, triggerJsonDownload } from "@/freelib/backup/backupFormat";
import { diffChanges, logChange, TRACKED_TABLES } from "./changeLog";
import { BaseEntity, getDb } from "./dbSchema";
import { isActive, softDelete } from "./softDelete";

export interface freedexieaction<T extends BaseEntity> {
  putLocal: (item: T) => Promise<string>;
  bulkPutLocal: (items: T[]) => Promise<string[]>;
  create: (item: T) => Promise<string>;
  update: (id: string, changes: Partial<T>) => Promise<number>;
  getAll: () => Promise<T[]>;
  getLocal: (id: string) => Promise<T | undefined>;
  deleteLocal: (id: string, reason?: string) => Promise<void>;
  bulkDeleteLocal: (ids: string[], reason?: string) => Promise<void>;
  getLocalByEmail?: (email: string) => Promise<T | undefined>;
}

/**
 * Factory to generate CRUD actions using a lazy table getter.
 * This ensures IndexedDB is NOT initialized until a method is called.
 */
export function generatefreedexieaction<T extends BaseEntity>(
  getTable: () => Table<T>,
  hasEmailField = false,
): freedexieaction<T> {
  const actions: freedexieaction<T> = {
    putLocal: async (item: T): Promise<string> => {
      const table = getTable();
      const existing = await table.get(item.id);
      if (table.name === "receipts" && (existing as any)?.voidedAt) {
        throw new Error("Cannot edit a voided payment");
      }

      const key = await table.put(item);

      if (TRACKED_TABLES.has(table.name)) {
        if (existing) {
          const diffs = diffChanges(existing as any, item as any);
          if (Object.keys(diffs).length > 0) {
            await logChange({
              table: table.name,
              recordId: item.id,
              op: "update",
              changes: diffs,
            });
          }
        } else {
          await logChange({
            table: table.name,
            recordId: item.id,
            op: "create",
            changes: item,
          });
        }
      }

      return key as string;
    },

    create: async (item: T): Promise<string> => {
      const table = getTable();
      const key = await table.add(item);

      if (TRACKED_TABLES.has(table.name)) {
        await logChange({
          table: table.name,
          recordId: item.id,
          op: "create",
          changes: item,
        });
      }

      return key as string;
    },

    update: async (id: string, changes: Partial<T>): Promise<number> => {
      const table = getTable();
      const existing = await table.get(id);
      if (table.name === "receipts" && (existing as any)?.voidedAt) {
        throw new Error("Cannot edit a voided payment");
      }

      const updated = await table.update(id, changes as any);

      if (updated > 0 && existing && TRACKED_TABLES.has(table.name)) {
        const merged = { ...existing, ...changes };
        const diffs = diffChanges(existing as any, merged as any);
        if (Object.keys(diffs).length > 0) {
          await logChange({
            table: table.name,
            recordId: id,
            op: "update",
            changes: diffs,
          });
        }
      }

      return updated;
    },

    bulkPutLocal: async (items: T[]): Promise<string[]> => {
      if (items.length === 0) return [];
      const keys = await getTable().bulkPut(items, { allKeys: true });
      return keys as string[];
    },

    getAll: async (): Promise<T[]> => {
      const all = await getTable().orderBy("updatedAt").reverse().toArray();
      return all.filter(isActive);
    },

    getLocal: async (id: string): Promise<T | undefined> => {
      const item = await getTable().get(id);
      return item && isActive(item) ? item : undefined;
    },

    deleteLocal: async (id: string, reason?: string): Promise<void> => {
      await softDelete(getTable(), id, reason);
    },

    bulkDeleteLocal: async (ids: string[], reason?: string): Promise<void> => {
      for (const id of ids) {
        await softDelete(getTable(), id, reason);
      }
    },
  };

  if (hasEmailField) {
    actions.getLocalByEmail = async (email: string): Promise<T | undefined> => {
      return await getTable()
        .where("email")
        .equals(email)
        .filter(isActive)
        .first();
    };
  }

  return actions;
}

// Export actions with lazy getters to prevent eager initialization
export const centerActions = generatefreedexieaction(() => getDb().centers, false);
export const userActions = generatefreedexieaction(() => getDb().users, true); 
export const teacherActions = generatefreedexieaction(() => getDb().teachers, true);
export const studentActions = generatefreedexieaction(() => getDb().students, true);
export const subjectActions = generatefreedexieaction(() => getDb().subjects, false);
export const teacherSubjectActions = generatefreedexieaction(() => getDb().teacherSubjects, false);
export const studentSubjectActions = generatefreedexieaction(() => getDb().studentSubjects, false);
export const receiptActions = generatefreedexieaction(() => getDb().receipts, false);
export const scheduleActions = generatefreedexieaction(() => getDb().schedules, false);

// ✅ Cascade delete helper for center with all related entities
export async function deleteCenterWithRelations(centerId: string): Promise<void> {
  const subjects = await subjectActions.getAll();
  const centerSubjects = subjects.filter((s) => s.centerId === centerId);
  const subjectIds = centerSubjects.map((s) => s.id);

  const schedules = await scheduleActions.getAll();
  const teacherSubjects = await teacherSubjectActions.getAll();
  const studentSubjects = await studentSubjectActions.getAll();

  const relatedScheduleIds = schedules
    .filter((s) => s.centerId === centerId || subjectIds.includes(s.subjectId))
    .map((s) => s.id);

  const relatedTeacherSubjectIds = teacherSubjects
    .filter((ts) => subjectIds.includes(ts.subjectId))
    .map((ts) => ts.id);

  const relatedStudentSubjectIds = studentSubjects
    .filter((ss) => subjectIds.includes(ss.subjectId))
    .map((ss) => ss.id);

  await getDb().transaction(
    "rw",
    [
      getDb().centers,
      getDb().subjects,
      getDb().schedules,
      getDb().teacherSubjects,
      getDb().studentSubjects,
    ],
    async () => {
      await centerActions.deleteLocal(centerId);
      await Promise.all(subjectIds.map((id) => subjectActions.deleteLocal(id)));
      await Promise.all(relatedScheduleIds.map((id) => scheduleActions.deleteLocal(id)));
      await Promise.all(relatedTeacherSubjectIds.map((id) => teacherSubjectActions.deleteLocal(id)));
      await Promise.all(relatedStudentSubjectIds.map((id) => studentSubjectActions.deleteLocal(id)));
    },
  );
}

/**
 * Clear all local entity data
 */
export async function clearAllLocalData(): Promise<void> {
  try {
    await Promise.all([
      getDb().centers.clear(),
      getDb().teachers.clear(),
      getDb().students.clear(),
      getDb().subjects.clear(),
      getDb().teacherSubjects.clear(),
      getDb().studentSubjects.clear(),
      getDb().receipts.clear(),
      getDb().schedules.clear(),
      getDb().users.clear(),
    ]);
  } catch (error) {
    console.error("[clearLocalData] Error clearing local data:", error);
    throw error;
  }
}

/**
 * Export all local data as versioned JSON for backup
 */
export async function exportLocalDataAsJson(): Promise<{
  app: "center-free" | "center-schedule";
  schemaVersion: number;
  exportedAt: string;
  tables: Record<string, unknown[]>;
  data: Record<string, unknown[]>;
}> {
  try {
    const backup = await buildBackup("center-free");
    return {
      ...backup,
      data: backup.tables,
    };
  } catch (error) {
    console.error("[clearLocalData] Error exporting local data:", error);
    throw error;
  }
}

/**
 * Download the exported data as a JSON file
 */
export function downloadExportAsFile(data: object, filename?: string): void {
  triggerJsonDownload(
    data,
    filename || `local-data-backup-${new Date().toISOString().slice(0, 10)}.json`,
  );
}
