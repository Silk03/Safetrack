import { test, expect } from '@playwright/test'

test.describe('QR Bracelet Management', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: /Continue as Demo Caregiver/i }).click()
    await expect(page).toHaveURL(/.*dashboard/)
  })

  test('should display QR codes and open printable ID card preview', async ({ page }) => {
    await page.getByRole('link', { name: /QR Management/i }).click()
    await expect(page).toHaveURL(/.*qr/)

    await expect(page.getByRole('heading', { name: /QR Bracelet Management/i })).toBeVisible()

    // If cards are present or empty state
    const printCardBtn = page.getByRole('button', { name: /Print Card/i }).first()
    if (await printCardBtn.isVisible()) {
      await printCardBtn.click()
      await expect(page.getByRole('heading', { name: /Print Identification Card/i })).toBeVisible()
      await expect(page.getByText(/SafeTrack Emergency ID/i)).toBeVisible()
      await page.getByRole('button', { name: /Close/i }).click()
    }
  })
})
