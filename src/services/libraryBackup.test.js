import { describe, it, expect } from 'vitest';
import { buildJsonBackup, buildCsv, parseJsonBackup } from './libraryBackup.js';

const SAMPLE_DATA = {
  libraries: [{ id: 'lib_default_1', name: 'Knihovna 1' }],
  books: [
    {
      id: 'b_1',
      library_id: 'lib_default_1',
      title: 'Babička; "Obrazy venkovského života"',
      authors: 'Božena Němcová',
      isbn: '9788024300000',
      publisher: 'Argo',
      publication_date: 2015,
      page_count: 320,
      created_at: '2026-10-01T10:00:00.000Z'
    }
  ]
};

describe('JSON backup', () => {
  it('round-trips libraries and books', () => {
    const parsed = parseJsonBackup(buildJsonBackup(SAMPLE_DATA));
    expect(parsed.libraries).toEqual(SAMPLE_DATA.libraries);
    expect(parsed.books).toEqual(SAMPLE_DATA.books);
  });

  it('rejects invalid JSON', () => {
    expect(() => parseJsonBackup('{oops')).toThrow('Soubor není platný JSON.');
  });

  it('rejects JSON that is not a library backup', () => {
    expect(() => parseJsonBackup('{"books": []}')).toThrow('Soubor není záloha z Lukutupy.');
  });
});

describe('JSON backup validation', () => {
  const parse = (books, libraries = SAMPLE_DATA.libraries) =>
    parseJsonBackup(JSON.stringify({ format: 'digitalniknihovna-backup', version: 1, libraries, books }));

  it('skips books with an empty or whitespace title and counts them', () => {
    const result = parse([{ title: '   ' }, { title: '' }, null, { title: ' Babička ' }]);
    expect(result.books.map((b) => b.title)).toEqual(['Babička']);
    expect(result.invalid).toBe(3);
  });

  it('trims fields to database limits', () => {
    const [book] = parse([{ title: 'x'.repeat(600), authors: 'a'.repeat(600), isbn: '1'.repeat(30) }]).books;
    expect(book.title).toHaveLength(500);
    expect(book.authors).toHaveLength(500);
    expect(book.isbn).toHaveLength(20);
  });

  it('keeps only https cover urls', () => {
    const books = parse([
      { title: 'A', cover_url: 'https://covers.openlibrary.org/b/id/1-L.jpg' },
      { title: 'B', cover_url: 'http://example.com/a.jpg' },
      { title: 'C', cover_url: 'javascript:alert(1)' }
    ]).books;
    expect(books[0].cover_url).toBe('https://covers.openlibrary.org/b/id/1-L.jpg');
    expect('cover_url' in books[1]).toBe(false);
    expect('cover_url' in books[2]).toBe(false);
  });

  it('skips oversized books', () => {
    const result = parse([{ title: 'Velká', description: 'x'.repeat(20000) }, { title: 'Malá' }]);
    expect(result.books.map((b) => b.title)).toEqual(['Malá']);
    expect(result.invalid).toBe(1);
  });

  it('drops libraries with a blank name', () => {
    const result = parse([], [{ id: 'a', name: '  ' }, { id: 'b', name: ' Chata ' }]);
    expect(result.libraries).toEqual([{ id: 'b', name: 'Chata' }]);
  });
});

describe('CSV export', () => {
  it('neutralizes cells that Excel would run as formulas', () => {
    const csv = buildCsv({
      libraries: SAMPLE_DATA.libraries,
      books: [{ library_id: 'lib_default_1', title: '=HYPERLINK("http://x")', authors: '+1', isbn: '@SUM(A1)' }]
    });
    const row = csv.replace('﻿', '').split('\r\n')[1];
    expect(row.startsWith(`Knihovna 1;"'=HYPERLINK(""http://x"")";'+1;'@SUM(A1)`)).toBe(true);
  });

  it('writes header, library name and escapes special characters', () => {
    const csv = buildCsv(SAMPLE_DATA);
    const [header, row] = csv.replace('﻿', '').split('\r\n');
    expect(header).toBe('Knihovna;Název;Autoři;ISBN;Nakladatel;Rok vydání;Počet stran;Přidáno');
    expect(row).toBe(
      'Knihovna 1;"Babička; ""Obrazy venkovského života""";Božena Němcová;9788024300000;Argo;2015;320;2026-10-01T10:00:00.000Z'
    );
  });
});
