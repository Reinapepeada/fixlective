import { fail, textField, validateBody } from '../middlewares/validation.js';

export const caseTextFields = [
  ['title', 'El título', 140],
  ['summary', 'El resumen', 320],
  ['category', 'La categoría', 80],
  ['diagnosis', 'El diagnóstico', 2000],
  ['solution', 'La solución', 2000],
  ['variant', 'La variante', 120],
  ['verification', 'La comprobación final', 1000],
];

const checkTextFields = [
  ['expected', 'El resultado esperado', 500],
  ['point', 'El punto de medición', 160],
  ['conditions', 'Las condiciones de la prueba', 500],
];

const detailTextFields = [
  ['applicability', 'El alcance', 1200],
  ['limitations', 'Los límites', 1200],
  ['escalation', 'La indicación para escalar', 1200],
];

function optionalTextFields(record, fields) {
  return Object.fromEntries(fields.filter(([key]) => key in record)
    .map(([key, label, max]) => [key, textField(record, key, label, max)]));
}

function validatedTextList(value, label, maxItems, maxLength) {
  if (!Array.isArray(value) || value.length > maxItems) {
    fail(400, label + ' admiten hasta ' + maxItems + ' elementos.');
  }
  return value.map((item) => textField({ item }, 'item', 'Cada elemento', maxLength, true));
}

function validatedMeasurement(measurement) {
  validateBody(measurement, ['value', 'unit']);
  const value = measurement.value;
  if (typeof value !== 'number' || !Number.isFinite(value)) fail(400, 'La medición debe tener un valor numérico.');
  return { value, unit: textField(measurement, 'unit', 'La unidad', 40, true) };
}

export function validatedChecks(checks) {
  if (!Array.isArray(checks) || checks.length > 8) fail(400, 'Podés registrar hasta 8 pruebas.');
  return checks.map((check) => {
    validateBody(check, ['procedure', 'result', 'measurement', ...checkTextFields.map(([key]) => key)]);
    return {
      procedure: textField(check, 'procedure', 'La prueba', 300, true),
      result: textField(check, 'result', 'El resultado', 500, true),
      ...optionalTextFields(check, checkTextFields),
      ...('measurement' in check && { measurement: validatedMeasurement(check.measurement) }),
    };
  });
}

function validatedSource(source) {
  validateBody(source, ['title', 'url', 'publisher']);
  const address = textField(source, 'url', 'El enlace de la fuente', 1000, true);
  let url;
  try {
    url = new URL(address);
  } catch {
    fail(400, 'Ingresá un enlace válido para la fuente.');
  }
  if (url.protocol !== 'https:' || url.username || url.password) {
    fail(400, 'El enlace de la fuente debe usar HTTPS.');
  }
  const title = textField(source, 'title', 'El nombre de la fuente', 200, true);
  const publisher = textField(source, 'publisher', 'La entidad que publica la fuente', 100);
  return { title, url: url.href, ...(publisher && { publisher }) };
}

export function validatedDetails(details) {
  if (!details || typeof details !== 'object' || Array.isArray(details)) {
    fail(400, 'Los detalles técnicos deben ser un objeto.');
  }
  if (Object.keys(details).length === 0) return {};
  validateBody(details, ['tools', 'sources', 'tags', 'evidence', ...detailTextFields.map(([key]) => key)]);
  const result = optionalTextFields(details, detailTextFields);
  if ('evidence' in details) {
    if (!['manufacturer_guide', 'documented_repair'].includes(details.evidence)) {
      fail(400, 'Indicá un tipo de evidencia válido.');
    }
    result.evidence = details.evidence;
  }
  if ('tools' in details) result.tools = validatedTextList(details.tools, 'Las herramientas', 15, 160);
  if ('tags' in details) result.tags = validatedTextList(details.tags, 'Las etiquetas', 12, 80);
  if ('sources' in details) {
    if (!Array.isArray(details.sources) || details.sources.length > 10) {
      fail(400, 'Podés incluir hasta 10 fuentes.');
    }
    result.sources = details.sources.map(validatedSource);
  }
  return result;
}

export function readCaseText(record) {
  return optionalTextFields(record, caseTextFields);
}

export const publicCaseSlug = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
