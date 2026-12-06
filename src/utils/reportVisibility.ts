import type { ElderlyProfile, LocationReport } from '../types'

/**
 * Find the registered elderly profile associated with a location report.
 */
export function findMatchingElderlyProfile(
  report: LocationReport,
  elderlyList: ElderlyProfile[],
): ElderlyProfile | undefined {
  return elderlyList.find(
    (profile) =>
      (report.elderlyId && profile.id === report.elderlyId) ||
      (report.qrToken && profile.qrToken === report.qrToken) ||
      (report.elderlyId && profile.qrToken === report.elderlyId),
  )
}

/**
 * Check whether a report belongs to a senior whose profile/QR bracelet is deactivated.
 */
export function isReportForDeactivatedPatient(
  report: LocationReport,
  elderlyList: ElderlyProfile[],
): boolean {
  const matched = findMatchingElderlyProfile(report, elderlyList)
  return matched?.qrStatus === 'deactivated'
}

/**
 * Only unresolved reports for non-deactivated seniors should remain pinned on live maps.
 */
export function isReportVisibleOnMap(
  report: LocationReport,
  elderlyList: ElderlyProfile[],
): boolean {
  if (report.status === 'resolved') return false
  if (isReportForDeactivatedPatient(report, elderlyList)) return false
  return true
}

/**
 * Return reports that should be displayed as active pins on maps.
 */
export function getActiveMapReports(
  reports: LocationReport[],
  elderlyList: ElderlyProfile[],
): LocationReport[] {
  return reports.filter((report) => isReportVisibleOnMap(report, elderlyList))
}

/**
 * Return pending reports excluding seniors whose bracelets are deactivated.
 */
export function getActivePendingReports(
  reports: LocationReport[],
  elderlyList: ElderlyProfile[],
): LocationReport[] {
  return reports.filter(
    (report) =>
      report.status === 'pending' && !isReportForDeactivatedPatient(report, elderlyList),
  )
}
