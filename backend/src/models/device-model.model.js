import { getPrisma } from '../lib/prisma.js';
import { ownerScope, withEditPermission } from '../lib/ownership.js';

const select = { id: true, brand: true, name: true, owner_id: true };

export async function findAll(userId) {
  const records = await getPrisma().deviceModel.findMany({ select, orderBy: { created_order: 'asc' } });
  return records.map((record) => withEditPermission(record, userId));
}

export async function findById(id, userId) {
  const record = await getPrisma().deviceModel.findUnique({ where: { id }, select });
  return withEditPermission(record, userId);
}

export async function create(data, userId) {
  const record = await getPrisma().deviceModel.create({ data: { ...data, ...ownerScope(userId) }, select });
  return withEditPermission(record, userId);
}

export async function update(id, data, userId) {
  const record = await getPrisma().deviceModel.update({ where: { id, ...ownerScope(userId) }, data, select });
  return withEditPermission(record, userId);
}

export function remove(id, userId) {
  return getPrisma().deviceModel.delete({ where: { id, ...ownerScope(userId) }, select: { id: true } });
}
