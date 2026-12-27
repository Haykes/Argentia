const MAX_TEXT = 10_000;
const INVALID = 'Le fichier ne correspond pas à un ancien carnet Argentia v1.';

function isRecord(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function timestamp(value) {
  // The old Windows export may include a time zone and sub-millisecond precision.
  const iso = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})$/i;
  if (
    typeof value !== 'string' ||
    !iso.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value.slice(0, 10) + 'T00:00:00Z').toISOString().slice(0, 10) !== value.slice(0, 10)
  ) {
    throw new Error('Une date du carnet v1 est invalide.');
  }
  return new Date(value).toISOString();
}

function text(value) {
  if (value == null) return '';
  if (Number.isSafeInteger(value)) return String(value);
  if (typeof value !== 'string') throw new Error('Une valeur du relevé v1 est illisible.');
  if (value.length > MAX_TEXT) {
    throw new Error(
      'Une note ou une réponse dépasse 10 000 caractères. Import annulé pour éviter de couper le texte.',
    );
  }
  return value;
}

// Only move the audit. Source paths, character builds and account metadata stay in the original file.
export function importLegacy(value, screens) {
  if (
    !isRecord(value) ||
    value.version !== 1 ||
    Object.hasOwn(value, 'format') ||
    !isRecord(value.audit) ||
    !Array.isArray(value.heroes) ||
    !value.heroes.every(isRecord)
  ) {
    throw new Error(INVALID);
  }

  const lastUpdate = timestamp(value.updated);
  const entries = new Map(Object.entries(value.audit));
  const records = [];
  for (const { id, fields } of screens) {
    if (!entries.has(id)) continue;
    const row = entries.get(id);
    entries.delete(id);
    if (!isRecord(row) || (row.done != null && typeof row.done !== 'boolean')) {
      throw new Error('Une fiche du carnet v1 est invalide.');
    }

    // Preserve the original index, including unanswered fields in the middle.
    const answers = fields.map((_, index) => text(row['f' + index]));
    for (const key of Object.keys(row)) {
      if (/^f\d+$/.test(key) && (!/^f(0|[1-9]\d*)$/.test(key) || Number(key.slice(1)) >= fields.length)) {
        throw new Error('Une réponse ne correspond à aucun champ. Import partiel annulé.');
      }
    }

    const notes = text(row.notes);
    // Starting another review in v1 clears "at" and saves the previous date.
    const updated =
      [row.at, row.previousAt].filter((date) => date != null && date !== '').map(timestamp)[0] ?? lastUpdate;
    if (!row.done && !notes.trim() && !answers.some((answer) => answer.trim())) continue;
    records.push({ id, done: row.done === true, answers, notes, updated, photos: [] });
  }

  if (entries.size) throw new Error('Une fiche v1 est inconnue. Import partiel annulé.');
  if (!records.length)
    throw new Error('Aucun relevé à importer. Seules les fiches de l’ancien carnet sont reprises.');
  return records;
}
