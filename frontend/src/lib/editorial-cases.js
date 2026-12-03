import editorialCases from '../../content/public-cases.json';

export function getEditorialCase(id) {
  return editorialCases.find((item) => item.slug === id);
}
