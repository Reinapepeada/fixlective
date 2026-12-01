import { api, publicApi } from './api.js';

const BASE = '/failure-cases';
const PUBLIC = '/library/cases';
const params = (deviceModelId) => deviceModelId ? { deviceModelId } : {};
const path = (base, id) => base + '/' + encodeURIComponent(id);

export const getAll = async (deviceModelId, signal) =>
  (await api.get(BASE, { params: params(deviceModelId), signal })).data.data;

export const getPublic = async (deviceModelId, signal) =>
  (await publicApi.get(PUBLIC, { params: params(deviceModelId), signal })).data.data;

export const getById = async (id, signal) => (await api.get(path(BASE, id), { signal })).data.data;
export const getPublicById = async (id, signal) => (await publicApi.get(path(PUBLIC, id), { signal })).data.data;
export const create = async (data) => (await api.post(BASE, data)).data.data;
export const update = async (id, patch) => (await api.patch(path(BASE, id), patch)).data.data;
export const review = async (id, publish, revision) =>
  (await api.put(path(BASE, id) + '/review', { publish, revision })).data.data;
export const feedback = async (id, choice, revision) =>
  (await api.put(path(BASE, id) + '/feedback', { choice, revision })).data.data;
