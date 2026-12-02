export type PersistStatus = "persisted" | "granted" | "denied" | "unsupported";

export async function ensurePersistentStorage(): Promise<PersistStatus> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) {
    return "unsupported";
  }
  try {
    if (navigator.storage.persisted && (await navigator.storage.persisted())) {
      return "persisted";
    }
    const granted = await navigator.storage.persist();
    return granted ? "granted" : "denied";
  } catch {
    return "unsupported";
  }
}
