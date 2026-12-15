import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { isApplicationOpen, processPath, records, type Process } from './catalogue';
import { useSite } from './context';

const key = (id: string) => 'oporadar-revision-v1-' + id;
// Compare public field fingerprints; do not persist document text or URLs.
function fingerprint(values: unknown[]) {
  const serialized = JSON.stringify(values);
  let hash = 2166136261;
  for (let i = 0; i < serialized.length; i++) hash = Math.imul(hash ^ serialized.charCodeAt(i), 16777619);
  return serialized.length + ':' + (hash >>> 0).toString(16);
}
function snapshot(p: Process) {
  return {
    Plazo: fingerprint([p.applicationStart, p.applicationEnd, p.windowReview?.basis, isApplicationOpen(p)]),
    Proceso: fingerprint([p.type, p.processKind, p.state, p.seats, p.access, p.guide?.allocation]),
    Examen: fingerprint([p.examDate, p.exam]),
    Documentos: fingerprint([
      p.portal,
      p.documents.map((d) => [d.label, d.links.slice().sort(), d.text]).sort(),
      p.guide?.extra,
      p.guide?.application,
      p.windowReview?.source,
    ]),
  };
}
type Snapshot = ReturnType<typeof snapshot>;
function read(id: string): Snapshot | null {
  try {
    return JSON.parse(localStorage.getItem(key(id)) || 'null');
  } catch {
    return null;
  }
}
function acknowledge(p: Process) {
  try {
    localStorage.setItem(key(p.id), JSON.stringify(snapshot(p)));
    return true;
  } catch {
    return false;
  }
}
export function clearReview(id: string) {
  try {
    localStorage.removeItem(key(id));
  } catch {
    /* storage unavailable */
  }
}
export function useSavedBaseline() {
  const { saved } = useSite();
  useEffect(() => {
    for (const p of records) if (saved.includes(p.id) && !read(p.id)) acknowledge(p);
  }, [saved, records]);
}
export function SavedUpdates({ rows }: { rows: Process[] }) {
  const [, update] = useState(0);
  const [failed, setFailed] = useState(false);
  const changed = rows.flatMap((p) => {
    const previous = read(p.id);
    if (!previous) return [];
    const now = snapshot(p);
    const fields = (Object.keys(now) as (keyof Snapshot)[]).filter((k) => now[k] !== previous[k]);
    return fields.length ? [{ p, fields }] : [];
  });
  const active = rows.filter((p) => isApplicationOpen(p));
  const deadline = active
    .filter((p) => p.applicationEnd)
    .sort((a, b) => a.applicationEnd!.localeCompare(b.applicationEnd!))[0];
  return (
    <section aria-label="Seguimiento de guardadas" className="r-updates">
      <h2>
        {active.length} en plazo · {changed.length} con cambios
      </h2>
      {deadline && (
        <p>
          Próximo cierre{deadline.windowReview?.basis === 'computed' ? ' previsto' : ''}:{' '}
          <Link to={processPath(deadline)} state={{ back: '/guardadas' }}>
            {deadline.applicationEnd!.slice(0, 10).split('-').reverse().join('/')} · {deadline.organism}
          </Link>
        </p>
      )}
      <p>
        Al volver, comparamos plazos, procesos, exámenes y documentos con tu última revisión en este
        navegador. No se envían avisos por correo.
      </p>
      {changed.map(({ p, fields }) => (
        <div key={p.id}>
          <Link to={processPath(p)} state={{ back: '/guardadas' }}>
            {p.organism} · {p.id}
          </Link>
          <span>{fields.join(' · ')}</span>
          <button
            onClick={() => {
              if (acknowledge(p)) update((n) => n + 1);
              else setFailed(true);
            }}
          >
            Marcar como revisada
          </button>
        </div>
      ))}
      {failed && <p role="alert">No se pudo guardar la revisión en el navegador.</p>}
    </section>
  );
}
