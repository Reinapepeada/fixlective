import { createRemoteJWKSet, jwtVerify } from 'jose';
import { fail } from './validation.js';

const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
let issuer;
let jwks;

function getAuthConfiguration() {
  const url = new URL(process.env.SUPABASE_URL);
  const secureUrl = url.protocol === 'https:'
    || (url.protocol === 'http:' && loopbackHosts.has(url.hostname));
  if (!secureUrl || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('URL de Supabase inválida.');
  }

  const configuredIssuer = `${url.origin}/auth/v1`;
  if (issuer !== configuredIssuer) {
    jwks = createRemoteJWKSet(new URL(`${configuredIssuer}/.well-known/jwks.json`));
    issuer = configuredIssuer;
  }
  return { issuer, jwks };
}

export async function requireAuth(req, res, next) {
  const bearer = /^Bearer ([a-z0-9_-]+\.[a-z0-9_-]+\.[a-z0-9_-]+)$/i.exec(req.get('Authorization') ?? '');
  if (!bearer) fail(401, 'Iniciá sesión para continuar.');

  let config;
  try {
    config = getAuthConfiguration();
  } catch {
    fail(503, 'La autenticación no está disponible.');
  }

  let payload;
  try {
    ({ payload } = await jwtVerify(bearer[1], config.jwks, {
      issuer: config.issuer,
      audience: 'authenticated',
      algorithms: ['ES256', 'RS256'],
      requiredClaims: ['exp', 'sub'],
    }));
  } catch {
    fail(401, 'La sesión no es válida o venció.');
  }

  if (typeof payload.sub !== 'string' || !uuid.test(payload.sub)
    || payload.role !== 'authenticated' || payload.is_anonymous === true) {
    fail(401, 'La sesión no es válida o venció.');
  }
  req.user = { id: payload.sub.toLowerCase() };
  res.set('Cache-Control', 'private, no-store');
  next();
}
