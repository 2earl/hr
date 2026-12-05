import { describe, expect, it } from 'vitest';
import { slugify } from '../src/domain/recruiting';
import { plainTextHtml } from '../src/web/text';

/** Fixes from the visual review of 2026-12-05. */
describe('slugs', () => {
  it('spell Turkish letters out instead of dropping them', () => {
    expect(slugify('Kıdemli Muhasebeci')).toBe('kidemli-muhasebeci');
    expect(slugify('İnsan Kaynakları Uzmanı')).toBe('insan-kaynaklari-uzmani');
    expect(slugify('Ürün & Tasarım — Çağrı Merkezi Şefi')).toBe('urun-tasarim-cagri-merkezi-sefi');
  });
});

describe('plain text', () => {
  it('turns dash lines into lists, keeps paragraphs, and escapes everything', () => {
    expect(plainTextHtml('Giriş satırı\nikinci satır\n\n- bir\n- <b>iki</b>')).toBe(
      '<p>Giriş satırı<br />ikinci satır</p><ul><li>bir</li><li>&lt;b&gt;iki&lt;/b&gt;</li></ul>',
    );
  });
});
