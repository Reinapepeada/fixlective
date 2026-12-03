import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { exportJWK, generateKeyPair, SignJWT } from 'jose';
import app from '../src/app.js';
import { getPrisma } from '../src/lib/prisma.js';
import { publishGuides } from '../src/lib/editorial-catalog.js';

const testDatabaseUrl = process.env.TEST_DATABASE_URL;
process.env.DATABASE_URL = testDatabaseUrl ?? '';

const ownerId = randomUUID();
const otherUserId = randomUUID();
const reviewerId = randomUUID();
process.env.FIXLECTIVE_REVIEWER_IDS = reviewerId;
let issuer;
let privateKey;
let untrustedKey;
let jwksServer;

before(async () => {
  const keyPair = await generateKeyPair('ES256');
  privateKey = keyPair.privateKey;
  untrustedKey = (await generateKeyPair('ES256')).privateKey;
  const key = { ...await exportJWK(keyPair.publicKey), alg: 'ES256', kid: 'fixlective-test' };
  jwksServer = createServer((req, res) => {
    if (req.url !== '/auth/v1/.well-known/jwks.json') {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ keys: [key] }));
  });
  jwksServer.listen(0, '127.0.0.1');
  await once(jwksServer, 'listening');
  process.env.SUPABASE_URL = `http://127.0.0.1:${jwksServer.address().port}`;
  issuer = `${process.env.SUPABASE_URL}/auth/v1`;
});

after(() => new Promise((resolve) => jwksServer.close(resolve)));

function signToken(claims = {}, key = privateKey) {
  return new SignJWT({
    iss: issuer,
    aud: 'authenticated',
    role: 'authenticated',
    sub: ownerId,
    exp: Math.floor(Date.now() / 1000) + 120,
    ...claims,
  }).setProtectedHeader({ alg: 'ES256', kid: 'fixlective-test' }).sign(key);
}

async function startApi(t) {
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise((resolve) => server.close(resolve)));
  const base = `http://127.0.0.1:${server.address().port}/api`;

  async function request(path, method = 'GET', body, token) {
    const headers = {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (token) headers.Authorization = `Bearer ${token}`;
    const response = await fetch(base + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { code: response.status, ...await response.json() };
  }
  return { base, request };
}

test('las rutas CRUD exigen una sesión válida del proyecto de Supabase', async (t) => {
  const { base, request } = await startApi(t);
  assert.equal((await request('/device-models')).code, 401);
  assert.equal((await request('/device-models', 'POST', {})).code, 401);
  assert.equal((await request('/failure-cases/example-charge')).code, 401);
  assert.equal((await request('/failure-cases/example-charge', 'PATCH', {})).code, 401);
  assert.equal((await request('/failure-cases/example-charge', 'DELETE')).code, 401);
  const malformedAnonymousRequest = await fetch(base + '/device-models', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{',
  });
  assert.equal(malformedAnonymousRequest.status, 401);

  const tokens = [
    'token-invalido',
    await signToken({}, untrustedKey),
    await signToken({ exp: 1 }),
    await signToken({ exp: undefined }),
    await signToken({ iss: 'https://otro.supabase.co/auth/v1' }),
    await signToken({ aud: 'anon' }),
    await signToken({ role: 'service_role' }),
    await signToken({ sub: 'invalid-user' }),
    await signToken({ sub: undefined }),
    await signToken({ is_anonymous: true }),
  ];
  for (const token of tokens) {
    assert.equal((await request('/device-models', 'POST', {}, token)).code, 401);
  }

  // La sesión válida llega a la validación de entrada sin consultar PostgreSQL.
  assert.equal((await request('/device-models', 'POST', {}, await signToken())).code, 400);
});

test('health informa que la base de datos no está disponible', {
  skip: Boolean(testDatabaseUrl),
}, async (t) => {
  const { request } = await startApi(t);
  assert.deepEqual(await request('/health'), { code: 503, status: 'error', db: 'unreachable' });
});

test('CRUD relacionado, edición parcial, archivado y validaciones por HTTP', {
  skip: !testDatabaseUrl && 'Configurá TEST_DATABASE_URL con una base de prueba migrada.',
}, async (t) => {
  const { base, request: api } = await startApi(t);
  const ownerToken = await signToken();
  const otherToken = await signToken({ sub: otherUserId });
  const request = (path, method, body) => api(path, method, body, ownerToken);
  const requestAsOther = (path, method, body) => api(path, method, body, otherToken);
  const prisma = getPrisma();
  const modelIds = [];
  const itemIds = [];
  t.after(async () => {
    try {
      if (itemIds.length) await prisma.failureCase.deleteMany({ where: { id: { in: itemIds } } });
      if (modelIds.length) await prisma.deviceModel.deleteMany({ where: { id: { in: modelIds } } });
    } finally {
      await prisma.$disconnect();
    }
  });

  const modelName = `Modelo ${randomUUID()}`;
  const missingId = `missing-${randomUUID()}`;

  assert.deepEqual(await api('/health'), { code: 200, status: 'ok', db: 'ok' });
  assert.ok(Array.isArray((await request('/device-models')).data));
  assert.equal((await request('/device-models', 'POST', { brand: ' ', name: 'X' })).code, 400);

  const model = await request('/device-models', 'POST', { brand: ' Prueba ', name: modelName });
  assert.equal(model.code, 201);
  const modelId = model.data.id;
  modelIds.push(modelId);
  const modelPath = `/device-models/${modelId}`;
  assert.deepEqual(model.data, { id: modelId, brand: 'Prueba', name: modelName, can_edit: true });
  assert.deepEqual((await request(modelPath)).data, model.data);
  assert.deepEqual((await requestAsOther(modelPath)).data, { ...model.data, can_edit: false });
  assert.equal((await requestAsOther(modelPath, 'PATCH', { name: 'Cambio ajeno' })).code, 404);
  assert.equal((await requestAsOther(modelPath, 'DELETE')).code, 404);
  assert.equal((await request(modelPath, 'PATCH', { owner_id: otherUserId })).code, 400);
  const duplicate = await request('/device-models', 'POST', { brand: 'prueba', name: modelName.toLowerCase() });
  assert.deepEqual(duplicate, {
    code: 409,
    status: 'error',
    data: { message: 'Ya existe un modelo con esa marca y nombre.' },
  });

  assert.equal((await request('/failure-cases', 'POST', { device_model_id: missingId, symptom: 'Prueba' })).code, 400);
  assert.equal((await request('/failure-cases', 'POST', { device_model_id: modelId, symptom: '' })).code, 400);
  const item = await request('/failure-cases', 'POST', { device_model_id: modelId, symptom: 'No carga' });
  assert.equal(item.code, 201);
  const itemId = item.data.id;
  itemIds.push(itemId);
  assert.deepEqual(item.data, {
    id: itemId,
    slug: 'no-carga-' + itemId.replace(/-/g, ''),
    title: '',
    summary: '',
    kind: 'repair',
    category: '',
    details: {},
    device_model_id: modelId,
    symptom: 'No carga',
    diagnosis: '',
    solution: '',
    variant: '',
    checks: [],
    verification: '',
    outcome: 'open',
    reviewed_at: null,
    revision: 1,
    status: 'active',
    deviceModel: { id: modelId, name: modelName, brand: 'Prueba' },
    can_edit: true,
    can_review: false,
  });
  const itemPath = `/failure-cases/${itemId}`;
  assert.deepEqual((await requestAsOther(itemPath)).data, { ...item.data, can_edit: false });
  assert.equal((await requestAsOther(itemPath, 'PATCH', { status: 'archived' })).code, 404);
  assert.equal((await requestAsOther(itemPath, 'DELETE')).code, 404);
  assert.equal((await request(itemPath, 'PATCH', { owner_id: otherUserId })).code, 400);

  const filtered = await request(`/failure-cases?deviceModelId=${modelId}`);
  assert.deepEqual(filtered.data, [item.data]);
  assert.deepEqual((await request(`/failure-cases?deviceModelId=${missingId}`)).data, []);
  assert.equal((await request('/failure-cases?deviceModelId=one&deviceModelId=two')).code, 400);

  const edited = await request(itemPath, 'PATCH', { diagnosis: 'Diagnóstico de prueba', solution: 'Solución de prueba' });
  assert.equal(edited.data.symptom, 'No carga');
  assert.equal(edited.data.solution, 'Solución de prueba');
  assert.equal((await request(itemPath, 'PATCH', { status: 'resolved' })).code, 400);
  assert.equal((await request(itemPath, 'PATCH', { symptom: ' ', diagnosis: 'No guardar' })).code, 400);
  assert.equal((await request(itemPath)).data.diagnosis, 'Diagnóstico de prueba');
  assert.equal((await request(itemPath, 'PATCH', { id: 'overwrite' })).code, 400);
  assert.equal((await request(itemPath, 'PATCH', {})).code, 400);

  assert.equal((await request(itemPath, 'PATCH', { status: 'archived' })).data.status, 'archived');
  assert.deepEqual(await request(modelPath, 'DELETE'), {
    code: 409,
    status: 'error',
    data: { message: 'Este modelo tiene casos asociados y no se puede eliminar.' },
  });
  assert.equal((await request(itemPath, 'PATCH', { status: 'active' })).data.status, 'active');
  assert.equal((await request(modelPath, 'PATCH', { name: 'Modelo corregido' })).data.brand, 'Prueba');
  assert.equal((await request(modelPath)).data.name, 'Modelo corregido');

  const publicPath = '/library/cases/' + itemId;
  const reviewerToken = await signToken({ sub: reviewerId });
  const review = (publish, revision) => api(itemPath + '/review', 'PUT', { publish, revision }, reviewerToken);
  const vote = (choice, revision) => requestAsOther(itemPath + '/feedback', 'PUT', { choice, revision });
  assert.equal((await api(publicPath)).code, 404);
  assert.deepEqual((await api('/library/cases?deviceModelId=' + modelId)).data, []);
  assert.equal((await request(itemPath + '/review', 'PUT', { publish: true, revision: 1 })).code, 403);
  const incompleteRevision = (await request(itemPath)).data.revision;
  assert.equal((await review(true, incompleteRevision)).code, 400);
  assert.equal((await vote('useful', 1)).code, 404);
  assert.equal((await request(itemPath, 'PATCH', { checks: [{ procedure: 'Medir' }] })).code, 400);

  const documented = await request(itemPath, 'PATCH', {
    variant: ' Variante de prueba ',
    checks: [{ procedure: 'Prueba reproducible', result: 'Resultado de prueba' }],
    outcome: 'resolved',
    diagnosis: 'Diagnóstico de prueba',
    solution: 'Solución de prueba',
    verification: 'Comprobación de prueba',
  });
  assert.equal(documented.code, 200);
  const revision = documented.data.revision;
  assert.equal((await review(true, incompleteRevision)).code, 409);
  assert.equal((await review(true, revision)).code, 200);
  const publicItem = await api(publicPath);
  assert.equal(publicItem.code, 200);
  assert.deepEqual(await api('/library/cases/' + item.data.slug), publicItem);
  assert.equal(publicItem.data.variant, 'Variante de prueba');
  assert.equal(publicItem.data.checks[0].result, 'Resultado de prueba');
  for (const forbidden of ['owner_id', 'can_edit', 'can_review', 'reviewed_model', 'revision', 'feedback_counts']) {
    assert.equal(forbidden in publicItem.data, false);
  }
  assert.deepEqual((await api('/library/cases?deviceModelId=' + modelId)).data, [publicItem.data]);
  assert.equal((await api(itemPath + '/feedback', 'PUT', { choice: 'useful', revision })).code, 401);
  assert.deepEqual((await vote('useful', revision)).data, { choice: 'useful' });
  assert.deepEqual((await vote('not_applicable', revision)).data, { choice: 'not_applicable' });
  const readerCopy = (await requestAsOther(itemPath)).data;
  assert.equal(readerCopy.my_feedback, 'not_applicable');
  assert.equal('feedback_counts' in readerCopy, false);
  assert.deepEqual((await api(itemPath, 'GET', undefined, reviewerToken)).data.feedback_counts,
    { useful: 0, not_applicable: 1 });

  assert.equal((await request(modelPath, 'PATCH', { name: 'Modelo sin revisión' })).code, 200);
  assert.equal((await api(publicPath)).data.deviceModel.name, publicItem.data.deviceModel.name);
  const changed = await request('/failure-cases/' + item.data.slug, 'PATCH', {
    title: 'Título actualizado', verification: 'Comprobación ampliada',
  });
  assert.equal(changed.data.slug, item.data.slug);
  assert.equal(changed.data.reviewed_at, null);
  assert.equal((await api(publicPath)).code, 404);
  assert.equal((await review(true, revision)).code, 409);
  assert.equal((await review(true, changed.data.revision)).code, 200);
  assert.equal((await vote('useful', revision)).code, 409);
  assert.equal((await requestAsOther(itemPath)).data.my_feedback, null);
  assert.equal((await review(false, changed.data.revision)).code, 200);
  assert.equal((await api(publicPath)).code, 404);

  const guideId = 'guia-documentada-' + randomUUID();
  const guide = {
    id: guideId,
    slug: guideId,
    kind: 'guide',
    outcome: 'open',
    title: 'Guía de prueba',
    summary: 'Alcance para la prueba de integración editorial.',
    category: 'carga',
    device_model_id: modelId,
    deviceModel: { id: modelId, brand: 'Prueba', name: 'Modelo sin revisión' },
    symptom: 'No carga',
    checks: [{
      procedure: 'Prueba reproducible',
      result: 'Resultado de ejemplo',
      expected: 'Comportamiento documentado',
      point: 'Conector',
      conditions: 'Equipo desconectado',
      measurement: { value: 2.5, unit: 'A' },
    }],
    details: {
      applicability: 'Modelo de prueba',
      evidence: 'manufacturer_guide',
      sources: [{ title: 'Fuente protegida', url: 'https://example.com/guide', publisher: 'Editorial' }],
    },
    reviewed_at: '2026-12-03T00:00:00.000Z',
  };
  itemIds.push(guideId);
  assert.equal((await request(itemPath, 'PATCH', { kind: 'guide' })).code, 400);
  assert.equal((await request(itemPath, 'PATCH', {
    details: { sources: [{ title: 'Enlace inválido', url: 'javascript:alert(1)' }] },
  })).code, 400);
  assert.deepEqual(await publishGuides(prisma, [guide]), { created: 1, updated: 0, unchanged: 0 });
  const guidePath = '/failure-cases/' + guideId;
  const guideRead = await api('/library/cases/' + guideId);
  assert.equal(guideRead.code, 200);
  assert.equal(guideRead.data.kind, 'guide');
  assert.equal(guideRead.data.outcome, 'open');
  assert.deepEqual(guideRead.data.details, guide.details);
  assert.deepEqual(guideRead.data.checks, guide.checks);
  const reviewedGuide = await api(guidePath, 'GET', undefined, reviewerToken);
  assert.equal(reviewedGuide.data.can_edit, false);
  assert.equal(reviewedGuide.data.can_review, false);
  assert.equal((await api(guidePath + '/review', 'PUT', { publish: false, revision: 1 }, reviewerToken)).code, 409);
  assert.equal((await request(guidePath, 'PATCH', { summary: 'Intento de edición' })).code, 404);
  assert.equal((await requestAsOther(guidePath + '/feedback', 'PUT', { choice: 'useful', revision: 1 })).code, 200);
  assert.deepEqual(await publishGuides(prisma, [guide]), { created: 0, updated: 0, unchanged: 1 });
  const stableGuide = await requestAsOther(guidePath);
  assert.equal(stableGuide.data.revision, 1);
  assert.equal(stableGuide.data.my_feedback, 'useful');
  assert.deepEqual(await publishGuides(prisma, [{ ...guide, summary: 'Nueva descripción editorial.' }]),
    { created: 0, updated: 1, unchanged: 0 });
  assert.equal((await requestAsOther(guidePath)).data.revision, 2);
  assert.equal((await requestAsOther(guidePath)).data.my_feedback, null);
  await assert.rejects(() => publishGuides(prisma, [{ ...guide, slug: item.data.slug, id: item.data.slug }]),
    /ya pertenece a otra ficha/);
  assert.equal((await request(itemPath)).data.title, 'Título actualizado');
  await prisma.failureCase.delete({ where: { id: guideId } });

  assert.equal((await request(itemPath, 'DELETE')).code, 200);
  assert.equal((await request(itemPath)).code, 404);
  assert.equal((await request(modelPath, 'DELETE')).code, 200);
  assert.equal((await request(modelPath)).code, 404);
  assert.equal((await request('/unknown')).code, 404);

  const legacy = await prisma.deviceModel.create({
    data: { brand: 'Prueba heredada', name: modelName },
    select: { id: true },
  });
  modelIds.push(legacy.id);
  const legacyPath = `/device-models/${legacy.id}`;
  assert.equal((await request(legacyPath)).data.can_edit, false);
  assert.equal((await request(legacyPath, 'PATCH', { name: 'Cambio a legado' })).code, 404);
  assert.equal((await request(legacyPath, 'DELETE')).code, 404);

  const invalidJson = await fetch(base + '/device-models', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${ownerToken}` },
    body: '{',
  });
  assert.equal(invalidJson.status, 400);
  assert.match((await invalidJson.json()).data.message, /JSON/);
});
