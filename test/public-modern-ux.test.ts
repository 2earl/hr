import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';

const fetchText = async (path: string) => {
  const res = await exports.default.fetch(`https://hr.2earl.com${path}`);
  return { status: res.status, headers: res.headers, body: await res.text() };
};

describe('modern public site & UX features', () => {
  it('renders the redesigned home page with interactive workspace preview, glossary, and SEO tags', async () => {
    const tr = await fetchText('/');
    expect(tr.status).toBe(200);
    expect(tr.body).toContain('<meta name="color-scheme" content="light dark" />');
    expect(tr.body).toContain('<script src="/assets/theme.js"></script>');
    expect(tr.body).toContain('<link rel="icon" type="image/svg+xml" href="/favicon.svg" />');
    expect(tr.body).toContain('hreflang="en"');
    expect(tr.body).toContain('preview-tabs');
    expect(tr.body).toContain('Kavramlarımız ne anlama gelir?');
    expect(tr.body).toContain('Erişim ve şeffaf kurallar');
    expect(tr.body).toContain('<!--email_off-->');
    expect(tr.body).toContain('data-theme-toggle');

    const en = await fetchText('/?lang=en');
    expect(en.status).toBe(200);
    expect(en.body).toContain('Explore live demo');
    expect(en.body).toContain('What our principles mean in practice');
    expect(en.body).toContain('Access and transparent terms');
  });

  it('serves the read-only live careers demo and sample Meet First role preview', async () => {
    const demo = await fetchText('/demo');
    expect(demo.status).toBe(200);
    expect(demo.body).toContain('Bereket Yazılım (Örnek)');
    expect(demo.body).toContain('Kıdemli Ürün Tasarımcısı');
    expect(demo.body).toContain('%96');

    const filtered = await fetchText('/demo?department=Mühendislik');
    expect(filtered.status).toBe(200);
    expect(filtered.body).toContain('Backend Mühendisi');
    expect(filtered.body).not.toContain('İnsan ve Kültür Sorumlusu');

    const role = await fetchText('/demo/backend-engineer?lang=en');
    expect(role.status).toBe(200);
    expect(role.body).toContain('Backend Engineer (TypeScript)');
    expect(role.body).toContain('Meet First');
    expect(role.body).toContain('Read-only preview');
  });

  it('serves bilingual Terms of Service and unified topbar on Privacy', async () => {
    const trTerms = await fetchText('/terms');
    expect(trTerms.status).toBe(200);
    expect(trTerms.body).toContain('Kullanım koşulları');
    expect(trTerms.body).toContain('topbar');

    const enTerms = await fetchText('/terms?lang=en');
    expect(enTerms.status).toBe(200);
    expect(enTerms.body).toContain('Terms of service');

    const privacy = await fetchText('/privacy?lang=en');
    expect(privacy.status).toBe(200);
    expect(privacy.body).toContain('class="topbar"');
  });

  it('serves favicon, theme script, robots.txt, and sitemap.xml', async () => {
    const svg = await fetchText('/favicon.svg');
    expect(svg.status).toBe(200);
    expect(svg.headers.get('content-type')).toContain('image/svg+xml');

    const ico = await fetchText('/favicon.ico');
    expect(ico.status).toBe(200);

    const theme = await fetchText('/assets/theme.js');
    expect(theme.status).toBe(200);
    expect(theme.body).toContain('data-theme-toggle');

    const robots = await fetchText('/robots.txt');
    expect(robots.status).toBe(200);
    expect(robots.body).toContain('User-agent: *');
    expect(robots.body).toContain('Sitemap: https://hr.2earl.com/sitemap.xml');

    const sitemap = await fetchText('/sitemap.xml');
    expect(sitemap.status).toBe(200);
    expect(sitemap.headers.get('content-type')).toContain('application/xml');
    expect(sitemap.body).toContain('https://hr.2earl.com/terms');
    expect(sitemap.body).toContain('https://hr.2earl.com/demo');
  });

  it('shows accurate 404 copy and a home link for nonexistent careers orgs', async () => {
    const res = await fetchText('/careers/does-not-exist?lang=en');
    expect(res.status).toBe(404);
    expect(res.body).toContain('Organization not found.');
    expect(res.body).toContain('Back to 2earl HR');
  });

  it('ships native dialog confirmation and clipboard copy in forms.js', async () => {
    const js = await fetchText('/assets/forms.js');
    expect(js.status).toBe(200);
    expect(js.body).toContain('showModal');
    expect(js.body).toContain('data-copy');
  });
});
