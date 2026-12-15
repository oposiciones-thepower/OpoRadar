import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyApprovedCatalogue,
  records,
  radarResults,
  clusterPins,
  pointFor,
  render,
  cityPath,
} from '../.prerender/prerender.js';
const item = {
  id: 'OPO-990001',
  organism: 'Ayuntamiento de Guadarrama',
  municipality: 'Guadarrama',
  province: 'Madrid',
  region: 'null',
  access: 'Por verificar',
  sector: 'Por verificar',
  category: 'Auxiliar Administrativo',
  type: 'convocatoria',
  state: 'por verificar',
  published: '2026-02-02',
  applicationStatus: 'unverified',
  applicationEnd: '2099-12-30',
  applicationWindow: '',
  portal: 'https://example.org/bases',
  documents: [
    { label: 'Bases', links: ['https://example.org/bases'] },
    { label: 'Temario', links: [] },
  ],
  seats: 20,
};
let entries = [
  item,
  { ...item, id: 'OPO-990002', seats: 3, region: 'Madrid', type: 'oferta', applicationEnd: null },
  {
    ...item,
    id: 'OPO-990003',
    seats: 6,
    region: 'Comunidad de Madrid',
    municipality: 'Coslada',
    applicationStatus: 'closed',
    applicationEnd: '2026-03-01',
  },
  {
    ...item,
    id: 'OPO-990004',
    region: 'Junta de Andalucia',
    municipality: 'Junta de Andalucía',
    province: '',
    organism: 'Junta de Andalucía',
    applicationEnd: null,
    portal: '',
    documents: [],
  },
];
applyApprovedCatalogue({ records: entries, generatedAt: '2026-12-15T10:00:00Z' });
const results = (query) => radarResults(new URLSearchParams(query));
test('map and community search count the same processes without creating an official CCAA for NULL', () => {
  assert.equal(records[0].region, '');
  assert.equal(cityPath('Guadarrama'), '/localidades');
  assert.equal(results('ccaa=Madrid').length, 3);
  assert.equal(results('ccaa=Comunidad+de+Madrid').length, 3);
  assert.match(render('/'), /Comunidad de Madrid: 3 fichas/);
  assert.equal(results('q=andalucia').length, 1);
  assert.equal(pointFor(records[3]), null);
});
test('a recorded date does not imply open registration and an offer is never open', () => {
  assert.equal(results('plazo=abierto').length, 0);
  assert.equal(results('plazo=pendiente').length, 1);
  assert.equal(results('plazo=cerrado').length, 1);
  assert.equal(results('tipo=oferta&plazo=pendiente').length, 0);
  assert.match(render('/convocatorias/opo-990001'), /Plazo por confirmar/);
  assert.match(render('/convocatorias/opo-990002'), /Pendiente de convocatoria/);
});
test('direct links are deduplicated and absent documents are not rendered as links', () => {
  const detail = render('/convocatorias/opo-990001')
    .split('Documentos oficiales')[1]
    .split('Datos del proceso')[0];
  assert.equal(detail.split('href="https://example.org/bases"').length, 2);
  assert.doesNotMatch(detail, /Temario|Sin enlace localizado/);
  assert.equal(results('bases=1').length, 3);
  assert.match(render('/convocatorias/opo-990004'), /No hay enlaces publicados/);
});
test('filters can be combined in a shareable URL', () => {
  for (const [k, v] of [
    ['1', 3],
    ['2', 6],
    ['3', 20],
  ])
    assert.equal(results('ccaa=Madrid&grupo=' + k + '&bases=1&cuerpo=auxiliar-administrativo')[0].seats, v);
});
test('cluster hits never drop colocated pins or add a point for unknown locations', () => {
  const c = clusterPins(records, ([x, y]) => ({ x: x * 1000, y: y * 1000 }));
  assert.equal(c.length, 2);
  assert.equal(c.flatMap((v) => v.items).length, 3);
  assert.equal(c[0].items.length, 2);
  assert.equal(clusterPins(records, () => ({ x: 1, y: 1 }))[0].items.length, 3);
});
test('no display of real-time, unverified openings or sample materials on public routes', () => {
  for (const route of [
    '/',
    '/localidades',
    '/convocatorias',
    '/oposiciones/administrativo-local',
    '/superadmin',
    '/guardadas',
    '/comparar',
  ])
    assert.doesNotMatch(render(route), /\b(?:sandbox|muestra|preview|simuladas?|demo)\b/i);
});

import { isApplicationOpen } from '../.prerender/prerender.js';
import { readFileSync } from 'node:fs';
const verified = JSON.parse(
  readFileSync(new URL('../src/public-site/data/reviewed-windows.json', import.meta.url)),
);
const locationRows = JSON.parse(
  readFileSync(new URL('../src/public-site/data/reviewed-locations.json', import.meta.url)),
);
function loadRows(rows) {
  applyApprovedCatalogue({ records: rows, generatedAt: '2026-12-15T10:00:00Z' });
}
function publicRow(id) {
  const w = verified[id];
  return {
    ...item,
    id,
    organism: w.organism,
    category: w.category,
    seats: w.seats,
    published: w.published,
    applicationEnd: w.priorEnd,
    portal: w.document,
    documents: [],
  };
}
test('evidence joins only live convocatorias; starts and ends inclusive; no made-up deadline', () => {
  loadRows(Object.keys(verified).map(publicRow));
  for (const p of records) {
    const w = verified[p.id];
    assert.equal(isApplicationOpen(p, '2026-12-15'), true, p.id);
    assert.equal(isApplicationOpen(p, w.start), true, p.id);
    assert.equal(isApplicationOpen(p, w.through), true, p.id);
    assert.equal(isApplicationOpen(p, '2026-11-01'), false);
    assert.equal(isApplicationOpen(p, '2027-01-14'), false);
    assert.equal(p.applicationEnd, w.end);
    if (w.basis === 'rule') assert.equal(p.applicationEnd, null);
    if (w.pool) {
      assert.equal(p.processKind, 'bolsa');
      assert.equal(p.seats, null);
    }
  }
  assert.equal(records.find((p) => p.id === 'OPO-1812').published, '08/12/2026');
  assert.equal(records.find((p) => p.id === 'OPO-1812').applicationEnd, '2026-12-30');
  assert.equal(
    isApplicationOpen(
      records.find((p) => p.id === 'OPO-1758'),
      '2026-12-16',
    ),
    false,
  );
  assert.equal(results('acceso=interna').length, 6);
  assert.equal(results('bolsa=1').length, 2);
});
test('upstream corrections, disappearance, withdrawal and reuse of ids defeat an earlier join', () => {
  const row = publicRow('OPO-1758');
  for (const change of [
    { type: 'oferta' },
    { publicNote: 'Plazo suspendido' },
    { access: 'Promoción interna' },
    { organism: 'Otro' },
    { seats: 1 },
    { published: '2026-12-01' },
    { category: 'Otro' },
    { portal: 'https://example.org/other' },
    { approvedAt: '2026-12-16T00:00:00Z' },
    { applicationStatus: 'closed' },
    { applicationEnd: '2026-12-14' },
    { documents: [{ label: 'Suspensión', text: '', links: [] }] },
  ]) {
    loadRows([{ ...row, ...change }]);
    assert.equal(records[0].windowReview, undefined);
    assert.equal(isApplicationOpen(records[0], '2026-12-15'), false);
  }
  loadRows([]);
  assert.equal(records.length, 0);
});
test('every reviewed code resolves and belongs to one CCAA, never map a provincial seat as a vacancy', () => {
  loadRows([
    ...Object.entries(locationRows).map(([id, [municipality, province, region, organism]]) => ({
      ...item,
      id,
      municipality,
      province,
      region,
      organism,
    })),
    {
      ...item,
      id: 'OPO-900020',
      municipality: 'Palencia',
      province: 'Palencia',
      region: 'Castilla y León',
      organism: 'Diputación Provincial de Palencia',
    },
    {
      ...item,
      id: 'OPO-900021',
      municipality: '',
      province: 'Madrid',
      region: 'Madrid',
      organism: 'Ayuntamiento de Getafe',
    },
  ]);
  for (const p of records) {
    assert(p.searchRegion, p.id);
    assert.equal(!!pointFor(p), p.id !== 'OPO-900020', p.id);
  }
  assert.equal(results('cobertura=territorial').length, 1);
  assert.equal(records.find((p) => p.id === 'OPO-425').province, 'Huelva');
  assert.equal(records.find((p) => p.id === 'OPO-1322').searchRegion, 'Aragón');
  assert.equal(records.find((p) => p.id === 'OPO-853').province, 'Tarragona');
  assert.equal(records.at(-1).municipality, 'Getafe');
  loadRows([{ ...item, id: 'OPO-425' }]);
  assert.equal(records[0].municipality, 'Guadarrama');
  loadRows(entries);
});
test('VAERSA annex I has no assigned destination; a later assignment must supersede it', () => {
  const row = {
    ...item,
    id: 'OPO-1635',
    organism: 'Generalitat Valenciana / Grupo Vaersa',
    region: 'Comunidad Valenciana',
    municipality: 'Valencia',
    province: 'Valencia',
    published: '2026-10-15',
    seats: 4,
    portal: 'https://example.org/Oporadar/Bolsa.pdf',
  };
  loadRows([row]);
  assert.equal(pointFor(records[0]), null);
  assert.equal(records[0].province, '');
  assert.equal(results('ccaa=Comunidad+Valenciana&cobertura=territorial').length, 1);
  loadRows([{ ...row, municipality: 'Gandia' }]);
  assert.ok(pointFor(records[0]));
  loadRows(entries);
});

test('22 documented notices: 7 explicit deadlines, 10 calculations and 5 unknown final days', () => {
  loadRows(Object.keys(verified).map(publicRow));
  const groups = (basis) => records.filter((p) => p.windowReview?.basis === basis);
  assert.deepEqual(
    ['literal', 'computed', 'rule'].map((k) => groups(k).length),
    [7, 10, 5],
  );
  assert.deepEqual(
    groups('rule').map((p) => p.id),
    ['OPO-1773', 'OPO-1774', 'OPO-1777', 'OPO-1778', 'OPO-1800'],
  );
  const ben = records.find((p) => p.id === 'OPO-1776');
  assert.equal(ben.windowReview.source, 'https://benissa.sedelectronica.es/board');
  assert.equal(ben.applicationStart, '2026-12-03');
  assert.equal(ben.applicationEnd, '2027-01-04');
  assert(isApplicationOpen(ben, '2027-01-04'));
  assert(!isApplicationOpen(ben, '2027-01-05'));
  const angles = records.find((p) => p.id === 'OPO-1781');
  assert.equal(angles.applicationEnd, '2026-12-28');
  assert.equal(angles.applicationStart, '2026-12-09');
  assert.match(angles.windowReview.source, /BOE-A-2026-25780/);
  assert.equal(results('bases=1&temario=1').length, 22);
  for (const p of records) {
    const g = p.guide;
    assert(g.qualification && g.instructions && g.common && g.specific);
    for (const link of [g.bases, g.program, g.application, ...g.extra.map((d) => d.href)])
      assert.equal(new URL(link).protocol, 'https:');
    if (g.bases === g.program) assert.ok(g.page);
    const html = render('/convocatorias/' + p.id.toLowerCase());
    assert.match(html, /Bases oficiales/);
    assert.match(html, /Temario/);
    assert.match(html, /Preparas la AGE/);
    if (p.windowReview.basis !== 'literal') assert.doesNotMatch(html, /Añadir cierre al calendario/);
    if (g.allocation)
      assert.equal(
        g.allocation.match(/\d+/g).reduce((sum, n) => sum + Number(n), 0),
        p.seats,
      );
  }
  assert.match(render('/convocatorias/opo-1806'), /423 libres/);
  assert.match(render('/convocatorias/opo-1809'), /71 libres/);
  assert.match(render('/convocatorias/opo-1776'), /Solo promoción interna/);
  loadRows(entries);
});
test('withdrawn or changed documents never inherit a guide or application link', () => {
  const row = publicRow('OPO-1776');
  for (const patch of [
    { seats: 2 },
    { portal: 'https://example.org/other' },
    { documents: [{ label: 'Anulación', text: '', links: [] }] },
  ]) {
    loadRows([{ ...row, ...patch }]);
    assert.equal(records[0].guide, undefined);
    assert.equal(results('temario=1').length, 0);
    assert.doesNotMatch(render('/convocatorias/opo-1776'), /6882\/2026/);
  }
  loadRows(entries);
});
test('regional and municipal links have real local pages with no redirects', () => {
  loadRows(entries);
  assert.match(render('/oposiciones/madrid'), /Explora por municipio/);
  assert.match(render('/oposiciones/madrid/guadarrama'), /Oposiciones administrativas.*Guadarrama/);
  assert.doesNotMatch(render('/oposiciones/madrid/guadarrama'), /Junta de Andalucía/);
  assert.equal(results('temario=1').length, 0);
});
