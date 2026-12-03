import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as cases from '../services/failure-cases.service.js';
import * as deviceModels from '../services/device-models.service.js';

const evidenceFields = [
  ['diagnosis', 'Diagnóstico', 2000, 'Causa encontrada en este equipo.'],
  ['solution', 'Solución', 2000, 'Qué cambiaste o reparaste.'],
  ['verification', 'Comprobación final', 1000, 'Qué prueba confirmó que se solucionó.'],
];

const checkFields = [
  ['point', 'Punto de comprobación', 160],
  ['conditions', 'Condiciones de la prueba', 500],
  ['expected', 'Resultado esperado', 500],
];
const detailFields = [
  ['applicability', 'A qué equipos aplica'],
  ['limitations', 'Límites de esta ficha'],
  ['escalation', 'Cuándo escalar a servicio técnico'],
];
const sourceFields = [
  ['title', 'Título de la fuente', 140],
  ['url', 'Enlace HTTPS', 500],
  ['publisher', 'Autor u organización', 100],
];
const splitTerms = (text) => [...new Set(text.split(',').map((term) => term.trim()).filter(Boolean))];
const blankCheck = {
  procedure: '', result: '', point: '', conditions: '', expected: '', measurementValue: '', measurementUnit: '',
};

export default function FailureCaseForm({ editing, initialModelId, onSaved, cancelTo, cancelState }) {
  const [models, setModels] = useState([]);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [modelsError, setModelsError] = useState('');
  const [retry, setRetry] = useState(0);
  const [expanded, setExpanded] = useState(Boolean(editing));
  const [form, setForm] = useState(() => ({
    device_model_id: editing?.device_model_id ?? initialModelId ?? '',
    symptom: editing?.symptom ?? '',
    title: editing?.title ?? '',
    summary: editing?.summary ?? '',
    category: editing?.category ?? '',
    variant: editing?.variant ?? '',
    diagnosis: editing?.diagnosis ?? '',
    solution: editing?.solution ?? '',
    verification: editing?.verification ?? '',
    outcome: editing?.outcome ?? 'open',
    checks: (editing?.checks ?? []).map(({ measurement, ...check }, key) => ({
      ...blankCheck, ...check, key,
      measurementValue: measurement?.value == null ? '' : String(measurement.value),
      measurementUnit: measurement?.unit ?? '',
    })),
    applicability: editing?.details?.applicability ?? '',
    limitations: editing?.details?.limitations ?? '',
    escalation: editing?.details?.escalation ?? '',
    tools: (editing?.details?.tools ?? []).join(', '),
    tags: (editing?.details?.tags ?? []).join(', '),
    sources: (editing?.details?.sources ?? []).map((source, key) => ({ ...source, key })),
  }));
  const nextCheckKey = useRef(form.checks.length);
  const nextSourceKey = useRef(form.sources.length);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    setModelsLoading(true);
    setModelsError('');
    deviceModels.getAll(signal).then((data) => {
      if (!signal.aborted) setModels(data);
    }).catch((err) => {
      if (!signal.aborted) setModelsError(err.response?.data?.data?.message ?? 'No se pudieron cargar los modelos.');
    }).finally(() => {
      if (!signal.aborted) setModelsLoading(false);
    });
    return () => controller.abort();
  }, [retry]);

  function change(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  function addCheck() {
    const check = { key: nextCheckKey.current++, ...blankCheck };
    setForm((current) => ({ ...current, checks: [...current.checks, check] }));
  }

  function changeCheck(key, field, value) {
    setForm((current) => ({
      ...current, checks: current.checks.map((check) => check.key === key ? { ...check, [field]: value } : check),
    }));
  }

  function removeCheck(key) {
    setForm((current) => ({ ...current, checks: current.checks.filter((check) => check.key !== key) }));
  }

  function addSource() {
    const source = { key: nextSourceKey.current++, title: '', url: '', publisher: '' };
    setForm((current) => ({ ...current, sources: [...current.sources, source] }));
  }

  function changeSource(key, field, value) {
    setForm((current) => ({
      ...current, sources: current.sources.map((source) => source.key === key ? { ...source, [field]: value } : source),
    }));
  }

  function removeSource(key) {
    setForm((current) => ({ ...current, sources: current.sources.filter((source) => source.key !== key) }));
  }

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const { checks: checkRows, sources, tools, tags, applicability, limitations, escalation, ...fields } = form;
      const checks = checkRows.map(({ key, measurementValue, measurementUnit, ...check }) => ({
        ...check,
        ...(measurementValue || measurementUnit.trim() ? {
          measurement: { value: measurementValue === '' ? undefined : Number(measurementValue), unit: measurementUnit },
        } : {}),
      })).filter((check) => Object.values(check).some((value) => typeof value === 'string' ? value.trim() : value));
      const payload = {
        ...fields,
        checks,
        details: {
          applicability, limitations, escalation,
          tools: splitTerms(tools),
          tags: splitTerms(tags),
          sources: sources.map(({ key, ...source }) => source)
            .filter((source) => Object.values(source).some((value) => value.trim())),
        },
      };
      const item = editing ? await cases.update(editing.id, payload) : await cases.create(payload);
      onSaved(item);
    } catch (err) {
      setError(err.response?.data?.data?.message ?? 'No se pudo guardar el caso. Intentá de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  const selectedModel = models.some((model) => model.id === form.device_model_id) ? form.device_model_id : '';
  return (
    <form className="panel p-5 sm:p-7" onSubmit={submit}>
      {modelsLoading && <p className="mb-4 text-sm" role="status">Cargando modelos…</p>}
      {modelsError && <div className="form-error mb-4" role="alert">
        <p>{modelsError}</p>
        <button type="button" className="button-secondary mt-3" onClick={() => setRetry((value) => value + 1)}>Reintentar</button>
      </div>}
      {!modelsLoading && !modelsError && !models.length && (
        <p className="mb-4"><Link className="underline" to="/modelos">Agregá un modelo de celular</Link> para registrar la falla.</p>
      )}
      <fieldset disabled={busy || modelsLoading || Boolean(modelsError) || !models.length} className="space-y-5">
        <div>
          <label htmlFor="device_model_id">Modelo de celular</label>
          <select id="device_model_id" name="device_model_id" value={selectedModel} onChange={change} required>
            <option value="">Seleccionar modelo</option>
            {models.map((model) => <option key={model.id} value={model.id}>{model.brand} {model.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="symptom">Síntoma observado</label>
          <textarea id="symptom" name="symptom" value={form.symptom} onChange={change}
            required maxLength={500} rows={3} placeholder="Ej.: no reconoce el cargador" />
        </div>
        <details open={expanded} onToggle={(event) => setExpanded(event.currentTarget.open)}>
          <summary className="cursor-pointer font-medium">Pruebas y resultado</summary>
          <div className="mt-4 space-y-4">
            <p className="text-sm text-on-surface-variant">Usá solo datos técnicos. Las fichas revisadas se pueden publicar.</p>
            <div>
              <label htmlFor="variant">Variante o código de modelo</label>
              <input id="variant" name="variant" value={form.variant} onChange={change} maxLength={120} />
            </div>
            {form.checks.map((check, index) => (
              <fieldset key={check.key} className="space-y-3 border border-outline-variant p-4">
                <legend className="px-2 font-medium">Prueba {index + 1}</legend>
                <div>
                  <label htmlFor={'procedure-' + check.key}>Qué revisaste o mediste</label>
                  <textarea id={'procedure-' + check.key} rows={2} value={check.procedure} maxLength={300}
                    onChange={(event) => changeCheck(check.key, 'procedure', event.target.value)} />
                </div>
                <div>
                  <label htmlFor={'result-' + check.key}>Resultado de la prueba</label>
                  <textarea id={'result-' + check.key} rows={2} value={check.result} maxLength={500}
                    onChange={(event) => changeCheck(check.key, 'result', event.target.value)} />
                </div>
                <details>
                  <summary className="cursor-pointer font-medium">Condiciones y medición</summary>
                  <div className="mt-3 space-y-3">
                    {checkFields.map(([field, label, limit]) => (
                      <div key={field}>
                        <label htmlFor={field + '-' + check.key}>{label}</label>
                        <input id={field + '-' + check.key} value={check[field]} maxLength={limit}
                          onChange={(event) => changeCheck(check.key, field, event.target.value)} />
                      </div>
                    ))}
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label htmlFor={'measurement-value-' + check.key}>Valor medido</label>
                        <input id={'measurement-value-' + check.key} type="number" step="any" inputMode="decimal"
                          value={check.measurementValue}
                          onChange={(event) => changeCheck(check.key, 'measurementValue', event.target.value)} />
                      </div>
                      <div>
                        <label htmlFor={'measurement-unit-' + check.key}>Unidad</label>
                        <input id={'measurement-unit-' + check.key} value={check.measurementUnit} maxLength={40}
                          onChange={(event) => changeCheck(check.key, 'measurementUnit', event.target.value)} />
                      </div>
                    </div>
                  </div>
                </details>
                <button type="button" className="button-quiet" onClick={() => removeCheck(check.key)}>Quitar prueba</button>
              </fieldset>
            ))}
            {form.checks.length < 8 && (
              <button type="button" className="button-secondary" onClick={addCheck}>Agregar prueba</button>
            )}
            {evidenceFields.map(([field, label, maxLength, placeholder]) => (
              <div key={field}>
                <label htmlFor={field}>{label}</label>
                <textarea id={field} name={field} value={form[field]} onChange={change}
                  rows={2} maxLength={maxLength} placeholder={placeholder} />
              </div>
            ))}
            <div>
              <label htmlFor="outcome">Resultado del caso</label>
              <select id="outcome" name="outcome" value={form.outcome} onChange={change}>
                <option value="open">En diagnóstico</option>
                <option value="resolved">Resuelto</option>
                <option value="unresolved">Sin resolver</option>
              </select>
            </div>
          </div>
        </details>
        <details>
          <summary className="cursor-pointer font-medium">Título, alcance y fuentes</summary>
          <div className="mt-4 space-y-4">
            <div>
              <label htmlFor="title">Título de la ficha</label>
              <input id="title" name="title" value={form.title} onChange={change} maxLength={140}
                placeholder="Ej.: Samsung Galaxy A52 no reconoce el cargador" />
            </div>
            <div>
              <label htmlFor="summary">Resumen para la búsqueda</label>
              <textarea id="summary" name="summary" value={form.summary} onChange={change} maxLength={320} rows={2}
                placeholder="En una o dos frases, qué falla ayuda a comprobar." />
            </div>
            <div>
              <label htmlFor="category">Categoría</label>
              <input id="category" name="category" value={form.category} onChange={change} maxLength={60}
                placeholder="Ej.: carga o conectividad" />
            </div>
            {detailFields.map(([field, label]) => (
              <div key={field}>
                <label htmlFor={field}>{label}</label>
                <textarea id={field} name={field} value={form[field]} onChange={change} maxLength={1000} rows={2} />
              </div>
            ))}
            <div>
              <label htmlFor="tools">Herramientas (separadas por coma)</label>
              <input id="tools" name="tools" value={form.tools} onChange={change} maxLength={500} />
            </div>
            <div>
              <label htmlFor="tags">Otros términos de búsqueda (separados por coma)</label>
              <input id="tags" name="tags" value={form.tags} onChange={change} maxLength={480} />
            </div>
            {form.sources.map((source, index) => (
              <fieldset key={source.key} className="space-y-3 border border-outline-variant p-4">
                <legend className="px-2 font-medium">Fuente {index + 1}</legend>
                {sourceFields.map(([field, label, limit]) => (
                  <div key={field}>
                    <label htmlFor={'source-' + field + '-' + source.key}>{label}</label>
                    <input id={'source-' + field + '-' + source.key} type={field === 'url' ? 'url' : 'text'}
                      value={source[field]} maxLength={limit}
                      onChange={(event) => changeSource(source.key, field, event.target.value)} />
                  </div>
                ))}
                <button type="button" className="button-quiet" onClick={() => removeSource(source.key)}>Quitar fuente</button>
              </fieldset>
            ))}
            {form.sources.length < 6 && (
              <button type="button" className="button-secondary" onClick={addSource}>Agregar fuente</button>
            )}
          </div>
        </details>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="button-primary w-full">{busy ? 'Guardando…' : 'Guardar caso'}</button>
      </fieldset>
      <Link className="button-quiet mt-3" to={cancelTo} state={cancelState}>Cancelar</Link>
    </form>
  );
}
