import { test, expect, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

async function setField(page: Page, label: string, value: string) {
  const f = page.getByLabel(label, { exact: true });
  await f.fill(value);
  await f.press('Enter');
}

async function createProject(page: Page, name: string) {
  await page.goto('/RoadMap/#/nouveau');
  await page.getByLabel('Nom du projet').fill(name);
  await page.getByRole('button', { name: 'Créer un projet vide' }).click();
  await expect(page.getByRole('heading', { name })).toBeVisible();
  await page.getByRole('button', { name: '+ Activité' }).click();
  await setField(page, 'Nom', 'Analyse');
  await setField(page, 'Début', '05.04.2027');
  await setField(page, 'Durée (j. ouvrés)', '5');
  await page.getByRole('button', { name: '+ Activité' }).click();
  await setField(page, 'Nom', 'Réalisation');
  await setField(page, 'Début', '12.04.2027');
  await setField(page, 'Durée (j. ouvrés)', '15');
  await page.getByRole('button', { name: '+ Jalon' }).click();
  await setField(page, 'Nom', 'MEP');
  await setField(page, 'Date', '03.05.2027');
  await expect(page.getByTestId('save-state')).toHaveText('Enregistré');
}

test('export, suppression puis import JSON : projet identique', async ({ page }) => {
  await createProject(page, 'Export');
  await page.getByRole('button', { name: 'Exporter…' }).click();
  await page.getByLabel('JSON (sauvegarde du projet)').check();
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('dialog', { name: 'Exporter' }).getByRole('button', { name: 'Exporter' }).click()]);
  const file = await download.path();
  const exported = JSON.parse(readFileSync(file!, 'utf8'));
  expect(exported.format).toBe('roadmap-studio');

  await page.getByRole('link', { name: '← Mes projets' }).click();
  await page.getByRole('button', { name: 'Supprimer Export' }).click();
  await page.getByRole('button', { name: 'Supprimer définitivement' }).click();
  await expect(page.getByText('Aucun projet.')).toBeVisible();

  await page.getByLabel('Importer un fichier JSON').setInputFiles(file!);
  await expect(page.getByText('Projet importé : « Export ».')).toBeVisible();
  await page.getByRole('link', { name: 'Export' }).click();
  await page.locator('[data-kind="bar"]').filter({ hasText: 'Réalisation' }).click();
  await expect(page.getByLabel('Début', { exact: true })).toHaveValue('12.04.2027');
  await expect(page.getByLabel('Fin', { exact: true })).toHaveValue('30.04.2027');
  await expect(page.getByLabel('Durée (j. ouvrés)')).toHaveValue('15');
  await page.locator('[data-row-label="MEP"]').click();
  await expect(page.getByLabel('Date', { exact: true })).toHaveValue('03.05.2027');
});

test('même projet dans deux onglets : pas d’écrasement silencieux', async ({ page, context }) => {
  await createProject(page, 'Onglets');
  const url = page.url();
  const other = await context.newPage();
  await other.goto(url);
  await other.locator('[data-kind="bar"]').filter({ hasText: 'Analyse' }).click();
  await setField(other, 'Nom', 'Analyse (onglet 2)');
  await expect(other.getByTestId('save-state')).toHaveText('Enregistré');

  await page.locator('[data-kind="bar"]').filter({ hasText: 'Analyse' }).click();
  await setField(page, 'Nom', 'Analyse (onglet 1)');
  await expect(page.getByTestId('save-state')).toContainText('Modifié dans un autre onglet');
});

test('restaurer une version crée un nouveau projet', async ({ page }) => {
  await createProject(page, 'Versions');
  await page.getByRole('link', { name: '← Mes projets' }).click();
  await page.getByRole('button', { name: 'Restaurer une version de Versions' }).click();
  await page.getByRole('button', { name: 'Restaurer dans un nouveau projet' }).first().click();
  await expect(page.getByText(/Version restaurée dans un nouveau projet : « Versions \(restauré/)).toBeVisible();
  await expect(page.getByRole('link', { name: /Versions \(restauré/ })).toBeVisible();
});
