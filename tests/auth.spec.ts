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

  test('should sign in as Demo Caregiver without firing failing HTTP 400 anonymous auth requests', async ({
    page,
  }) => {
    const failedAuthResponses: { url: string; status: number }[] = []
    const consoleErrors: string[] = []

    page.on('response', (res) => {
      if (res.url().includes('identitytoolkit.googleapis.com') && res.status() >= 400) {
        failedAuthResponses.push({ url: res.url(), status: res.status() })
      }
    })
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text())
      }
    })

    await page.goto('/login')
    await page.getByRole('button', { name: /Continue as Demo Caregiver/i }).click()
    await expect(page).toHaveURL(/.*dashboard/)
    await expect(page.getByRole('heading', { name: /Caregiver Dashboard/i })).toBeVisible()

    // Wait briefly to catch any background auth calls
    await page.waitForTimeout(1000)

    expect(failedAuthResponses).toEqual([])
    expect(consoleErrors).toEqual([])
  })

  test('should support password reset view and redirect authenticated users away from /login', async ({
    page,
  }) => {
    await page.goto('/login')

    // Open Forgot password view
    await page.getByRole('button', { name: /Forgot password\?/i }).click()
    await expect(page.getByRole('heading', { name: /Reset Caregiver Password/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /Send Reset Link/i })).toBeVisible()

    // Return to sign in
    await page.getByRole('button', { name: /Back to Sign In/i }).click()
    await expect(page.getByRole('heading', { name: /Caregiver Sign In/i })).toBeVisible()

    // Authenticate and verify /login redirects to /dashboard
    await page.getByRole('button', { name: /Continue as Demo Caregiver/i }).click()
    await expect(page).toHaveURL(/.*dashboard/)
    await page.goto('/login')
    await expect(page).toHaveURL(/.*dashboard/)
  })

  test('should keep Sign Out button pinned within viewport when scrolling tall pages', async ({
    page,
  }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: /Continue as Demo Caregiver/i }).click()
    await expect(page).toHaveURL(/.*dashboard/)

    await page.goto('/reports')
    await expect(
      page.getByRole('heading', { name: /Location Reports & Live Map/i }),
    ).toBeVisible()

    // Scroll to the bottom of a tall page
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
    await page.waitForTimeout(200)

    const signOutBtn = page.getByRole('button', { name: /Sign Out/i })
    await expect(signOutBtn).toBeVisible()
    const viewport = page.viewportSize()
    const box = await signOutBtn.boundingBox()
    expect(viewport).not.toBeNull()
    expect(box).not.toBeNull()
    expect(box!.y).toBeGreaterThanOrEqual(0)
    expect(box!.y + box!.height).toBeLessThanOrEqual(viewport!.height)
    expect(box!.width).toBeGreaterThanOrEqual(44)
    expect(box!.height).toBeGreaterThanOrEqual(44)
  })
})
