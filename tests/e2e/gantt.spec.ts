import { test, expect, type Page } from '@playwright/test';

async function setField(page: Page, label: string, value: string) {
  const f = page.getByLabel(label, { exact: true });
  await f.fill(value);
  await f.press('Enter');
}

async function blur(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
}

async function dragBy(page: Page, x: number, y: number, dx: number, dy: number) {
  await page.mouse.move(x, y);
  await page.mouse.down();
  const steps = 8;
  for (let i = 1; i <= steps; i++) await page.mouse.move(x + (dx * i) / steps, y + (dy * i) / steps);
  await page.mouse.up();
}

test('éditer un Gantt : dates ouvrées, glisser, redimensionner, changer de phase, annuler, recharger', async ({ page }) => {
  await page.goto('/RoadMap/#/nouveau');
  await page.getByLabel('Nom du projet').fill('E2E');
  await page.getByRole('button', { name: 'Créer un projet vide' }).click();
  await expect(page.getByRole('heading', { name: 'E2E' })).toBeVisible();

  // Phase « Préparation » puis activité « Tests » dedans.
  await page.getByRole('button', { name: '+ Phase' }).click();
  await setField(page, 'Nom', 'Préparation');
  await page.getByRole('button', { name: '+ Activité' }).click();
  await setField(page, 'Nom', 'Tests');
  await setField(page, 'Début', '22.03.2027');
  await setField(page, 'Durée (j. ouvrés)', '10');
  await expect(page.getByLabel('Fin', { exact: true })).toHaveValue('06.04.2027');

  // Phase « Recette » (vide).
  await page.getByRole('button', { name: '+ Phase' }).click();
  await setField(page, 'Nom', 'Recette');
  await blur(page);

  // Échelle Jour, centrer sur le 22.03.2027.
  await page.getByLabel('Échelle').selectOption('day');
  await page.getByLabel('Aller à la date').fill('22.03.2027');
  await page.getByRole('button', { name: 'Aller à' }).click();

  const bar = page.locator('[data-kind="bar"]').filter({ hasText: 'Tests' }).locator('rect').first();
  await expect(bar).toBeVisible();
  let box = (await bar.boundingBox())!;

  // Glisser d'une semaine (7 × 40 px) : arrive le lundi de Pâques → calé au mardi 30.03.
  await dragBy(page, box.x + 10, box.y + box.height / 2, 280, 0);
  await expect(page.getByLabel('Début', { exact: true })).toHaveValue('30.03.2027');
  await expect(page.getByLabel('Durée (j. ouvrés)')).toHaveValue('10');

  // Redimensionner la fin d'un jour → 11 jours ouvrés.
  await page.locator('.gantt-scroll').evaluate(el => { el.scrollLeft += 400; });
  const handle = page.locator('[data-handle="resize-end"]');
  box = (await handle.boundingBox())!;
  await dragBy(page, box.x + box.width / 2, box.y + box.height / 2, 40, 0);
  await expect(page.getByLabel('Durée (j. ouvrés)')).toHaveValue('11');

  // Glisser verticalement vers la phase « Recette ».
  box = (await bar.boundingBox())!;
  const target = (await page.locator('[data-row-label="Recette"]').boundingBox())!;
  await dragBy(page, box.x + 10, box.y + box.height / 2, 0, target.y + target.height / 2 - (box.y + box.height / 2));
  await expect(page.getByLabel('Phase')).toHaveValue(/.+/);
  await expect(page.getByLabel('Phase').locator('option:checked')).toHaveText('Recette');

  // Annuler deux fois, rétablir une fois.
  await blur(page);
  await page.keyboard.press('Control+z');
  await page.keyboard.press('Control+z');
  await expect(page.getByLabel('Phase').locator('option:checked')).toHaveText('Préparation');
  await expect(page.getByLabel('Durée (j. ouvrés)')).toHaveValue('10');
  await page.keyboard.press('Control+y');
  await expect(page.getByLabel('Durée (j. ouvrés)')).toHaveValue('11');

  // Persistance.
  await expect(page.getByTestId('save-state')).toHaveText('Enregistré');
  await page.reload();
  await page.locator('[data-kind="bar"]').filter({ hasText: 'Tests' }).click();
  await expect(page.getByLabel('Début', { exact: true })).toHaveValue('30.03.2027');
  await expect(page.getByLabel('Durée (j. ouvrés)')).toHaveValue('11');
  await expect(page.getByLabel('Phase').locator('option:checked')).toHaveText('Préparation');
});
