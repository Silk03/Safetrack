import { test, expect } from '@playwright/test'

test.describe('Theme & Dark Mode System', () => {
  test('should toggle dark mode and light mode, persisting preference', async ({ page }) => {
    await page.goto('/login')

    // Initial state check
    const html = page.locator('html')
    const themeButton = page.locator('button[aria-label*="mode"]').first()

    await expect(themeButton).toBeVisible()

    // Toggle to Dark Mode
    await themeButton.click()
    await expect(html).toHaveClass(/dark/)

    // Reload page to verify persistence
    await page.reload()
    await expect(html).toHaveClass(/dark/)

    // Toggle back to Light Mode
    const toggleBackBtn = page.locator('button[aria-label*="mode"]').first()
    await toggleBackBtn.click()
    await expect(html).not.toHaveClass(/dark/)
  })
})
