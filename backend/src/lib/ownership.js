export function ownerScope(userId) {
  if (!userId) throw new Error('Se requiere un usuario autenticado.');
  return { owner_id: userId };
}

export function withEditPermission(record, userId) {
  if (!record) return record;
  const { owner_id, ...data } = record;
  return { ...data, can_edit: Boolean(userId) && owner_id === userId };
}
