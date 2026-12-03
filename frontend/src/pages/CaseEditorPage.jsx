import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import FailureCaseForm from '../components/FailureCaseForm.jsx';
import * as cases from '../services/failure-cases.service.js';

export default function CaseEditorPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [record, setRecord] = useState(null);
  const [error, setError] = useState('');
  const backSearch = state?.librarySearch ?? params.toString();
  const library = '/casos' + (backSearch ? '?' + backSearch : '');
  const detail = id ? '/casos/' + encodeURIComponent(id) : null;

  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    setError('');
    setRecord(null);
    cases.getById(id, controller.signal).then((item) => {
      if (controller.signal.aborted) return;
      if (item.can_edit) setRecord(item);
      else setError('El autor de la ficha puede editarla.');
    }).catch((err) => {
      if (!controller.signal.aborted) setError(err.response?.data?.data?.message ?? 'No se pudo cargar la ficha.');
    });
    return () => controller.abort();
  }, [id]);

  function saved(item) {
    navigate('/casos/' + encodeURIComponent(item.slug ?? item.id), {
      replace: true,
      state: { librarySearch: backSearch, notice: id ? 'Cambios guardados.' : 'Caso guardado.' },
    });
  }

  return (
    <section className="mx-auto max-w-2xl">
      <Link className="button-quiet mb-4" to={detail ?? library} state={{ librarySearch: backSearch }}>
        {id ? 'Volver a la ficha' : 'Volver a la búsqueda'}
      </Link>
      <h1 className="mb-6">{id ? 'Editar caso' : 'Registrar caso'}</h1>
      {error ? <p className="form-error" role="alert">{error}</p>
        : id && record?.id !== id && record?.slug !== id ? <p className="list-state" role="status">Cargando ficha…</p>
          : <FailureCaseForm key={id ?? params.get('modelo') ?? ''} editing={id ? record : null} initialModelId={params.get('modelo')}
            onSaved={saved} cancelTo={detail ?? library} cancelState={{ librarySearch: backSearch }} />}
    </section>
  );
}
