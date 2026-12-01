export function isReviewer(userId) {
  return Boolean(userId) && (process.env.FIXLECTIVE_REVIEWER_IDS ?? '')
    .split(',')
    .some((id) => id.trim().toLowerCase() === userId);
}
