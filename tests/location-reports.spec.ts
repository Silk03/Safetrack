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

  test('should preserve user zoom-in and zoom-out across live polling intervals', async ({
    page,
  }) => {
    await page.goto('/reports')

    const mapRegion = page.getByRole('region', {
      name: /Interactive incidents and found locations map/i,
    })
    await expect(mapRegion).toBeVisible()

    const zoomInBtn = mapRegion.locator('.leaflet-control-zoom-in')
    const zoomOutBtn = mapRegion.locator('.leaflet-control-zoom-out')
    const zoomBadge = mapRegion.locator('[aria-label^="Current zoom level"]')

    await expect(zoomInBtn).toBeVisible()
    await expect(zoomOutBtn).toBeVisible()
    await expect(zoomBadge).toBeVisible()

    // Verify 44px accessible touch target sizing on zoom buttons
    const zoomInBox = await zoomInBtn.boundingBox()
    expect(zoomInBox).not.toBeNull()
    expect(zoomInBox!.width).toBeGreaterThanOrEqual(44)
    expect(zoomInBox!.height).toBeGreaterThanOrEqual(44)

    const initialZoomText = await zoomBadge.innerText()
    const initialZoom = Number(initialZoomText.replace(/\D/g, ''))

    // Zoom in twice
    await zoomInBtn.click()
    await page.waitForTimeout(300)
    await zoomInBtn.click()
    await expect(zoomBadge).toHaveText(`Zoom ${initialZoom + 2}x`)

    // Wait past the 1.5s polling cycle to confirm zoom does NOT snap back
    await page.waitForTimeout(2100)
    await expect(zoomBadge).toHaveText(`Zoom ${initialZoom + 2}x`)

    // Zoom out three times
    await zoomOutBtn.click()
    await page.waitForTimeout(300)
    await zoomOutBtn.click()
    await page.waitForTimeout(300)
    await zoomOutBtn.click()
    await expect(zoomBadge).toHaveText(`Zoom ${initialZoom - 1}x`)

    await page.waitForTimeout(2100)
    await expect(zoomBadge).toHaveText(`Zoom ${initialZoom - 1}x`)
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

  test('should allow immediately clicking Resolve after Mark Contacted without a 2.5s timeout lockout', async ({
    page,
    request,
  }) => {
    const uniqueName = `Sequential Status ${Date.now().toString(36)}`
    const reportId = `rep-seq-${Date.now()}`

    const createRes = await request.post('/api/reports', {
      data: {
        id: reportId,
        elderlyId: `eld-seq-${Date.now()}`,
        elderlyName: uniqueName,
        qrToken: `tok-seq-${Date.now()}`,
        latitude: 14.8412,
        longitude: 120.8195,
        accuracy: 10,
        finderMessage: 'Testing immediate sequential status updates.',
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
    })
    expect(createRes.ok()).toBeTruthy()

    try {
      await page.goto('/reports')
      await page.getByPlaceholder(/Search report by name, message, ID/i).fill(uniqueName)

      const markContactedBtn = page.getByRole('button', { name: /Mark Contacted/i }).first()
      const resolveBtn = page.getByRole('button', { name: /^Resolve$/i }).first()
      await expect(markContactedBtn).toBeVisible()

      await markContactedBtn.click()
      await expect(page.getByText(/marked as CONTACTED/i)).toBeVisible()

      // Resolve must stay/become enabled immediately (< 500ms), never locked for 2.5s
      await expect(resolveBtn).toBeEnabled({ timeout: 500 })
      await resolveBtn.click({ timeout: 500 })
      await expect(page.getByText(/marked as RESOLVED/i)).toBeVisible()
    } finally {
      await request.delete(`/api/reports/${reportId}`)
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

    try {
      // Within 2 seconds, the live subscription polls /api/reports and updates the page
      // Both the alert notification banner and the card render on the caregiver's screen
      await expect(page.getByText(uniqueName, { exact: true })).toBeVisible({ timeout: 5000 })
      await expect(page.getByText(/New Found Location Report received/i)).toBeVisible()
      await expect(
        page.getByText('Assisted senior near pharmacy, waiting for caregiver.').first(),
      ).toBeVisible()

      // Verify status badge shows Pending Alert
      await expect(page.getByText(/Pending Alert/i).first()).toBeVisible()
    } finally {
      await request.delete(`/api/reports/${phoneReportPayload.id}`)
    }
  })

  test('should navigate to /reports via TopNav notification bell and show dynamic active percentage on Dashboard', async ({
    page,
  }) => {
    await page.goto('/dashboard')

    // Mock data has 3 active out of 4 seniors (75%)
    await expect(page.getByText('75%')).toBeVisible()

    // TopNav notification bell links to /reports
    await page.getByRole('link', { name: /Notifications:|View location reports/i }).click()
    await expect(page).toHaveURL(/.*reports/)
  })

  test('should remove map pin when a report is resolved and keep it cleared across polling', async ({
    page,
    request,
  }) => {
    const uniqueName = `Resolve Test Senior ${Date.now().toString(36)}`
    const reportId = `rep-resolve-${Date.now()}`

    const createRes = await request.post('/api/reports', {
      data: {
        id: reportId,
        elderlyId: `eld-resolve-${Date.now()}`,
        elderlyName: uniqueName,
        qrToken: `tok-resolve-${Date.now()}`,
        latitude: 14.8412,
        longitude: 120.8195,
        accuracy: 10,
        finderMessage: 'Testing resolve pin removal.',
        status: 'pending',
        createdAt: new Date().toISOString(),
      },
    })
    expect(createRes.ok()).toBeTruthy()

    try {
      await page.goto('/reports')
      const mapRegion = page.getByRole('region', {
        name: /Interactive incidents and found locations map/i,
      })

      // Pin is initially visible on the map
      const targetPin = mapRegion.locator(`.custom-map-pin[title^="${uniqueName}"]`)
      await expect(targetPin).toBeVisible({ timeout: 5000 })

      // Resolve this specific report from its history row
      await page.getByPlaceholder(/Search report by name, message, ID/i).fill(uniqueName)
      await page.getByRole('button', { name: /^Resolve$/i }).first().click()

      // Pin should be removed immediately and remain removed past the 1.5s polling interval
      await expect(targetPin).toHaveCount(0)
      await page.waitForTimeout(2000)
      await expect(targetPin).toHaveCount(0)

      // Dashboard map must also exclude the resolved pin
      await page.goto('/dashboard')
      const dashboardMap = page.getByRole('region', {
        name: /Interactive incidents and found locations map/i,
      })
      await expect(dashboardMap.locator(`.custom-map-pin[title^="${uniqueName}"]`)).toHaveCount(0)
    } finally {
      await request.delete(`/api/reports/${reportId}`)
    }
  })

  test('should remove map pins for a deactivated patient on both Dashboard and Reports maps', async ({
    page,
    request,
  }) => {
    try {
      // Initially Lourdes Santos has an active pending pin on Dashboard & Reports
      await page.goto('/dashboard')
      const dashboardMap = page.getByRole('region', {
        name: /Interactive incidents and found locations map/i,
      })
      await expect(
        dashboardMap.locator('.custom-map-pin[title^="Lourdes Santos"]').first(),
      ).toBeVisible()

      // Deactivate/Archive Lourdes Santos in Elderly Registry
      await page.goto('/elderly')
      await page.getByPlaceholder(/Search by name/i).fill('Lourdes Santos')
      await page.getByRole('button', { name: /^Archive$/i }).first().click()
      await expect(page.getByText(/Archived profile for Lourdes Santos/i)).toBeVisible()

      // Dashboard map must no longer display Lourdes Santos's pin
      await page.goto('/dashboard')
      await expect(
        page
          .getByRole('region', { name: /Interactive incidents and found locations map/i })
          .locator('.custom-map-pin[title^="Lourdes Santos"]'),
      ).toHaveCount(0)

      // Reports map must also hide Lourdes Santos's pin
      await page.goto('/reports')
      await expect(
        page
          .getByRole('region', { name: /Interactive incidents and found locations map/i })
          .locator('.custom-map-pin[title^="Lourdes Santos"]'),
      ).toHaveCount(0)
    } finally {
      await request.delete('/api/qr-status?token=st-tok-a9f83e1c-4b2a-4f51-b8ef-88a213e89c10')
    }
  })

  test('should reflect a QR-scanned finder location on both Dashboard and Reports maps within visible bounds', async ({
    page,
    browser,
    request,
  }) => {
    const uniqueSenior = `QR Scan Sync ${Date.now().toString(36)}`
    const uniqueToken = `st-tok-qr-map-${Date.now().toString(36)}`
    const payload = {
      n: uniqueSenior,
      p: '+63 917 555 0199',
      c: 'Test Caregiver',
      i: 'Please stay with the senior.',
      s: 'active',
    }
    const encoded = Buffer.from(JSON.stringify(payload))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')

    // Separate unauthenticated finder context simulates scanning the QR code on a phone
    const finderContext = await browser.newContext({
      permissions: ['geolocation'],
      geolocation: { latitude: 14.6042, longitude: 120.9822 },
    })

    try {
      const finderPage = await finderContext.newPage()
      await finderPage.goto(`/s/${uniqueToken}?d=${encoded}`)
      await expect(finderPage.getByText(/GPS Location Acquired/i)).toBeVisible({ timeout: 5000 })
      await finderPage.getByRole('button', { name: /Send Location Pin to Caregiver/i }).click()
      await expect(
        finderPage.getByRole('heading', { name: /Location Shared with Caregiver!/i }),
      ).toBeVisible()

      // Caregiver opens Dashboard and Reports after the scan (verifies no Firestore permission fallback wipes reports)
      await page.goto('/dashboard')
      const dashboardMap = page.getByRole('region', {
        name: /Interactive incidents and found locations map/i,
      })
      const dashPin = dashboardMap.locator(`.custom-map-pin[title^="${uniqueSenior}"]`)
      await expect(dashPin).toBeVisible({ timeout: 5000 })
      await page.waitForTimeout(2000)
      await expect(dashPin).toBeVisible()

      const dashMapBox = await dashboardMap.boundingBox()
      const dashPinBox = await dashPin.boundingBox()
      expect(dashMapBox).not.toBeNull()
      expect(dashPinBox).not.toBeNull()
      expect(dashPinBox!.x + dashPinBox!.width / 2).toBeGreaterThanOrEqual(dashMapBox!.x)
      expect(dashPinBox!.x + dashPinBox!.width / 2).toBeLessThanOrEqual(
        dashMapBox!.x + dashMapBox!.width,
      )
      expect(dashPinBox!.y + dashPinBox!.height / 2).toBeGreaterThanOrEqual(dashMapBox!.y)
      expect(dashPinBox!.y + dashPinBox!.height / 2).toBeLessThanOrEqual(
        dashMapBox!.y + dashMapBox!.height,
      )

      await page.goto('/reports')
      const reportsMap = page.getByRole('region', {
        name: /Interactive incidents and found locations map/i,
      })
      const repPin = reportsMap.locator(`.custom-map-pin[title^="${uniqueSenior}"]`)
      await expect(repPin).toBeVisible({ timeout: 5000 })
      await expect(page.getByText(uniqueSenior, { exact: true }).first()).toBeVisible()

      const repMapBox = await reportsMap.boundingBox()
      const repPinBox = await repPin.boundingBox()
      expect(repMapBox).not.toBeNull()
      expect(repPinBox).not.toBeNull()
      expect(repPinBox!.x + repPinBox!.width / 2).toBeGreaterThanOrEqual(repMapBox!.x)
      expect(repPinBox!.x + repPinBox!.width / 2).toBeLessThanOrEqual(
        repMapBox!.x + repMapBox!.width,
      )
      expect(repPinBox!.y + repPinBox!.height / 2).toBeGreaterThanOrEqual(repMapBox!.y)
      expect(repPinBox!.y + repPinBox!.height / 2).toBeLessThanOrEqual(
        repMapBox!.y + repMapBox!.height,
      )
    } finally {
      await finderContext.close()
      await request.delete(`/api/reports?qrToken=${encodeURIComponent(uniqueToken)}`)
    }
  })

  test('should clear all location reports including starter history and stay empty across reload', async ({
    page,
  }) => {
    await page.goto('/reports')
    await expect(page.getByRole('button', { name: /Clear All/i })).toBeVisible()

    await page.getByRole('button', { name: /Clear All/i }).click()
    await expect(page.getByRole('heading', { name: /Clear All Location Reports\?/i })).toBeVisible()
    await page.getByRole('button', { name: /Yes, Clear All Reports/i }).click()

    await expect(page.getByRole('heading', { name: /No location reports yet/i })).toBeVisible()
    await expect(page.getByText('Showing 0 of 0 reports')).toBeVisible()

    // Remains empty after reload
    await page.reload()
    await expect(page.getByRole('heading', { name: /No location reports yet/i })).toBeVisible()
    await expect(page.getByText('Showing 0 of 0 reports')).toBeVisible()

    // Can restore sample reports when desired
    await page.getByRole('button', { name: /Load Sample Reports/i }).click()
    await expect(page.getByText('Lourdes Santos').first()).toBeVisible()
  })
})
