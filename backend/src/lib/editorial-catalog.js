import { isDeepStrictEqual } from 'node:util';
import { publicCaseSlug, readCaseText, validatedChecks, validatedDetails } from './case-content.js';
import { textField, validateBody } from '../middlewares/validation.js';

function validateGuide(guide) {
  if (!guide || guide.kind !== 'guide' || guide.outcome !== 'open') {
    throw new Error('Cada entrada editorial debe ser una guía documentada.');
  }
  const slug = textField(guide, 'slug', 'La dirección de la guía', 96, true);
  if (guide.id !== slug || !publicCaseSlug.test(slug)) {
    throw new Error('El id y el slug deben coincidir en ' + slug + '.');
  }

  validateBody(guide.deviceModel, ['id', 'brand', 'name']);
  const id = textField(guide.deviceModel, 'id', 'El ID del modelo', 100, true);
  const brand = textField(guide.deviceModel, 'brand', 'La marca', 80, true);
  const name = textField(guide.deviceModel, 'name', 'El nombre del modelo', 80, true);
  if (id !== guide.device_model_id) throw new Error('El modelo no coincide en ' + slug + '.');

  const reviewed_at = new Date(guide.reviewed_at);
  if (typeof guide.reviewed_at !== 'string' || !Number.isFinite(reviewed_at.valueOf())) {
    throw new Error('Falta una fecha de revisión válida en ' + slug + '.');
  }
  const checks = validatedChecks(guide.checks);
  const details = validatedDetails(guide.details);
  if (!checks.length || !details.sources?.length || !details.applicability || !details.evidence) {
    throw new Error('Faltan pruebas, alcance o fuentes en ' + slug + '.');
  }

  return {
    deviceModel: { id, brand, name },
    content: {
      variant: '',
      diagnosis: '',
      solution: '',
      verification: '',
      ...readCaseText(guide),
      id: slug,
      slug,
      kind: 'guide',
      status: 'active',
      outcome: 'open',
      title: textField(guide, 'title', 'El título editorial', 140, true),
      summary: textField(guide, 'summary', 'El resumen editorial', 320, true),
      category: textField(guide, 'category', 'La categoría', 80, true),
      symptom: textField(guide, 'symptom', 'El síntoma', 500, true),
      checks,
      details,
      reviewed_at,
    },
  };
}

async function resolveModel(db, deviceModel) {
  const { id, brand, name } = deviceModel;
  const exact = await db.deviceModel.findUnique({ where: { id } });
  if (exact) {
    if (exact.brand.toLowerCase() !== brand.toLowerCase() || exact.name.toLowerCase() !== name.toLowerCase()) {
      throw new Error('El modelo existente con ID ' + id + ' tiene otro nombre o marca.');
    }
    return exact.id;
  }
  const match = await db.deviceModel.findFirst({
    where: { brand: { equals: brand, mode: 'insensitive' }, name: { equals: name, mode: 'insensitive' } },
    select: { id: true },
  });
  return match?.id ?? (await db.deviceModel.create({ data: deviceModel, select: { id: true } })).id;
}

export async function publishGuides(prisma, catalogue) {
  if (!Array.isArray(catalogue) || !catalogue.length) throw new Error('El catálogo editorial está vacío.');
  const guides = catalogue.map(validateGuide);
  const slugs = guides.map(({ content }) => content.slug);
  if (new Set(slugs).size !== slugs.length) throw new Error('El catálogo contiene slugs duplicados.');

  return prisma.$transaction(async (db) => {
    const stats = { created: 0, updated: 0, unchanged: 0 };
    const modelIds = new Map();
    for (const { deviceModel, content } of guides) {
      const knownModel = modelIds.get(deviceModel.id);
      if (knownModel && !isDeepStrictEqual(knownModel.fixture, deviceModel)) {
        throw new Error('Hay nombres de modelo distintos para ' + deviceModel.id + '.');
      }
      const modelId = knownModel?.id ?? await resolveModel(db, deviceModel);
      modelIds.set(deviceModel.id, { id: modelId, fixture: deviceModel });
      const data = { ...content, device_model_id: modelId, reviewed_model: { ...deviceModel, id: modelId } };
      const records = await db.failureCase.findMany({
        where: { OR: [{ id: content.id }, { slug: content.slug }] },
      });
      const [existing] = records;
      if (!existing) {
        await db.failureCase.create({ data });
        stats.created++;
        continue;
      }
      if (records.length !== 1 || existing.kind !== 'guide' || existing.owner_id || existing.id !== content.id) {
        throw new Error('La dirección ' + content.slug + ' ya pertenece a otra ficha.');
      }

      const fields = Object.keys(data);
      if (fields.every((field) => isDeepStrictEqual(data[field], existing[field]))) {
        stats.unchanged++;
        continue;
      }

      const result = await db.failureCase.updateMany({
        where: { id: content.id, kind: 'guide', owner_id: null, revision: existing.revision },
        data: { ...data, revision: { increment: 1 } },
      });
      if (!result.count) throw new Error('La guía cambió durante la importación. Volvé a ejecutar el comando.');
      stats.updated++;
    }
    return stats;
  }, { maxWait: 10000, timeout: 30000 });
}
