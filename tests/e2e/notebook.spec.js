import { expect, test } from '@playwright/test';

const png = {
  name: 'reputation.png',
  mimeType: 'image/png',
  buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
    'base64',
  ),
};
const marker = 'ArgentiaPrivateTest73095';
const note = marker + ' <img data-injected src="/' + marker + '" onerror="window.injected=true">';

const card = (page) => page.locator('button[data-screen="reputation"]');
const editor = (page) => page.locator('dialog#editor');

async function visit(page) {
  await page.goto('./#carnet');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await page.locator('[data-area=""]').click();
}

async function edit(page) {
  await card(page).click();
  await expect(editor(page)).toBeVisible();
  if (
    !(await editor(page)
      .locator('#more-fields')
      .evaluate((el) => el.open))
  )
    await editor(page).locator('#more-fields summary').click();
  return editor(page);
}

async function save(page, complete = false) {
  await editor(page)
    .locator(complete ? '[data-complete]' : '[data-save]')
    .click();
  await expect(editor(page)).not.toBeVisible();
  await expect(card(page)).toHaveAttribute('data-state', complete ? 'done' : 'started');
}

async function expectImage(page) {
  const preview = editor(page).locator('.photo img');
  await expect(preview).toHaveCount(1);
  await expect(preview).toHaveJSProperty('naturalWidth', 1);
}

async function openSection(page, hash) {
  await page
    .locator('a[href="#' + hash + '"]:visible')
    .first()
    .click();
}

test('capture et notes restent locales après rechargement et validation', async ({ page }) => {
  const leaks = [];
  function inspect(payload) {
    const value = payload.toString();
    if (value.includes(marker) || value.includes(png.buffer.toString('base64'))) leaks.push('exposition');
  }
  page.on('request', (request) => {
    if (!/^https?:/.test(request.url())) return;
    inspect(request.url());
    inspect(JSON.stringify(request.headers()));
    const body = request.postDataBuffer();
    if (body) {
      inspect(body);
      if (body.includes(png.buffer)) leaks.push('envoi binaire');
    }
  });
  page.on('websocket', (socket) => socket.on('framesent', (frame) => inspect(frame.payload)));

  await visit(page);
  const dialog = await edit(page);
  await dialog.locator('textarea[name="f0"]').fill('12');
  await dialog.locator('textarea[name="f1"]').fill('430 / 1250');
  await dialog.locator('textarea[name="notes"]').fill(note);
  await dialog.locator('#photos').setInputFiles(png);
  await expectImage(page);
  await save(page);

  await page.reload();
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
  await page.locator('[data-area=""]').click();
  await expect(card(page)).toHaveAttribute('data-state', 'started');
  await edit(page);
  await expect(dialog.locator('textarea[name="f0"]')).toHaveValue('12');
  await expect(dialog.locator('textarea[name="f1"]')).toHaveValue('430 / 1250');
  await expect(dialog.locator('textarea[name="notes"]')).toHaveValue(note);
  await expectImage(page);
  await save(page, true);

  await openSection(page, 'bilan');
  await expect(page.locator('#summary')).toContainText('430 / 1250');
  await expect(page.locator('#summary')).toContainText(note);
  await expect(page.locator('img[data-injected]')).toHaveCount(0);
  expect(await page.evaluate(() => window.injected)).toBeUndefined();
  expect(leaks).toEqual([]);
});

test('la recherche et le statut se combinent sans altérer la fiche', async ({ page }) => {
  await visit(page);
  const dialog = await edit(page);
  await dialog.locator('textarea[name="f0"]').fill('29');
  await save(page);
  const search = page.locator('#search');
  const status = page.locator('#status');
  await search.fill('Réputation et niveau de crise');
  await expect(card(page)).toBeVisible();
  await expect(page.locator('button[data-screen="session"]')).toBeHidden();
  await status.selectOption('empty');
  await expect(card(page)).toBeHidden();
  await status.selectOption('started');
  await expect(card(page)).toBeVisible();
  await status.selectOption('done');
  await expect(card(page)).toBeHidden();
  await status.selectOption('all');
  await search.fill('');
  await expect(page.locator('button[data-screen="session"]')).toBeVisible();
  await edit(page);
  await expect(dialog.locator('textarea[name="f0"]')).toHaveValue('29');
});

test('la restauration confirmée retrouve les champs, le statut et les octets de la capture', async ({
  page,
}) => {
  await visit(page);
  const dialog = await edit(page);
  const rank = dialog.locator('textarea[name="f0"]');
  await rank.fill('23');
  await dialog.locator('#photos').setInputFiles(png);
  await expectImage(page);
  await save(page);
  await openSection(page, 'sauvegardes');
  const downloaded = page.waitForEvent('download');
  await page.locator('[data-export]:visible').first().click();
  const stream = await (await downloaded).createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  const bytes = Buffer.concat(chunks);
  const exported = JSON.parse(bytes.toString('utf8'));
  const record = exported.records.find((row) => row.id === 'reputation');
  expect(record.photos[0].data).toEqual('data:image/png;base64,' + png.buffer.toString('base64'));

  await visit(page);
  await edit(page);
  await rank.fill('42');
  await save(page, true);
  await openSection(page, 'sauvegardes');
  await page.locator('#import-backup').setInputFiles({
    name: 'argentia.json',
    mimeType: 'application/json',
    buffer: bytes,
  });
  await page.locator('#confirm-action [data-confirm]').click();
  await expect(page.locator('#confirm-action')).not.toBeVisible();
  await visit(page);
  await expect(card(page)).toHaveAttribute('data-state', 'started');
  await edit(page);
  await expect(rank).toHaveValue('23');
  await expectImage(page);
});

test('un second onglet ne peut pas écraser une fiche actualisée pendant sa saisie', async ({
  page,
  context,
}) => {
  const other = await context.newPage();
  await Promise.all([visit(page), visit(other)]);
  await edit(other);
  await editor(other).locator('textarea[name="notes"]').fill('Brouillon concurrent');
  await edit(page);
  await editor(page).locator('textarea[name="notes"]').fill('Version validée');
  await save(page, true);
  await expect(card(other)).toHaveAttribute('data-state', 'done');
  await editor(other).locator('[data-save]').click();
  await expect(other.locator('#edit-message')).toContainText('autre onglet');
  await visit(page);
  await edit(page);
  await expect(editor(page).locator('textarea[name="notes"]')).toHaveValue('Version validée');
});

test('export sans image sans modifier la fiche', async ({ page }) => {
  await visit(page);
  await edit(page);
  await editor(page).locator('#photos').setInputFiles(png);
  await expectImage(page);
  await save(page, true);
  await openSection(page, 'sauvegardes');
  await page.locator('#include-images').uncheck();
  const future = page.waitForEvent('download');
  await page.locator('[data-export]').click();
  const stream = await (await future).createReadStream();
  const parts = [];
  for await (const part of stream) parts.push(part);
  const result = JSON.parse(Buffer.concat(parts).toString('utf8'));
  expect(result.records[0].photos).toHaveLength(0);
  await openSection(page, 'carnet');
  await edit(page);
  await expectImage(page);
});

test('un fichier déguisé en PNG ne devient pas une pièce jointe', async ({ page }) => {
  await visit(page);
  const dialog = await edit(page);
  await dialog.locator('textarea[name="notes"]').fill('Une simple note');
  await dialog.locator('#photos').setInputFiles({
    name: 'faux.png',
    mimeType: 'image/png',
    buffer: Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg"><script>window.injected=true</script></svg>',
    ),
  });
  await save(page);
  await visit(page);
  await edit(page);
  await expect(dialog.locator('.photo img')).toHaveCount(0);
  await expect(dialog.locator('textarea[name="notes"]')).toHaveValue('Une simple note');
});
