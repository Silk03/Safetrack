import { test, expect } from '@playwright/test'
import { stripUndefined } from '../src/utils/firestoreData'

test.describe('Firestore write payload sanitization', () => {
  test('removes undefined fields that Firestore rejects', () => {
    const payload = stripUndefined({
      fullName: 'Lourdes Santos',
      photoUrl: undefined,
      safetyNotes: undefined,
      qrStatus: 'active',
    })

    expect(payload).toEqual({
      fullName: 'Lourdes Santos',
      qrStatus: 'active',
    })
    expect('photoUrl' in payload).toBe(false)
  })

  test('preserves empty strings and other falsy-but-valid values', () => {
    const payload = stripUndefined({
      photoUrl: '',
      safetyNotes: '',
      accuracy: 0,
      verified: false,
      deleted: null,
    })

    expect(payload).toEqual({
      photoUrl: '',
      safetyNotes: '',
      accuracy: 0,
      verified: false,
      deleted: null,
    })
  })

  test('does not mutate the original object', () => {
    const original = { name: 'Juan', photoUrl: undefined }
    const result = stripUndefined(original)

    expect(Object.prototype.hasOwnProperty.call(original, 'photoUrl')).toBe(true)
    expect(result).not.toBe(original)
  })
})
