// Export & import of the whole library (all libraries + books) as JSON / CSV.
// Pure helpers live here so they can be unit tested without a database.

export const BACKUP_FORMAT = 'digitalniknihovna-backup';
export const BACKUP_VERSION = 1;

export function buildJsonBackup({ libraries, books }) {
  return JSON.stringify(
    {
      format: BACKUP_FORMAT,
      version: BACKUP_VERSION,
      exported_at: new Date().toISOString(),
      libraries,
      books
    },
    null,
    2
  );
}

const CSV_COLUMNS = [
  ['Knihovna', (book, libNames) => libNames[book.library_id || 'lib_default_1'] || ''],
  ['Název', (book) => book.title],
  ['Autoři', (book) => book.authors],
  ['ISBN', (book) => book.isbn],
  ['Nakladatel', (book) => book.publisher],
  ['Rok vydání', (book) => book.publication_date],
  ['Počet stran', (book) => book.page_count],
  ['Přidáno', (book) => book.created_at]
];

// Buňka začínající = + @ by Excel vyhodnotil jako vzorec (názvy knih přicházejí i z Open Library).
const FORMULA_START = /^[=+@]/;

function escapeCsvValue(value) {
  let text = value === null || value === undefined ? '' : String(value);
  if (FORMULA_START.test(text)) text = `'${text}`;
  return /[";\t\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

// Semicolon separator + BOM so Czech Excel opens the file correctly.
export function buildCsv({ libraries, books }) {
  const libNames = Object.fromEntries(libraries.map((lib) => [lib.id, lib.name]));
  const header = CSV_COLUMNS.map(([name]) => name).join(';');
  const rows = books.map((book) =>
    CSV_COLUMNS.map(([, getValue]) => escapeCsvValue(getValue(book, libNames))).join(';')
  );
  return `﻿${[header, ...rows].join('\r\n')}`;
}

export function parseJsonBackup(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('Soubor není platný JSON.');
  }

  if (!data || data.format !== BACKUP_FORMAT || !Array.isArray(data.libraries) || !Array.isArray(data.books)) {
    throw new Error('Soubor není záloha z Lukutupy.');
  }

  const books = [];
  let invalid = 0;
  for (const raw of data.books) {
    const book = cleanBackupBook(raw);
    if (book) books.push(book);
    else invalid += 1;
  }

  return {
    libraries: data.libraries
      .filter((lib) => lib && lib.id && String(lib.name ?? '').trim())
      .map((lib) => ({ ...lib, name: String(lib.name).trim().slice(0, 200) })),
    books,
    invalid
  };
}

// Databáze má na sloupcích limity (název 500 znaků, data knihy 20 000 bajtů).
// Jedna kniha mimo limit by shodila celou dávku importu, proto se opraví nebo přeskočí tady.
const MAX_BOOK_BYTES = 16000;

function cleanBackupBook(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const title = String(raw.title ?? '').trim().slice(0, 500);
  if (!title) return null;

  const book = {
    ...raw,
    title,
    authors: raw.authors == null ? raw.authors : String(raw.authors).slice(0, 500),
    isbn: raw.isbn == null ? raw.isbn : String(raw.isbn).slice(0, 20)
  };
  // Obálka jen přes https, stejně jako v ručním formuláři a v katalogu knihovny.
  const cover = String(raw.cover_url ?? '');
  if (!(cover.startsWith('https://') && cover.length <= 1000)) delete book.cover_url;

  if (new TextEncoder().encode(JSON.stringify(book)).length > MAX_BOOK_BYTES) return null;
  return book;
}

export function backupFileName(extension) {
  const date = new Date().toISOString().slice(0, 10);
  return `knihovna-${date}.${extension}`;
}

export function downloadFile(fileName, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
