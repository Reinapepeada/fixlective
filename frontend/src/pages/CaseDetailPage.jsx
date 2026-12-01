import { useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import CaseStatus from '../components/CaseStatus.jsx';
import * as cases from '../services/failure-cases.service.js';

const feedbackOptions = [['useful', 'Me sirvió'], ['not_applicable', 'No aplicó']];

export default function CaseDetailPage() {
  const { id } = useParams();
  const { session, loading } = useAuth();
  const memberId = session?.user.id;
  if (loading) return <p className="list-state" role="status">Cargando ficha…</p>;
  return <CaseDetail key={JSON.stringify([id, memberId])} id={id} memberId={memberId} />;
}

function CaseDetail({ id, memberId }) {
  const location = useLocation();
  const [item, setItem] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [retry, setRetry] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const librarySearch = location.state?.librarySearch ?? '';
  const currentPath = { pathname: location.pathname, search: location.search };
  const library = '/casos' + (librarySearch ? '?' + librarySearch : '');

  useEffect(() => {
    const controller = new AbortController();
    const get = memberId ? cases.getById : cases.getPublicById;
    get(id, controller.signal).then((record) => {
      if (!controller.signal.aborted) setItem(record);
    }).catch((err) => {
      if (controller.signal.aborted) return;
      const missing = err.response?.status === 404;
      setLoadError({
        missing,
        message: missing ? 'Esta ficha no está disponible.' : 'No se pudo cargar la ficha.',
      });
    });
    return () => controller.abort();
  }, [id, memberId, retry]);

  async function run(action, success) {
    if (busy) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await action();
      setMessage(success);
      setRetry((value) => value + 1);
    } catch (err) {
      setError(err.response?.data?.data?.message ?? 'No se pudo guardar el cambio.');
    } finally {
      setBusy(false);
    }
  }

  function changeArchive() {
    const archiving = item.status !== 'archived';
    if (archiving && !window.confirm('¿Archivar esta ficha?')) return;
    void run(() => cases.update(id, { status: archiving ? 'archived' : 'active' }),
      archiving ? 'Ficha archivada.' : 'Ficha restaurada.');
  }

  function changePublication() {
    const publish = !item.reviewed_at;
    if (publish && !window.confirm('¿Publicar esta ficha para que pueda leerse sin iniciar sesión?')) return;
    void run(() => cases.review(id, publish, item.revision),
      publish ? 'Ficha publicada.' : 'Publicación retirada.');
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(new URL(location.pathname, window.location.origin).href);
      setError('');
      setMessage('Enlace copiado.');
    } catch {
      setError('No se pudo copiar. Podés copiar la dirección desde el navegador.');
    }
  }

  return (
    <section className="mx-auto max-w-3xl">
      <Link className="button-quiet mb-4" to={library}>Volver a la búsqueda</Link>
      {loadError ? (
        <div className="list-state">
          <h1>{loadError.message}</h1>
          {!loadError.missing && <button type="button" className="button-secondary mt-4"
            onClick={() => { setLoadError(null); setRetry((value) => value + 1); }}>Reintentar</button>}
          {loadError.missing && !memberId && (
            <Link className="button-secondary mt-4" to="/login" state={{ from: currentPath }}>Entrar para ver mis casos</Link>
          )}
        </div>
      ) : !item ? <p className="list-state" role="status">Cargando ficha…</p> : (
        <>
          <article className="panel p-5 sm:p-8">
            <header className="mb-6">
              <div className="mb-3 flex flex-wrap items-center gap-3">
                <p className="label break-words">
                  {[item.deviceModel?.brand, item.deviceModel?.name, item.variant].filter(Boolean).join(' · ')}
                </p>
                <CaseStatus item={item} />
              </div>
              <h1 className="break-words">{item.symptom}</h1>
            </header>
            {item.checks?.length > 0 && (
              <section aria-labelledby="tests-heading">
                <h2 id="tests-heading" className="mb-3 text-xl font-semibold">Pruebas y resultados</h2>
                <ol className="space-y-3">
                  {item.checks.map(({ procedure, result }, index) => (
                    <li key={index} className="border border-outline-variant p-4 break-words">
                      <p className="font-semibold whitespace-pre-wrap">{procedure}</p>
                      <p className="mt-2 whitespace-pre-wrap"><span className="font-medium">Resultado </span>{result}</p>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            <dl className="case-details">
              <div><dt>Diagnóstico</dt><dd>{item.diagnosis || 'Pendiente de diagnóstico.'}</dd></div>
              {item.solution && <div><dt>Solución</dt><dd>{item.solution}</dd></div>}
              {item.verification && <div><dt>Comprobación final</dt><dd>{item.verification}</dd></div>}
            </dl>
            {(item.can_edit || item.can_review || item.reviewed_at) && (
              <div className="mt-6 flex flex-wrap gap-2">
                {item.can_edit && <>
                  <Link className="button-secondary" to={currentPath.pathname + '/editar'}
                    state={{ librarySearch }}>Editar ficha</Link>
                  <button type="button" className="button-quiet" disabled={busy} onClick={changeArchive}>
                    {item.status === 'archived' ? 'Restaurar' : 'Archivar'}
                  </button>
                </>}
                {item.can_review && (item.reviewed_at || item.status === 'active') && (
                  <button type="button" className="button-secondary" disabled={busy} onClick={changePublication}>
                    {item.reviewed_at ? 'Retirar publicación' : 'Publicar ficha'}
                  </button>
                )}
                {item.reviewed_at && (
                  <button type="button" className="button-secondary" onClick={copyLink}>Copiar enlace</button>
                )}
              </div>
            )}
          </article>
          {item.reviewed_at && (
            <div className="panel mt-5 p-5">
              <h2 className="mb-3 text-lg font-semibold">¿Te sirvió esta ficha?</h2>
              {memberId ? (
                <div role="group" aria-label="Utilidad de la ficha" className="flex flex-wrap gap-2">
                  {feedbackOptions.map(([choice, label]) => (
                    <button type="button" key={choice} disabled={busy} aria-pressed={item.my_feedback === choice}
                      className={item.my_feedback === choice ? 'button-primary' : 'button-secondary'}
                      onClick={() => run(() => cases.feedback(id, choice, item.revision), 'Respuesta guardada.')}>{label}</button>
                  ))}
                </div>
              ) : <Link className="button-secondary" to="/login" state={{ from: currentPath }}>Entrar para responder</Link>}
              {item.feedback_counts && (
                <p className="mt-3 text-sm text-on-surface-variant">
                  Me sirvió ({item.feedback_counts.useful}) · No aplicó ({item.feedback_counts.not_applicable})
                </p>
              )}
            </div>
          )}
          {(message || location.state?.notice) && <p className="notice notice-success mt-4" role="status">
            {message || location.state.notice}
          </p>}
          {error && <p className="form-error mt-4" role="alert">{error}</p>}
        </>
      )}
    </section>
  );
}
