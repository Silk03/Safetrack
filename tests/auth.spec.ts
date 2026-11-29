import { test, expect } from '@playwright/test'

test.describe('SafeTrack Caregiver Authentication', () => {
  test('should display login page with sign-in and register tabs', async ({ page }) => {
    await page.goto('/login')

    await expect(page.getByRole('heading', { name: 'SafeTrack', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Sign In', exact: true })).toBeVisible()
    await expect(page.getByRole('button', { name: 'Register', exact: true })).toBeVisible()

    // Switch to register tab
    await page.getByRole('button', { name: 'Register', exact: true }).click()
    await expect(page.getByLabel(/Caregiver Full Name/i)).toBeVisible()
    await expect(page.getByRole('button', { name: /Create Caregiver Account/i })).toBeVisible()

    // Switch back to sign in
    await page.getByRole('button', { name: 'Sign In', exact: true }).click()
    await expect(page.getByLabel(/Caregiver Email/i)).toBeVisible()
    await expect(page.getByLabel(/Password/i)).toBeVisible()
  })

  test('should authenticate via Demo Caregiver and access dashboard', async ({ page }) => {
    await page.goto('/login')

    // Click demo caregiver button
    await page.getByRole('button', { name: /Continue as Demo Caregiver/i }).click()

    // Should redirect to dashboard
    await expect(page).toHaveURL(/.*dashboard/)
    await expect(page.getByRole('heading', { name: /Caregiver Dashboard/i })).toBeVisible()

    // Verify sidebar profile
    await expect(page.getByText('Maria Santos (Demo)')).toBeVisible()

    // Logout
    await page.getByRole('button', { name: /Sign Out/i }).click()
    await expect(page).toHaveURL(/.*login/)
  })
})
