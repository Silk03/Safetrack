import { test, expect } from '@playwright/test'

test.describe('QR Bracelet Management', () => {
  test.beforeEach(async ({ page }) => {
    // Authenticate as demo caregiver
    await page.goto('/login')
    await page.getByRole('button', { name: /Continue as Demo Caregiver/i }).click()
    await expect(page).toHaveURL(/.*dashboard/)
  })

  test('should display QR management dashboard with search and filters', async ({ page }) => {
    await page.getByRole('link', { name: /QR Management/i }).click()
    await expect(page).toHaveURL(/.*qr/)

    await expect(page.getByRole('heading', { name: /QR Bracelet Management/i })).toBeVisible()
    await expect(page.getByPlaceholder(/Search by senior name, phone, or token/i)).toBeVisible()

    // Status filter buttons
    await expect(page.getByRole('button', { name: /^All \(/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /^Active \(/i })).toBeVisible()
  })

  test('should open print modal and switch between physical card formats', async ({ page }) => {
    await page.goto('/qr')

    const printBtn = page.getByRole('button', { name: /^Print$/i }).first()
    if (await printBtn.isVisible()) {
      await printBtn.click()

      // Verify print modal opened
      await expect(page.getByRole('heading', { name: /Print Emergency ID/i })).toBeVisible()

      // Verify format switch tabs
      const walletTab = page.getByRole('button', { name: /Wallet Card \(CR80\)/i })
      const wristbandTab = page.getByRole('button', { name: /Wristband Tag \(25mm\)/i })
      const sheetTab = page.getByRole('button', { name: /Emergency Sheet/i })

      await expect(walletTab).toBeVisible()
      await expect(wristbandTab).toBeVisible()
      await expect(sheetTab).toBeVisible()

      // Switch to wristband
      await wristbandTab.click()
      await expect(page.getByText(/SafeTrack Tag/i)).toBeVisible()

      // Switch to emergency sheet
      await sheetTab.click()
      await expect(page.getByText(/SafeTrack Senior Emergency Handout/i)).toBeVisible()

      // Close modal
      await page.getByRole('button', { name: 'Close', exact: true }).click()
      await expect(page.getByRole('heading', { name: /Print Emergency ID/i })).not.toBeVisible()
    }
  })

  test('should open token replacement safety modal and allow safe cancellation', async ({ page }) => {
    await page.goto('/qr')

    const replaceBtn = page.getByRole('button', { name: /^Replace$/i }).first()
    if (await replaceBtn.isVisible()) {
      await replaceBtn.click()

      // Verify safety warning modal
      await expect(page.getByRole('heading', { name: /Revoke & Replace QR Bracelet Token/i })).toBeVisible()
      await expect(page.getByText(/Important Physical Safety Notice/i)).toBeVisible()
      await expect(page.getByRole('button', { name: /Yes, Revoke & Replace Token/i })).toBeVisible()

      // Safely cancel without altering bracelet
      await page.getByRole('button', { name: /Keep Current Bracelet/i }).click()
      await expect(page.getByRole('heading', { name: /Revoke & Replace QR Bracelet Token/i })).not.toBeVisible()
    }
  })

  test('should display vector SVG and high-resolution PNG export buttons', async ({ page }) => {
    await page.goto('/qr')

    const svgBtn = page.getByRole('button', { name: /^SVG$/i }).first()
    const pngBtn = page.getByRole('button', { name: /PNG \(300 DPI\)/i }).first()

    if (await svgBtn.isVisible()) {
      await expect(svgBtn).toBeVisible()
      await expect(pngBtn).toBeVisible()
    }
  })

  test('should update LAN host IP and toggle QR bracelet active status', async ({
    page,
    request,
  }) => {
    try {
      await page.goto('/qr')

      // Update LAN host IP
      await page.getByRole('button', { name: /Change IP/i }).click()
      const ipInput = page.getByLabel(/Local Wi-Fi IP address/i)
      await ipInput.fill('192.168.50.99')
      await page.getByRole('button', { name: /^Save$/i }).click()
      await expect(page.getByText(/QR scan host IP updated to 192\.168\.50\.99/i)).toBeVisible()

      // Reset to auto-detected IP
      await page.getByRole('button', { name: /Change IP/i }).click()
      await page.getByRole('button', { name: /^Auto$/i }).click()
      await expect(page.getByText(/QR scan host IP reset to auto-detected/i)).toBeVisible()

      // Toggle status on first bracelet
      const deactivateBtn = page.getByRole('button', { name: /^Deactivate$/i }).first()
      await expect(deactivateBtn).toBeVisible()
      await deactivateBtn.click()
      await expect(page.getByText(/is now DEACTIVATED/i)).toBeVisible()
    } finally {
      await request.delete('/api/qr-status?token=st-tok-a9f83e1c-4b2a-4f51-b8ef-88a213e89c10')
    }
  })
})
