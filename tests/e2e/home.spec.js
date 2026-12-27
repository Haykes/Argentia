import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const homeLink = (page) => page.locator('nav a[href="#accueil"]');

async function expectHome(page) {
  await expect(homeLink(page)).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#home')).toBeVisible();
}

async function visitHome(page) {
  await page.goto('./');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await expectHome(page);
}

test('chaque lien de l’accueil ouvre seulement sa catégorie du carnet', async ({ page }) => {
  await visitHome(page);
  const links = page.locator('a[data-explore]');
  await expect(links).toHaveCount(6);
  const areas = await page
    .locator('button[data-area]')
    .evaluateAll((buttons) => buttons.map((button) => button.dataset.area).filter(Boolean));
  const destinations = await links.evaluateAll((items) => items.map((item) => item.dataset.explore));
  expect(new Set(destinations).size).toBe(6);
  expect(destinations.sort()).toEqual(areas.sort());

  for (const link of await links.all()) {
    const area = await link.getAttribute('data-explore');
    await link.click();
    await expect(page).toHaveURL((url) => url.hash.startsWith('#carnet'));
    const group = page.locator('[data-group]:visible');
    await expect(group).toHaveCount(1);
    await expect(group).toHaveAttribute('data-group', area);
    await homeLink(page).click();
    await expectHome(page);
  }
});

test('le guide rapide revient aux trois fiches simples après une catégorie', async ({ page }) => {
  await visitHome(page);
  await page.locator('a[data-explore]').first().click();
  await expect(page.locator('[data-group]:visible')).toHaveCount(1);
  await homeLink(page).click();
  await expectHome(page);
  await page.locator('#quick-guide').click();
  await expect(page).toHaveURL((url) => url.hash.startsWith('#carnet'));
  await expect(page.locator('.row:visible')).toHaveCount(3);
  await expect(page.locator('[data-group]:visible')).toHaveCount(0);
});

test('les trois étapes de l’accueil valident les fiches du carnet et le bilan', async ({ page }) => {
  await visitHome(page);
  const journey = page.locator('[data-step]');
  await expect(journey).toHaveCount(3);
  for (const step of await journey.all()) {
    await step.click();
    await expect(page.locator('#editor')).toBeVisible();
    await page.locator('#editor [data-complete]').click();
    await expect(step).toHaveAttribute('data-state', 'done');
  }
  await expect(page.locator('#trail-title')).toContainText('Parcours terminé');
  await expect(page.locator('#toast')).toContainText('Bravo');
  await page.reload();
  await expect(page.locator('#trail-count')).toContainText('3 sur 3');
  await page.locator('#quick-guide').click();
  await expect(page.locator('#percent')).toHaveText('100 %');
  await page.locator('#start').click();
  await expect(page.locator('#summary .recap-grid article')).toHaveCount(3);
});

test('la liste rapide imprimée depuis l’accueil exclut les cartes illustrées', async ({ page }) => {
  await visitHome(page);
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('#home')).toBeHidden();
  await expect(page.locator('.sheet section:visible')).toHaveCount(3);
});

test('le réglage des animations persiste après rechargement et dans un nouvel onglet', async ({
  page,
  context,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await visitHome(page);
  const motion = page.locator('#motion');
  await expect(motion).toHaveAttribute('aria-pressed', 'true');
  await expect
    .poll(() => page.evaluate(() => document.getAnimations().some((a) => a.animationName === 'drift')))
    .toBe(true);
  await motion.click();
  await expect(motion).toHaveAttribute('aria-pressed', 'false');
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
  await page.reload();
  await expectHome(page);
  await expect(motion).toHaveAttribute('aria-pressed', 'false');
  const other = await context.newPage();
  await other.emulateMedia({ reducedMotion: 'no-preference' });
  await visitHome(other);
  await expect(other.locator('#motion')).toHaveAttribute('aria-pressed', 'false');
  await motion.click();
  await expect(motion).toHaveAttribute('aria-pressed', 'true');
});

test('la réduction des animations demandée par le système est respectée', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await visitHome(page);
  await expect(page.locator('#motion')).toHaveAttribute('aria-pressed', 'false');
  await expect(page.locator('#motion')).toBeDisabled();
  await expect.poll(() => page.evaluate(() => document.getAnimations().length)).toBe(0);
});

test('accueil accessible et sans défilement horizontal du mobile au bureau', async ({ page }) => {
  await visitHome(page);
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze();
  expect.soft(violations.map((v) => [v.id, v.nodes.slice(0, 3).map((n) => n.target)])).toEqual([]);
  for (const width of [320, 360, 390, 660, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 820 });
    await expect(page.locator('a[data-explore]:visible')).toHaveCount(6);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});
