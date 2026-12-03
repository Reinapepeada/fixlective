import { useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import { supabase } from '../lib/supabase.js';

const authMessages = {
  invalid_credentials: 'El correo o la contraseña son incorrectos.',
  email_not_confirmed: 'Confirmá tu correo antes de ingresar.',
  email_address_invalid: 'Revisá que el correo esté escrito correctamente.',
  email_address_not_authorized: 'El correo indicado no puede recibir el mensaje de confirmación.',
  weak_password: 'Elegí una contraseña más segura.',
  over_email_send_rate_limit: 'Se enviaron varios correos. Esperá antes de volver a intentarlo.',
  over_request_rate_limit: 'Esperá unos minutos antes de volver a intentarlo.',
  signup_disabled: 'El registro de nuevas cuentas está deshabilitado.',
  user_already_exists: 'Ya existe una cuenta con ese correo. Podés ingresar.',
};

export default function LoginPage() {
  const { session, loading } = useAuth();
  const location = useLocation();
  const [signup, setSignup] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [confirmation, setConfirmation] = useState('');

  if (loading) return <p className="list-state" role="status">Cargando sesión…</p>;
  if (session) {
    const from = location.state?.from;
    const libraryPath = /^\/casos(?:\/[a-z0-9_-]+(?:\/editar)?)?\/?$/i;
    if (from?.pathname !== '/modelos' && !libraryPath.test(from?.pathname ?? '')) {
      return <Navigate to="/casos" replace />;
    }
    const search = typeof from.search === 'string' ? new URLSearchParams(from.search).toString() : '';
    return <Navigate to={{ pathname: from.pathname, search }} replace />;
  }

  function setMode(nextSignup) {
    if (nextSignup === signup) return;
    setSignup(nextSignup);
    setPassword('');
    setError('');
    setConfirmation('');
  }

  async function submit(event) {
    event.preventDefault();
    if (!supabase || busy) return;
    setBusy(true);
    setError('');
    setConfirmation('');
    const credentials = { email: email.trim(), password };
    const fallback = signup ? 'No se pudo crear la cuenta.' : 'No se pudo iniciar sesión.';

    try {
      if (signup) {
        const { data, error: signupError } = await supabase.auth.signUp({
          ...credentials,
          options: { emailRedirectTo: new URL('/login', window.location.origin).href },
        });
        if (signupError) setError(authMessages[signupError.code] ?? fallback);
        else if (!data.session) {
          setPassword('');
          setConfirmation('Revisá tu correo y seguí el enlace para confirmar tu cuenta.');
        }
      } else {
        const { error: signinError } = await supabase.auth.signInWithPassword(credentials);
        if (signinError) setError(authMessages[signinError.code] ?? fallback);
      }
    } catch {
      setError(fallback + ' Intentá de nuevo.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="panel mx-auto max-w-md px-5 py-6 sm:px-8 sm:py-8" aria-labelledby="login-title">
      <h1 id="login-title">{signup ? 'Crear cuenta' : 'Iniciar sesión'}</h1>
      {supabase ? (
        <>
          <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Acceso a Fixlective">
            <button type="button" className={signup ? 'button-secondary' : 'button-primary'}
              disabled={busy} aria-pressed={!signup} onClick={() => setMode(false)}>Ingresar</button>
            <button type="button" className={signup ? 'button-primary' : 'button-secondary'}
              disabled={busy} aria-pressed={signup} onClick={() => setMode(true)}>Crear cuenta</button>
          </div>
          <form onSubmit={submit} className="mt-6 space-y-4" aria-busy={busy}>
            <fieldset disabled={busy} className="space-y-4">
              <div>
                <label htmlFor="login-email">Correo electrónico</label>
                <input id="login-email" type="email" name="email" autoComplete="username" required
                  value={email} onChange={(event) => setEmail(event.target.value)} />
              </div>
              <div>
                <label htmlFor="login-password">Contraseña</label>
                <input id="login-password" type="password" name="password"
                  autoComplete={signup ? 'new-password' : 'current-password'} required
                  minLength={signup ? 6 : undefined} value={password}
                  onChange={(event) => setPassword(event.target.value)} />
              </div>
              <button className="button-primary w-full" type="submit">
                {busy ? 'Procesando…' : signup ? 'Crear cuenta' : 'Entrar'}
              </button>
            </fieldset>
            {error && <p className="form-error" role="alert">{error}</p>}
            {confirmation && <p className="notice notice-success" role="status">{confirmation}</p>}
          </form>
        </>
      ) : <p className="form-error mt-6" role="alert">El inicio de sesión todavía no está configurado.</p>}
    </section>
  );
}
