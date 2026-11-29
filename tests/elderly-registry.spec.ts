import { test, expect } from '@playwright/test'

test.describe('Elderly Registry Management', () => {
  test.beforeEach(async ({ page }) => {
    // Authenticate as demo caregiver
    await page.goto('/login')
    await page.getByRole('button', { name: /Continue as Demo Caregiver/i }).click()
    await expect(page).toHaveURL(/.*dashboard/)
  })

  test('should navigate to elderly registry and open registration modal', async ({ page }) => {
    await page.getByRole('link', { name: /Elderly Registry/i }).click()
    await expect(page).toHaveURL(/.*elderly/)

    await expect(page.getByRole('heading', { name: /Elderly Registry/i })).toBeVisible()
    await expect(page.getByPlaceholder(/Search by name/i)).toBeVisible()

    // Open Register Senior modal
    await page.getByRole('button', { name: /Register Senior/i }).first().click()
    await expect(page.getByRole('heading', { name: /Register Senior in Cloud Firestore/i })).toBeVisible()

    // Check form fields
    await expect(page.getByLabel(/Full Name/i)).toBeVisible()
    await expect(page.getByLabel(/Date of Birth/i)).toBeVisible()
    await expect(page.getByLabel(/Gender/i)).toBeVisible()
    await expect(page.getByLabel(/Home \/ Care Home Address/i)).toBeVisible()
    await expect(page.getByLabel(/Emergency Contact Name/i)).toBeVisible()
    await expect(page.getByLabel(/Emergency Contact Phone/i)).toBeVisible()

    // Close modal via Escape
    await page.keyboard.press('Escape')
    await expect(page.getByRole('dialog')).not.toBeVisible()
  })

  test('should filter by active QR and deactivated status', async ({ page }) => {
    await page.goto('/elderly')

    const allBtn = page.getByRole('button', { name: /^All \(/i })
    const activeBtn = page.getByRole('button', { name: /^Active QR \(/i })
    const deactivatedBtn = page.getByRole('button', { name: /^Deactivated \(/i })

    await expect(allBtn).toBeVisible()
    await expect(activeBtn).toBeVisible()
    await expect(deactivatedBtn).toBeVisible()

    // Click active filter
    await activeBtn.click()
    // Click deactivated filter
    await deactivatedBtn.click()
  })
})
