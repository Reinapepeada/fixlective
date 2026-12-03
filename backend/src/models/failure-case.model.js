import { randomUUID } from 'node:crypto';
import { Prisma } from '../generated/prisma/client.ts';
import { getPrisma } from '../lib/prisma.js';
import { ownerScope, withEditPermission } from '../lib/ownership.js';
import { isReviewer } from '../lib/reviewers.js';
import { fail } from '../middlewares/validation.js';

const technicalFields = {
  id: true,
  slug: true,
  title: true,
  summary: true,
  kind: true,
  category: true,
  details: true,
  device_model_id: true,
  symptom: true,
  diagnosis: true,
  solution: true,
  variant: true,
  checks: true,
  verification: true,
  outcome: true,
  reviewed_at: true,
  reviewed_model: true,
};

const select = {
  ...technicalFields,
  status: true,
  revision: true,
  owner_id: true,
  deviceModel: { select: { id: true, brand: true, name: true } },
};

const published = {
  status: 'active',
  reviewed_at: { not: null },
  OR: [{ kind: 'guide' }, { kind: 'repair', outcome: 'resolved' }],
};
const clearReview = { reviewed_at: null, reviewed_model: Prisma.DbNull };

function privateCase(record, userId) {
  if (!record) return record;
  const { reviewed_model, ...data } = record;
  const repair = record.kind === 'repair';
  return {
    ...withEditPermission(data, repair ? userId : null),
    deviceModel: reviewed_model ?? data.deviceModel,
    can_review: repair && isReviewer(userId),
  };
}

function publicCase({ reviewed_model, ...data }) {
  return { ...data, deviceModel: reviewed_model };
}

function caseReference(reference) {
  return { OR: [{ id: reference }, { slug: reference }] };
}

function caseSlug(title, id) {
  const prefix = title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 63).replace(/-+$/g, '');
  return (prefix || 'caso') + '-' + id.replace(/-/g, '');
}

export async function findAll(deviceModelId, userId) {
  const records = await getPrisma().failureCase.findMany({
    where: deviceModelId ? { device_model_id: deviceModelId } : {},
    select,
    orderBy: { created_order: 'desc' },
  });
  return records.map((record) => privateCase(record, userId));
}

export async function findPublished(deviceModelId) {
  const records = await getPrisma().failureCase.findMany({
    where: { ...published, device_model_id: deviceModelId },
    select: technicalFields,
    orderBy: [{ reviewed_at: 'desc' }, { created_order: 'desc' }],
  });
  return records.map(publicCase);
}

export async function findPublishedById(reference) {
  const record = await getPrisma().failureCase.findFirst({
    where: { AND: [published, caseReference(reference)] },
    select: technicalFields,
  });
  return record && publicCase(record);
}

export async function findById(reference, userId) {
  const record = await getPrisma().failureCase.findFirst({ where: caseReference(reference), select });
  return privateCase(record, userId);
}

export async function findDetails(reference, userId) {
  const item = await findById(reference, userId);
  if (!item?.reviewed_at) return item;
  const where = { case_id: item.id, revision: item.revision };
  const reviewer = isReviewer(userId);
  const rows = await getPrisma().caseFeedback.findMany({
    where: reviewer ? where : { ...where, user_id: userId },
    select: { choice: true, user_id: true },
  });
  return {
    ...item,
    my_feedback: rows.find((row) => row.user_id === userId)?.choice ?? null,
    ...(reviewer && {
      feedback_counts: {
        useful: rows.filter((row) => row.choice === 'useful').length,
        not_applicable: rows.filter((row) => row.choice === 'not_applicable').length,
      },
    }),
  };
}

export async function hasModel(id) {
  const item = await getPrisma().failureCase.findFirst({
    where: { device_model_id: id },
    select: { id: true },
  });
  return item !== null;
}

export async function create(data, userId) {
  const id = randomUUID();
  const slug = caseSlug(data.title || data.symptom, id);
  const record = await getPrisma().failureCase.create({
    data: { ...data, id, slug, ...ownerScope(userId) },
    select,
  });
  return privateCase(record, userId);
}

export async function update(id, data, userId) {
  const record = await getPrisma().failureCase.update({
    where: { id, kind: 'repair', ...ownerScope(userId) },
    data: { ...data, ...clearReview, revision: { increment: 1 } },
    select,
  });
  return privateCase(record, userId);
}

export async function review(reference, revision, publish, reviewerId) {
  return getPrisma().$transaction(async (db) => {
    const item = await db.failureCase.findFirst({ where: caseReference(reference), select });
    if (!item) return null;
    if (item.kind === 'guide') fail(409, 'Esta guía editorial se administra desde el catálogo versionado.');
    const { id } = item;
    if (item.revision !== revision) fail(409, 'El caso cambió. Volvé a abrir la ficha para revisarla.');
    if (publish && (item.status !== 'active' || item.outcome !== 'resolved'
      || !item.diagnosis || !item.solution || !item.checks.length || !item.verification)) {
      fail(400, 'Para publicar, registrá un caso resuelto con pruebas, diagnóstico, solución y verificación.');
    }
    const result = await db.failureCase.updateMany({
      where: { id, revision, kind: 'repair' },
      data: publish
        ? { reviewed_at: item.reviewed_at ?? new Date(), reviewed_model: item.reviewed_model ?? item.deviceModel }
        : { ...clearReview, revision: { increment: 1 } },
    });
    if (!result.count) fail(409, 'El caso cambió. Volvé a abrir la ficha para revisarla.');
    return privateCase(await db.failureCase.findUnique({ where: { id }, select }), reviewerId);
  });
}

export async function setFeedback(reference, userId, choice, revision) {
  return getPrisma().$transaction(async (db) => {
    const item = await db.failureCase.findFirst({
      where: { AND: [published, caseReference(reference)] },
      select: { id: true, revision: true },
    });
    if (!item) return null;
    if (item.revision !== revision) fail(409, 'La ficha cambió. Volvé a abrirla para responder.');
    const key = { case_id: item.id, revision: item.revision, user_id: userId };
    return db.caseFeedback.upsert({
      where: { case_id_revision_user_id: key },
      create: { ...key, choice },
      update: { choice },
      select: { choice: true },
    });
  });
}

export function remove(id, userId) {
  return getPrisma().failureCase.delete({ where: { id, kind: 'repair', ...ownerScope(userId) }, select: { id: true } });
}
