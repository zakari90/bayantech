export type DiagCollector = () => Promise<unknown> | unknown;

export interface LogRecord {
  at: number;
  tag: string;
  message: string;
  meta?: Record<string, unknown>;
}

const MAX_LOG_RECORDS = 500;
const logBuffer: LogRecord[] = [];
const diagRegistry = new Map<string, DiagCollector>();

/**
 * Structured non-PII diagnostic logger for Free Center & Schedule.
 */
export function log(
  tag: string,
  message: string,
  meta?: Record<string, unknown>,
): void {
  const entry: LogRecord = {
    at: Date.now(),
    tag,
    message,
    ...(meta ? { meta } : {}),
  };

  logBuffer.push(entry);
  if (logBuffer.length > MAX_LOG_RECORDS) {
    logBuffer.shift();
  }

  try {
    if (meta) {
      console.info(`[${tag}] ${message}`, meta);
    } else {
      console.info(`[${tag}] ${message}`);
    }
  } catch {
    // Ignore console errors in restricted environments
  }
}

export function getLogBuffer(): LogRecord[] {
  return [...logBuffer];
}

export function registerDiag(name: string, collector: DiagCollector): void {
  diagRegistry.set(name, collector);

  if (typeof window !== "undefined") {
    const win = window as unknown as {
      __bayantechDiag?: Record<string, DiagCollector>;
    };
    win.__bayantechDiag = win.__bayantechDiag || {};
    win.__bayantechDiag[name] = collector;
  }
}

export async function runDiag(name: string): Promise<unknown> {
  const collector = diagRegistry.get(name);
  if (!collector) return null;
  return await collector();
}

export function getRegisteredDiagNames(): string[] {
  return Array.from(diagRegistry.keys());
}
