import { renderToStaticMarkup } from 'react-dom/server';
import TechnicalCaseContent, { EvidenceLabel } from '../src/components/TechnicalCaseContent.jsx';
import { editorialPath, libraryPath } from '../src/lib/seo.js';

function Frame({ children }) {
  return (
    <main id="main-content" className="site-main">
      <div className="mx-auto max-w-3xl">
        {children}
      </div>
    </main>
  );
}

export function renderLibrary(cases) {
  return renderToStaticMarkup(
    <Frame>
      <h1 className="mb-3">Biblioteca de fallas de celulares</h1>
      <p className="mb-6">Consultá casos y guías con pruebas de diagnóstico, resultados y fuentes.</p>
      <ul className="space-y-4">
        {cases.map((item) => (
          <li className="case-card p-5" key={item.slug}>
            <h2 className="text-xl font-semibold">
              <a className="underline" href={editorialPath(item.slug)}>{item.title}</a>
            </h2>
            <p className="mt-2">{item.summary}</p>
          </li>
        ))}
      </ul>
    </Frame>,
  );
}

export function renderCase(item) {
  return renderToStaticMarkup(
    <Frame>
      <a className="button-quiet mb-4" href={libraryPath}>Ver todas las fallas</a>
      <article className="panel p-5 sm:p-8">
        <header className="mb-6">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <p className="label">{[item.deviceModel.brand, item.deviceModel.name, item.variant].filter(Boolean).join(' · ')}</p>
            <EvidenceLabel item={item} />
          </div>
          <h1 className="break-words">{item.title}</h1>
        </header>
        <TechnicalCaseContent item={item} />
      </article>
    </Frame>,
  );
}
