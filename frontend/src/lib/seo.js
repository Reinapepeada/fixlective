const defaultOrigin = 'https://fixlective-app-b5ht.onrender.com';

export function siteOrigin(configuredOrigin) {
  if (!configuredOrigin) return defaultOrigin;
  const url = new URL(configuredOrigin);
  if (url.protocol !== 'https:' || url.pathname !== '/' || url.search || url.hash || url.username || url.password) {
    throw new Error('VITE_SITE_URL debe ser un origen HTTPS, sin ruta ni credenciales.');
  }
  return url.origin;
}

export const libraryPath = '/casos/';

export function editorialPath(slug) {
  return libraryPath + encodeURIComponent(slug) + '/';
}

export function pageMeta(item, origin) {
  if (!item) {
    return {
      title: 'Fallas de celulares y diagnóstico | Fixlective',
      description: 'Buscá fallas conocidas de celulares por modelo, síntoma o medición. Consultá pruebas, límites de diagnóstico y fuentes de cada ficha.',
      canonical: origin + libraryPath,
      type: 'website',
    };
  }

  const path = item.kind === 'guide' ? editorialPath(item.slug) : libraryPath + encodeURIComponent(item.slug ?? item.id);
  const canonical = origin + path;
  const heading = item.title || item.symptom;
  const description = item.summary || item.symptom.slice(0, 320);
  return {
    title: heading + ' | Fixlective',
    description,
    canonical,
    type: 'article',
    ...(item.kind === 'guide' && { article: {
      '@context': 'https://schema.org',
      '@type': 'Article',
      headline: heading,
      description,
      inLanguage: 'es',
      author: { '@type': 'Organization', name: 'Fixlective', url: origin + libraryPath },
      mainEntityOfPage: { '@type': 'WebPage', '@id': canonical },
      ...(item.details?.sources?.length && { citation: item.details.sources.map(({ url }) => url) }),
    } }),
  };
}

export const fallbackMeta = {
  title: 'Fixlective | Biblioteca de fallas de celulares',
  description: 'Biblioteca técnica de diagnóstico de celulares.',
  robots: 'noindex, follow',
};
