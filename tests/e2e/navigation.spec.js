import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function audit(page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  const failures = result.violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target)]);
  expect.soft(failures).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await page.goto('./#carnet');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
});

test('parcours clavier et vérifications automatiques d’accessibilité', async ({ page }) => {
  await audit(page);
  await page.locator('#start').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('#editor')).toBeVisible();
  await audit(page);
  await page.keyboard.press('Escape');
  await expect(page.locator('#start')).toBeFocused();
  for (const target of ['#bilan', '#sauvegardes']) {
    await page.locator('nav a[href="' + target + '"]').click();
    await audit(page);
  }
});

test('six catégories et accès aux 34 fiches sur écran étroit', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 770 });
  const categories = page.locator('button[data-area]');
  await expect(categories).toHaveCount(7);
  await categories.first().click();
  const visited = [];
  for (const category of (await categories.all()).slice(1)) {
    await category.click();
    await expect(page.locator('[data-group]:visible')).toHaveCount(1);
    for (const row of await page.locator('button[data-screen]:visible').all()) {
      visited.push(await row.getAttribute('data-screen'));
      await row.click();
      await expect(page.locator('#shot')).not.toBeEmpty();
      await expect(page.locator('#editor [data-complete]')).toBeInViewport();
      await page.locator('#editor [data-close]').click();
    }
  }
  expect(new Set(visited).size).toBe(34);
  await categories.first().click();
  await page.locator('[data-screen="vitalite"]').click();
  await page.locator('#editor [data-complete]').click();
  await expect(page.locator('#progress')).toHaveJSProperty('value', 1);
  for (const width of [320, 390, 660, 768, 1024, 1440, 2560]) {
    await page.setViewportSize({ width, height: 820 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test('impression complète, import annulé, confirmation avant effacement', async ({ page }) => {
  await expect(page.locator('.paper')).toBeHidden();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.sheet section:visible')).toHaveCount(3);
  await page.emulateMedia({ media: 'screen' });
  await page.locator('[data-area=""]').click();
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.sheet section:visible')).toHaveCount(34);
  await page.emulateMedia({ media: 'screen' });
  await page.locator('[data-screen="session"]').click();
  await page.locator('#more-fields summary').click();
  await page.locator('#editor [name=notes]').fill('Matin');
  await page.locator('#editor [data-save]').click();
  await page.locator('nav a[href="#sauvegardes"]').click();
  await page.locator('#import-backup').setInputFiles({
    name: 'ancien.json',
    mimeType: 'application/json',
    buffer: Buffer.from(
      JSON.stringify({
        version: 1,
        updated: new Date().toISOString(),
        heroes: [],
        audit: { reputation: { f0: '11' } },
      }),
    ),
  });
  await expect(page.locator('#confirm-title')).toContainText('anciennes');
  await page.locator('#confirm-action [data-close]').click();
  await page.locator('#clear').click();
  await page.keyboard.press('Escape');
  await page.locator('nav a[href="#bilan"]').click();
  await expect(page.locator('#summary')).toContainText('Matin');
  await page.locator('nav a[href="#sauvegardes"]').click();
  await page.locator('#clear').click();
  await page.locator('#confirm-action [data-confirm]').click();
  await expect(page.locator('#clear')).toBeDisabled();
  await page.reload();
  await page.locator('nav a[href="#bilan"]').click();
  await expect(page.locator('#summary')).not.toContainText('Matin');
});
