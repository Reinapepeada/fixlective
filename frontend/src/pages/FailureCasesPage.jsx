import { Link, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext.jsx';
import FailureCaseList from '../components/FailureCaseList.jsx';

export default function FailureCasesPage() {
  const [params] = useSearchParams();
  const { session, loading } = useAuth();
  const modelId = params.get('modelo');
  const createSearch = modelId ? '?' + new URLSearchParams({ modelo: modelId }).toString() : '';

  return (
    <section className="mx-auto max-w-4xl">
      <div className="page-heading">
        <div>
          <h1>Buscar una falla</h1>
          <p className="mt-2 text-on-surface-variant">Consultá qué pruebas hicieron otros técnicos y qué resultados obtuvieron.</p>
        </div>
        <Link className="button-primary shrink-0" to={'/casos/nuevo' + createSearch}
          state={{ librarySearch: params.toString() }}>Registrar caso</Link>
      </div>
      {loading ? <p className="list-state" role="status">Cargando biblioteca…</p>
        : <FailureCaseList key={session?.user.id ?? 'public'} isMember={Boolean(session)} />}
    </section>
  );
}
