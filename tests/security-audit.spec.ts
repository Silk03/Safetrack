import { test, expect } from '@playwright/test'
import { MOCK_ELDERLY_PROFILES } from '../src/utils/mockData'
import type { ElderlyProfile } from '../src/types'

test.describe('Module 07: Security, Privacy, and Accessibility Audit', () => {
  test('should enforce route guards and redirect unauthenticated visitors away from caregiver portal', async ({
    page,
  }) => {
    // Attempt direct navigation to protected routes
    const protectedRoutes = ['/dashboard', '/elderly', '/qr', '/reports']
    for (const route of protectedRoutes) {
      await page.goto(route)
      await expect(page).toHaveURL(/.*login/)
      await expect(page.getByRole('heading', { name: 'SafeTrack', exact: true })).toBeVisible()
      await expect(page.getByRole('button', { name: 'Sign In', exact: true })).toBeVisible()
    }
  })

  test('should strictly isolate private elderly PII from public finder page (/s/:token)', async ({
    page,
  }) => {
    const senior = MOCK_ELDERLY_PROFILES[0] // Lourdes Santos
    await page.goto(`/s/${senior.qrToken}`)

    // Verify sanitized public view renders
    await expect(page.getByRole('heading', { name: senior.fullName })).toBeVisible()
    await expect(page.getByText(senior.emergencyContactName)).toBeVisible()
    await expect(page.getByText(senior.emergencyContactPhone)).toBeVisible()

    // STRICT PRIVACY CHECK: Verify confidential PII is NOT present in page text
    const pageContent = await page.content()

    // 1. Private home address must not leak
    expect(pageContent).not.toContain(senior.privateAddress)
    expect(pageContent).not.toContain('124 Rizal St')

    // 2. Sensitive safety/medical notes must not leak
    if (senior.safetyNotes) {
      expect(pageContent).not.toContain(senior.safetyNotes)
      expect(pageContent).not.toContain('hypertension')
    }

    // 3. Date of birth must not leak
    expect(pageContent).not.toContain(senior.dateOfBirth)

    // 4. Caregiver internal UID/credentials must not leak
    expect(pageContent).not.toContain('caregiverId')
  })

  test('should safely display invalid token screen without exposing internal errors', async ({
    page,
  }) => {
    await page.goto('/s/bogus-unverified-token-xyz-999')

    await expect(page.getByRole('heading', { name: /Invalid or Expired QR Code/i })).toBeVisible()
    await expect(
      page.getByText(/This SafeTrack identification token could not be verified/i),
    ).toBeVisible()

    // Should provide immediate emergency 911 hotline link
    const emergencyLink = page.getByRole('link', { name: /Call Emergency Services \(911\)/i })
    await expect(emergencyLink).toBeVisible()
    await expect(emergencyLink).toHaveAttribute('href', 'tel:911')
  })

  test('should render deactivated bracelet screen when senior token is deactivated', async ({
    page,
  }) => {
    // Danilo Bautista (deactivated bracelet in mock data)
    const deactivatedSenior = MOCK_ELDERLY_PROFILES.find(
      (e: ElderlyProfile) => e.qrStatus === 'deactivated',
    )
    expect(deactivatedSenior).toBeDefined()

    await page.goto(`/s/${deactivatedSenior!.qrToken}`)

    await expect(page.getByRole('heading', { name: /Bracelet Deactivated/i })).toBeVisible()
    await expect(page.getByText(/marked inactive or replaced by their caregiver/i)).toBeVisible()

    // Still permits calling caregiver for assistance
    const callLink = page.getByRole('link', { name: /Call Caregiver/i })
    await expect(callLink).toBeVisible()
    await expect(callLink).toHaveAttribute('href', `tel:${deactivatedSenior!.emergencyContactPhone}`)
  })

  test('should satisfy WCAG 2.2 AA minimum touch target sizes (>= 44px) on public finder page', async ({
    page,
  }) => {
    const senior = MOCK_ELDERLY_PROFILES[0]
    await page.goto(`/s/${senior.qrToken}`)

    // Primary Call button touch target check (>= 48px for emergency)
    const callButton = page.getByRole('link', { name: /Call Caregiver Now/i })
    await expect(callButton).toBeVisible()
    const callBox = await callButton.boundingBox()
    expect(callBox).not.toBeNull()
    expect(callBox!.height).toBeGreaterThanOrEqual(48)

    // Capture GPS button touch target check
    const gpsButton = page.getByRole('button', { name: /Capture My Current GPS Location/i })
    await expect(gpsButton).toBeVisible()
    const gpsBox = await gpsButton.boundingBox()
    expect(gpsBox).not.toBeNull()
    expect(gpsBox!.height).toBeGreaterThanOrEqual(44)
  })

  test('should support keyboard navigation (Escape to close modals) for accessibility', async ({
    page,
  }) => {
    // Authenticate as demo caregiver
    await page.goto('/login')
    await page.getByRole('button', { name: /Continue as Demo Caregiver/i }).click()
    await expect(page).toHaveURL(/.*dashboard/)

    // Navigate to Reports page
    await page.goto('/reports')

    // Open detail modal
    const detailsBtn = page.getByRole('button', { name: /^Details$/i }).first()
    await detailsBtn.click()

    const modalHeading = page.getByRole('heading', { name: /Location Report Details/i })
    await expect(modalHeading).toBeVisible()

    // Press Escape key
    await page.keyboard.press('Escape')

    // Modal should close
    await expect(modalHeading).not.toBeVisible()
  })

  test('should have accessible labels on all interactive controls in caregiver portal', async ({
    page,
  }) => {
    await page.goto('/login')
    await page.getByRole('button', { name: /Continue as Demo Caregiver/i }).click()
    await expect(page).toHaveURL(/.*dashboard/)

    // Check ThemeToggle buttons in TopNav (banner) and Sidebar (complementary) have accessible aria-labels
    const bannerThemeBtn = page
      .getByRole('banner')
      .getByRole('button', { name: /Switch to (light|dark) mode/i })
    const sidebarThemeBtn = page
      .getByRole('complementary')
      .getByRole('button', { name: /Switch to (light|dark) mode/i })
    await expect(bannerThemeBtn).toBeVisible()
    await expect(sidebarThemeBtn).toBeVisible()

    // Check sidebar navigation items
    await expect(page.getByRole('link', { name: /Dashboard/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /Elderly Registry/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /QR Management/i })).toBeVisible()
    await expect(page.getByRole('link', { name: /Location Reports/i })).toBeVisible()
  })
})
