import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';

const A1 = 'Le projet de migration débute en janvier 2027. La phase de préparation se déroule durant le mois de janvier. La migration technique est prévue en février et mars. Les tests de non-régression auront lieu en avril. Un jalon de validation métier est prévu fin avril. La mise en production est planifiée en mai 2027.';

test('export PNG ×2 et SVG du Gantt, puis de l’Exécutive', async ({ page }) => {
  await page.goto('/RoadMap/#/nouveau');
  await page.getByLabel('Texte du projet').fill(A1);
  await page.getByRole('button', { name: 'Analyser mon projet' }).click();
  await page.getByRole('button', { name: 'Générer les RoadMaps' }).click();
  await page.getByRole('button', { name: 'Gantt · Corporate' }).click();
  const sceneWidth = Number(await page.locator('.gantt-scroll svg').first().getAttribute('width'));

  await page.getByRole('button', { name: 'Exporter…' }).click();
  const dlg = page.getByRole('dialog', { name: 'Exporter' });
  const [png] = await Promise.all([page.waitForEvent('download'), dlg.getByRole('button', { name: 'Exporter' }).click()]);
  const buf = readFileSync((await png.path())!);
  expect([...buf.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  expect(buf.readUInt32BE(16)).toBe(2 * (sceneWidth + 260));
  expect(png.suggestedFilename()).toBe('Migration-gantt.png');

  await page.getByRole('tab', { name: 'Exécutive' }).click();
  await page.getByRole('button', { name: 'Exporter…' }).click();
  await page.getByLabel('SVG (vectoriel, réutilisable)').check();
  const [svg] = await Promise.all([page.waitForEvent('download'), page.getByRole('dialog', { name: 'Exporter' }).getByRole('button', { name: 'Exporter' }).click()]);
  const text = readFileSync((await svg.path())!, 'utf8');
  expect(text).toContain('<svg');
  expect(text).toContain('Mise en production');
  expect(text).toContain('width="1600"');
});
