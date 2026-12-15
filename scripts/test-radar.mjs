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
