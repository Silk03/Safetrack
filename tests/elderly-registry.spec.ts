import { test, expect } from '@playwright/test'

test.describe('Elderly Registry Management & Life Cycle', () => {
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
    await expect(page.getByRole('heading', { name: /Register New Senior/i })).toBeVisible()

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

  test('should register a new patient successfully and display in registry', async ({ page }) => {
    await page.goto('/elderly')

    // Open registration modal
    await page.getByRole('button', { name: /Register Senior/i }).first().click()
    await expect(page.getByRole('heading', { name: /Register New Senior/i })).toBeVisible()

    // Fill registration form with realistic data
    const patientName = 'Benjamin Francisco'
    await page.getByLabel(/Full Name \*/i).fill(patientName)
    await page.getByLabel(/Date of Birth \*/i).fill('1946-08-12')
    await page.getByLabel(/Home \/ Care Home Address \*/i).fill('55 Macarthur Highway, Malolos, Bulacan')
    await page.getByLabel(/Emergency Contact Name \*/i).fill('Rosanna Francisco (Daughter)')
    await page.getByLabel(/Emergency Contact Phone \*/i).fill('+63 918 777 8899')
    await page.getByLabel(/Assistance Instructions for Finders \*/i).fill('Benjamin has mild dementia. Please speak gently and contact his daughter.')

    // Submit registration
    await page.getByRole('button', { name: /Save and Generate QR Bracelet/i }).click()

    // Verify modal closes
    await expect(page.getByRole('heading', { name: /Register New Senior/i })).not.toBeVisible()

    // Verify success toast notification
    await expect(page.getByText(new RegExp(`Registered ${patientName}`, 'i'))).toBeVisible()

    // Verify new patient card appears in the registry
    await expect(page.getByRole('heading', { name: patientName })).toBeVisible()
  })

  test('should archive (deactivate) an active patient and restore them', async ({ page }) => {
    await page.goto('/elderly')

    // Ensure we are viewing All
    await page.getByRole('button', { name: /^All \(/i }).click()

    // Find the first Archive button for an active senior
    const archiveBtn = page.getByRole('button', { name: /^Archive$/i }).first()
    await expect(archiveBtn).toBeVisible()
    await archiveBtn.click()

    // Verify toast notification appears
    await expect(page.getByText(/Archived profile for.*Emergency QR bracelet is now deactivated/i)).toBeVisible()

    // Filter by Deactivated tab and verify archived patient appears
    await page.getByRole('button', { name: /^Deactivated \(/i }).click()
    const restoreBtn = page.getByRole('button', { name: /^Restore$/i }).first()
    await expect(restoreBtn).toBeVisible()

    // Restore patient
    await restoreBtn.click()
    await expect(page.getByText(/Restored.*Emergency QR bracelet is active again/i)).toBeVisible()
  })

  test('should open delete confirmation modal and offer Archive vs Delete Permanently', async ({
    page,
  }) => {
    await page.goto('/elderly')

    // Click trash/delete button on first card
    const deleteBtn = page.getByRole('button', { name: /Delete Record/i }).first()
    await deleteBtn.click()

    // Verify confirmation modal opens
    await expect(page.getByRole('heading', { name: /Manage Senior Record/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /Archive & Deactivate/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /Delete Permanently/i })).toBeVisible()

    // Safely cancel modal
    await page.getByRole('button', { name: 'Cancel', exact: true }).click()
    await expect(page.getByRole('heading', { name: /Remove or Archive Senior/i })).not.toBeVisible()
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

  test('should edit a senior profile and allow deleting all records without resurrecting mock data', async ({
    page,
    request,
  }) => {
    const starterTokens = [
      'st-tok-a9f83e1c-4b2a-4f51-b8ef-88a213e89c10',
      'st-tok-e7b39a44-1182-4299-90bc-3ef991ac4471',
      'st-tok-cc451890-8e12-4201-9a7c-619bf183f092',
      'st-tok-99a41b2c-33dd-451a-83b9-110294fc6b04',
    ]

    try {
      await page.goto('/elderly')

      // Edit first senior
      await page.getByRole('button', { name: /^Edit$/i }).first().click()
      await expect(page.getByRole('heading', { name: /Edit Profile:/i })).toBeVisible()

      const updatedName = 'Lourdes Santos Updated'
      await page.getByLabel(/Full Name \*/i).fill(updatedName)
      await page.getByRole('button', { name: /Save Changes/i }).click()
      await expect(page.getByRole('heading', { name: updatedName })).toBeVisible()

      // Delete all records and ensure registry stays empty until Load Starter Seniors is clicked
      while ((await page.getByRole('button', { name: /Delete Record/i }).count()) > 0) {
        await page.getByRole('button', { name: /Delete Record/i }).first().click()
        await page.getByRole('button', { name: /Delete Permanently/i }).click()
      }

      await expect(page.getByRole('heading', { name: /No registered seniors found/i })).toBeVisible()
      await page.reload()
      await expect(page.getByRole('heading', { name: /No registered seniors found/i })).toBeVisible()

      const loadStarterBtn = page.getByRole('button', { name: /Load Starter Seniors/i })
      await expect(loadStarterBtn).toBeVisible()
      await loadStarterBtn.click()
      await expect(page.getByRole('heading', { name: 'Lourdes Santos' })).toBeVisible()
    } finally {
      await Promise.all(
        starterTokens.map((token) =>
          request.delete(`/api/qr-status?token=${encodeURIComponent(token)}`),
        ),
      )
    }
  })
})
