import { api } from './api.js';

const BASE = '/failure-cases';
export const getAll = async (deviceModelId, signal) => {
  const res = await api.get(BASE, { params: deviceModelId ? { deviceModelId } : {}, signal });
  return res.data.data;
};
export const getById = async (id) => (await api.get(`${BASE}/${id}`)).data.data;
export const create = async (data) => (await api.post(BASE, data)).data.data;
export const update = async (id, patch) => (await api.patch(`${BASE}/${id}`, patch)).data.data;
export const remove = async (id) => (await api.delete(`${BASE}/${id}`)).data.data;
