import axios from 'axios';
import { API_URL } from '../config.js';
import { supabase } from '../lib/supabase.js';

export const api = axios.create({ baseURL: API_URL + '/api' });
export const publicApi = axios.create({ baseURL: API_URL + '/api' });

api.interceptors.request.use(async (request) => {
  if (supabase) {
    const { data: { session } } = await supabase.auth.getSession();
    if (session?.access_token) request.headers.set('Authorization', 'Bearer ' + session.access_token);
  }
  return request;
});
