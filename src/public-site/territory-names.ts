import gazetteer from './data/municipality-reference.json';
import shapes from './data/territories.json';

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[- ]+/g, ' ')
    .trim();
const byRegion = new Map<string, string>(),
  byProvince = new Map<string, string>(),
  provinces = new Map<string, string>();
// Keep the canonical names in the same table as the map. Only exact, known aliases.
const groups: [string, string, string][] = [
  ['01', 'Andalucia', 'Almería|Cádiz|Córdoba|Granada|Huelva|Jaén|Málaga|Sevilla'],
  ['02', '', 'Huesca|Teruel|Zaragoza'],
  ['03', 'Asturias', 'Asturias'],
  ['04', 'Baleares|Islas Baleares', 'Illes Balears/Baleares/Islas Baleares'],
  ['05', '', 'Las Palmas|Santa Cruz de Tenerife/Tenerife'],
  ['06', '', 'Cantabria'],
  ['07', 'Castilla y Leon', 'Ávila|Burgos|León|Palencia|Salamanca|Segovia|Soria|Valladolid|Zamora'],
  ['08', 'Castilla la Mancha', 'Albacete|Ciudad Real|Cuenca|Guadalajara|Toledo'],
  ['09', 'Catalunya', 'Barcelona|Girona/Gerona|Lleida/Lérida|Tarragona'],
  ['10', 'Comunidad Valenciana', 'Alicante/Alacant|Castellón/Castelló|Valencia'],
  ['11', '', 'Badajoz|Cáceres'],
  ['12', 'Xunta de Galicia', 'A Coruña/La Coruña|Lugo|Ourense/Orense|Pontevedra'],
  ['13', 'Madrid', 'Madrid'],
  ['14', 'Murcia', 'Murcia'],
  ['15', 'Navarra', 'Navarra'],
  ['16', 'Euskadi', 'Álava/Araba|Bizkaia/Vizcaya|Gipuzkoa/Guipúzcoa'],
  ['17', 'Rioja', 'La Rioja/Rioja'],
  ['18', '', 'Ceuta'],
  ['19', '', 'Melilla'],
];
for (const [code, aliases, list] of groups) {
  const name = shapes.find((s) => s.code === code)!.name;
  for (const a of [name, ...aliases.split('|')]) if (a) byRegion.set(fold(a), name);
  for (const province of list.split('|'))
    for (const alias of province.split('/')) {
      byProvince.set(fold(alias), name);
      provinces.set(fold(alias), province.split('/')[0]);
    }
}
export const regionName = (s: string) => byRegion.get(fold(s).replace(/^(junta|gobierno) de /, '')) || '';
export const provinceName = (s: string) => provinces.get(fold(s)) || '';
// A unique exact IGN name may inform the regional search only. Never assign
// coordinates to a process without its matching province (or explicit point).
const regionIndex = new Map<string, string>();
for (const [, name, province] of gazetteer.entries as [string, string, string, number, number][]) {
  const key = fold(name),
    value = byProvince.get(fold(province.split('/')[0])) || '';
  regionIndex.set(key, regionIndex.has(key) ? '' : value);
}
const officialCity = new Map([
  ['vitoria', 'vitoria gasteiz'],
  ['palmas de gran canaria', 'las palmas de gran canaria'],
]);
function regionFromCity(city: string) {
  const name = fold(city);
  return regionIndex.get(officialCity.get(name) || name) || '';
}
// A territorial index is distinct from the original CCAA field: it never creates
// a locality URL or a geo point for an institution without an address.
const bodies: Record<string, string> = {
  'gobierno vasco': 'País Vasco',
  'gobierno balear': 'Illes Balears',
  'cabildo insular de gran canaria': 'Canarias',
};
function institutionRegion(s: string) {
  const key = fold(s);
  if (/^(?:junta|gobierno|xunta) de /.test(key)) return regionName(s);
  if (/^diputacion (provincial|foral) de /.test(key))
    return byProvince.get(key.replace(/^diputacion (provincial|foral) de /, '')) || '';
  return Object.hasOwnProperty.call(bodies, key) ? bodies[key] : '';
}
export function territory(region: string, province: string, municipality: string, organism: string) {
  const r = regionName(region),
    p = provinceName(province),
    inferred = byProvince.get(fold(province));
  const conflict = r && inferred && r !== inferred;
  const institution =
    /^(?:junta |gobierno |xunta |generalitat |comunidad de |diputaci[oó]n |universidad |ministerio |servicio |instituto |cabildo |consejer[ií]a )/i;
  const city =
    /^(?:-|null|undefined)$/i.test(municipality.trim()) || institution.test(municipality.trim())
      ? ''
      : municipality.trim();
  return {
    region: r,
    searchRegion:
      r || inferred || regionName(province) || institutionRegion(organism) || regionFromCity(city),
    province: conflict ? '' : p,
    municipality: city,
  };
}
