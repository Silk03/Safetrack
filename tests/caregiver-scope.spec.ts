import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import type { ElderlyProfile } from '../src/types'
import { filterElderlyByCaregiver } from '../src/utils/caregiverScope'

const profile = (id: string, caregiverId?: string): ElderlyProfile => ({
  id,
  caregiverId,
  fullName: `Senior ${id}`,
  dateOfBirth: '1950-01-01',
  gender: 'Female',
  privateAddress: 'Confidential',
  emergencyContactName: 'Contact',
  emergencyContactPhone: '09170000000',
  assistanceInstructions: 'None',
  qrToken: `token-${id}`,
  qrStatus: 'active',
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
})

test.describe('Caregiver elderly scoping', () => {
  test('returns only the profiles owned by the requested caregiver', () => {
    const profiles = [
      profile('mine-1', 'caregiver-A'),
      profile('theirs', 'caregiver-B'),
      profile('mine-2', 'caregiver-A'),
    ]

    expect(filterElderlyByCaregiver(profiles, 'caregiver-A').map((p) => p.id)).toEqual([
      'mine-1',
      'mine-2',
    ])
  })

  test('excludes records with a missing or different caregiverId', () => {
    const profiles = [profile('unowned'), profile('theirs', 'caregiver-B')]

    expect(filterElderlyByCaregiver(profiles, 'caregiver-A')).toEqual([])
  })

  test('returns nothing when no caregiver id is available (fail closed)', () => {
    const profiles = [profile('one', 'caregiver-A')]

    expect(filterElderlyByCaregiver(profiles, undefined)).toEqual([])
    expect(filterElderlyByCaregiver(profiles, '')).toEqual([])
  })

  test('does not mutate the input list', () => {
    const profiles = [profile('mine', 'caregiver-A'), profile('theirs', 'caregiver-B')]
    const original = [...profiles]

    filterElderlyByCaregiver(profiles, 'caregiver-A')

    expect(profiles).toEqual(original)
  })
})

test.describe('Firestore elderly rules', () => {
  test('enforce caregiver ownership on every elderly operation', () => {
    const rulesPath = path.resolve(import.meta.dirname, '../firebase/firestore.rules')
    const rules = fs.readFileSync(rulesPath, 'utf8')
    const elderlyRules = rules.slice(
      rules.indexOf('match /elderly/{elderlyId}'),
      rules.indexOf('match /public_profiles/{qrToken}'),
    )

    expect(elderlyRules).toContain('resource.data.caregiverId == request.auth.uid')
    expect(elderlyRules).toContain('request.resource.data.caregiverId == request.auth.uid')
    expect(elderlyRules.match(/allow read:/g)).toHaveLength(1)
  })
})
