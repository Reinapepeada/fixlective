const outcomes = {
  open: 'En diagnóstico',
  resolved: 'Resuelto',
  unresolved: 'Sin resolver',
};

export default function CaseStatus({ item }) {
  const label = item.status === 'archived' ? 'Archivado'
    : item.kind === 'guide' ? (item.details?.evidence === 'documented_repair' ? 'Caso documentado' : 'Guía de diagnóstico')
      : item.reviewed_at ? 'Revisado'
      : outcomes[item.outcome] ?? outcomes.open;
  return <span className={item.reviewed_at ? 'status-chip status-active' : 'status-chip'}>{label}</span>;
}
