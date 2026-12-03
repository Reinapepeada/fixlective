import { useState } from 'react';
import { Link, Navigate, NavLink, Route, Routes, useParams } from 'react-router-dom';
import { useAuth } from './auth/AuthContext.jsx';
import RequireAuth from './auth/RequireAuth.jsx';
import SeoHead from './components/SeoHead.jsx';
import LoginPage from './pages/LoginPage.jsx';
import FailureCasesPage from './pages/FailureCasesPage.jsx';
import CaseDetailPage from './pages/CaseDetailPage.jsx';
import CaseEditorPage from './pages/CaseEditorPage.jsx';
import DeviceModelsPage from './pages/DeviceModelsPage.jsx';
import { supabase } from './lib/supabase.js';
import { editorialPath } from './lib/seo.js';
import fixlectiveWordmark from './assets/brand/fixlective-wordmark.png';

function CanonicalCaseRoute() {
  const { id } = useParams();
  return <Navigate to={editorialPath(id)} replace />;
}

export default function App() {
  const { session } = useAuth();
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState('');

  async function signOut() {
    setSigningOut(true);
    setSignOutError('');
    try {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) setSignOutError('No se pudo cerrar la sesión. Intentá de nuevo.');
    } catch {
      setSignOutError('No se pudo cerrar la sesión. Intentá de nuevo.');
    } finally {
      setSigningOut(false);
    }
  }

  return (
    <>
      <SeoHead />
      <a className="skip-link" href="#main-content">Ir al contenido</a>
      <header className="site-header">
        <div className="header-inner">
          <Link to="/casos" className="brand" aria-label="Fixlective, inicio">
            <img src={fixlectiveWordmark} alt="Fixlective" width="2172" height="724" />
          </Link>
          <span className="label hidden lg:block text-on-surface-variant">Inteligencia colectiva / Fallas técnicas</span>
          {session ? (
            <div className="ml-auto flex min-w-0 items-center gap-2 sm:gap-4">
              <span className="min-w-0 truncate text-xs text-on-surface-variant" title={session.user.email}>
                {session.user.email}
              </span>
              <button type="button" className="button-secondary shrink-0" onClick={signOut}
                disabled={signingOut} aria-busy={signingOut}>Salir</button>
            </div>
          ) : <Link className="button-secondary ml-auto" to="/login">Ingresar</Link>}
        </div>
        {session && (
          <nav className="main-nav" aria-label="Navegación principal">
            <NavLink to="/casos"><span className="label">01 /</span> Casos de falla</NavLink>
            <NavLink to="/modelos"><span className="label">02 /</span> Modelos de celulares</NavLink>
          </nav>
        )}
      </header>
      <main id="main-content" className="site-main">
        {signOutError && <p className="form-error mb-6" role="alert">{signOutError}</p>}
        <Routes>
          <Route path="/" element={<Navigate to="/casos/" replace />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/casos" element={<FailureCasesPage />} />
          <Route path="/casos/index.html" element={<Navigate to="/casos/" replace />} />
          <Route path="/casos/:id/index.html" element={<CanonicalCaseRoute />} />
          <Route path="/casos/:id" element={<CaseDetailPage />} />
          <Route element={<RequireAuth />}>
            <Route path="/casos/nuevo" element={<CaseEditorPage />} />
            <Route path="/casos/:id/editar" element={<CaseEditorPage />} />
            <Route path="/modelos" element={<DeviceModelsPage />} />
          </Route>
          <Route path="*" element={<div className="list-state"><h1>Esta página no existe.</h1><Link className="button-primary mt-6" to="/">Volver al inicio</Link></div>} />
        </Routes>
      </main>
      <footer className="site-footer"><span className="label">FIXLECTIVE / Biblioteca de fallas</span></footer>
    </>
  );
}
