import * as cases from '../models/failure-case.model.js';
import { findById as findModel } from '../models/device-model.model.js';
import { isReviewer } from '../lib/reviewers.js';
import { fail, textField, validateBody } from '../middlewares/validation.js';

import { caseTextFields, readCaseText, validatedChecks, validatedDetails } from '../lib/case-content.js';

async function requireCase(operation, editable = false) {
  try {
    const item = await operation;
    if (item && (!editable || item.can_edit)) return item;
  } catch (error) {
    if (error.code !== 'P2025') throw error;
  }
  fail(404, 'No se encontró el caso de falla.');
}

function modelFilter({ deviceModelId }) {
  if (deviceModelId !== undefined && (typeof deviceModelId !== 'string' || !deviceModelId.trim())) {
    fail(400, 'El filtro deviceModelId debe ser un ID de modelo.');
  }
  return deviceModelId;
}

async function validated(body, partial = false) {
  validateBody(body, ['device_model_id', 'symptom', 'status', 'outcome', 'checks', 'details', ...caseTextFields.map(([key]) => key)]);
  const data = readCaseText(body);
  if (!partial || 'device_model_id' in body) {
    data.device_model_id = textField(body, 'device_model_id', 'El modelo', 100, true);
    if (!(await findModel(data.device_model_id))) fail(400, 'Elegí un modelo de celular existente.');
  }
  if (!partial || 'symptom' in body) {
    data.symptom = textField(body, 'symptom', 'El síntoma', 500, true);
  }
  if ('details' in body) {
    data.details = validatedDetails(body.details);
    if (data.details.evidence) fail(400, 'El tipo de evidencia editorial lo asigna el equipo de publicación.');
  }
  if ('checks' in body) data.checks = validatedChecks(body.checks);
  if ('outcome' in body) {
    if (!['open', 'resolved', 'unresolved'].includes(body.outcome)) fail(400, 'Elegí un resultado del caso válido.');
    data.outcome = body.outcome;
  }
  if ('status' in body) {
    if (!['active', 'archived'].includes(body.status)) fail(400, 'El estado debe ser active o archived.');
    data.status = body.status;
  }
  return data;
}

export async function list(req, res) {
  const data = await cases.findAll(modelFilter(req.query), req.user.id);
  res.json({ status: 'ok', data });
}

export async function listPublished(req, res) {
  const data = await cases.findPublished(modelFilter(req.query));
  res.set('Cache-Control', 'no-store').json({ status: 'ok', data });
}

export async function getPublished(req, res) {
  const data = await requireCase(cases.findPublishedById(req.params.id));
  res.set('Cache-Control', 'no-store').json({ status: 'ok', data });
}

export async function get(req, res) {
  const data = await requireCase(cases.findDetails(req.params.id, req.user.id));
  res.json({ status: 'ok', data });
}

export async function create(req, res) {
  const data = await cases.create(await validated(req.body), req.user.id);
  res.status(201).json({ status: 'ok', data });
}

export async function update(req, res) {
  const { id } = req.params;
  const userId = req.user.id;
  const item = await requireCase(cases.findById(id, userId), true);
  const data = await requireCase(cases.update(item.id, await validated(req.body, true), userId));
  res.json({ status: 'ok', data });
}

export async function review(req, res) {
  if (!isReviewer(req.user.id)) fail(403, 'La revisión está reservada al equipo editorial.');
  validateBody(req.body, ['publish', 'revision']);
  const { publish, revision } = req.body;
  if (typeof publish !== 'boolean' || !Number.isSafeInteger(revision) || revision < 1) {
    fail(400, 'Indicá la acción de revisión y la versión de la ficha.');
  }
  const data = await requireCase(cases.review(req.params.id, revision, publish, req.user.id));
  res.json({ status: 'ok', data });
}

export async function setFeedback(req, res) {
  validateBody(req.body, ['choice', 'revision']);
  const { choice, revision } = req.body;
  if (!['useful', 'not_applicable'].includes(choice)) fail(400, 'Elegí una respuesta válida.');
  if (!Number.isSafeInteger(revision) || revision < 1) fail(400, 'Indicá la versión de la ficha.');
  const data = await requireCase(cases.setFeedback(req.params.id, req.user.id, choice, revision));
  res.json({ status: 'ok', data });
}

export async function remove(req, res) {
  const item = await requireCase(cases.findById(req.params.id, req.user.id), true);
  const data = await requireCase(cases.remove(item.id, req.user.id));
  res.json({ status: 'ok', data });
}
