import { getPrisma } from '../lib/prisma.js';
import { ownerScope, withEditPermission } from '../lib/ownership.js';

const select = {
  id: true,
  device_model_id: true,
  symptom: true,
  diagnosis: true,
  solution: true,
  status: true,
  owner_id: true,
};

export async function findAll(deviceModelId, userId) {
  const records = await getPrisma().failureCase.findMany({
    where: deviceModelId ? { device_model_id: deviceModelId } : {},
    select,
    orderBy: { created_order: 'desc' },
  });
  return records.map((record) => withEditPermission(record, userId));
}

export async function findById(id, userId) {
  const record = await getPrisma().failureCase.findUnique({ where: { id }, select });
  return withEditPermission(record, userId);
}

export async function hasModel(id) {
  const item = await getPrisma().failureCase.findFirst({
    where: { device_model_id: id },
    select: { id: true },
  });
  return item !== null;
}

export async function create(data, userId) {
  const record = await getPrisma().failureCase.create({ data: { ...data, ...ownerScope(userId) }, select });
  return withEditPermission(record, userId);
}

export async function update(id, data, userId) {
  const record = await getPrisma().failureCase.update({ where: { id, ...ownerScope(userId) }, data, select });
  return withEditPermission(record, userId);
}

export function remove(id, userId) {
  return getPrisma().failureCase.delete({ where: { id, ...ownerScope(userId) }, select: { id: true } });
}
