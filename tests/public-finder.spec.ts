import { test, expect } from '@playwright/test'

test.describe('Public Finder Experience (/s/:token)', () => {
  test('should display sanitized public assistance information without private PII', async ({
    page,
  }) => {
    // Navigate to a sample token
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

    // Privacy verification: Private address should NEVER be rendered
    await expect(page.getByText(/124 Rizal St/i)).not.toBeVisible()
  })

  test('should display invalid QR screen when token is bogus', async ({ page }) => {
    await page.goto('/s/non-existent-bogus-token-123')

    await expect(page.getByText(/Invalid or Expired QR Code/i)).toBeVisible()
  })
})
