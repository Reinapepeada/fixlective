import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getEditorialCase } from '../lib/editorial-cases.js';
import { fallbackMeta, pageMeta, siteOrigin } from '../lib/seo.js';
import { getPublicById } from '../services/failure-cases.service.js';

const origin = siteOrigin(import.meta.env.VITE_SITE_URL);

function addTag(tag, attributes) {
  const node = document.createElement(tag);
  node.setAttribute('data-fixlective-seo', '');
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  document.head.append(node);
  return node;
}

function applyMeta(meta) {
  document.title = meta.title;
  for (const tag of document.head.querySelectorAll('[data-fixlective-seo]')) tag.remove();
  addTag('meta', { name: 'description', content: meta.description });
  if (meta.robots) addTag('meta', { name: 'robots', content: meta.robots });
  if (meta.canonical) {
    addTag('link', { rel: 'canonical', href: meta.canonical });
    for (const [key, value] of Object.entries({
      title: meta.title, description: meta.description, url: meta.canonical, type: meta.type,
    })) addTag('meta', { property: 'og:' + key, content: value });
  }
  if (meta.article) {
    const article = addTag('script', { type: 'application/ld+json' });
    article.textContent = JSON.stringify(meta.article);
  }
}

export default function SeoHead() {
  const { pathname } = useLocation();

  useEffect(() => {
    const slug = /^\/casos\/([a-z0-9-]+)\/?$/.exec(pathname)?.[1];
    const editorial = slug && getEditorialCase(slug);
    if (editorial || /^\/casos\/?$/.test(pathname)) {
      applyMeta(pageMeta(editorial, origin));
      return;
    }
    if (!slug || slug === 'nuevo') {
      applyMeta(fallbackMeta);
      return;
    }

    // La API pública decide qué fichas de taller se pueden indexar.
    const controller = new AbortController();
    applyMeta({ ...fallbackMeta, robots: undefined });
    getPublicById(slug, controller.signal).then((item) => {
      if (!controller.signal.aborted) applyMeta(pageMeta(item, origin));
    }).catch(() => {
      if (!controller.signal.aborted) applyMeta(fallbackMeta);
    });
    return () => controller.abort();
  }, [pathname]);

  return null;
}
