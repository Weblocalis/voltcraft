import { test, expect } from '@playwright/test';

test('charge la simulation et calcule une configuration LiFePO4', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await expect(page).toHaveTitle(/VoltCraft/i);
  await expect(page.getByRole('heading', { name: 'Résultats de votre pack' })).toBeVisible();

  await page.getByLabel('Modèle de batterie ou cellule').selectOption('lifepo4_cell');
  const voltageCard = page.locator('article').filter({ hasText: 'Tension nominale' });
  await expect(voltageCard.getByText('12.8', { exact: true })).toBeVisible();
  await expect(page.getByText('Profil indicatif de décharge')).toBeVisible();

  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('met à jour le pack et ajoute un appareil personnalisé', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await page.getByRole('button', { name: 'Augmenter le nombre de groupes en série' }).click();

  await expect(page.getByText('2S × 1P').first()).toBeVisible();
  const voltageCard = page.locator('article').filter({ hasText: 'Tension nominale' });
  await expect(voltageCard.getByText('7.4', { exact: true })).toBeVisible();

  await page.getByLabel('Nom du nouvel appareil').fill('Charge de test Playwright');
  await page.getByLabel('Puissance du nouvel appareil en watts').fill('35');
  await page.getByRole('button', { name: "Ajouter l'appareil à la simulation" }).click();

  await expect(page.getByText('Charge de test Playwright')).toBeVisible();
  await expect(page.getByText('45 Watts Total')).toBeVisible();
  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('reste utilisable sur mobile et permet de consulter le schéma', async ({ page }) => {
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'VoltCraft' })).toBeVisible();

  const mobileNavigation = page.getByRole('navigation', { name: 'Navigation du simulateur' });
  await mobileNavigation.getByRole('button', { name: 'Schéma' }).click();
  await expect(page.getByRole('region', { name: 'Schéma électrique défilant' })).toBeVisible();

  await mobileNavigation.getByRole('button', { name: 'Courbe' }).click();
  await expect(page.getByText('Profil indicatif de décharge')).toBeVisible();

  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});
