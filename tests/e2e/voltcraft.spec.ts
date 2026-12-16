import { test, expect } from '@playwright/test';

test('charge la simulation et calcule une configuration LiFePO4', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await expect(page).toHaveTitle(/VoltCraft/i);
  await expect(page.getByRole('heading', { name: 'Résultats de votre pack' })).toBeVisible();

  await page.getByLabel('Modèle de batterie ou cellule').selectOption('lifepo4_cell');
  const voltageCard = page.locator('article').filter({ hasText: 'Tension nominale' });
  await expect(voltageCard.locator('p').nth(1)).toContainText('12.8');
  await expect(page.getByText('Profil indicatif de décharge')).toBeVisible();

  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('conserve les tensions et capacités nominales des profils prédéfinis', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  const cases = [
    { id: 'li_ion_18650', voltage: '3.7', capacity: '2.5' },
    { id: 'lifepo4_cell', voltage: '12.8', capacity: '100' },
    { id: 'lead_acid_12v', voltage: '12', capacity: '50' },
    { id: 'lifepo4_12v', voltage: '12.8', capacity: '100' },
    { id: 'battery_6v', voltage: '12', capacity: '200' },
  ];

  const voltageCard = page.locator('article').filter({ hasText: 'Tension nominale' });
  const capacityCard = page.locator('article').filter({ hasText: 'Capacité totale' });

  for (const profile of cases) {
    await page.getByLabel('Modèle de batterie ou cellule').selectOption(profile.id);
    await expect(voltageCard.locator('p').nth(1)).toContainText(profile.voltage);
    await expect(capacityCard.locator('p').nth(1)).toContainText(profile.capacity);
  }

  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('affiche une énergie utilisable cohérente pour chaque profil batterie', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  const cases = [
    { id: 'li_ion_18650', nominal: '9.3 Wh', usable: '6.7 Wh' },
    { id: 'lifepo4_cell', nominal: '1.28 kWh', usable: '1036.8 Wh' },
    { id: 'lead_acid_12v', nominal: '600 Wh', usable: '270.0 Wh' },
    { id: 'lifepo4_12v', nominal: '1.28 kWh', usable: '1036.8 Wh' },
    { id: 'battery_6v', nominal: '2.40 kWh', usable: '1080.0 Wh' },
  ];

  const energyCard = page.locator('article').filter({ hasText: 'Énergie nominale' });
  for (const profile of cases) {
    await page.getByLabel('Modèle de batterie ou cellule').selectOption(profile.id);
    await expect(energyCard.locator('p').nth(1)).toContainText(profile.nominal.replace(/\\s/g, ''));
    await expect(energyCard).toContainText(`Utilisable estimée : ${profile.usable}`);
  }

  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('met à jour le pack et ajoute un appareil personnalisé', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await page.getByRole('button', { name: 'Augmenter le nombre de groupes en série' }).click();

  await expect(page.getByText('2S × 1P').first()).toBeVisible();
  const voltageCard = page.locator('article').filter({ hasText: 'Tension nominale' });
  await expect(voltageCard.locator('p').nth(1)).toContainText('7.4');

  await page.getByLabel('Nom du nouvel appareil').fill('Charge de test Playwright');
  await page.getByLabel('Puissance du nouvel appareil en watts').fill('35');
  await page.getByRole('button', { name: "Ajouter l'appareil à la simulation" }).click();

  await expect(page.getByText('Charge de test Playwright')).toBeVisible();
  await expect(page.getByText('45 Watts Total')).toBeVisible();
  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('vérifie la compatibilité BMS lorsque les données fabricant sont complètes', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await page.getByLabel('Modèle de batterie ou cellule').selectOption('lifepo4_cell');
  await page.getByLabel('Chimie du BMS').selectOption({ label: 'Lithium Fer Phosphate' });
  await page.getByLabel('Groupes série BMS (S)').fill('4');
  await page.getByLabel('BMS continu max. (A)').fill('20');
  await page.getByLabel('BMS pointe max. (A)').fill('30');
  await page.getByLabel('Pointe demandée (A)').fill('20');
  await page.getByLabel('Courant max. cellule (A)').fill('10');
  await page.getByLabel('Courant max. charge cellule (A)').fill('5');
  await page.getByLabel('Courant max. charge BMS (A)').fill('10');
  await page.getByLabel('Courant de charge prévu (A)').fill('5');
  await page.getByLabel('Tension min. BMS (V)').fill('10');
  await page.getByLabel('Tension max. BMS (V)').fill('14.6');

  await expect(page.getByText('Compatibilité globale BMS').locator('..')).toContainText('Compatible');
  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('refuse les valeurs BMS invalides sans faire planter la simulation', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  const bmsSeriesInput = page.getByLabel('Groupes série BMS (S)');

  await bmsSeriesInput.fill('4.5');
  await expect(page.getByRole('alert')).toContainText('entier pour les groupes série');
  await expect(page.getByRole('heading', { name: 'Résultats de votre pack' })).toBeVisible();

  await bmsSeriesInput.fill('0');
  await expect(page.getByRole('alert')).toBeVisible();

  await bmsSeriesInput.fill('4');
  await expect(page.getByRole('alert')).toHaveCount(0);
  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('configure et valide la plage de tension du profil personnalisé', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await page.getByLabel('Modèle de batterie ou cellule').selectOption('custom');
  await page.getByLabel('Tension (V)').fill('12');
  await page.getByLabel('Tension minimale par élément (V)').fill('10');

  await expect(page.getByRole('alert').first()).toContainText('Plage de tension invalide');
  await expect(page.getByText('Calcul câble et fusible suspendu')).toBeVisible();
  await expect(page.getByText('Profil de décharge suspendu')).toBeVisible();

  await page.getByLabel('Tension maximale par élément (V)').fill('14');
  await expect(page.getByRole('alert')).toHaveCount(0);

  const bmsSection = page.locator('section').filter({
    has: page.getByRole('heading', { name: /Vérification du BMS/ }),
  });
  await expect(bmsSection.getByText('Courant continu maximal estimé').locator('..')).toContainText('5.56 A');
  await expect(bmsSection.getByText('Courant continu maximal estimé').locator('..')).toContainText('À 10 V');

  await page.getByLabel('Tension maximale par élément (V)').fill('11');
  await expect(page.getByRole('alert').first()).toContainText('Plage de tension invalide');
  await expect(bmsSection.getByText('Vérification BMS suspendue')).toBeVisible();
  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('dimensionne le courant continu à la tension minimale du pack', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await page.getByLabel('Modèle de batterie ou cellule').selectOption('lifepo4_cell');

  const bmsSection = page.locator('section').filter({
    has: page.getByRole('heading', { name: /Vérification du BMS/ }),
  });
  await expect(bmsSection.getByText('Courant continu maximal estimé').locator('..')).toContainText('1.33 A');
  await expect(bmsSection.getByText('Courant continu maximal estimé').locator('..')).toContainText('nominal : 1.04 A');

  await page.getByLabel('BMS continu max. (A)').fill('1.2');
  await expect(bmsSection.getByText('Limite BMS continu').locator('..')).toContainText('Dépassée');

  await page.getByLabel('Ampacité vérifiée (A)').fill('1.5');
  await page.getByLabel('Fusible max. fabricant (A)').fill('2');
  const cableSection = page.locator('section').filter({
    has: page.getByRole('heading', { name: /Câble et protection électrique/ }),
  });
  await expect(cableSection.getByText('Ampacité', { exact: true }).locator('..')).toContainText('Conforme');
  await expect(cableSection.getByText('Fusible théorique min.').locator('..')).toContainText('2 A');
  await expect(cableSection.getByText('Fusible théorique min.').locator('..')).toContainText('Limite connue dépassée');

  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('signale un BMS incompatible lorsque sa limite continue est trop faible', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await page.getByLabel('BMS continu max. (A)').fill('0.5');

  const bmsSection = page.locator('section').filter({
    has: page.getByRole('heading', { name: /Vérification du BMS/ }),
  });
  await expect(bmsSection.getByText('Limite BMS continu').locator('..')).toContainText('Dépassée');
  await expect(bmsSection.getByText('Compatibilité globale BMS').locator('..')).toContainText('Incompatible');
  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('signale une ampacité et un calibre de fusible incompatibles', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await page.getByLabel('Ampacité vérifiée (A)').fill('2');
  await page.getByLabel('Fusible max. fabricant (A)').fill('3');

  const cableSection = page.locator('section').filter({
    has: page.getByRole('heading', { name: /Câble et protection électrique/ }),
  });
  await expect(cableSection.getByText('Ampacité', { exact: true }).locator('..')).toContainText('Dépassée');
  await expect(cableSection.getByText('Fusible théorique min.').locator('..')).toContainText('Limite connue dépassée');
  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('calcule les courants du convertisseur DC-DC', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await page.getByLabel('Tension de sortie cible (V)').fill('24');
  await page.getByLabel('Rendement estimé du module (%)').fill('90');

  await expect(page.getByText('Courant côté batterie')).toBeVisible();
  await expect(page.getByText('Courant côté sortie')).toBeVisible();
  await expect(page.getByText('3.70 A', { exact: true }).first()).toBeVisible();
  await expect(page.getByText('0.42 A', { exact: true })).toBeVisible();
  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('réinitialise complètement la simulation et ses réglages', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await page.getByLabel('Modèle de batterie ou cellule').selectOption('lifepo4_cell');
  await page.getByLabel('Profondeur de décharge utilisable (%)').fill('65');
  await page.getByLabel('Rendement système estimé (%)').fill('80');
  await page.getByLabel('Longueur aller (m)').fill('3');
  await page.getByLabel('Section (mm²)').fill('16');
  await page.getByLabel('Conducteur').selectOption('aluminium');
  await page.getByLabel('Chute max. (%)').selectOption('5');
  await page.getByLabel('Ampacité vérifiée (A)').fill('25');
  await page.getByLabel('Fusible max. fabricant (A)').fill('20');
  await page.getByLabel('Tension de sortie cible (V)').fill('24');
  await page.getByLabel('Rendement estimé du module (%)').fill('95');
  await page.getByLabel('Nom du nouvel appareil').fill('Appareil temporaire');
  await page.getByLabel('Puissance du nouvel appareil en watts').fill('77');
  await page.getByRole('button', { name: "Ajouter l'appareil à la simulation" }).click();

  await page.getByRole('button', { name: 'Augmenter le nombre de groupes en série' }).click();
  await page.getByRole('button', { name: 'Augmenter le nombre de branches en parallèle' }).click();
  await page.getByRole('button', { name: 'Réinitialiser la simulation' }).click();

  await expect(page.getByLabel('Modèle de batterie ou cellule')).toHaveValue('li_ion_18650');
  await expect(page.getByText('1S × 1P').first()).toBeVisible();
  await expect(page.getByLabel('Profondeur de décharge utilisable (%)')).toHaveValue('80');
  await expect(page.getByLabel('Rendement système estimé (%)')).toHaveValue('90');
  await expect(page.getByLabel('Longueur aller (m)')).toHaveValue('1');
  await expect(page.getByLabel('Section (mm²)')).toHaveValue('4');
  await expect(page.getByLabel('Conducteur')).toHaveValue('copper');
  await expect(page.getByLabel('Chute max. (%)')).toHaveValue('3');
  await expect(page.getByLabel('Ampacité vérifiée (A)')).toHaveValue('');
  await expect(page.getByLabel('Fusible max. fabricant (A)')).toHaveValue('');
  await expect(page.getByLabel('Tension de sortie cible (V)')).toHaveValue('12');
  await expect(page.getByLabel('Rendement estimé du module (%)')).toHaveValue('88');
  await expect(page.getByLabel('Nom du nouvel appareil')).toHaveValue('');
  await expect(page.getByLabel('Puissance du nouvel appareil en watts')).toHaveValue('20');
  await expect(page.getByText('Appareil temporaire')).toHaveCount(0);
  await expect(page.getByText('10 Watts Total')).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole('navigation', { name: 'Navigation du simulateur' })
    .getByRole('button', { name: 'Guide' }).click();
  await page.getByRole('button', { name: 'Réinitialiser la simulation' }).click();
  await expect(page.getByRole('navigation', { name: 'Navigation du simulateur' })
    .getByRole('button', { name: 'Global' })).toHaveAttribute('aria-pressed', 'true');

  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('ne contient aucun identifiant HTML dupliqué', async ({ page }) => {
  await page.goto('/');
  const duplicateIds = await page.locator('[id]').evaluateAll(elements => {
    const ids = elements.map(element => element.id);
    return ids.filter((id, index) => ids.indexOf(id) !== index);
  });

  expect(duplicateIds).toEqual([]);
});

test('reste utilisable sur mobile et permet de consulter le schéma et la courbe', async ({ page }) => {
  const pageErrors: string[] = [];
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


test('reste accessible hors ligne après son premier chargement', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));

  await context.setOffline(true);
  await page.reload();

  await expect(page.locator('#root')).not.toBeEmpty();
  await expect(page).toHaveTitle(/VoltCraft/i);
});

test('borne les saisies numériques extrêmes sans interrompre la simulation', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');

  const capacityInput = page.getByLabel('Capacité (Ah)');
  await capacityInput.fill('1e308');
  await expect(capacityInput).toHaveValue('1000');
  await expect(page.getByRole('heading', { name: 'Résultats de votre pack' })).toBeVisible();

  const bmsCurrentInput = page.getByLabel('BMS continu max. (A)');
  await bmsCurrentInput.fill('1e308');
  await expect(page.getByRole('alert')).toContainText('valeurs BMS sont invalides');

  const cableLengthInput = page.getByLabel('Longueur aller (m)');
  await cableLengthInput.fill('1e308');
  await expect(page.getByText(/Valeurs hors limites : longueur/)).toBeVisible();

  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('applique le rendement système choisi au courant et à l’autonomie', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  const bmsSection = page.locator('section').filter({
    has: page.getByRole('heading', { name: /Vérification du BMS/ }),
  });
  const currentCard = bmsSection.getByText('Courant continu maximal estimé').locator('..');
  await expect(currentCard).toContainText('3.70 A');

  const usableEnergy = page.locator('article').filter({ hasText: 'Énergie nominale' });
  await expect(usableEnergy).toContainText('6.7 Wh');

  await page.getByLabel('Rendement système estimé (%)').fill('80');
  await expect(currentCard).toContainText('4.17 A');
  await expect(usableEnergy).toContainText('5.9 Wh');
  const autonomyCard = page.locator('article').filter({ hasText: 'Autonomie estimée' });
  await expect(autonomyCard).toContainText('36min');

  await page.getByRole('button', { name: 'Réinitialiser la simulation' }).click();
  await expect(page.getByLabel('Rendement système estimé (%)')).toHaveValue('90');
  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});


test('applique la profondeur de décharge choisie à l’énergie et à l’autonomie', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  const depthInput = page.getByLabel('Profondeur de décharge utilisable (%)');
  const energyCard = page.locator('article').filter({ hasText: 'Énergie nominale' });
  await expect(depthInput).toHaveValue('80');
  await expect(energyCard).toContainText('6.7 Wh');

  await depthInput.fill('60');
  await expect(energyCard).toContainText('5.0 Wh');
  const autonomyCard = page.locator('article').filter({ hasText: 'Autonomie estimée' });
  await expect(autonomyCard).toContainText('30min');

  await page.getByLabel('Modèle de batterie ou cellule').selectOption('lead_acid_12v');
  await expect(depthInput).toHaveValue('50');
  await page.getByLabel('Modèle de batterie ou cellule').selectOption('lifepo4_cell');
  await expect(depthInput).toHaveValue('90');

  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});


test('déduit la limite continue cellule depuis le taux C fabricant', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  const cellRateInput = page.getByLabel('Décharge continue cellule (C)');
  const cellLimit = page.getByText('Limite cellules / groupe').locator('..');

  await cellRateInput.fill('1');
  await expect(cellLimit).toContainText('2.50 A');
  const cellStatus = page.getByText('Décharge continue des cellules').locator('..');
  await expect(cellStatus).toContainText('Dépassée');

  await cellRateInput.fill('2');
  await expect(cellLimit).toContainText('5.00 A');
  await expect(cellStatus).toContainText('Dans la limite');

  await page.getByLabel('Courant max. cellule (A)').fill('4');
  await expect(cellLimit).toContainText('4.00 A');

  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});

test('adapte les libellés aux cellules et aux batteries monoblocs', async ({ page }) => {
  await page.goto('/');
  const preset = page.getByLabel('Modèle de batterie ou cellule');
  await preset.selectOption('lifepo4_cell');
  await expect(page.getByText('1. Type de cellule & Chimie')).toBeVisible();
  await expect(page.getByLabel('Courant max. cellule (A)')).toBeVisible();

  await preset.selectOption('lead_acid_12v');
  await expect(page.getByText('1. Type de batterie & Chimie')).toBeVisible();
  await expect(page.getByLabel('Prix unitaire batterie (€)')).toBeVisible();
  await expect(page.getByText('3. Vérification du BMS')).toHaveCount(0);

  await preset.selectOption('battery_6v');
  await expect(page.getByText(/2 batteries ×/)).toBeVisible();
});

test('vérifie les limites fabricant des batteries monoblocs sans afficher de BMS externe', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));

  await page.goto('/');
  await page.getByLabel('Modèle de batterie ou cellule').selectOption('lead_acid_12v');

  const dischargeLimit = page.getByLabel('Courant max. décharge batterie (A)');
  const chargeLimit = page.getByLabel('Courant max. charge batterie (A)');
  const chargeDemand = page.getByLabel('Courant de charge prévu (A)');

  await expect(dischargeLimit).toBeVisible();
  await expect(page.getByText('3. Vérification du BMS')).toHaveCount(0);
  await dischargeLimit.fill('4');
  await expect(page.getByText('Limite de décharge fabricant').locator('..')).toContainText('Dépassée');

  await chargeLimit.fill('10');
  await chargeDemand.fill('8');
  await expect(page.getByText('Limite de charge fabricant').locator('..')).toContainText('Dans la limite');

  await chargeDemand.fill('12');
  await expect(page.getByText('Limite de charge fabricant').locator('..')).toContainText('Dépassée');

  await page.getByLabel('Modèle de batterie ou cellule').selectOption('battery_6v');
  await expect(page.getByLabel('Courant max. décharge batterie (A)')).toBeVisible();
  await expect(page.getByText(/2 batteries ×/)).toBeVisible();

  expect(pageErrors, 'Aucune exception JavaScript ne doit survenir').toEqual([]);
});
