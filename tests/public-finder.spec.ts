import { test, expect } from '@playwright/test'

test.describe('Public Finder Experience (/s/:token)', () => {
  test('should display sanitized public assistance information without private PII', async ({
    page,
  }) => {
    // Navigate to a sample active token
    await page.goto('/s/st-tok-a9f83e1c-4b2a-4f51-b8ef-88a213e89c10')

    // Senior name & instructions should be visible
    await expect(page.getByRole('heading', { name: /Lourdes Santos/i })).toBeVisible()
    await expect(page.getByText(/mild cognitive impairment/i)).toBeVisible()

    // Primary Call button should be visible with tel: protocol
    const callButton = page.getByRole('link', { name: /Call Caregiver Now/i })
    await expect(callButton).toBeVisible()
    await expect(callButton).toHaveAttribute('href', /tel:\+63/)

    // Geolocation action should be available
    await expect(page.getByRole('button', { name: /Capture My Current GPS Location/i })).toBeVisible()

    // Privacy verification: Private home address should NEVER be rendered
    await expect(page.getByText(/124 Rizal St/i)).not.toBeVisible()
  })

  test('should capture geolocation and submit found-location report to caregiver', async ({
    context,
    page,
  }) => {
    // Mock browser geolocation API
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: 14.5995, longitude: 120.9842 })

    await page.goto('/s/st-tok-a9f83e1c-4b2a-4f51-b8ef-88a213e89c10')

    // Click Capture GPS
    const captureBtn = page.getByRole('button', { name: /Capture My Current GPS Location/i })
    await captureBtn.click()

    // Verify coordinates captured indicator
    await expect(page.getByText(/GPS Location Acquired/i)).toBeVisible()
    await expect(page.getByText(/14.5995/i)).toBeVisible()

    // Enter optional message
    const messageInput = page.getByLabel(/Optional Note for Caregiver:/i)
    await messageInput.fill('Senior is resting safely on a cafe bench with water.')

    // Submit report
    const sendBtn = page.getByRole('button', { name: /Send Location Pin to Caregiver/i })
    await sendBtn.click()

    // Verify confirmation message
    await expect(page.getByRole('heading', { name: /Location Shared with Caregiver!/i })).toBeVisible()
    await expect(page.getByText(/The caregiver has been alerted with your location pin/i)).toBeVisible()
  })

  test('should display invalid QR screen when token is bogus', async ({ page }) => {
    await page.goto('/s/non-existent-bogus-token-123')

    await expect(page.getByRole('heading', { name: /Invalid or Expired QR Code/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /Call Emergency Services \(911\)/i })).toBeVisible()
  })

  test('should instantly render emergency assistance profile from encoded URL payload (?d=)', async ({
    page,
  }) => {
    const payload = {
      n: 'Ramon Dela Cruz',
      p: '+63 920 111 2233',
      c: 'Elena Dela Cruz (Spouse)',
      i: "Ramon has Parkinson's disease. Please keep him calm and contact Elena.",
      s: 'active',
    }
    const json = JSON.stringify(payload)
    const base64 = Buffer.from(json).toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')

    await page.goto(`/s/st-tok-ramon-offline-test-999?d=${base64}`)

    // Verify immediate zero-latency render of senior info
    await expect(page.getByRole('heading', { name: /Ramon Dela Cruz/i })).toBeVisible()
    await expect(page.getByText(/Elena Dela Cruz/i)).toBeVisible()
    await expect(page.getByText(/Parkinson's disease/i)).toBeVisible()

    // Verify Call Caregiver link with tel: protocol
    const callLink = page.getByRole('link', { name: /Call Caregiver Now/i })
    await expect(callLink).toBeVisible()
    await expect(callLink).toHaveAttribute('href', 'tel:+63 920 111 2233')
  })
})
