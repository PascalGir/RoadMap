import { test, expect } from '@playwright/test';

const A1 = 'Le projet de migration débute en janvier 2027. La phase de préparation se déroule durant le mois de janvier. La migration technique est prévue en février et mars. Les tests de non-régression auront lieu en avril. Un jalon de validation métier est prévu fin avril. La mise en production est planifiée en mai 2027. Le suivi post-production se poursuivra pendant deux semaines.';

test('du texte au Gantt, puis réanalyse avec fusion', async ({ page }) => {
  await page.goto('/RoadMap/#/nouveau');
  await page.getByLabel('Texte du projet').fill(A1);
  await page.getByRole('button', { name: 'Analyser mon projet' }).click();
  await expect(page.getByTestId('draft-summary')).toContainText('6 éléments');
  await expect(page.getByRole('row').filter({ has: page.locator('input[value="Suivi post-production"]') })).toContainText('Durée connue');
  await page.getByRole('button', { name: 'Générer les RoadMaps' }).click();
  // Après génération, on choisit sa présentation parmi les 6 propositions.
  await expect(page.getByRole('dialog', { name: 'Comparer les vues' })).toBeVisible();
  await page.getByRole('button', { name: 'Gantt · Corporate' }).click();

  await expect(page.getByRole('heading', { name: 'Migration' })).toBeVisible();
  for (const n of ['Migration technique', 'Tests de non-régression']) await expect(page.locator('[data-kind="bar"]').filter({ hasText: n })).toHaveCount(1);
  for (const n of ['Validation métier', 'Mise en production']) await expect(page.locator('[data-kind="milestone"]').filter({ hasText: n })).toHaveCount(1);

  // Le bac « Non planifié » reprend la durée lue dans le texte.
  const tray = page.locator('[data-unplanned="Suivi post-production"]');
  await expect(tray).toBeVisible();
  const box = (await page.locator('.gantt-scroll svg').boundingBox())!;
  await tray.dragTo(page.locator('.gantt-scroll svg'), { targetPosition: { x: Math.min(600, box.width - 50), y: 120 } });
  await page.locator('[data-row-label="Suivi post-production"]').click();
  await expect(page.getByLabel('Durée (j. ouvrés)')).toHaveValue('10');

  // Réanalyse : doublon fusionné, dates existantes conservées.
  await page.locator('[data-row-label="Tests de non-régression"]').click();
  const before = await page.getByLabel('Début', { exact: true }).inputValue();
  await page.getByRole('button', { name: 'Analyser un texte…' }).click();
  await page.getByLabel('Texte du projet').fill('Les tests de non-régression auront lieu en avril 2027, piloté par Bob.');
  await page.getByRole('button', { name: 'Analyser' , exact: true }).click();
  await expect(page.getByTestId('draft-summary')).toContainText('1 doublon possible');
  await page.getByLabel('Doublon').selectOption('merge');
  await page.getByRole('button', { name: 'Ajouter au projet' }).click();
  await expect(page.getByRole('heading', { name: 'Migration' })).toBeVisible();
  await page.locator('[data-row-label="Tests de non-régression"]').click();
  await expect(page.getByLabel('Responsable')).toHaveValue('Bob');
  await expect(page.getByLabel('Début', { exact: true })).toHaveValue(before);
  await expect(page.locator('[data-row-label="Tests de non-régression"]')).toHaveCount(1);
});
