import { escHtml } from '../brand';

/**
 * Plain text as people write it (and as AI drafts arrive): paragraphs split by blank lines, and
 * blocks whose lines start with "-", "•" or "*" become lists. Everything is escaped; no markup
 * a writer types ever reaches the page.
 */
export function plainTextHtml(text: string): string {
  return text
    .replace(/\r\n?/g, '\n')
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map((block) => {
      const lines = block.split('\n').map((l) => l.trim());
      if (lines.every((l) => /^[-•*]\s+/.test(l))) {
        return `<ul>${lines.map((l) => `<li>${escHtml(l.replace(/^[-•*]\s+/, ''))}</li>`).join('')}</ul>`;
      }
      return `<p>${lines.map(escHtml).join('<br />')}</p>`;
    })
    .join('');
}
