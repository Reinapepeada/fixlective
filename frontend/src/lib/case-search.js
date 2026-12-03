const filler = new Set(['al', 'con', 'de', 'del', 'el', 'en', 'la', 'las', 'los', 'mi', 'se', 'un', 'una', 'y']);
const synonyms = new Map([
  ['carga', 'carga'], ['cargar', 'carga'], ['cargador', 'carga'], ['cargando', 'carga'],
  ['cargue', 'carga'], ['recarga', 'carga'],
  ['arranca', 'enciende'], ['arranque', 'enciende'], ['encender', 'enciende'],
  ['encendido', 'enciende'], ['prende', 'enciende'],
  ['display', 'pantalla'], ['imagen', 'pantalla'],
  ['reinicia', 'reinicio'], ['reiniciar', 'reinicio'], ['reinicios', 'reinicio'],
  ['sin', 'no'],
]);

function words(value) {
  return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').match(/[a-z0-9]+/g) ?? [];
}

function modelWords(value) {
  const tokens = words(value);
  const joined = tokens.flatMap((word, index) => {
    const next = tokens[index + 1];
    return next && /\d/.test(next) ? [word + next] : [];
  });
  return [...tokens, ...joined];
}

function canonical(word) {
  return synonyms.get(word) ?? word;
}

export function searchCases(items, query) {
  const terms = [...new Set(words(query).filter((term) => !filler.has(term)))];
  return items.flatMap((item) => {
    const model = item.deviceModel;
    const modelTokens = new Set([
      ...modelWords(model?.name ?? ''),
      ...modelWords(model?.brand ?? ''),
      ...modelWords(item.variant ?? ''),
    ]);
    const evidence = (item.checks ?? []).flatMap((check) =>
      [check.procedure, check.result, check.expected, check.point, check.conditions, check.measurement?.unit]);
    const caseTokens = new Set(words([
      item.title, item.summary, item.category, item.symptom, item.diagnosis, item.solution, item.verification,
      item.details?.applicability, ...(item.details?.tags ?? []), ...evidence,
    ].join(' ')));
    const concepts = new Set([...caseTokens].map(canonical));
    let score = 0;
    for (const term of terms) {
      if (modelTokens.has(term)) score += 8;
      else if (caseTokens.has(term)) score += 3;
      else if (concepts.has(canonical(term))) score += 1;
      else return [];
    }
    if (item.reviewed_at) score += 3;
    if (item.checks?.length) score += 1;
    return [{ item, score }];
  }).sort((a, b) => b.score - a.score).map(({ item }) => item);
}
