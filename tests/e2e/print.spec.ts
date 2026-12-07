import { test, expect } from '@playwright/test';

test('impression : seule la vue reste, avec un en-tête', async ({ page }) => {
  await page.goto('/RoadMap/#/nouveau');
  await page.getByLabel('Nom du projet').fill('Impression');
  await page.getByRole('button', { name: 'Créer un projet vide' }).click();
  await page.getByRole('button', { name: '+ Activité' }).click();
  const f = page.getByLabel('Début', { exact: true });
  await f.fill('05.04.2027'); await f.press('Enter');
  const d = page.getByLabel('Durée (j. ouvrés)');
  await d.fill('10'); await d.press('Enter');
  await page.emulateMedia({ media: 'print' });
  for (const sel of ['.toolbar', '.panel', '.statusbar', '.editor-head']) await expect(page.locator(sel)).toBeHidden();
  await expect(page.locator('.print-header')).toBeVisible();
  await expect(page.locator('.print-header')).toContainText('Impression');
  const svg = page.locator('.gantt-scroll svg').first();
  await expect(svg).toBeVisible();
  const box = (await svg.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});
