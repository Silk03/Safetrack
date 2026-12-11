import { test, expect } from '@playwright/test'

test.describe('Create account page', () => {
  test('shows the registration form fields without an access code', async ({ page }) => {
    await page.goto('/login')

    await page.getByRole('button', { name: /Create account/i }).click()

    await expect(page.getByRole('heading', { name: /Create Caregiver Account/i })).toBeVisible()
    await expect(page.getByLabel(/Full name/i)).toBeVisible()
    await expect(page.getByLabel(/Email/i)).toBeVisible()
    await expect(page.getByLabel(/^Password/i)).toBeVisible()
    await expect(page.getByLabel(/Confirm password/i)).toBeVisible()
    await expect(page.getByLabel(/Access code/i)).toHaveCount(0)
    await expect(page.getByRole('button', { name: /Create Account/i })).toBeVisible()
  })

  test('shows an inline error when passwords do not match', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: /Create account/i }).click()

    await page.getByLabel(/Full name/i).fill('Test User')
    await page.getByLabel(/Email/i).fill('test@safetrack.org')
    await page.getByLabel(/^Password/i).fill('StrongPass123!')
    await page.getByLabel(/Confirm password/i).fill('DifferentPass123!')
    await page.getByRole('button', { name: /Create Account/i }).click()

    await expect(page.getByRole('alert')).toContainText(/passwords do not match/i)
  })

  test('shows an inline error for a password shorter than the minimum', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: /Create account/i }).click()

    await page.getByLabel(/Full name/i).fill('Test User')
    await page.getByLabel(/Email/i).fill('test@safetrack.org')
    await page.getByLabel(/^Password/i).fill('short')
    await page.getByLabel(/Confirm password/i).fill('short')
    await page.getByRole('button', { name: /Create Account/i }).click()

    await expect(page.getByRole('alert')).toContainText(/at least 8 characters/i)
  })

  test('returns to sign in from the registration form', async ({ page }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: /Create account/i }).click()
    await page.getByRole('button', { name: /Back to Sign In/i }).click()

    await expect(page.getByRole('heading', { name: /Caregiver Sign In/i })).toBeVisible()
  })
})
