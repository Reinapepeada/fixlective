import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createServer, loadEnv } from 'vite';
import { editorialPath, libraryPath, pageMeta, siteOrigin } from '../src/lib/seo.js';

const origin = siteOrigin(process.env.VITE_SITE_URL ?? loadEnv('production', process.cwd()).VITE_SITE_URL);
const cases = JSON.parse(await readFile('content/public-cases.json', 'utf8'));
const template = await readFile('dist/index.html', 'utf8');

function escape(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

function metaTags(meta) {
  const managed = 'data-fixlective-seo';
  const json = meta.article && JSON.stringify(meta.article).replace(/</g, '\\u003c');
  return [
    '<title>' + escape(meta.title) + '</title>',
    '<meta ' + managed + ' name="description" content="' + escape(meta.description) + '" />',
    '<link ' + managed + ' rel="canonical" href="' + escape(meta.canonical) + '" />',
    ...Object.entries({ title: meta.title, description: meta.description, type: meta.type, url: meta.canonical })
      .map(([key, value]) => '<meta ' + managed + ' property="og:' + key + '" content="' + escape(value) + '" />'),
    ...(json ? ['<script ' + managed + ' type="application/ld+json">' + json + '</script>'] : []),
  ].join('\n    ');
}

async function writePage(path, item, markup) {
  const metadata = pageMeta(item, origin);
  const html = template
    .replace(/\s*<meta\s+data-fixlective-seo\s+name="(?:description|robots)"[^>]*>/g, '')
    .replace(/<title>[^<]*<\/title>/, () => metaTags(metadata))
    .replace(/<div id="root">[\s\S]*?<\/div>/, () => '<div id="root">' + markup + '</div>');
  const file = join('dist', path.slice(1), 'index.html');
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, html);
}

function validateCatalog() {
  if (!Array.isArray(cases) || !cases.length) throw new Error('El catálogo SEO necesita fichas públicas.');
  const slugs = new Set();
  for (const item of cases) {
    if (item.kind !== 'guide' || !item.reviewed_at || !item.title?.trim() || !item.summary?.trim()
      || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(item.slug) || item.slug === 'nuevo'
      || item.slug !== item.id || slugs.has(item.slug) || !item.deviceModel?.name
      || !['manufacturer_guide', 'documented_repair'].includes(item.details?.evidence)
      || !item.details.sources?.length
      || item.details.sources.some(({ url, title }) => !title?.trim() || new URL(url).protocol !== 'https:')) {
      throw new Error('Ficha editorial inválida: ' + item.slug);
    }
    slugs.add(item.slug);
  }
}

validateCatalog();
if (!template.includes('<div id="root">') || !template.includes('<title>')) {
  throw new Error('La plantilla de Vite perdió la raíz o el título del documento.');
}

const vite = await createServer({ appType: 'custom', server: { middlewareMode: true, watch: null, hmr: false } });
try {
  const { renderLibrary, renderCase } = await vite.ssrLoadModule('/scripts/prerender-pages.jsx');
  await writePage(libraryPath, null, renderLibrary(cases));
  for (const item of cases) await writePage(editorialPath(item.slug), item, renderCase(item));
} finally {
  await vite.close();
}

// Estas rutas llevan a formularios o a zonas de trabajo con sesión.
const privateShell = template.replace(/<\/head>/,
  '<meta data-fixlective-seo name="robots" content="noindex, follow" />\n  </head>');
for (const path of ['login', 'modelos', 'casos/nuevo']) {
  const file = join('dist', path, 'index.html');
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, privateShell);
}

const urls = [libraryPath, ...cases.map(({ slug }) => editorialPath(slug))];
const sitemap = '<?xml version="1.0" encoding="UTF-8"?>\n'
  + '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
  + urls.map((path) => '  <url><loc>' + escape(origin + path) + '</loc></url>').join('\n')
  + '\n</urlset>\n';
await writeFile('dist/sitemap.xml', sitemap);
await writeFile('dist/robots.txt', 'User-agent: *\nSitemap: ' + origin + '/sitemap.xml\n');
console.log('HTML público generado para ' + cases.length + ' fichas y la biblioteca.');
