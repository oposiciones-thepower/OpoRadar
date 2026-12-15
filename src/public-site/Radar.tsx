import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Link,
  NavLink,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import {
  Bookmark,
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  ExternalLink,
  FileText,
  GitCompareArrows,
  GraduationCap,
  List,
  Map as MapIcon,
  MapPin,
  Menu,
  MousePointerClick,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { useSite } from './context';
import {
  records,
  provinces,
  municipalities,
  normalize,
  processPath,
  family,
  familyLabel,
  regionSlug,
  slug,
  isApplicationOpen,
  todayMadrid,
  type Process,
} from './catalogue';
import { bodyGuides, bodyGuidePath } from './body-guides';
import { FooterFAQs } from './MeetingExperience';
import { trainingUrl } from './ProductionActions';
import { approvedClient } from './approved-runtime';
import type { CatalogueState } from './approved-client';
import { filterRecords, isoDate, deadline, detailFor } from './journey';
import { ApplicationGuide, CalendarLink, StudyGuide } from './ApplicationGuide';
import { SavedUpdates, useSavedBaseline, clearReview } from './SavedUpdates';
import { relatedProcesses } from './review';
import { discoveryResults, institutionOptions, scopeOptions } from './discovery';
import { reach } from './location-review';
import { accessKind } from './journey';
import { regionName, provinceName } from './territory-names';
import { GeoSearchMap } from './GeoSearchMap';
import { geographicResults, pointFor, decodeZone, encodeZone, decodeBounds } from './geo';
import { DeadlineCalendar } from './DeadlineCalendar';
import shapes from './data/territories.json';

const territoryOf = (p: Process) => p.searchRegion || p.region;
const regions = shapes.map((s) => s.name).sort((a, b) => a.localeCompare(b, 'es'));
const count = (n: number, s = 'ficha', plural = s + 's') => n + ' ' + (n === 1 ? s : plural);
const seats = (p: Process) =>
  p.processKind === 'bolsa'
    ? 'Bolsa con examen'
    : p.seats && p.seats > 0
      ? count(p.seats, 'plaza')
      : 'Plazas por confirmar';
const where = (p: Process) =>
  [...new Set([p.municipality, p.province || territoryOf(p)].filter(Boolean))].join(', ') ||
  'Sin ubicación confirmada';
const offer = (p: Process) => p.type === 'oferta';
const day = (v?: string | null) => (v ? v.slice(0, 10).split('-').reverse().join('/') : '');
const summary = (p: Process) =>
  offer(p)
    ? 'Pendiente de convocatoria'
    : isApplicationOpen(p)
      ? 'Inscripción abierta'
      : p.applicationStatus === 'closed' ||
          ((p.applicationStatus === 'open' || p.windowReview) && (deadline(p) || '9999') < todayMadrid())
        ? 'Plazo cerrado'
        : p.applicationStatus === 'not_open'
          ? 'Plazo no abierto'
          : 'Plazo por confirmar';
const closingText = (p: Process) => {
  if (!isApplicationOpen(p))
    return !offer(p) && deadline(p) && summary(p) === 'Plazo por confirmar'
      ? 'Fin: ' + day(deadline(p)) + ' · por confirmar'
      : summary(p);
  const end = deadline(p);
  if (!end) return 'En plazo · cierre por confirmar';
  const computed = p.windowReview?.basis === 'computed';
  return end === todayMadrid()
    ? computed
      ? 'Cierre previsto hoy'
      : 'Cierra hoy'
    : (computed ? 'Cierre previsto: ' : 'Hasta el ') + day(end);
};
function useMadridDay() {
  const [date, setDate] = useState(todayMadrid);
  useEffect(() => {
    const refresh = () => setDate(todayMadrid());
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return date;
}
const links = (p: Process) => {
  const used = new Set<string>(),
    out: { label: string; href: string }[] = [];
  const add = (href: string, label: string) => {
    if (href && !used.has(href)) {
      used.add(href);
      const fullBulletin = /\/(?:CM_Boletin_BOCM|pdftotal)\//i.test(new URL(href).pathname);
      out.push({ label: fullBulletin && label === 'Bases' ? 'Bases en boletín' : label, href });
    }
  };
  if (p.guide) {
    used.add(p.guide.bases);
    used.add(p.guide.application);
    used.add(p.guide.program);
    for (const ref of p.guide.extra) add(ref.href, ref.label);
    for (const d of p.documents) {
      if (d.label === 'Bases' || d.label === 'Temario') continue;
      for (const href of d.links) add(href, d.label);
    }
    // A portal is sometimes a complete bulletin or an obsolete viewer.
    // Keep distinct official documents, not placeholder indexes.
    if (!out.length && p.portal && p.portal !== p.guide.bases && p.portal !== p.windowReview?.source)
      add(p.portal, 'Publicación oficial');
    return out;
  }
  const priority = (label: string) => (label === 'Bases' ? 0 : label === 'Convocatoria' ? 1 : 2);
  for (const d of [...p.documents].sort((a, b) => priority(a.label) - priority(b.label)))
    for (const href of d.links) add(href, d.label);
  if (p.windowReview) add(p.windowReview.source, 'Plazo de solicitud');
  add(p.portal, 'Fuente oficial');
  return out;
};
const hrefFor = (params: Record<string, string>) => '/convocatorias?' + new URLSearchParams(params);
const byNewest = (a: Process, b: Process) =>
  (isoDate(b.published || '') || '').localeCompare(isoDate(a.published || '') || '');
const coordinates: Record<string, number[]> = {
  '01': [244, 363],
  '02': [414, 163],
  '03': [205, 57],
  '04': [586, 290],
  '05': [109, 455],
  '06': [269, 65],
  '07': [227, 142],
  '08': [316, 268],
  '09': [510, 150],
  '10': [417, 259],
  '11': [186, 266],
  '12': [103, 90],
  '13': [299, 208],
  '14': [381, 328],
  '15': [388, 91],
  '16': [331, 69],
  '17': [337, 116],
  '18': [234, 445],
  '19': [336, 467],
};

function Brand() {
  return (
    <Link to="/" className="r-brand" aria-label="OpoRadar, inicio">
      <img src="/brand/oporadar.png" width="172" height="20" alt="OpoRadar" />
      <img src="/brand/oporadar.png" aria-hidden alt="" width="172" height="20" />
    </Link>
  );
}
function Header() {
  const { saved, compared } = useSite();
  const [menu, open] = useState(false);
  const location = useLocation();
  useEffect(() => open(false), [location]);
  return (
    <header
      className="r-head"
      onKeyDown={(e) => {
        if (e.key === 'Escape') open(false);
      }}
    >
      <div className="r-wrap">
        <Brand />
        <nav className={menu ? 'r-open' : ''} id="r-menu" aria-label="Navegación principal">
          <NavLink to="/convocatorias">Convocatorias</NavLink>
          <NavLink to="/localidades">Por localidad</NavLink>
          <NavLink to="/oposiciones-locales">Preparación</NavLink>
          <NavLink to="/guias">Guías</NavLink>
          <NavLink className="r-mob" to="/comparar">
            Comparar ({compared.length}/3)
          </NavLink>
          <a className="r-mob" href={trainingUrl} target="_blank" rel="noreferrer">
            Formación en Supera
          </a>
        </nav>
        <div className="r-personal" data-compare={compared.length > 0}>
          <NavLink to="/comparar" aria-label={'Comparar, ' + compared.length + ' de 3'}>
            <GitCompareArrows size={19} />
            Comparar{compared.length > 0 && <b>{compared.length}</b>}
          </NavLink>
          <NavLink to="/guardadas" aria-label={'Guardadas: ' + saved.length}>
            <Bookmark size={18} fill={saved.length ? 'currentColor' : 'none'} />
            Guardadas{saved.length > 0 && <b>{saved.length}</b>}
          </NavLink>
          <button
            aria-controls="r-menu"
            aria-label={menu ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={menu}
            onClick={() => open(!menu)}
          >
            {menu ? <X /> : <Menu />}
          </button>
        </div>
      </div>
    </header>
  );
}

type Suggestion = { key: string; label: string; value: string; kind: string };
function Finder({
  initial = '',
  onGo,
  compact = false,
}: {
  initial?: string;
  onGo: (s: Suggestion) => void;
  compact?: boolean;
}) {
  const [q, set] = useState(initial),
    [active, pick] = useState(-1),
    [show, open] = useState(false);
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => {
    set(initial);
    open(false);
    pick(-1);
  }, [initial]);
  const suggestions = useMemo(() => {
    const values: Suggestion[] = [];
    const add = (key: string, kind: string, arr: string[]) =>
      arr.forEach((label) => values.push({ key, kind, label, value: label }));
    add('ccaa', 'Comunidad', regions);
    add('provincia', 'Provincia', provinces);
    add('municipio', 'Municipio', municipalities);
    for (const [label, value] of [
      ['Administrativo', 'administrativo'],
      ['Auxiliar administrativo', 'auxiliar-administrativo'],
    ])
      values.push({ key: 'cuerpo', kind: 'Cuerpo', label, value });
    const t = normalize(q);
    const alias = regionName(q);
    const score = (s: Suggestion) =>
      s.key === 'ccaa' && s.label === alias
        ? 0
        : normalize(s.label) === t
          ? 1
          : normalize(s.label).startsWith(t)
            ? 2
            : 3;
    return values
      .filter((s) => t && (normalize(s.label).includes(t) || score(s) === 0))
      .sort((a, b) => score(a) - score(b))
      .slice(0, 5);
  }, [q, records]);
  function go(s?: Suggestion) {
    open(false);
    pick(-1);
    ref.current?.blur();
    onGo(s ?? { key: 'q', label: q.trim(), value: q.trim(), kind: '' });
    if (compact && s) set('');
  }
  const visible = show && suggestions.length > 0;
  return (
    <div
      className={'r-search' + (compact ? ' compact' : '')}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) open(false);
      }}
    >
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go(visible && active >= 0 ? suggestions[active] : undefined);
        }}
      >
        <MapPin size={22} strokeWidth={2} />
        <input
          ref={ref}
          type="text"
          role="combobox"
          autoComplete="off"
          aria-label="Buscar por localidad, provincia, comunidad o cuerpo"
          placeholder={compact ? 'Lugar, cuerpo u organismo' : 'Municipio, provincia o comunidad'}
          value={q}
          aria-expanded={visible}
          aria-controls="r-suggestions"
          aria-activedescendant={visible && active >= 0 ? 'sug-' + active : undefined}
          aria-autocomplete="list"
          onChange={(e) => {
            set(e.target.value);
            pick(-1);
            open(true);
          }}
          onFocus={() => open(true)}
          onKeyDown={(e) => {
            if (e.key === 'Escape') {
              open(false);
              pick(-1);
            }
            if (['ArrowDown', 'ArrowUp'].includes(e.key) && suggestions.length) {
              e.preventDefault();
              open(true);
              pick(
                (active + (e.key === 'ArrowDown' ? 1 : active < 0 ? 0 : -1) + suggestions.length) %
                  suggestions.length,
              );
            }
          }}
        />
        {q && (
          <button
            type="button"
            className="r-clear"
            aria-label="Borrar búsqueda"
            onClick={() => {
              set('');
              pick(-1);
              ref.current?.focus();
              if (initial) onGo({ key: 'q', label: '', value: '', kind: '' });
            }}
          >
            <X size={17} />
          </button>
        )}
        <button type="submit" className="r-btn" aria-label="Buscar">
          <Search size={18} />
          <span>Buscar</span>
        </button>
      </form>
      {visible && (
        <div className="r-suggest" id="r-suggestions" role="listbox" aria-label="Sugerencias">
          {suggestions.map((s, i) => (
            <button
              type="button"
              key={s.key + s.value}
              role="option"
              id={'sug-' + i}
              aria-selected={i === active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => go(s)}
            >
              {s.key === 'cuerpo' ? <GraduationCap size={17} /> : <MapPin size={16} />}
              {s.label}
              <small>{s.kind}</small>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Atlas({
  initial = '',
  items = records,
  onArea,
}: {
  initial?: string;
  items?: Process[];
  onArea?: (name: string) => void;
}) {
  const [selected, select] = useState(initial),
    [hover, peek] = useState('');
  const totals = useMemo(() => {
    const m = new Map<string, number>();
    items.forEach((p) => m.set(territoryOf(p), (m.get(territoryOf(p)) || 0) + 1));
    return m;
  }, [items]);
  const current = hover && (!onArea || totals.get(hover)) ? hover : selected;
  const choose = (name: string) => {
    if (onArea) {
      if (!totals.get(name) && name !== selected) return;
      onArea(name);
      return;
    }
    select(name);
  };
  const tone = (n: number) =>
    n >= 100
      ? '#009970'
      : n >= 60
        ? '#20b58a'
        : n >= 35
          ? '#52c9a4'
          : n >= 15
            ? '#81dcb8'
            : n
              ? '#adeace'
              : '#d6e8e2';
  return (
    <section className="r-atlas" aria-label="Mapa de fichas por comunidad autónoma">
      <svg
        className="r-spain"
        viewBox="11 5 630 520"
        role="group"
        aria-label="España, selecciona una comunidad o ciudad autónoma"
      >
        <desc>
          El número indica fichas, no plazas abiertas. Canarias, Ceuta y Melilla aparecen en posición
          adaptada.
        </desc>
        <g className="r-land">
          {shapes.map((s) => (
            <path
              key={s.code}
              d={s.path}
              fill={current === s.name ? '#075a4f' : tone(totals.get(s.name) || 0)}
              stroke="white"
              strokeWidth="2"
              strokeLinejoin="round"
              onMouseEnter={() => peek(s.name)}
              onMouseLeave={() => peek('')}
              onClick={() => choose(s.name)}
            />
          ))}
        </g>
        <path
          d="M25 511V436Q25 427 35 427H186Q196 427 196 437V511"
          stroke="#90bdb3"
          strokeWidth="1.5"
          strokeDasharray="4 5"
          fill="none"
        />
        {shapes.map((s) => {
          const [x, y] = coordinates[s.code],
            n = totals.get(s.name) || 0;
          const mini = +s.code > 17;
          return (
            <g
              key={s.code}
              transform={'translate(' + x + ' ' + y + ')'}
              className={'r-point' + (current === s.name ? ' chosen' : '')}
              role="button"
              aria-label={s.name + ': ' + count(n)}
              aria-pressed={selected === s.name}
              aria-disabled={!!onArea && !n}
              tabIndex={onArea && !n ? -1 : 0}
              onFocus={() => peek(s.name)}
              onBlur={() => peek('')}
              onMouseEnter={() => peek(s.name)}
              onMouseLeave={() => peek('')}
              onClick={() => choose(s.name)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  choose(s.name);
                }
              }}
            >
              <circle r="23" fill="transparent" />
              <rect x={n < 100 ? -19 : -24} y="-16" height="32" width={n < 100 ? 38 : 48} rx="16" />
              <text textAnchor="middle" y="6">
                {records.length ? n : '·'}
              </text>
              {mini && (
                <text className="r-city" y="34" textAnchor="middle">
                  {s.name}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <div className="r-atlas-label" aria-live="polite">
        {selected && !onArea ? (
          <Link className="r-btn" to={hrefFor({ ccaa: selected })}>
            <MapPin size={16} />
            {selected} · Ver {count(totals.get(selected) || 0)}
          </Link>
        ) : hover ? (
          <span>
            <MapPin size={16} />
            {hover} · {count(totals.get(hover) || 0)}
          </span>
        ) : (
          <span>
            <MousePointerClick size={17} />
            {onArea
              ? 'Elige una comunidad para filtrar la lista'
              : 'Selecciona una comunidad para ver sus fichas'}
          </span>
        )}
      </div>
    </section>
  );
}

function Save({ p, full = false }: { p: Process; full?: boolean }) {
  const { saved, toggle } = useSite();
  const on = saved.includes(p.id);
  return (
    <button
      className={'r-save' + (full ? ' full' : '')}
      aria-label={(on ? 'Quitar de guardadas: ' : 'Guardar: ') + p.category + ' · ' + p.organism}
      aria-pressed={on}
      title={on ? 'Quitar de guardadas' : 'Guardar ficha'}
      onClick={() => {
        if (on) clearReview(p.id);
        toggle(p.id);
      }}
    >
      <Bookmark size={19} fill={on ? 'currentColor' : 'none'} />
      {full && (on ? 'Guardada' : 'Guardar')}
    </button>
  );
}
function Compare({ p }: { p: Process }) {
  const { compared, compare } = useSite();
  const on = compared.includes(p.id);
  return !on && compared.length >= 3 ? (
    <Link className="r-compare" to="/comparar">
      Comparar (3/3)
    </Link>
  ) : (
    <button className="r-compare" aria-pressed={on} onClick={() => compare(p.id)}>
      {on ? <Check size={16} /> : <GitCompareArrows size={16} />}
      {on ? 'En comparador' : 'Comparar'}
    </button>
  );
}
function Tag({ p }: { p: Process }) {
  return (
    <span className={'r-tag' + (offer(p) ? ' offer' : '')}>
      <i />
      {offer(p) ? 'Oferta' : p.processKind === 'bolsa' ? 'Bolsa con examen' : 'Convocatoria'}
    </span>
  );
}
function DocumentLink({ href, label }: { href: string; label: string }) {
  return (
    <a className="r-doc" href={href} target="_blank" rel="noreferrer">
      <FileText size={16} />
      {label === 'Bases en boletín' ? (
        <span>
          Bases<span className="r-long"> en boletín</span>
        </span>
      ) : label === 'Fuente oficial' ? (
        <span>
          Fuente<span className="r-long"> oficial</span>
        </span>
      ) : (
        label
      )}
      <ExternalLink size={14} />
    </a>
  );
}
function Card({ p, locate, selected = false }: { p: Process; locate?: () => void; selected?: boolean }) {
  const loc = useLocation();
  const doc = p.guide
    ? { label: 'Temario' + (p.guide.page ? ' · p. ' + p.guide.page : ''), href: p.guide.program }
    : p.windowReview && isApplicationOpen(p)
      ? { label: 'Ver plazo', href: p.windowReview.source }
      : links(p)[0];
  return (
    <article id={'ficha-' + p.id} className={'r-card' + (selected ? ' targeted' : '')}>
      <div className="r-meta">
        <Tag p={p} />
        {p.published && <span>{p.published}</span>}
        <Save p={p} />
      </div>
      <h3>
        <Link to={processPath(p)} state={{ back: loc.pathname + loc.search, at: p.id }}>
          <strong>{seats(p)}</strong>
          {p.processKind === 'bolsa' || !p.seats ? ' · ' : ' de '}
          {p.category}
        </Link>
      </h3>
      <div className="r-org">
        <Building2 size={16} />
        {p.organism}
      </div>
      <div className="r-context">
        {locate ? (
          <button onClick={locate}>
            <MapPin size={15} />
            {where(p)}
          </button>
        ) : (
          <span>
            <MapPin size={15} />
            {where(p)}
          </span>
        )}
        {accessKind(p) !== 'pendiente' && <span className="r-turn">{p.access}</span>}
        {!pointFor(p) && <span>{reach(p)}</span>}
        <span className={isApplicationOpen(p) ? 'open' : ''}>
          <CalendarDays size={15} />
          {closingText(p)}
        </span>
      </div>
      {p.guide?.allocation && <p className="r-allocation">{p.guide.allocation}</p>}
      <div className="r-bar">
        <Compare p={p} />
        {doc && <DocumentLink {...doc} />}
        <Link className="r-more" to={processPath(p)} state={{ back: loc.pathname + loc.search, at: p.id }}>
          Ver ficha
          <ChevronRight size={16} />
        </Link>
      </div>
    </article>
  );
}
function CatalogState({ status }: { status: CatalogueState }) {
  if (status.status === 'error')
    return (
      <div className="r-load" role="alert">
        {status.hasData
          ? 'No se ha podido actualizar. Sigues viendo la última consulta.'
          : 'No se ha podido cargar el catálogo.'}{' '}
        <button className="r-btn" onClick={() => approvedClient.refresh()}>
          Reintentar
        </button>
      </div>
    );
  if (status.hasData) return <div className="r-load">No hay fichas disponibles en este momento.</div>;
  return (
    <div className="r-load" role="status">
      <span className="r-live" /> Cargando fichas…
    </div>
  );
}

function Home({ status }: { status: CatalogueState }) {
  const nav = useNavigate(),
    [tab, view] = useState('');
  const date = useMadridDay();
  const active = useMemo(
    () => radarResults(new URLSearchParams('plazo=abierto&orden=cierre')),
    [date, records],
  );
  const choice = !active.length && tab !== 'oferta' ? 'todas' : tab || 'abierto';
  const latest = (
    choice === 'abierto'
      ? active
      : choice === 'libre' || choice === 'interna'
        ? active.filter((p) => accessKind(p) === choice)
        : records.filter((p) => choice === 'todas' || p.type === choice).sort(byNewest)
  ).slice(0, 3);
  const target =
    choice === 'todas'
      ? '/convocatorias'
      : choice === 'oferta'
        ? hrefFor({ tipo: 'oferta' })
        : hrefFor({ plazo: 'abierto', orden: 'cierre', ...(choice !== 'abierto' ? { acceso: choice } : {}) });
  return (
    <>
      <section className="r-hero">
        <div className="r-wrap">
          <div className="r-hero-copy">
            <div className="r-kicker">
              <span className="r-live" />
              {records.length ? count(records.length) + ' de empleo público' : 'Empleo público en España'}
            </div>
            <h1>
              Tu oposición,
              <br />
              <em>más cerca.</em>
            </h1>
            <p>
              Encuentra plazas de Administrativo y Auxiliar Administrativo, compara convocatorias y consulta
              las bases oficiales.
            </p>
            <Finder onGo={(s) => nav(s.value ? hrefFor({ [s.key]: s.value }) : '/convocatorias')} />
            <div className="r-quick">
              {active.length > 0 ? (
                <Link className="r-hot" to={hrefFor({ plazo: 'abierto', orden: 'cierre' })}>
                  <CalendarDays size={15} />
                  {active.length} en plazo
                </Link>
              ) : (
                <span>Explora</span>
              )}
              {['Madrid', 'Andalucía', 'Cataluña'].map((name) => (
                <Link key={name} to={hrefFor({ ccaa: regionName(name) })}>
                  {name}
                </Link>
              ))}
            </div>
          </div>
          <Atlas />
        </div>
      </section>
      <div className="r-wrap r-latest">
        <div className="r-row">
          <h2>{active.length ? '¿Dónde me puedo presentar?' : 'Últimas publicaciones'}</h2>
          <Link to={target}>
            Ver todas
            <ChevronRight size={18} />
          </Link>
        </div>
        <div className="r-tabs">
          {[
            ...(active.length
              ? [
                  ['abierto', 'En plazo · ' + active.length],
                  ...[
                    ['libre', 'Turno libre'],
                    ['interna', 'Promoción interna'],
                  ].filter(([key]) => active.some((p) => accessKind(p) === key)),
                ]
              : []),
            ['oferta', 'Ofertas'],
            ['todas', 'Todas'],
          ].map(([value, label]) => (
            <button key={value} aria-pressed={choice === value} onClick={() => view(value)}>
              {label}
            </button>
          ))}
        </div>
        {latest.length ? (
          <div className="r-grid">
            {latest.map((p) => (
              <Card p={p} key={p.id} />
            ))}
          </div>
        ) : records.length ? (
          <p>No hay publicaciones de este tipo.</p>
        ) : (
          <CatalogState status={status} />
        )}
      </div>
      <section className="r-wrap r-guides">
        <h2>¿Qué oposición quieres preparar?</h2>
        <div>
          {bodyGuides.map((g) => (
            <Link key={g.slug} to={bodyGuidePath(g)}>
              <b>{g.group}</b>
              <div>
                <h3>{g.title}</h3>
                <span>Requisitos, pruebas y temario</span>
              </div>
              <ChevronRight size={19} />
            </Link>
          ))}
        </div>
      </section>
    </>
  );
}
const filters: Record<string, readonly (readonly string[])[]> = {
  cuerpo: [
    ['administrativo', 'Administrativo'],
    ['auxiliar-administrativo', 'Auxiliar administrativo'],
  ],
  tipo: [
    ['convocatoria', 'Convocatoria'],
    ['oferta', 'Oferta'],
  ],
  acceso: [
    ['libre', 'Turno libre'],
    ['interna', 'Promoción interna'],
    ['pendiente', 'Acceso sin confirmar'],
  ],
  grupo: [
    ['1', '1 a 5 plazas'],
    ['2', '6 a 19 plazas'],
    ['3', '20 plazas o más'],
  ],
  escala: [['territorio', 'Por comunidad']],
  cobertura: [['territorial', 'Otros ámbitos']],
  plazo: [
    ['pendiente', 'Cierre pendiente de confirmar'],
    ['abierto', 'Inscripción abierta'],
    ['cerrado', 'Plazo cerrado'],
    ['verificar', 'Por confirmar'],
  ],
  organismo: institutionOptions,
  ambito: scopeOptions,
  orden: [
    ['plazas', 'Más plazas'],
    ['cierre', 'Fecha de cierre'],
  ],
};
const hasProgram = (p: Process) => p.documents.some((d) => d.label === 'Temario' && d.links.length > 0);
const hasBases = (p: Process) => p.documents.some((d) => d.label === 'Bases' && d.links.length > 0);
const formatFilter = (key: string, v: string) =>
  filters[key]?.find((o) => o[0] === v)?.[1] ||
  (
    {
      zona: 'Zona dibujada',
      vista: 'Área del mapa',
      bases: 'Con bases',
      temario: 'Con temario',
      bolsa: 'Bolsas con examen',
    } as Record<string, string>
  )[key] ||
  v;
const options = (a: string[]) => a.map((v) => [v, v]);
const unique = (a: string[]) => [...new Set(a.filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
export function radarResults(params: URLSearchParams) {
  const next = new URLSearchParams(params),
    ccaa = next.get('ccaa'),
    province = next.get('provincia');
  next.delete('ccaa');
  const region = ccaa && (regionName(ccaa) || ccaa);
  if (province) next.set('provincia', provinceName(province) || province);
  const today = todayMadrid();
  const term = next.get('q') || '';
  const alias = regionName(term);
  if (alias) next.delete('q');
  return discoveryResults(filterRecords(next), next).filter((p) => {
    if ((region && territoryOf(p) !== region) || (alias && territoryOf(p) !== alias)) return false;
    if (next.get('cobertura') === 'territorial' && pointFor(p)) return false;
    if (next.get('temario') && !hasProgram(p)) return false;
    if ((next.get('bases') && !hasBases(p)) || (next.get('bolsa') && p.processKind !== 'bolsa')) return false;
    switch (next.get('plazo')) {
      case 'pendiente':
        return (
          !offer(p) &&
          p.applicationStatus === 'unverified' &&
          (isApplicationOpen(p) ? !deadline(p) : !!deadline(p) && deadline(p)! >= today)
        );
      case 'abierto':
        return isApplicationOpen(p);
      case 'cerrado':
        return summary(p) === 'Plazo cerrado';
      case 'verificar':
        return summary(p) === 'Plazo por confirmar';
      default:
        return true;
    }
  });
}
function Explorer() {
  const [params, write] = useSearchParams(),
    loc = useLocation();
  const get = (key: string) => params.get(key) || '';
  const [expanded, expand] = useState(false),
    [selected, select] = useState(''),
    [limit, more] = useState(12);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 760px)');
    const sync = () => setCompact(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);
  const view =
    get('modo') === 'lista' || (!get('modo') && compact && !get('zona') && !get('vista')) ? 'lista' : 'mapa';
  const date = useMadridDay();
  const base = useMemo(() => radarResults(params), [records, params, date]);
  const inPeriod = useMemo(() => {
    const others = new URLSearchParams(params);
    others.set('plazo', 'abierto');
    return geographicResults(
      radarResults(others),
      decodeZone(get('zona')),
      get('zona') ? null : decodeBounds(get('vista')),
    ).length;
  }, [records, params, date]);
  const zone = useMemo(() => decodeZone(get('zona')), [params]);
  const result = useMemo(
    () => geographicResults(base, zone, zone ? null : decodeBounds(get('vista'))),
    [base, zone, params],
  );
  const mapped = useMemo(() => result.filter((p) => pointFor(p)), [result]);
  const current = result.find((p) => p.id === selected);
  function update(changes: Record<string, string>) {
    const next = new URLSearchParams(params);
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)));
    write(next);
    select('');
    more(12);
  }
  useEffect(() => {
    const id = loc.state?.at;
    const i = result.findIndex((p) => p.id === id);
    if (!id || i < 0) return;
    more((v) => Math.max(v, i + 1));
    const frame = requestAnimationFrame(() =>
      document.getElementById('ficha-' + id)?.scrollIntoView({ block: 'center' }),
    );
    return () => cancelAnimationFrame(frame);
  }, [loc.key]);
  function change(k: string, v: string) {
    const reset =
      k === 'ccaa' ? { provincia: '', municipio: '' } : k === 'provincia' ? { municipio: '' } : {};
    update({ ...reset, [k]: v } as Record<string, string>);
  }
  const inRegion = records.filter(
    (p) => !get('ccaa') || territoryOf(p) === (regionName(get('ccaa')) || get('ccaa')),
  );
  const place = inRegion.filter(
    (p) => !get('provincia') || p.province === (provinceName(get('provincia')) || get('provincia')),
  );
  function field(k: string, name: string, opts = filters[k]) {
    return (
      <label className="r-select">
        <select aria-label={name} value={get(k)} onChange={(e) => change(k, e.target.value)}>
          <option value="">{name}</option>
          {opts.map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
        <ChevronDown size={16} />
      </label>
    );
  }
  const chips = Array.from(params.entries()).filter(
    ([k, v]) => v && !['orden', 'modo', 'q', 'escala'].includes(k),
  );
  function choose(s: Suggestion) {
    if (['ccaa', 'municipio', 'provincia'].includes(s.key))
      update({ zona: '', vista: '', ccaa: '', provincia: '', municipio: '', q: '', [s.key]: s.value });
    else update({ q: '', [s.key]: s.value });
  }
  const clear = () => {
    write(get('modo') ? 'modo=' + get('modo') : '');
    select('');
    more(12);
  };
  const showArea =
    !(zone || get('vista')) && (get('escala') === 'territorio' || (!mapped.length && !!result.length));
  const other = result.length - mapped.length;
  const nonMunicipal = get('cobertura') === 'territorial';
  const counted = result.filter((p) => territoryOf(p)).length;
  return (
    <div className="r-work">
      <div className="r-wrap">
        <div className="r-work-title">
          <h1>Convocatorias y ofertas</h1>
          <div className="r-switch" role="group" aria-label="Vista de resultados">
            {(
              [
                ['lista', 'Lista', List],
                ['mapa', 'Mapa', MapIcon],
              ] as const
            ).map(([v, name, Icon]) => (
              <button key={v} aria-pressed={view === v} onClick={() => update({ modo: v })}>
                <Icon size={16} />
                {name}
              </button>
            ))}
          </div>
        </div>
        <div className="r-tools">
          <Finder initial={get('q')} onGo={choose} compact />
          {field('cuerpo', 'Cuerpo')}
          {field('tipo', 'Publicación')}
          {field('plazo', 'Inscripción')}
          <button className="r-filters" aria-expanded={expanded} onClick={() => expand(!expanded)}>
            <SlidersHorizontal size={17} />
            Filtros{expanded && <X size={15} />}
          </button>
        </div>
        {expanded && (
          <div className="r-extra">
            <div className="r-small-filters">
              {field('cuerpo', 'Cuerpo')}
              {field('tipo', 'Publicación')}
              {field('plazo', 'Inscripción')}
            </div>
            {field('ccaa', 'Comunidad', options(regions))}
            {field('provincia', 'Provincia', options(unique(inRegion.map((p) => p.province))))}
            {field('municipio', 'Municipio', options(unique(place.map((p) => p.municipality))))}
            {field('grupo', 'N.º de plazas')}
            {field('organismo', 'Organismo')}
            {field('ambito', 'Ámbito')}
            {records.some((p) => /libre|promoci[oó]n interna/i.test(p.access)) && field('acceso', 'Acceso')}
            <label>
              <input
                type="checkbox"
                checked={!!get('bases')}
                onChange={(e) => change('bases', e.target.checked ? '1' : '')}
              />
              Con bases
            </label>
            <label>
              <input
                type="checkbox"
                checked={!!get('temario')}
                onChange={(e) => change('temario', e.target.checked ? '1' : '')}
              />
              Con temario
            </label>
            <label>
              <input
                type="checkbox"
                checked={!!get('bolsa')}
                onChange={(e) => change('bolsa', e.target.checked ? '1' : '')}
              />
              Bolsas con examen
            </label>
            <button className="r-btn" onClick={() => expand(false)}>
              Ver {count(result.length)}
            </button>
          </div>
        )}
        {(chips.length > 0 || get('q')) && (
          <div className="r-chips">
            {chips.map(([key, v]) => (
              <button key={key} onClick={() => change(key, '')}>
                {key === 'municipio' ? 'Municipio: ' : key === 'provincia' ? 'Provincia: ' : ''}
                {formatFilter(key, v)} <X size={14} />
              </button>
            ))}
            <button className="r-reset" onClick={clear}>
              Limpiar filtros
            </button>
            <Share key={loc.search} label={zone ? 'Compartir zona' : 'Compartir búsqueda'} />
          </div>
        )}
        <div className="r-counts">
          <strong role="status">{count(result.length, 'resultado')}</strong>
          <div className="r-shortcuts">
            <button
              aria-pressed={get('plazo') === 'abierto'}
              onClick={() =>
                update({
                  plazo: get('plazo') === 'abierto' ? '' : 'abierto',
                  orden: get('plazo') === 'abierto' ? '' : 'cierre',
                })
              }
            >
              <CalendarDays size={15} />
              {inPeriod ? 'En plazo · ' + inPeriod : 'En plazo'}
            </button>
            <button aria-pressed={!!get('bases')} onClick={() => change('bases', get('bases') ? '' : '1')}>
              <FileText size={15} />
              Con bases
            </button>
            <button
              aria-pressed={!!get('temario')}
              onClick={() => change('temario', get('temario') ? '' : '1')}
            >
              <GraduationCap size={16} />
              Con temario
            </button>
            {(['libre', 'interna'] as const).map((key) => (
              <button
                key={key}
                aria-pressed={get('acceso') === key}
                onClick={() => change('acceso', get('acceso') === key ? '' : key)}
              >
                {key === 'libre' ? 'Turno libre' : 'Promoción interna'}
              </button>
            ))}
          </div>
          {field('orden', 'Más recientes')}
        </div>
        {get('plazo') === 'abierto' && result.length > 0 && (
          <p className="r-evidence">
            <strong>En plazo a {day(date)}.</strong>{' '}
            {[
              [result.filter((p) => p.windowReview?.basis === 'literal').length, 'con cierre publicado'],
              [
                result.filter((p) => p.windowReview?.basis === 'computed').length,
                'con cierre calculado según las bases',
              ],
              [result.filter((p) => isApplicationOpen(p) && !deadline(p)).length, 'con cierre por confirmar'],
            ]
              .filter(([n]) => n)
              .map(([n, label]) => n + ' ' + label)
              .join(' · ')}
          </p>
        )}
        <div className={'r-results ' + view}>
          <div className="r-list">
            {result.slice(0, limit).map((p) => (
              <Card
                p={p}
                key={p.id}
                selected={p.id === selected}
                locate={
                  view === 'mapa' && !showArea && pointFor(p)
                    ? () => {
                        select(p.id);
                        if (window.innerWidth <= 900)
                          document.querySelector('.r-map')?.scrollIntoView({ block: 'start' });
                      }
                    : undefined
                }
              />
            ))}
            {result.length > limit && (
              <button className="r-next" onClick={() => more(limit + 12)}>
                Ver {Math.min(result.length - limit, 12)} más
                <ChevronDown size={17} />
              </button>
            )}
            {!result.length && (
              <div className="r-empty">
                <Search />
                <h2>No hay coincidencias</h2>
                <p>
                  {get('plazo') === 'abierto'
                    ? 'No hemos podido acreditar plazos abiertos con estos filtros. Prueba otra zona o consulta las fechas en las bases.'
                    : 'Prueba otra localidad o amplía la zona de búsqueda.'}
                </p>
                <button className="r-btn" onClick={clear}>
                  Ver todas las fichas
                </button>
              </div>
            )}
          </div>
          {view === 'mapa' && (
            <aside className="r-map">
              <div className="r-layers" role="group" aria-label="Nivel del mapa">
                <button
                  aria-pressed={!showArea}
                  disabled={!mapped.length && !nonMunicipal && !!result.length}
                  onClick={() => update({ escala: '', cobertura: '' })}
                >
                  Municipios{!nonMunicipal ? ' · ' + mapped.length : ''}
                </button>
                <button
                  aria-pressed={showArea}
                  onClick={() => update({ escala: 'territorio', zona: '', vista: '', cobertura: '' })}
                >
                  Por comunidad{!(zone || get('vista') || nonMunicipal) ? ' · ' + counted : ''}
                </button>
              </div>
              {nonMunicipal ? (
                <button
                  className="r-area-link"
                  onClick={() => update({ cobertura: '', escala: 'territorio' })}
                >
                  Incluir también las fichas municipales
                </button>
              ) : other > 0 ? (
                <button
                  className="r-area-link"
                  onClick={() =>
                    update({ cobertura: 'territorial', escala: 'territorio', zona: '', vista: '' })
                  }
                >
                  Otros ámbitos · Ver {count(other)} <ChevronRight size={14} />
                </button>
              ) : null}
              {showArea ? (
                <div className="r-area-view">
                  <Atlas
                    key={loc.search}
                    items={result}
                    initial={get('ccaa')}
                    onArea={(ccaa) =>
                      update({
                        ccaa: get('ccaa') === ccaa ? '' : ccaa,
                        provincia: '',
                        municipio: '',
                        escala: 'territorio',
                      })
                    }
                  />
                  <p>
                    {count(counted)} por comunidad. Incluye convocatorias de ámbito provincial, autonómico e
                    insular.{' '}
                    {counted < result.length &&
                      count(result.length - counted) + ' sin comunidad identificada.'}
                  </p>
                </div>
              ) : (
                <>
                  <GeoSearchMap
                    items={mapped}
                    zone={zone}
                    selected={selected}
                    onSelect={select}
                    onZone={(a) => update({ zona: a ? encodeZone(a) : '', vista: '' })}
                    onView={(b) => update({ zona: '', vista: b.map((v) => v.toFixed(5)).join(',') })}
                    fitKey={base.map((p) => p.id).join('|') + get('zona') + get('vista')}
                  />
                  {current && (
                    <div className="r-mini">
                      <div>
                        <strong>
                          {seats(current)} · {current.category}
                        </strong>
                        <span>
                          {where(current)} · {summary(current)}
                        </span>
                      </div>
                      <Link
                        to={processPath(current)}
                        state={{ back: loc.pathname + loc.search, at: current.id }}
                      >
                        Ver ficha
                      </Link>
                      <button aria-label="Cerrar ficha del mapa" onClick={() => select('')}>
                        <X size={17} />
                      </button>
                    </div>
                  )}
                  <p>
                    {count(mapped.length)} con referencia municipal, no sede de examen. Al dibujar solo se
                    incluyen fichas con punto.
                    {(zone || get('vista')) && (
                      <button
                        className="r-area-link"
                        onClick={() => update({ zona: '', vista: '', escala: 'territorio' })}
                      >
                        Ampliar a todos los ámbitos
                      </button>
                    )}
                  </p>
                </>
              )}
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}

function Places() {
  const [params, write] = useSearchParams();
  const nav = useNavigate();
  const active = regionName(params.get('ccaa') || '');
  const subset = records.filter((p) => territoryOf(p) === active);
  const towns = unique(subset.map((p) => p.municipality));
  return (
    <section className="r-wrap r-page">
      <h1>Oposiciones por localidad</h1>
      <p>Elige una comunidad o busca directamente tu municipio.</p>
      <Finder compact onGo={(s) => nav(hrefFor({ [s.key]: s.value }))} />
      <div className="r-places">
        <div className="r-directory">
          {shapes.map(({ name }) => (
            <button key={name} aria-pressed={active === name} onClick={() => write({ ccaa: name })}>
              {name}
              <small>{records.filter((p) => territoryOf(p) === name).length}</small>
            </button>
          ))}
        </div>
        {active ? (
          <div className="r-towns">
            <h2>{active}</h2>
            <Link className="r-btn" to={hrefFor({ ccaa: active })}>
              Ver {count(subset.length)}
            </Link>
            {subset.length > 0 && (
              <Link className="r-place-link" to={'/oposiciones/' + regionSlug(active)}>
                Resumen de {active} <ChevronRight size={16} />
              </Link>
            )}
            <div>
              {towns.map((t) => (
                <Link key={t} to={'/oposiciones/' + regionSlug(active) + '/' + slug(t)}>
                  {t}
                  <ChevronRight size={15} />
                </Link>
              ))}
            </div>
          </div>
        ) : (
          <Atlas />
        )}
      </div>
    </section>
  );
}
function PlaceRoute() {
  const { regionSlug: r, city, body } = useParams();
  const region = regions.find((s) => regionSlug(s) === r || slug(s) === r);
  const town =
    city && records.find((p) => territoryOf(p) === region && slug(p.municipality) === city)?.municipality;
  if (!region || (city && !town) || (body && !['administrativo', 'auxiliar-administrativo'].includes(body)))
    return <Places />;
  const target = { ccaa: region, ...(town ? { municipio: town } : {}), ...(body ? { cuerpo: body } : {}) };
  const rows = records.filter(
    (p) => territoryOf(p) === region && (!town || p.municipality === town) && (!body || family(p) === body),
  );
  const open = rows.filter((p) => isApplicationOpen(p)).sort(byClose);
  const offers = rows.filter(offer);
  const top = open.length ? open : [...rows].sort(byNewest);
  const place = town || region;
  const neighbour = town
    ? records
        .filter(
          (p) =>
            territoryOf(p) === region &&
            p.municipality !== town &&
            isApplicationOpen(p) &&
            accessKind(p) === 'libre' &&
            (!body || family(p) === body),
        )
        .sort(byClose)
    : [];
  return (
    <section className="r-wrap r-page r-place">
      <Link
        className="r-back"
        to={town ? '/oposiciones/' + regionSlug(region) : '/localidades?ccaa=' + encodeURIComponent(region)}
      >
        <ChevronLeft size={16} />
        {town ? region : 'Localidades'}
      </Link>
      <h1>
        {body ? familyLabel(body) : 'Oposiciones administrativas'} en {place}
      </h1>
      <p>
        {count(rows.length)} en el catálogo a {day(todayMadrid())}. Una oferta anuncia plazas, pero no abre
        por sí sola el plazo de inscripción.
      </p>
      <div className="r-local-counts">
        {[
          [rows.length, 'Todas las fichas', {}],
          [open.length, 'En plazo', { plazo: 'abierto', orden: 'cierre' }],
          [offers.length, 'Ofertas', { tipo: 'oferta' }],
        ].map(([n, label, q]) => (
          <Link
            key={String(label)}
            to={hrefFor({ ...target, ...(q as Record<string, string>), modo: 'lista' })}
          >
            <b>{String(n)}</b>
            {String(label)}
            <ChevronRight size={17} />
          </Link>
        ))}
      </div>
      <h2>{open.length ? 'Inscripción abierta' : 'Últimas publicaciones'}</h2>
      {!open.length && <p>No hay inscripciones abiertas verificadas para esta selección.</p>}
      <div className="r-grid">
        {top.slice(0, 3).map((p) => (
          <Card p={p} key={p.id} />
        ))}
      </div>
      <Link className="r-btn" to={hrefFor({ ...target, modo: 'lista' })}>
        Ver {count(rows.length)} en el buscador
      </Link>
      {!!neighbour.length && (
        <>
          <h2>Otras opciones de turno libre en {region}</h2>
          <div className="r-grid">
            {neighbour.slice(0, 3).map((p) => (
              <Card p={p} key={p.id} />
            ))}
          </div>
        </>
      )}
      {!town && (
        <>
          <h2>Explora por municipio</h2>
          <div className="r-town-links">
            {unique(rows.map((p) => p.municipality)).map((t) => (
              <Link key={t} to={'/oposiciones/' + regionSlug(region) + '/' + slug(t)}>
                {t}
              </Link>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
const byClose = (a: Process, b: Process) =>
  (deadline(a) || '9999').localeCompare(deadline(b) || '9999') || byNewest(a, b);
function alternatives(p: Process) {
  const rank = (q: Process) =>
    p.province && q.province === p.province ? 0 : territoryOf(p) === territoryOf(q) ? 1 : 2;
  return records
    .filter(
      (q) => q.id !== p.id && family(q) === family(p) && accessKind(q) === 'libre' && isApplicationOpen(q),
    )
    .sort((a, b) => rank(a) - rank(b) || byClose(a, b))
    .slice(0, 3);
}
function Checklist({ p }: { p: Process }) {
  const key = 'oporadar-tareas-' + p.id;
  const steps = offer(p)
    ? ['He revisado la oferta', 'He localizado dónde se publicará la convocatoria']
    : summary(p) === 'Plazo cerrado'
      ? [
          'He comprobado el cierre del plazo',
          'He revisado las listas de admisión',
          'He consultado la fecha de examen',
        ]
      : [
          'He leído las bases y los requisitos',
          'He confirmado el plazo en la fuente oficial',
          'He revisado cómo presentar la solicitud',
        ];
  const [done, set] = useState<string[]>([]);
  useEffect(() => {
    try {
      const a = JSON.parse(localStorage.getItem(key) || '[]');
      if (Array.isArray(a)) set(a.filter((s) => steps.includes(s)));
    } catch {
      /* optional */
    }
  }, [key]);
  function flip(s: string) {
    const next = done.includes(s) ? done.filter((v) => v !== s) : [...done, s];
    set(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* optional */
    }
  }
  return (
    <section className="r-check">
      <div className="r-row">
        <h2>Mis pasos</h2>
        <b>
          {done.length}/{steps.length}
        </b>
      </div>
      <progress value={done.length} max={steps.length} aria-label="Pasos completados" />
      {steps.map((s) => (
        <label key={s}>
          <input type="checkbox" checked={done.includes(s)} onChange={() => flip(s)} />
          {s}
        </label>
      ))}
      <small>Solo en este navegador. Marcar los pasos no envía una solicitud.</small>
    </section>
  );
}
function Share({ label = 'Copiar enlace' }: { label?: string }) {
  const [copy, set] = useState('');
  useEffect(() => {
    if (copy !== 'Enlace copiado') return;
    const id = window.setTimeout(() => set(''), 3000);
    return () => window.clearTimeout(id);
  }, [copy]);
  if (copy.startsWith('http'))
    return (
      <input
        className="r-url"
        readOnly
        aria-label="Selecciona y copia este enlace"
        autoFocus
        value={copy}
        onFocus={(e) => e.target.select()}
        onBlur={() => set('')}
      />
    );
  return (
    <button
      aria-live="polite"
      className="r-share"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(location.href);
          set('Enlace copiado');
        } catch {
          set(location.href);
        }
      }}
    >
      <Copy size={16} />
      {copy || label}
    </button>
  );
}

function Detail() {
  const { processSlug } = useParams(),
    loc = useLocation();
  const p = records.find((p) => processPath(p) === '/convocatorias/' + processSlug);
  const back =
    typeof loc.state?.back === 'string' &&
    /^\/(?:convocatorias|guardadas|comparar|oposiciones)(?:\?|\/|$)/.test(loc.state.back)
      ? loc.state.back
      : '/convocatorias';
  if (!p)
    return (
      <div className="r-empty">
        <h1>Ficha no disponible</h1>
        <Link className="r-btn" to={back}>
          Volver al buscador
        </Link>
      </div>
    );
  const sources = links(p),
    activeAlternatives = alternatives(p),
    next = activeAlternatives.length ? activeAlternatives : relatedProcesses(p),
    end = deadline(p),
    closed = summary(p) === 'Plazo cerrado';
  const facts = [
    [p.windowReview ? 'Publicación oficial' : 'Fecha del registro', p.published || 'Sin fecha'],
    ['Plazas', seats(p)],
    ['Localización', where(p)],
    ['Acceso', !p.access || /verificar|no disponible/i.test(p.access) ? 'Consultar las bases' : p.access],
    ...(!p.guide ? [['Titulación', detailFor(p).qualification?.value || 'Consultar las bases']] : []),
    [
      'Examen',
      p.examDate
        ? day(p.examDate)
        : /pendiente|no disponible/i.test(p.exam || '')
          ? 'Sin fecha confirmada'
          : p.exam,
    ],
  ];
  return (
    <div className="r-wrap r-page">
      <Link to={back} state={{ at: p.id }} className="r-back">
        <ChevronLeft size={17} />
        Volver{' '}
        {back.startsWith('/guardadas')
          ? 'a guardadas'
          : back.startsWith('/comparar')
            ? 'al comparador'
            : back.startsWith('/oposiciones')
              ? 'a la zona'
              : 'al buscador'}
      </Link>
      <div className="r-detail">
        <div>
          <div className="r-meta">
            <Tag p={p} />
            <span>{p.id}</span>
            {accessKind(p) !== 'pendiente' && <strong>{p.access}</strong>}
          </div>
          <h1>
            {seats(p)}
            {p.processKind === 'bolsa' || !p.seats ? ' · ' : ' de '}
            {p.category}
          </h1>
          <p className="r-org">
            <Building2 size={19} />
            {p.organism}
          </p>
          {p.guide?.allocation && <p className="r-allocation">{p.guide.allocation}</p>}
          <div className="r-actions">
            <Save full p={p} />
            <Compare p={p} />
            <Share key={p.id} />
          </div>
          <section className="r-deadline">
            <CalendarDays />
            <div>
              <h2>{summary(p)}</h2>
              {!offer(p) && end && (
                <b>
                  {p.windowReview?.basis === 'computed'
                    ? 'Desde el ' + day(p.applicationStart) + ' · Cierre previsto: '
                    : p.applicationStart
                      ? 'Del ' + day(p.applicationStart) + ' al '
                      : 'Fin registrado: '}
                  {day(end)}
                </b>
              )}
              {p.windowReview ? (
                <>
                  {!end && <b>Desde el {day(p.applicationStart)} · Cierre por confirmar</b>}
                  <p>{p.windowReview.note}</p>
                  <a className="r-source-link" target="_blank" rel="noreferrer" href={p.windowReview.source}>
                    Consultar el plazo oficial <ExternalLink size={15} />
                  </a>
                  <small>Revisión documental: 15/12/2026</small>
                  <CalendarLink p={p} />
                </>
              ) : (
                <p>
                  {offer(p)
                    ? 'Esta oferta anuncia plazas. Busca la convocatoria antes de presentar tu solicitud.'
                    : closed
                      ? 'El proceso puede seguir en curso. Consulta las listas, los exámenes y las resoluciones del organismo.'
                      : isApplicationOpen(p)
                        ? 'Comprueba las condiciones y posibles cambios antes de inscribirte.'
                        : 'Confirma las fechas y posibles rectificaciones en la publicación oficial antes de inscribirte.'}
                </p>
              )}
            </div>
          </section>
          <ApplicationGuide p={p} />
          {(!p.guide || sources.length > 0) && (
            <section className="r-sources" id="documentos">
              <h2>Documentos oficiales</h2>
              {sources.map(({ href, label }) => (
                <a target="_blank" rel="noreferrer" key={href} href={href}>
                  <FileText size={22} />
                  <div>
                    <b>{label}</b>
                    <small>{new URL(href).hostname}</small>
                  </div>
                  <ExternalLink size={17} />
                </a>
              ))}
              {!sources.length && (
                <p>No hay enlaces publicados en esta ficha. Consulta el portal de empleo de {p.organism}.</p>
              )}
              {!offer(p) && !hasBases(p) && sources.length > 0 && (
                <small>Sin enlace directo a las bases. Comprueba los documentos del organismo.</small>
              )}
            </section>
          )}
          <h2>Datos del proceso</h2>
          <dl className="r-facts">
            {facts.map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {!p.windowReview && <DeadlineCalendar key={p.id} process={p} />}
        </div>
        <aside>
          <Checklist key={p.id + summary(p)} p={p} />
          <StudyGuide p={p} />
          <div className="r-study">
            <GraduationCap size={26} />
            <h2>Prepara tu oposición</h2>
            <p>Consulta con Supera qué formación se adapta a este proceso.</p>
            <a className="r-btn" href={trainingUrl} target="_blank" rel="noreferrer">
              Ver formación en Supera
            </a>
          </div>
        </aside>
      </div>
      {next.length > 0 && (
        <section className="r-related">
          <h2>
            {activeAlternatives.length
              ? 'Turno libre en plazo · ' + familyLabel(family(p))
              : 'También te puede interesar'}
          </h2>
          <div className="r-grid">
            {next.map((row) => (
              <Card p={row} key={row.id} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
function Personal({ compare = false }: { compare?: boolean }) {
  const { compared, saved, clearCompared, compare: remove } = useSite();
  const list = (compare ? compared : saved)
    .map((id) => records.find((p) => p.id === id))
    .filter((p): p is Process => !!p);
  const [diff, only] = useState(false);
  const rows: [string, (p: Process) => string][] = [
    ['Proceso', (p) => (offer(p) ? 'Oferta' : 'Convocatoria')],
    ['Categoría', (p) => p.category],
    ['Plazas', seats],
    ['Lugar', where],
    ['Inscripción', summary],
    [
      'Cierre',
      (p) =>
        offer(p)
          ? 'No aplica'
          : deadline(p)
            ? day(deadline(p)) + (p.windowReview?.basis === 'computed' ? ' (previsto)' : '')
            : 'Por confirmar',
    ],
    ['Publicación', (p) => p.published || 'Sin fecha'],
    ['Acceso', (p) => p.access || 'Consultar bases'],
    ['Examen', (p) => day(p.examDate) || 'Por confirmar'],
    [
      'Requisitos',
      (p) => p.guide?.qualification || detailFor(p).qualification?.value || 'Consultar las bases',
    ],
    ['Tasa', (p) => p.guide?.fee || 'Consultar las bases'],
    ['Distribución', (p) => p.guide?.allocation || 'Consultar las bases'],
    ['Temario', (p) => (hasProgram(p) ? 'Disponible' : 'Sin enlace directo')],
    ['Bases', (p) => (hasBases(p) ? 'Disponibles' : 'Sin enlace directo')],
  ];
  return (
    <section className="r-wrap r-page">
      <div className="r-row">
        <h1>{compare ? 'Comparar fichas' : 'Mis guardadas'}</h1>
        <Link to="/convocatorias">
          {compare && list.length < 3 ? 'Añadir ficha' : 'Ir al buscador'}
          <ChevronRight size={17} />
        </Link>
      </div>
      <p>
        {compare
          ? 'Compara hasta tres procesos. Confirma los plazos en los documentos oficiales.'
          : 'Tus fichas se guardan en este navegador.'}
      </p>
      {!compare && list.length > 0 && <SavedUpdates rows={list} />}
      {!list.length ? (
        <div className="r-empty">
          {compare ? <GitCompareArrows /> : <Bookmark />}
          <h2>{compare ? 'Elige las fichas que quieres comparar' : 'Aún no has guardado ninguna ficha'}</h2>
          <p>
            {compare
              ? 'Pulsa «Comparar» en los resultados para verlos aquí.'
              : 'Pulsa el marcador de una ficha para volver aquí más tarde.'}
          </p>
          <Link className="r-btn" to="/convocatorias">
            Explorar convocatorias
          </Link>
        </div>
      ) : compare ? (
        <>
          <div className="r-row">
            <label>
              <input
                checked={diff}
                type="checkbox"
                disabled={list.length < 2}
                onChange={(e) => only(e.target.checked)}
              />{' '}
              Solo diferencias
            </label>
            <button onClick={clearCompared}>Vaciar comparador</button>
          </div>
          <div className="r-table">
            <table>
              <thead>
                <tr>
                  <th>Organismo</th>
                  {list.map((p) => (
                    <th key={p.id}>
                      <button aria-label={'Quitar ' + p.id} onClick={() => remove(p.id)}>
                        <X size={16} />
                      </button>
                      <Link to={processPath(p)} state={{ back: '/comparar' }}>
                        {p.organism} · {p.category}
                      </Link>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map(([name, render]) => {
                  const values = list.map(render),
                    different = new Set(values).size > 1;
                  return diff && list.length > 1 && !different ? null : (
                    <tr key={name} className={different ? 'different' : ''}>
                      <th>{name}</th>
                      {values.map((v, i) => (
                        <td key={list[i].id}>{v}</td>
                      ))}
                    </tr>
                  );
                })}
                <tr>
                  <th>Documentos</th>
                  {list.map((p) => (
                    <td key={p.id}>
                      {(p.guide
                        ? [
                            { label: 'Bases', href: p.guide.bases },
                            {
                              label: 'Temario' + (p.guide.page ? ' · p. ' + p.guide.page : ''),
                              href: p.guide.program,
                            },
                          ]
                        : links(p).slice(0, 2)
                      ).map((d) => (
                        <DocumentLink {...d} key={d.label + d.href} />
                      ))}
                      <Link to={processPath(p)} state={{ back: '/comparar' }}>
                        Ver ficha
                      </Link>
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="r-grid">
          {list.map((p) => (
            <Card key={p.id} p={p} />
          ))}
        </div>
      )}
    </section>
  );
}
function Footer({ status }: { status: CatalogueState }) {
  const [refreshing, setRefreshing] = useState(false);
  async function refresh() {
    setRefreshing(true);
    try {
      await approvedClient.refresh();
    } finally {
      setRefreshing(false);
    }
  }

  return (
    <footer className="r-foot">
      <div className="r-wrap">
        <div>
          <Link to="/">
            <img src="/brand/oporadar.png" width="166" alt="OpoRadar" />
          </Link>
          <p>Contrasta siempre las fechas y los requisitos en la publicación oficial.</p>
          {status.lastSuccess && (
            <div className="r-sync" role="status">
              Última consulta:{' '}
              {new Date(status.lastSuccess).toLocaleString('es-ES', { timeZone: 'Europe/Madrid' })}
              <button onClick={refresh} disabled={refreshing}>
                {refreshing ? 'Actualizando…' : 'Actualizar catálogo'}
              </button>
            </div>
          )}
        </div>
        <div>
          <b>Encuentra tu plaza</b>
          <Link to="/convocatorias">Convocatorias y ofertas</Link>
          <Link to="/localidades">Por localidad</Link>
          <Link to="/guardadas">Guardadas</Link>
          <Link to="/comparar">Comparador</Link>
        </div>
        <div>
          <b>Prepara tu oposición</b>
          <Link to="/oposiciones-locales">Administrativo y Auxiliar</Link>
          <Link to="/alternativas-age">Alternativas a la AGE</Link>
          <Link to="/guias">Guías prácticas</Link>
          <Link to="/superadmin">Superadmin</Link>
        </div>
        <div>
          <b>
            <a href="#preguntas-frecuentes">Preguntas frecuentes</a>
          </b>
          <Link to="/guias/oferta-o-convocatoria">¿Oferta o convocatoria?</Link>
          <Link to="/guias/leer-bases-oposicion-local">¿Cómo leo las bases?</Link>
          <a href="/licenses/territories.txt">Créditos del mapa</a>
        </div>
      </div>
    </footer>
  );
}
export function Radar({ status, secondary }: { status: CatalogueState; secondary: ReactNode }) {
  useMadridDay();
  useSavedBaseline();
  const { pathname } = useLocation();
  const page = pathname.replace(/\/$/, '') || '/';
  const gated = (node: ReactNode) => (records.length ? node : <CatalogState status={status} />);
  const external =
    /^\/(?:guias|oposiciones-locales|superadmin|alternativas-age)(?:\/|$)/.test(page) ||
    bodyGuides.some((g) => bodyGuidePath(g) === page);
  return (
    <div className="r-site">
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <Header />
      {status.status === 'error' && status.hasData && <CatalogState status={status} />}
      <main id="contenido">
        {external ? (
          secondary
        ) : (
          <Routes>
            <Route path="/" element={<Home status={status} />} />
            <Route path="/convocatorias" element={gated(<Explorer />)} />
            <Route path="/convocatorias/:processSlug" element={gated(<Detail />)} />
            <Route path="/guardadas" element={gated(<Personal />)} />
            <Route path="/comparar" element={gated(<Personal compare />)} />
            <Route path="/localidades" element={gated(<Places />)} />
            <Route path="/oposiciones/:regionSlug" element={gated(<PlaceRoute />)} />
            <Route path="/oposiciones/:regionSlug/:city/:body?" element={gated(<PlaceRoute />)} />

            <Route path="*" element={secondary} />
          </Routes>
        )}
      </main>
      <FooterFAQs />
      <Footer status={status} />
    </div>
  );
}
