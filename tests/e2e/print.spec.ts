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
  // Le navigateur prépare l'impression (événement « beforeprint »), puis passe en média print.
  await page.evaluate(() => window.dispatchEvent(new Event('beforeprint')));
  await page.emulateMedia({ media: 'print' });
  for (const sel of ['.toolbar', '.panel', '.statusbar', '.editor-head']) await expect(page.locator(sel)).toBeHidden();
  await expect(page.locator('.print-header')).toBeVisible();
  await expect(page.locator('.print-header')).toContainText('Impression');
  // Le Gantt imprimé est l'export SVG : libellés et barres dans la même image, donc toujours alignés.
  await expect(page.locator('.gantt')).toBeHidden();
  const svg = page.locator('.print-only > svg');
  await expect(svg).toBeVisible();
  await expect(svg).toContainText('Nouvelle activité');
  const box = (await svg.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(page.viewportSize()!.width);
});
