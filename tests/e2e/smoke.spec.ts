import { test, expect } from '@playwright/test';

test('la page publiée se charge', async ({ page }) => {
  await page.goto('/RoadMap/');
  await expect(page.getByRole('heading', { name: 'Mes projets' })).toBeVisible();
});
