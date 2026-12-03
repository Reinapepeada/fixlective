import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import * as cases from '../services/failure-cases.service.js';
import * as deviceModels from '../services/device-models.service.js';
import { searchCases } from '../lib/case-search.js';
import CaseStatus from './CaseStatus.jsx';
import ListState from './ListState.jsx';
import editorialCases from '../../content/public-cases.json';

const statusTabs = [['active', 'Activos'], ['archived', 'Archivados'], ['all', 'Todos']];

function publicModels(records) {
  return [...new Map(records.filter((item) => item.deviceModel)
    .map((item) => [item.device_model_id, item.deviceModel])).values()];
}

export default function FailureCaseList({ isMember }) {
  const [params, setParams] = useSearchParams();
  const [items, setItems] = useState(isMember ? [] : editorialCases);
  const [models, setModels] = useState(() => isMember ? [] : publicModels(editorialCases));
  const [loading, setLoading] = useState(isMember);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const modelId = params.get('modelo') ?? '';
  const query = params.get('q') ?? '';
  const tab = params.get('estado') === 'archived' ? 'archived' : params.get('estado') === 'all' ? 'all' : 'active';
  const librarySearch = params.toString();

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    if (isMember) setLoading(true);
    setError('');

    async function load() {
      try {
        if (isMember) {
          const [records, catalogue] = await Promise.all([cases.getAll(null, signal), deviceModels.getAll(signal)]);
          if (signal.aborted) return;
          setItems(records);
          setModels(catalogue);
        } else {
          const records = await cases.getPublic(null, signal);
          if (signal.aborted) return;
          const combined = [...new Map([...editorialCases, ...records]
            .map((item) => [item.id, item])).values()];
          setItems(combined);
          setModels(publicModels(combined));
        }
      } catch (err) {
        if (!signal.aborted && isMember) setError(err.response?.data?.data?.message ?? 'Intentá de nuevo.');
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }

    void load();
    return () => controller.abort();
  }, [isMember, retry]);

  function changeFilter(name, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    setParams(next, { replace: name === 'q' });
  }

  function clearFilters() {
    setParams({});
  }

  const filtered = items.filter((item) => (!modelId || modelId === item.device_model_id)
    && (!isMember || tab === 'all' || item.status === tab));
  const visible = searchCases(filtered, query);
  const anyFilters = Boolean(modelId || query || (isMember && tab !== 'active'));
  const emptyCatalogue = !isMember && items.length === 0;

  return (
    <>
      <div className="filter-panel">
        <div>
          <label htmlFor="case-search">Buscar por modelo, síntoma o medición</label>
          <input id="case-search" type="search" maxLength={140} value={query}
            onChange={(event) => changeFilter('q', event.target.value)}
            placeholder="Ej.: A52 no carga" />
        </div>
        {models.length > 0 && (
          <div>
            <label htmlFor="model-filter">Modelo</label>
            <select id="model-filter" value={modelId} onChange={(event) => changeFilter('modelo', event.target.value)}>
              <option value="">Todos los modelos</option>
              {modelId && !models.some((model) => model.id === modelId) && (
                <option value={modelId}>Modelo no disponible</option>
              )}
              {models.map((model) => <option key={model.id} value={model.id}>{model.brand} {model.name}</option>)}
            </select>
          </div>
        )}
      </div>
      {isMember && (
        <div className="status-tabs" role="group" aria-label="Filtrar casos por estado">
          {statusTabs.map(([value, label]) => (
            <button type="button" key={value} aria-pressed={tab === value}
              className={tab === value ? 'selected' : ''}
              onClick={() => changeFilter('estado', value === 'active' ? '' : value)}>{label}</button>
          ))}
        </div>
      )}
      {!loading && !error && !visible.length ? (
        <div className="list-state">
          <h2>{emptyCatalogue ? 'Todavía no hay fichas revisadas' : 'No encontramos casos'}</h2>
          {!emptyCatalogue && anyFilters && <button type="button" className="button-secondary mt-4" onClick={clearFilters}>Limpiar filtros</button>}
        </div>
      ) : (
        <ListState loading={loading} error={error} empty={false}
          onRetry={() => setRetry((value) => value + 1)} noun="casos de falla">
          <p className="mb-3 text-sm text-on-surface-variant" aria-live="polite">
            {visible.length === 1 ? '1 caso' : visible.length + ' casos'}
          </p>
          <div className="space-y-4">
            {visible.map((item) => (
              <article key={item.id} className="case-card">
                <header className="card-topline">
                  <span className="label">
                    {[item.deviceModel?.brand, item.deviceModel?.name, item.variant].filter(Boolean).join(' · ')}
                  </span>
                  <CaseStatus item={item} />
                </header>
                <div className="p-5">
                  <h2 className="text-xl leading-snug font-medium break-words">
                    <Link className="hover:underline"
                      to={'/casos/' + encodeURIComponent(item.slug ?? item.id) + (item.kind === 'guide' ? '/' : '')}
                      state={{ librarySearch }}>{item.title || item.symptom}</Link>
                  </h2>
                  {item.summary && <p className="mt-2 text-on-surface-variant">{item.summary}</p>}
                  {item.checks?.[0] && (
                    <p className="mt-3 break-words">
                      <strong className="font-semibold">Primera prueba</strong>
                      <span className="mt-1 block">{item.checks[0].procedure}</span>
                    </p>
                  )}
                </div>
              </article>
            ))}
          </div>
        </ListState>
      )}
    </>
  );
}
