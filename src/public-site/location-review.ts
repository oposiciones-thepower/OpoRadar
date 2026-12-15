import type { ApprovedRecord } from './approved-contract';
import gazetteer from './data/municipality-reference.json';
import fixes from './data/reviewed-locations.json';
import { provinceName, territory } from './territory-names';
import { municipalityReference } from './municipality-reference';

const codeIndex = new Map(
  (gazetteer.entries as [string, string, string, number, number][]).map(([code, name, province]) => [
    code,
    { name, province: provinceName(province.split('/')[0]) },
  ]),
);
// Reviewed public aliases are bound to the four original fields. Any upstream
// correction, including an explicit coordinate, supersedes the corresponding match.
const aliases: Record<string, string[]> = fixes;
const issuers: Record<string, [string, string]> = {
  'OPO-614': ['Gobierno Vlaenciano', 'Generalitat Valenciana'],
  'OPO-678': ['Teruel', 'Junta de Andalucía'],
  'OPO-740': ['Aceñuelas', 'Entidad Local Autónoma Isla Redonda – La Aceñuela'],
  'OPO-664': ['Mallorca', 'Ayuntamiento de Palma'],
  'OPO-1378': ['Mallorca', 'Patronato Municipal de Escuelas Infantiles de Palma'],
  'OPO-1348': ['Islantilla', 'Mancomunidad de Islantilla'],
  'OPO-371': ['Consejo Cormalcal del Bierzo', 'Consejo Comarcal del Bierzo'],
};
export function reviewedLocation(p: ApprovedRecord) {
  const raw = p.organism.trim();
  const correction = issuers[p.id];
  const institution = /^(?:Diputaci[oó]n |Junta de )/i.test(p.municipality);
  let organism = institution ? p.municipality : correction?.[0] === raw ? correction[1] : raw;
  const reg =
    p.id === 'OPO-614' && raw === 'Gobierno Vlaenciano' && (!p.region || p.region === 'null')
      ? 'Comunidad Valenciana'
      : p.region;
  const area = territory(reg, p.province, p.municipality, organism);
  if (p.coordinates) return { ...area, organism };
  // VAERSA, annex I: all four destinations await the internal transfer process.
  // Valencia is not an assigned municipality or province in this call.
  if (
    p.id === 'OPO-1635' &&
    raw === 'Generalitat Valenciana / Grupo Vaersa' &&
    p.municipality === 'Valencia' &&
    p.province === 'Valencia' &&
    p.published === '2026-10-15' &&
    p.seats === 4 &&
    p.portal.endsWith('/Oporadar/Bolsa.pdf')
  ) {
    return { ...area, organism, municipality: '', province: '' };
  }
  const row = aliases[p.id];
  const match =
    row && [p.municipality, p.province, p.region, p.organism].every((v, i) => v === row[i])
      ? codeIndex.get(row[4])
      : undefined;
  if (match?.province) {
    const city = match.name;
    if (organism === p.municipality || p.id === 'OPO-510') organism = city;
    // A few reviewed rows name the wrong CCAA even though the official
    // municipality and province agree. Never keep that contradictory region.
    const canonical = territory('', match.province, city, organism);
    return { ...canonical, region: area.region ? canonical.searchRegion : '', organism };
  }
  // An explicitly named municipal authority can supply the missing municipality,
  // but only if it resolves unambiguously within its supplied province.
  if (!area.municipality && area.province) {
    const candidate = organism.match(
      /^(?:Alcaldía del )?(?:Ayuntamiento de |Ajuntament de |Ajuntament d[’']|Concello de )([^,]+)(?:,|$)/i,
    )?.[1];
    const found = candidate && municipalityReference(candidate.trim(), area.province);
    if (found) area.municipality = found.officialName;
  }
  // Only territory-level metadata; never turn a council's capital into a destination.
  if (
    /^(?:Diputaci[oó]n |Mancomunidad |Consejo |Consell |Comarca |Consorcio |Cabildo |Escuela Balear|Mallorca$)/i.test(
      organism,
    )
  )
    area.municipality = '';
  return { ...area, organism };
}
export function reach(p: Pick<ApprovedRecord, 'organism' | 'province'>) {
  const x = p.organism;
  if (/^Diputaci[oó]n |Consorcio Provincial/i.test(x)) return 'Provincial';
  if (/Insular|Mallorca|Tenerife|Cabildo/i.test(x)) return 'Insular';
  if (/^Universidad |^UNED$/i.test(x)) return 'Universidad · campus por confirmar';
  if (/^Mancomunidad|Comarca|Consorcio|^MISSEM$/i.test(x)) return 'Supramunicipal';
  if (/^(Parlamento |Comunidad |Gobierno |Junta |Xunta |Generalitat |Instituto |Escuela Balear)/i.test(x))
    return 'Autonómico';
  return 'Municipio por confirmar';
}
