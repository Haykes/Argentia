import { expect, test } from '@playwright/test';

async function captures(page, count) {
  const urls = await page.evaluate((length) => {
    const canvas = document.createElement('canvas');
    canvas.width = 48;
    canvas.height = 32;
    const context = canvas.getContext('2d');
    return Array.from({ length }, (_, i) => {
      context.fillStyle = 'rgb(' + i + ', 110, 150)';
      context.fillRect(0, 0, 48, 32);
      return canvas.toDataURL().split(',')[1];
    });
  }, count);
  return urls.map((url, i) => ({
    name: 'capture-' + (i + 1) + '.png',
    mimeType: 'image/png',
    buffer: Buffer.from(url, 'base64'),
  }));
}

async function visit(page, route = './#carnet') {
  await page.goto(route);
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
}

test('seulement trois écrans proposés et aucune saisie obligatoire', async ({ page }) => {
  await visit(page);
  await expect(page.locator('.row:visible')).toHaveCount(3);
  await expect(page.locator('[data-screen="session"]')).toBeHidden();
  await page.locator('#start').click();
  await expect(page.locator('#editor')).toBeVisible();
  await expect(page.locator('#editor textarea:visible')).toHaveCount(0);
  await page.locator('#photos').setInputFiles(await captures(page, 1));
  await expect(page.locator('#editor .photo img')).toHaveCount(1);
  await page.locator('#editor [data-complete]').click();
  await expect(page.locator('#counts')).toHaveText('1 sur 3 fiches validées');
});

test('un lot de 42 captures est consultable sans classement, même après rechargement', async ({ page }) => {
  await visit(page, './');
  await expect(page.locator('#home')).toBeVisible();
  const [picker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.locator('#import-photos').click(),
  ]);
  expect(picker.isMultiple()).toBe(true);
  await picker.setFiles(await captures(page, 42));
  await expect(page.locator('#inbox')).toHaveAttribute('data-count', '42');
  await expect(page.locator('#inbox-grid .frame:visible')).toHaveCount(6);
  await page.locator('#show-all').click();
  await expect(page.locator('#inbox-grid .frame:visible')).toHaveCount(42);
  await page.locator('#inbox a[href="#bilan"]').click();
  const album = page.locator('#summary-photos .frame button');
  await expect(album).toHaveCount(42);
  await page.reload();
  await expect(album).toHaveCount(42);
  await album.first().click();
  await expect(page.locator('#preview-position')).toHaveText('1 / 42');
  await page.keyboard.press('ArrowLeft');
  await expect(page.locator('#preview-position')).toHaveText('42 / 42');
  await expect(page.locator('#preview img')).toHaveAttribute('alt', 'capture-42.png');
});

test('les erreurs et doublons n’empêchent pas de classer plusieurs captures ensemble', async ({ page }) => {
  await page.setViewportSize({ width: 840, height: 900 });
  await visit(page);
  const files = await captures(page, 6);
  await page
    .locator('#batch-input')
    .setInputFiles([
      ...files,
      { ...files[0], name: 'autre-nom.png' },
      { ...files[0], buffer: Buffer.from('invalide') },
    ]);
  await expect(page.locator('#import-report')).toContainText('1 doublon');
  await expect(page.locator('#import-report')).toContainText('1 erreur');
  await expect(page.locator('#inbox-grid .frame:visible')).toHaveCount(6);
  await page.locator('#organize').click();
  await page.locator('#check-all').check();
  await page.locator('#target-screen').selectOption('reputation');
  await page.locator('#move').click();
  await expect(page.locator('#inbox')).toBeHidden();
  await page.reload();
  const card = page.locator('[data-quick-screen="reputation"]');
  await expect(card).toHaveAttribute('data-state', 'done');
  await card.click();
  await expect(page.locator('#editor .photo img')).toHaveCount(6);
});

test('le retrait des dernières captures laisse un carnet vide', async ({ page }) => {
  await visit(page);
  await page.locator('#batch-input').setInputFiles(await captures(page, 2));
  await page.locator('#organize').click();
  await page.locator('#check-all').check();
  await page.locator('#remove-photos').click();
  await page.locator('#confirm-action [data-confirm]').click();
  await expect(page.locator('#inbox')).toBeHidden();
  await page.locator('nav a[href="#sauvegardes"]').click();
  await expect(page.locator('[data-export]')).toBeDisabled();
});
