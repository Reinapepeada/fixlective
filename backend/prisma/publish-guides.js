import { readFile } from 'node:fs/promises';
import { publishGuides } from '../src/lib/editorial-catalog.js';
import { getPrisma } from '../src/lib/prisma.js';

let db;
try {
  const cataloguePath = new URL('../../frontend/content/public-cases.json', import.meta.url);
  const catalogue = JSON.parse((await readFile(cataloguePath, 'utf8')).replace(/^\uFEFF/, ''));
  db = getPrisma();
  const stats = await publishGuides(db, catalogue);
  console.log(JSON.stringify(stats));
} catch (err) {
  console.error(err.status === 400 || !err.code ? err.message : 'No se pudo publicar el catálogo editorial (' + err.code + ').');
  process.exitCode = 1;
} finally {
  await db?.$disconnect();
}
