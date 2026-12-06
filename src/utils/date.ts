/**
 * Calculate age in whole years from an ISO date string (YYYY-MM-DD).
 * Returns 0 if the date is missing or invalid.
 */
export function calculateAge(dob: string, referenceDate: Date = new Date()): number {
  if (!dob) return 0
  const birthDate = new Date(dob)
  if (Number.isNaN(birthDate.getTime())) return 0

  let age = referenceDate.getUTCFullYear() - birthDate.getUTCFullYear()
  const monthDiff = referenceDate.getUTCMonth() - birthDate.getUTCMonth()
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && referenceDate.getUTCDate() < birthDate.getUTCDate())
  ) {
    age -= 1
  }
  return Math.max(0, age)
}
