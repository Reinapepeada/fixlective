import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as cases from '../services/failure-cases.service.js';
import * as deviceModels from '../services/device-models.service.js';

const evidenceFields = [
  ['diagnosis', 'Diagnóstico', 2000, 'Causa encontrada en este equipo.'],
  ['solution', 'Solución', 2000, 'Qué cambiaste o reparaste.'],
  ['verification', 'Comprobación final', 1000, 'Qué prueba confirmó que se solucionó.'],
];

export default function FailureCaseForm({ editing, initialModelId, onSaved, cancelTo, cancelState }) {
  const [models, setModels] = useState([]);
  const [modelsLoading, setModelsLoading] = useState(true);
  const [modelsError, setModelsError] = useState('');
  const [retry, setRetry] = useState(0);
  const [expanded, setExpanded] = useState(Boolean(editing));
  const [form, setForm] = useState(() => ({
    device_model_id: editing?.device_model_id ?? initialModelId ?? '',
    symptom: editing?.symptom ?? '',
    variant: editing?.variant ?? '',
    diagnosis: editing?.diagnosis ?? '',
    solution: editing?.solution ?? '',
    verification: editing?.verification ?? '',
    outcome: editing?.outcome ?? 'open',
    checks: (editing?.checks ?? []).map((check, key) => ({ ...check, key })),
  }));
  const nextCheckKey = useRef(form.checks.length);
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
    const check = { key: nextCheckKey.current++, procedure: '', result: '' };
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

  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      const checks = form.checks.filter(({ procedure, result }) => procedure.trim() || result.trim())
        .map(({ procedure, result }) => ({ procedure, result }));
      const payload = { ...form, checks };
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
        {error && <p className="form-error" role="alert">{error}</p>}
        <button type="submit" className="button-primary w-full">{busy ? 'Guardando…' : 'Guardar caso'}</button>
      </fieldset>
      <Link className="button-quiet mt-3" to={cancelTo} state={cancelState}>Cancelar</Link>
    </form>
  );
}
