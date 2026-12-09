export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };
export type StoredRecord = { id: string; data: Record<string, unknown>; deleted?: boolean };

/** Keep original document IDs and every nested field, including media URLs. */
export function recordRow(record: StoredRecord): Record<string, unknown> {
  return { ...record.data, id: record.id };
}

export function firestoreValue(value: unknown): Record<string, unknown> {
  if (value == null) return { nullValue: null };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return Number.isInteger(value) ? { integerValue: String(value) } : { doubleValue: value };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(firestoreValue) } };
  if (typeof value === "object") return { mapValue: { fields: firestoreFields(value as Record<string, unknown>) } };
  return { stringValue: String(value) };
}

export function firestoreFields(row: Record<string, unknown>): Record<string, Record<string, unknown>> {
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, firestoreValue(value)]));
}

export function canCutOver(states: { collection: string; completed: boolean }[], collection: string): boolean {
  // Movies and episodes must be copied together to preserve series playback.
  const required = collection === "media" || collection === "episodes" ? ["media", "episodes"] : [collection];
  return required.every((name) => states.some((state) => state.collection === name && state.completed));
}