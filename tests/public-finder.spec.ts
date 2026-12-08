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
    request,
  }) => {
    // Mock browser geolocation API
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation({ latitude: 14.5995, longitude: 120.9842 })

    let createdReportId = ''

    try {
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

      // Submit report and capture created report ID for cleanup
      const reportApiPromise = page.waitForResponse(
        (res) => res.url().includes('/api/reports') && res.request().method() === 'POST',
      )
      const sendBtn = page.getByRole('button', { name: /Send Location Pin to Caregiver/i })
      await sendBtn.click()
      const reportRes = await reportApiPromise
      if (reportRes.ok()) {
        const json = (await reportRes.json()) as { report?: { id?: string } }
        createdReportId = json.report?.id ?? ''
      }

      // Verify confirmation message
      await expect(page.getByRole('heading', { name: /Location Shared with Caregiver!/i })).toBeVisible()
      await expect(page.getByText(/The caregiver has been alerted with your location pin/i)).toBeVisible()
    } finally {
      if (createdReportId) {
        await request.delete(`/api/reports/${encodeURIComponent(createdReportId)}`)
      }
    }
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

  test('should refine coarse initial geolocation reading to higher-accuracy GPS fix and show pin map', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      let watchCallback: PositionCallback | null = null
      const mockGeo = {
        getCurrentPosition: (success: PositionCallback) => {
          success({
            coords: {
              latitude: 14.8358,
              longitude: 120.8142,
              accuracy: 12,
              altitude: null,
              altitudeAccuracy: null,
              heading: null,
              speed: null,
              toJSON: () => ({}),
            },
            timestamp: Date.now(),
            toJSON: () => ({}),
          } as GeolocationPosition)
        },
        watchPosition: (success: PositionCallback) => {
          watchCallback = success
          // First coarse cell-tower reading (~800m off)
          setTimeout(() => {
            watchCallback?.({
              coords: {
                latitude: 14.55,
                longitude: 121.02,
                accuracy: 800,
                altitude: null,
                altitudeAccuracy: null,
                heading: null,
                speed: null,
                toJSON: () => ({}),
              },
              timestamp: Date.now(),
              toJSON: () => ({}),
            } as GeolocationPosition)
          }, 50)
          // Second refined satellite GPS reading (±9m)
          setTimeout(() => {
            watchCallback?.({
              coords: {
                latitude: 14.83581,
                longitude: 120.81422,
                accuracy: 9,
                altitude: null,
                altitudeAccuracy: null,
                heading: null,
                speed: null,
                toJSON: () => ({}),
              },
              timestamp: Date.now(),
              toJSON: () => ({}),
            } as GeolocationPosition)
          }, 200)
          return 1
        },
        clearWatch: () => {},
      }
      Object.defineProperty(navigator, 'geolocation', {
        value: mockGeo,
        configurable: true,
      })
    })

    await page.goto('/s/st-tok-a9f83e1c-4b2a-4f51-b8ef-88a213e89c10')

    // Should upgrade to refined high-accuracy coordinates and display pin verification map
    await expect(page.getByText(/14\.83581, 120\.81422/i)).toBeVisible({ timeout: 5000 })
    await expect(page.getByText(/GPS Location Acquired/i)).toBeVisible()
    await expect(
      page.getByRole('region', { name: /Pin verification map/i }),
    ).toBeVisible()
  })

  test('should not silently label IP location as GPS when geolocation is denied and should allow manual map pinning', async ({
    page,
  }) => {
    await page.route('https://ipwho.is/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          latitude: 14.5995,
          longitude: 120.9842,
          city: 'Manila',
        }),
      }),
    )

    await page.addInitScript(() => {
      const mockGeo = {
        getCurrentPosition: (_s: PositionCallback, error?: PositionErrorCallback) => {
          error?.({
            code: 1,
            message: 'User denied Geolocation',
            PERMISSION_DENIED: 1,
            POSITION_UNAVAILABLE: 2,
            TIMEOUT: 3,
          } as GeolocationPositionError)
        },
        watchPosition: (_s: PositionCallback, error?: PositionErrorCallback) => {
          error?.({
            code: 1,
            message: 'User denied Geolocation',
            PERMISSION_DENIED: 1,
            POSITION_UNAVAILABLE: 2,
            TIMEOUT: 3,
          } as GeolocationPositionError)
          return 1
        },
        clearWatch: () => {},
      }
      Object.defineProperty(navigator, 'geolocation', {
        value: mockGeo,
        configurable: true,
      })
    })

    await page.goto('/s/st-tok-a9f83e1c-4b2a-4f51-b8ef-88a213e89c10')

    // Should show permission notice and NOT falsely claim GPS Location Acquired
    await expect(page.getByText(/Location permission was denied/i)).toBeVisible()
    await expect(page.getByText(/GPS Location Acquired/i)).not.toBeVisible()

    // Clicking manual map pin opens interactive map clearly marked approximate until adjusted
    await page.getByRole('button', { name: /Pin Location Manually on Map/i }).click()
    await expect(page.getByText(/Approximate Area — Drag Pin to Exact Spot/i)).toBeVisible()
    await expect(
      page.getByRole('region', { name: /Pin verification map/i }),
    ).toBeVisible()
  })

  test('should preserve zoom level when adjusting pin on PinPickerMap and support expand toggle', async ({
    page,
  }) => {
    await page.route('https://ipwho.is/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          latitude: 14.8358,
          longitude: 120.8142,
          city: 'Malolos',
        }),
      }),
    )

    await page.addInitScript(() => {
      const mockGeo = {
        getCurrentPosition: (_s: PositionCallback, error?: PositionErrorCallback) => {
          error?.({
            code: 1,
            message: 'User denied Geolocation',
            PERMISSION_DENIED: 1,
            POSITION_UNAVAILABLE: 2,
            TIMEOUT: 3,
          } as GeolocationPositionError)
        },
        watchPosition: (_s: PositionCallback, error?: PositionErrorCallback) => {
          error?.({
            code: 1,
            message: 'User denied Geolocation',
            PERMISSION_DENIED: 1,
            POSITION_UNAVAILABLE: 2,
            TIMEOUT: 3,
          } as GeolocationPositionError)
          return 1
        },
        clearWatch: () => {},
      }
      Object.defineProperty(navigator, 'geolocation', {
        value: mockGeo,
        configurable: true,
      })
    })

    await page.goto('/s/st-tok-a9f83e1c-4b2a-4f51-b8ef-88a213e89c10')
    await page.getByRole('button', { name: /Pin Location Manually on Map/i }).click()

    const pickerMap = page.getByRole('region', { name: /Pin verification map/i })
    await expect(pickerMap).toBeVisible()

    // Expand map height toggle
    const initialBox = await pickerMap.boundingBox()
    expect(initialBox).not.toBeNull()
    await page.getByRole('button', { name: /Expand map size/i }).click()
    await page.waitForTimeout(300)
    const expandedBox = await pickerMap.boundingBox()
    expect(expandedBox).not.toBeNull()
    expect(expandedBox!.height).toBeGreaterThan(initialBox!.height)

    // Zoom out twice using Leaflet zoom-out control
    const zoomOutBtn = pickerMap.locator('.leaflet-control-zoom-out')
    await zoomOutBtn.click()
    await page.waitForTimeout(300)
    await zoomOutBtn.click()
    await page.waitForTimeout(300)

    // Tap away from center to adjust pin manually; coordinates update without snapping zoom
    const box = await pickerMap.boundingBox()
    expect(box).not.toBeNull()
    await page.mouse.click(box!.x + box!.width * 0.25, box!.y + box!.height * 0.75)

    await expect(page.getByText('Exact Spot Pinned on Map', { exact: true })).toBeVisible()
    // Zoom out should NOT have snapped back to max zoom (zoom-in stays enabled)
    await expect(pickerMap.locator('.leaflet-control-zoom-in')).not.toHaveClass(/leaflet-disabled/)
  })

  test('should automatically acquire GPS on ?d= QR link across StrictMode remounts', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      let nextWatchId = 1
      const activeWatches = new Map<number, ReturnType<typeof setTimeout>>()

      const mockGeo = {
        getCurrentPosition: (success: PositionCallback) => {
          success({
            coords: {
              latitude: 14.8358,
              longitude: 120.8142,
              accuracy: 15,
              altitude: null,
              altitudeAccuracy: null,
              heading: null,
              speed: null,
              toJSON: () => ({}),
            },
            timestamp: Date.now(),
            toJSON: () => ({}),
          } as GeolocationPosition)
        },
        watchPosition: (success: PositionCallback) => {
          const id = nextWatchId++
          const timer = setTimeout(() => {
            if (!activeWatches.has(id)) return
            success({
              coords: {
                latitude: 14.83581,
                longitude: 120.81422,
                accuracy: 10,
                altitude: null,
                altitudeAccuracy: null,
                heading: null,
                speed: null,
                toJSON: () => ({}),
              },
              timestamp: Date.now(),
              toJSON: () => ({}),
            } as GeolocationPosition)
          }, 50)
          activeWatches.set(id, timer)
          return id
        },
        clearWatch: (id: number) => {
          const timer = activeWatches.get(id)
          if (timer !== undefined) {
            clearTimeout(timer)
            activeWatches.delete(id)
          }
        },
      }
      Object.defineProperty(navigator, 'geolocation', {
        value: mockGeo,
        configurable: true,
      })
    })

    const payload = {
      n: 'Ramon Dela Cruz',
      p: '+63 920 111 2233',
      c: 'Elena Dela Cruz (Spouse)',
      i: "Ramon has Parkinson's disease. Please keep him calm and contact Elena.",
      s: 'active',
    }
    const base64 = Buffer.from(JSON.stringify(payload))
      .toString('base64')
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '')

    await page.goto(`/s/st-tok-ramon-strictmode-test?d=${base64}`)

    // Auto-GPS must acquire coordinates and render the pin map without manual intervention
    await expect(page.getByText(/GPS Location Acquired/i)).toBeVisible({ timeout: 5000 })
    await expect(page.getByText(/14\.83581, 120\.81422/i)).toBeVisible()
    await expect(
      page.getByRole('region', { name: /Pin verification map/i }),
    ).toBeVisible()
  })

  test('should show Bracelet Deactivated for stale ?d= URL after deactivation in same and unauthenticated browsers', async ({
    page,
    browser,
    request,
  }) => {
    const patientName = `Deact Test ${Date.now().toString(36)}`
    let trackedToken = ''

    try {
      // 1. Sign in as Demo Caregiver and register a new senior
      await page.goto('/login')
      await page.getByRole('button', { name: /Continue as Demo Caregiver/i }).click()
      await expect(page).toHaveURL(/.*dashboard/)

      await page.goto('/elderly')
      await page.getByRole('button', { name: /Register Senior/i }).first().click()
      await page.getByLabel(/Full Name \*/i).fill(patientName)
      await page.getByLabel(/Date of Birth \*/i).fill('1947-04-10')
      await page.getByLabel(/Home \/ Care Home Address \*/i).fill('12 Mabini St, Malolos')
      await page.getByLabel(/Emergency Contact Name \*/i).fill('Ana Test (Daughter)')
      await page.getByLabel(/Emergency Contact Phone \*/i).fill('+63 917 555 0101')
      await page
        .getByLabel(/Assistance Instructions for Finders \*/i)
        .fill('Please keep calm and call Ana.')
      await page.getByRole('button', { name: /Save and Generate QR Bracelet/i }).click()
      await expect(page.getByText(new RegExp(`Registered ${patientName}`, 'i'))).toBeVisible()

      // 2. Capture the generated ?d= QR URL on /qr (encoded with s: "active")
      await page.goto('/qr')
      await page.getByPlaceholder(/Search by senior name, phone, or token/i).fill(patientName)
      const qrLink = page.getByRole('main').locator('a[href*="?d="]').first()
      await expect(qrLink).toBeVisible()
      const href = await qrLink.getAttribute('href')
      expect(href).toContain('?d=')
      const parsedUrl = new URL(href!)
      const staleRelativeUrl = `${parsedUrl.pathname}${parsedUrl.search}`
      trackedToken = parsedUrl.pathname.replace('/s/', '')

      // 3. Deactivate the bracelet
      await page.getByRole('button', { name: /^Deactivate$/i }).first().click()
      await expect(page.getByText(/is now DEACTIVATED/i)).toBeVisible()

      // 4. Same browser opening stale ?d= URL must render Bracelet Deactivated
      await page.goto(staleRelativeUrl)
      await expect(page.getByRole('heading', { name: /Bracelet Deactivated/i })).toBeVisible()
      await expect(
        page.getByRole('button', { name: /Capture My Current GPS Location/i }),
      ).not.toBeVisible()

      // 5. Unauthenticated separate browser context opening stale ?d= URL must also show Bracelet Deactivated
      const unauthContext = await browser.newContext()
      try {
        const unauthPage = await unauthContext.newPage()
        await unauthPage.goto(staleRelativeUrl)
        await expect(
          unauthPage.getByRole('heading', { name: /Bracelet Deactivated/i }),
        ).toBeVisible()
        await expect(
          unauthPage.getByRole('button', { name: /Capture My Current GPS Location/i }),
        ).not.toBeVisible()
      } finally {
        await unauthContext.close()
      }
    } finally {
      if (trackedToken) {
        await request.delete(`/api/qr-status?token=${encodeURIComponent(trackedToken)}`)
      }
    }
  })

  test('should show Bracelet Deactivated for old ?d= URL after revoking and replacing token', async ({
    page,
    browser,
    request,
  }) => {
    const patientName = `Revoke Test ${Date.now().toString(36)}`
    let oldToken = ''
    let newToken = ''

    try {
      await page.goto('/login')
      await page.getByRole('button', { name: /Continue as Demo Caregiver/i }).click()
      await expect(page).toHaveURL(/.*dashboard/)

      await page.goto('/elderly')
      await page.getByRole('button', { name: /Register Senior/i }).first().click()
      await page.getByLabel(/Full Name \*/i).fill(patientName)
      await page.getByLabel(/Date of Birth \*/i).fill('1946-09-21')
      await page.getByLabel(/Home \/ Care Home Address \*/i).fill('88 Rizal Ave, Malolos')
      await page.getByLabel(/Emergency Contact Name \*/i).fill('Mark Test (Son)')
      await page.getByLabel(/Emergency Contact Phone \*/i).fill('+63 918 555 0202')
      await page
        .getByLabel(/Assistance Instructions for Finders \*/i)
        .fill('Speak slowly and call Mark.')
      await page.getByRole('button', { name: /Save and Generate QR Bracelet/i }).click()
      await expect(page.getByText(new RegExp(`Registered ${patientName}`, 'i'))).toBeVisible()

      await page.goto('/qr')
      await page.getByPlaceholder(/Search by senior name, phone, or token/i).fill(patientName)
      const oldQrLink = page.getByRole('main').locator('a[href*="?d="]').first()
      await expect(oldQrLink).toBeVisible()
      const oldHref = await oldQrLink.getAttribute('href')
      expect(oldHref).toContain('?d=')
      const oldParsed = new URL(oldHref!)
      const oldRelativeUrl = `${oldParsed.pathname}${oldParsed.search}`
      oldToken = oldParsed.pathname.replace('/s/', '')

      // Revoke and replace token
      await page.getByRole('button', { name: /^Replace$/i }).first().click()
      await page.getByRole('button', { name: /Yes, Revoke & Replace Token/i }).click()
      await expect(page.getByText(/Previous bracelet was revoked/i)).toBeVisible()

      const newQrLink = page.getByRole('main').locator('a[href*="?d="]').first()
      await expect(newQrLink).toBeVisible()
      const newHref = await newQrLink.getAttribute('href')
      expect(newHref).toContain('?d=')
      const newParsed = new URL(newHref!)
      const newRelativeUrl = `${newParsed.pathname}${newParsed.search}`
      newToken = newParsed.pathname.replace('/s/', '')
      expect(newToken).not.toBe(oldToken)

      // Old ?d= URL in unauthenticated context must show Bracelet Deactivated
      const unauthContext = await browser.newContext()
      try {
        const unauthPage = await unauthContext.newPage()
        await unauthPage.goto(oldRelativeUrl)
        await expect(
          unauthPage.getByRole('heading', { name: /Bracelet Deactivated/i }),
        ).toBeVisible()

        // New ?d= URL must remain active
        await unauthPage.goto(newRelativeUrl)
        await expect(unauthPage.getByRole('heading', { name: patientName })).toBeVisible()
        await expect(
          unauthPage.getByRole('link', { name: /Call Caregiver Now/i }),
        ).toBeVisible()
      } finally {
        await unauthContext.close()
      }
    } finally {
      if (oldToken) {
        await request.delete(`/api/qr-status?token=${encodeURIComponent(oldToken)}`)
      }
      if (newToken) {
        await request.delete(`/api/qr-status?token=${encodeURIComponent(newToken)}`)
      }
    }
  })

  test('should cache IP region lookup in sessionStorage and back off after HTTP 429', async ({
    page,
  }) => {
    let ipRequestCount = 0
    let respondWithRateLimit = false

    await page.route('https://ipwho.is/**', (route) => {
      ipRequestCount += 1
      if (respondWithRateLimit) {
        return route.fulfill({
          status: 429,
          contentType: 'application/json',
          body: JSON.stringify({ success: false, message: 'Too Many Requests' }),
        })
      }
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          latitude: 14.8358,
          longitude: 120.8142,
          city: 'Malolos',
        }),
      })
    })

    await page.addInitScript(() => {
      const mockGeo = {
        getCurrentPosition: (_s: PositionCallback, error?: PositionErrorCallback) => {
          error?.({
            code: 1,
            message: 'User denied Geolocation',
            PERMISSION_DENIED: 1,
            POSITION_UNAVAILABLE: 2,
            TIMEOUT: 3,
          } as GeolocationPositionError)
        },
        watchPosition: (_s: PositionCallback, error?: PositionErrorCallback) => {
          error?.({
            code: 1,
            message: 'User denied Geolocation',
            PERMISSION_DENIED: 1,
            POSITION_UNAVAILABLE: 2,
            TIMEOUT: 3,
          } as GeolocationPositionError)
          return 1
        },
        clearWatch: () => {},
      }
      Object.defineProperty(navigator, 'geolocation', {
        value: mockGeo,
        configurable: true,
      })
    })

    // 1. First manual pin lookup fetches ipwho.is once and caches the region
    await page.goto('/s/st-tok-a9f83e1c-4b2a-4f51-b8ef-88a213e89c10')
    await page.getByRole('button', { name: /Pin Location Manually on Map/i }).click()
    await expect(page.getByText(/Map centered near Malolos/i)).toBeVisible()
    expect(ipRequestCount).toBe(1)

    // Reloading and triggering manual pin again in same session must reuse cache (0 new calls)
    await page.reload()
    await page.getByRole('button', { name: /Pin Location Manually on Map/i }).click()
    await expect(page.getByText(/Map centered near Malolos/i)).toBeVisible()
    expect(ipRequestCount).toBe(1)

    // 2. Clear cached region and simulate HTTP 429 rate limit
    await page.evaluate(() => sessionStorage.clear())
    respondWithRateLimit = true

    await page.reload()
    await page.getByRole('button', { name: /Pin Location Manually on Map/i }).click()
    await expect(page.getByText(/Manual map opened\./i)).toBeVisible()
    expect(ipRequestCount).toBe(2)

    // Subsequent trigger in the same session must back off instead of firing another 429 request
    await page.reload()
    await page.getByRole('button', { name: /Pin Location Manually on Map/i }).click()
    await expect(page.getByText(/Manual map opened\./i)).toBeVisible()
    expect(ipRequestCount).toBe(2)
  })

  test('should block unadjusted IP-estimate submission and allow searching exact town (Calumpit) on PinPickerMap', async ({
    page,
    request,
  }) => {
    await page.route('https://ipwho.is/**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          success: true,
          latitude: 14.6042,
          longitude: 120.9822,
          city: 'Manila',
        }),
      }),
    )

    await page.route('https://nominatim.openstreetmap.org/search**', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([
          {
            place_id: 1001,
            display_name: 'Calumpit, Bulacan, Central Luzon, Philippines',
            lat: '14.9150',
            lon: '120.7660',
          },
        ]),
      }),
    )

    await page.addInitScript(() => {
      const mockGeo = {
        getCurrentPosition: (_s: PositionCallback, error?: PositionErrorCallback) => {
          error?.({
            code: 1,
            message: 'User denied Geolocation',
            PERMISSION_DENIED: 1,
            POSITION_UNAVAILABLE: 2,
            TIMEOUT: 3,
          } as GeolocationPositionError)
        },
        watchPosition: (_s: PositionCallback, error?: PositionErrorCallback) => {
          error?.({
            code: 1,
            message: 'User denied Geolocation',
            PERMISSION_DENIED: 1,
            POSITION_UNAVAILABLE: 2,
            TIMEOUT: 3,
          } as GeolocationPositionError)
          return 1
        },
        clearWatch: () => {},
      }
      Object.defineProperty(navigator, 'geolocation', {
        value: mockGeo,
        configurable: true,
      })
    })

    let createdReportId = ''

    try {
      await page.goto('/s/st-tok-a9f83e1c-4b2a-4f51-b8ef-88a213e89c10')
      await page.getByRole('button', { name: /Pin Location Manually on Map/i }).click()

      // Unadjusted Manila IP estimate must not be submittable directly
      const blockedBtn = page.getByRole('button', { name: /Pin Exact Spot on Map First/i })
      await expect(blockedBtn).toBeVisible()
      await expect(blockedBtn).toBeDisabled()

      // Search for Calumpit and select it
      await page.getByLabel(/Search town, barangay, or landmark on map/i).fill('Calumpit')
      await page.getByRole('button', { name: /^Find$/i }).click()
      await page.getByRole('button', { name: /Calumpit, Bulacan/i }).click()

      await expect(page.getByText(/14\.91500, 120\.76600/i)).toBeVisible()
      await expect(page.getByText('Exact Spot Pinned on Map', { exact: true })).toBeVisible()

      const reportApiPromise = page.waitForResponse(
        (res) => res.url().includes('/api/reports') && res.request().method() === 'POST',
      )
      const sendBtn = page.getByRole('button', { name: /Send Location Pin to Caregiver/i })
      await expect(sendBtn).toBeEnabled()
      await sendBtn.click()
      const reportRes = await reportApiPromise
      if (reportRes.ok()) {
        const json = (await reportRes.json()) as { report?: { id?: string } }
        createdReportId = json.report?.id ?? ''
      }

      await expect(
        page.getByRole('heading', { name: /Location Shared with Caregiver!/i }),
      ).toBeVisible()
    } finally {
      if (createdReportId) {
        await request.delete(`/api/reports/${encodeURIComponent(createdReportId)}`)
      }
    }
  })

  test('should enforce 1000-character limit on finder message and block stale ?d= URL after senior deletion', async ({
    page,
    browser,
    request,
  }) => {
    const patientName = `Delete Tombstone ${Date.now().toString(36)}`
    let trackedToken = ''

    try {
      await page.goto('/login')
      await page.getByRole('button', { name: /Continue as Demo Caregiver/i }).click()
      await expect(page).toHaveURL(/.*dashboard/)

      await page.goto('/elderly')
      await page.getByRole('button', { name: /Register Senior/i }).first().click()
      await page.getByLabel(/Full Name \*/i).fill(patientName)
      await page.getByLabel(/Date of Birth \*/i).fill('1945-01-15')
      await page.getByLabel(/Home \/ Care Home Address \*/i).fill('10 Luna St, Malolos')
      await page.getByLabel(/Emergency Contact Name \*/i).fill('Joel Test (Son)')
      await page.getByLabel(/Emergency Contact Phone \*/i).fill('+63 917 555 0303')
      await page
        .getByLabel(/Assistance Instructions for Finders \*/i)
        .fill('Stay nearby and call Joel.')
      await page.getByRole('button', { name: /Save and Generate QR Bracelet/i }).click()
      await expect(page.getByText(new RegExp(`Registered ${patientName}`, 'i'))).toBeVisible()

      await page.goto('/qr')
      await page.getByPlaceholder(/Search by senior name, phone, or token/i).fill(patientName)
      const qrLink = page.getByRole('main').locator('a[href*="?d="]').first()
      await expect(qrLink).toBeVisible()
      const href = await qrLink.getAttribute('href')
      expect(href).toContain('?d=')
      const parsedUrl = new URL(href!)
      const staleRelativeUrl = `${parsedUrl.pathname}${parsedUrl.search}`
      trackedToken = parsedUrl.pathname.replace('/s/', '')

      // Verify 1000-char limit on finder message in active view
      const msgCheckContext = await browser.newContext({
        permissions: ['geolocation'],
        geolocation: { latitude: 14.8358, longitude: 120.8142 },
      })
      try {
        const msgPage = await msgCheckContext.newPage()
        await msgPage.goto(staleRelativeUrl)
        const msgInput = msgPage.getByLabel(/Optional Note for Caregiver:/i)
        await expect(msgInput).toHaveAttribute('maxlength', '1000')
      } finally {
        await msgCheckContext.close()
      }

      // Delete senior permanently
      await page.goto('/elderly')
      await page.getByPlaceholder(/Search by name/i).fill(patientName)
      await page.getByRole('button', { name: /Delete Record/i }).first().click()
      await page.getByRole('button', { name: /Delete Permanently/i }).click()
      await expect(page.getByText(new RegExp(`Permanently removed record for ${patientName}`, 'i'))).toBeVisible()

      // Unauthenticated browser opening stale ?d= URL must show Invalid or Expired QR Code
      const unauthContext = await browser.newContext()
      try {
        const unauthPage = await unauthContext.newPage()
        await unauthPage.goto(staleRelativeUrl)
        await expect(
          unauthPage.getByRole('heading', { name: /Invalid or Expired QR Code/i }),
        ).toBeVisible()
      } finally {
        await unauthContext.close()
      }
    } finally {
      if (trackedToken) {
        await request.delete(`/api/qr-status?token=${encodeURIComponent(trackedToken)}`)
      }
    }
  })
})
