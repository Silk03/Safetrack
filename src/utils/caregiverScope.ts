import type { ElderlyProfile } from '../types'

/**
 * Defense-in-depth ownership check. Firestore rules and the query already
 * scope records by caregiver; this keeps a stray record from ever reaching
 * another caregiver's screen if either layer changes.
 */
export const isOwnedByCaregiver = (
  profile: ElderlyProfile,
  caregiverId?: string,
): boolean => Boolean(caregiverId) && profile.caregiverId === caregiverId

/** Fail-closed filter: without a caregiver id, no records are returned. */
export const filterElderlyByCaregiver = (
  profiles: ElderlyProfile[],
  caregiverId?: string,
): ElderlyProfile[] =>
  caregiverId ? profiles.filter((profile) => isOwnedByCaregiver(profile, caregiverId)) : []
