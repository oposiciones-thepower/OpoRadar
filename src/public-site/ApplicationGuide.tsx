import { BookOpen, CalendarDays, ExternalLink, FileText } from 'lucide-react';
import { Link } from 'react-router-dom';
import { isApplicationOpen, type Process } from './catalogue';
import { accessKind } from './journey';

const age = 'https://www.boe.es/buscar/doc.php?id=BOE-A-2025-26262';

function Resource({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a target="_blank" rel="noreferrer" href={href}>
      {children}
      <ExternalLink size={15} aria-hidden />
    </a>
  );
}

export function ApplicationGuide({ p }: { p: Process }) {
  const g = p.guide;
  if (!g) return null;
  const internal = accessKind(p) === 'interna';
  return (
    <section className="r-guide" aria-label="Guía de la convocatoria">
      <h2>¿Qué necesitas para presentarte?</h2>
      {internal && (
        <p className="r-warning">
          <strong>Solo promoción interna.</strong> Esta convocatoria no admite aspirantes de turno libre.
          Comprueba los requisitos de servicio y antigüedad.
        </p>
      )}
      <dl className="r-facts">
        <div>
          <dt>Titulación e idioma</dt>
          <dd>{g.qualification}</dd>
        </div>
        <div>
          <dt>Tasa de examen</dt>
          <dd>{g.fee || 'Consultar las bases'}</dd>
          {g.fee && g.fee !== 'Sin tasa' && (
            <small>Comprueba si tienes derecho a una reducción o exención.</small>
          )}
        </div>
      </dl>
      <div className="r-resources">
        <Resource href={g.bases}>
          <FileText size={20} />
          Bases oficiales
        </Resource>
        <Resource href={g.program}>
          <BookOpen size={20} />
          Temario{g.page ? ' · pág. ' + g.page : ' oficial'}
        </Resource>
      </div>
      {g.bases === g.program && (
        <small>El temario está dentro de las bases. En el visor municipal, ve a la página {g.page}.</small>
      )}
      <div className="r-apply">
        <h3>{isApplicationOpen(p) ? 'Cómo presentar la solicitud' : 'Instrucciones de la convocatoria'}</h3>
        <p>{g.instructions}</p>
        <Resource href={g.application}>{g.action}</Resource>
      </div>
    </section>
  );
}

export function StudyGuide({ p }: { p: Process }) {
  const g = p.guide;
  if (!g) return null;
  const internal = accessKind(p) === 'interna';
  return (
    <section className="r-age">
      <h2>¿Preparas la AGE?</h2>
      {internal && (
        <p>
          Esta vía es interna. Si necesitas turno libre, consulta{' '}
          <Link to="/convocatorias?plazo=abierto&acceso=libre&modo=lista">las alternativas abiertas</Link>.
        </p>
      )}
      <h3>Qué puedes repasar</h3>
      <p>{g.common}.</p>
      <h3>Qué debes contrastar</h3>
      <p>{g.specific}.</p>
      <small>Orientación por materias. No implica equivalencia de programas ni de requisitos.</small>
      <Resource href={age}>Programa de la AGE</Resource>
      <Link to="/superadmin">Cómo combinar ambas vías con Superadmin</Link>
    </section>
  );
}

// Only create an event for an explicit, current, published date. Never
// export a calculation or the conservative horizon as a deadline.
export function CalendarLink({ p }: { p: Process }) {
  const end = p.applicationEnd?.slice(0, 10);
  if (!isApplicationOpen(p) || p.windowReview?.basis !== 'literal' || !end) return null;
  function download() {
    const stamp = (d: Date) => d.toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z';
    const date = new Date(end + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + 1);
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//OpoRadar//Plazos//ES',
      'BEGIN:VEVENT',
      'UID:' + p.id + '-cierre@oporadar.es',
      'DTSTAMP:' + stamp(new Date()),
      'DTSTART;VALUE=DATE:' + end!.replace(/-/g, ''),
      'DTEND;VALUE=DATE:' + stamp(date).slice(0, 8),
      'SUMMARY:Cierre de solicitudes · ' + p.id,
      'DESCRIPTION:Confirma la hora y posibles cambios en la sede oficial.',
      'URL:' + window.location.href.split(/[?#]/)[0],
      'END:VEVENT',
      'END:VCALENDAR',
      '',
    ]
      .join('\r\n')
      .replace(/([^\n]{72})(?=[^\r\n])/g, '$1\r\n ');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    a.download = p.id + '-cierre.ics';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  return (
    <button className="r-calendar" onClick={download}>
      <CalendarDays size={16} />
      Añadir cierre al calendario (.ics)
    </button>
  );
}
