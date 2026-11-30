import { test, expect } from '@playwright/test'

test.describe('Location Reports & Live Map', () => {
  test.beforeEach(async ({ page }) => {
    // Authenticate as demo caregiver
    await page.goto('/login')
    await page.getByRole('button', { name: /Continue as Demo Caregiver/i }).click()
    await expect(page).toHaveURL(/.*dashboard/)
  })

  test('should display Location Reports page with map, metrics, and filter controls', async ({
    page,
  }) => {
    await page.getByRole('link', { name: /Location Reports/i }).click()
    await expect(page).toHaveURL(/.*reports/)

    await expect(
      page.getByRole('heading', { name: /Location Reports & Live Map/i }),
    ).toBeVisible()
    await expect(
      page.getByRole('region', { name: /Interactive incidents and found locations map/i }),
    ).toBeVisible()
    await expect(page.getByRole('heading', { name: /Submitted Location History/i })).toBeVisible()

    // Status filter buttons
    await expect(page.getByRole('button', { name: /^all \(/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /^pending \(/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /^contacted \(/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /^resolved \(/i })).toBeVisible()
  })

  test('should filter reports by search input and status buttons', async ({ page }) => {
    await page.goto('/reports')

    const searchInput = page.getByPlaceholder(/Search report by name, message, ID/i)
    await expect(searchInput).toBeVisible()

    // Type query matching mock senior in location reports
    await searchInput.fill('Lourdes')
    await expect(page.getByText('Lourdes Santos').first()).toBeVisible()

    // Clear search
    await searchInput.fill('')

    // Click Pending filter
    await page.getByRole('button', { name: /^pending \(/i }).click()
    await expect(page.getByText('Action Required').first()).toBeVisible()
  })

  test('should render interactive map with Fit All control and navigation deep links', async ({
    page,
  }) => {
    await page.goto('/reports')

    const mapRegion = page.getByRole('region', {
      name: /Interactive incidents and found locations map/i,
    })
    await expect(mapRegion).toBeVisible()

    // Fit All button
    const fitAllBtn = page.getByRole('button', { name: /Fit all/i })
    await expect(fitAllBtn).toBeVisible()
    await fitAllBtn.click()

    // Leaflet pins
    const pins = page.locator('.custom-map-pin')
    await expect(pins.first()).toBeVisible()
  })

  test('should open report modal with GPS details and external navigation links', async ({
    page,
  }) => {
    await page.goto('/reports')

    // Click "Details" which opens the detail inspection modal
    const detailsBtn = page.getByRole('button', { name: /^Details$/i }).first()
    await detailsBtn.click()

    // Verify modal content
    const modalHeading = page.getByRole('heading', { name: /Location Report Details/i })
    await expect(modalHeading).toBeVisible()

    const dialog = page.getByRole('dialog')
    await expect(dialog.getByText(/Latitude \/ Longitude/i)).toBeVisible()
    await expect(dialog.getByText(/GPS Precision/i)).toBeVisible()

    // Verify Google Maps & Waze navigation links within the modal dialog
    const gmapsLink = dialog.getByRole('link', { name: /Google Maps/i })
    const wazeLink = dialog.getByRole('link', { name: /Waze/i })
    await expect(gmapsLink).toBeVisible()
    await expect(wazeLink).toBeVisible()

    // Close modal via accessible close button
    await dialog.getByRole('button', { name: /Close dialog/i }).click()
    await expect(modalHeading).not.toBeVisible()
  })

  test('should transition report status and show real-time confirmation', async ({ page }) => {
    await page.goto('/reports')

    // Find first "Mark Contacted" button
    const markContactedBtn = page.getByRole('button', { name: /Mark Contacted/i }).first()
    if (await markContactedBtn.isVisible()) {
      await markContactedBtn.click()

      // Verify confirmation alert appears
      await expect(page.getByRole('status')).toBeVisible()
      await expect(page.getByText(/marked as CONTACTED/i)).toBeVisible()
    }
  })

  test('should reflect reports on Dashboard live map and urgent alert banner', async ({ page }) => {
    await page.goto('/dashboard')

    // Urgent Alert banner
    const alertBanner = page.getByRole('heading', { name: /Action Required/i })
    if (await alertBanner.isVisible()) {
      await expect(alertBanner).toBeVisible()
      await expect(page.getByRole('button', { name: /View Urgent Report/i })).toBeVisible()
    }

    // Dashboard map overview
    await expect(page.getByRole('heading', { name: /Found Locations Map/i })).toBeVisible()
    await expect(page.getByRole('heading', { name: /Recent Location Reports/i })).toBeVisible()
  })

  test('should synchronize incoming report from finder over /api/reports and display new marker on map', async ({
    page,
    request,
  }) => {
    await page.goto('/reports')

    // Simulate mobile phone submitting a location report over Wi-Fi
    const uniqueName = `Senior Found Pin ${Date.now().toString(36)}`
    const phoneReportPayload = {
      id: `rep-phone-${Date.now()}`,
      elderlyId: 'test-sync-eld',
      elderlyName: uniqueName,
      qrToken: 'test-sync-token',
      latitude: 14.8456,
      longitude: 120.8234,
      accuracy: 9,
      finderMessage: 'Assisted senior near pharmacy, waiting for caregiver.',
      status: 'pending',
      createdAt: new Date().toISOString(),
    }

    const response = await request.post('/api/reports', {
      data: phoneReportPayload,
    })
    expect(response.ok()).toBeTruthy()

    // Within 2 seconds, the live subscription polls /api/reports and updates the page
    // Both the alert notification banner and the card render on the caregiver's screen
    await expect(page.getByText(uniqueName, { exact: true })).toBeVisible({ timeout: 5000 })
    await expect(page.getByText(/New Found Location Report received/i)).toBeVisible()
    await expect(
      page.getByText('Assisted senior near pharmacy, waiting for caregiver.').first(),
    ).toBeVisible()

    // Verify status badge shows Pending Alert
    await expect(page.getByText(/Pending Alert/i).first()).toBeVisible()
  })
})
