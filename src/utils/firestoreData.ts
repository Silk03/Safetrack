/**
 * Firestore rejects `undefined` as a field value ("Unsupported field value: undefined"),
 * but optional form fields and mock records commonly produce it. Strip those keys before
 * writing so a missing optional value is stored as an absent field instead of failing the
 * whole batch.
 *
 * Falsy-but-valid values ('', 0, false, null) are preserved — clearing a field must still
 * write an empty string rather than silently leaving the old value in place.
 */
export function stripUndefined<T extends object>(data: T): T {
  const result: Record<string, unknown> = { ...(data as Record<string, unknown>) }
  for (const key of Object.keys(result)) {
    if (result[key] === undefined) {
      delete result[key]
    }
  }
  return result as T
}
