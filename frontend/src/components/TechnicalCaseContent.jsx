function Section({ title, value }) {
  if (!value || Array.isArray(value) && !value.length) return null;
  return (
    <section className="mt-6">
      <h2 className="mb-2 text-xl font-semibold">{title}</h2>
      {Array.isArray(value)
        ? <ul className="list-disc space-y-2 pl-5">{value.map((entry) => <li key={entry}>{entry}</li>)}</ul>
        : <p className="whitespace-pre-wrap break-words">{value}</p>}
    </section>
  );
}

const evidenceLabels = {
  manufacturer_guide: 'Guía de diagnóstico del fabricante',
  documented_repair: 'Reparación documentada por la fuente',
};

export function EvidenceLabel({ item }) {
  const label = evidenceLabels[item.details?.evidence] ?? 'Guía documentada';
  return <span className="status-chip status-active">{label}</span>;
}

export default function TechnicalCaseContent({ item }) {
  const details = item.details ?? {};
  return (
    <div>
      {item.summary && <p className="mb-5 text-lg whitespace-pre-wrap">{item.summary}</p>}
      <Section title="A qué equipos aplica" value={details.applicability} />
      <Section title="Síntoma" value={item.symptom !== item.summary && item.symptom} />
      <Section title="Qué necesitás" value={details.tools} />
      {item.checks?.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-3 text-xl font-semibold">Pruebas de diagnóstico</h2>
          <ol className="space-y-3">
            {item.checks.map(({ procedure, result, expected, point, conditions, measurement }, index) => (
              <li className="border border-outline-variant p-4 break-words" key={index}>
                <h3 className="font-semibold whitespace-pre-wrap">{procedure}</h3>
                {(point || conditions || expected || result || measurement) && (
                  <dl className="mt-2 space-y-2">
                    {point && <div><dt className="font-medium">Punto de comprobación</dt><dd>{point}</dd></div>}
                    {conditions && <div><dt className="font-medium">Condiciones</dt><dd>{conditions}</dd></div>}
                    {expected && <div><dt className="font-medium">Resultado esperado</dt><dd>{expected}</dd></div>}
                    {measurement && <div><dt className="font-medium">Medición registrada</dt><dd>{measurement.value} {measurement.unit}</dd></div>}
                    {result && (
                      <div>
                        <dt className="font-medium">
                          {details.evidence === 'documented_repair' ? 'Hallazgo documentado'
                            : item.kind === 'guide' ? 'Cómo interpretar el resultado' : 'Resultado observado'}
                        </dt>
                        <dd className="whitespace-pre-wrap">{result}</dd>
                      </div>
                    )}
                  </dl>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}
      <Section title="Diagnóstico" value={item.diagnosis} />
      <Section title={details.evidence === 'documented_repair' ? 'Reparación documentada' : 'Qué podés hacer'} value={item.solution} />
      <Section title="Comprobación final" value={item.verification} />
      <Section title="Límites de la guía" value={details.limitations} />
      <Section title="Cuándo escalar a servicio técnico" value={details.escalation} />
      {details.sources?.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-3 text-xl font-semibold">Fuentes</h2>
          <ul className="list-disc space-y-1 pl-5">
            {details.sources.map(({ title, url, publisher }) => (
              <li key={url} className="break-words">
                <a className="underline underline-offset-2" href={url}>{title}</a>
                {publisher && ' · ' + publisher}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
