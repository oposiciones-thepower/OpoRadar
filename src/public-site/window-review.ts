import type { ApprovedRecord } from './approved-contract';
import evidence from './data/reviewed-windows.json';

export type WindowReview = { source: string; basis: string; through: string; note: string };
const windows: Record<string, (typeof evidence)[keyof typeof evidence]> = evidence;

// This enrichment is a join with live public rows, never a fallback catalogue.
// Discard it on withdrawal, a new approval, an upstream decision or a changed notice.
// "through" is a conservative evidence horizon, not an application deadline.
export function reviewedWindow(p: ApprovedRecord) {
  const row = windows[p.id];
  if (
    !row ||
    p.type !== 'convocatoria' ||
    p.applicationStatus !== 'unverified' ||
    p.applicationStart ||
    p.verifiedAt ||
    p.state !== 'por verificar' ||
    (p.approvedAt && p.approvedAt > '2026-12-15T09:18:00Z') ||
    p.published !== row.published ||
    p.category !== row.category ||
    p.seats !== row.seats ||
    p.organism !== row.organism ||
    (p.applicationEnd ?? null) !== row.priorEnd ||
    !(p.portal === row.document || p.documents.some((d) => d.links.includes(row.document))) ||
    p.documents.some((d) =>
      /suspensi[oó]n|anulaci[oó]n|ampliaci[oó]n (?:del? )?plazo|rectificaci[oó]n/i.test(
        d.label + ' ' + d.text,
      ),
    )
  )
    return {};
  const { source, basis, through, note } = row;
  return {
    windowReview: { source, basis, through, note },
    published: row.noticeDate.split('-').reverse().join('/'),
    applicationStart: row.start,
    applicationEnd: row.end,
    applicationWindow: note,
    ...(row.access && /^(por verificar|)$/i.test(p.access) ? { access: row.access } : {}),
    ...(row.pool ? { processKind: 'bolsa', seats: null, group: 'Sin dato verificado' } : {}),
  };
}
export function inReviewedPeriod(
  p: {
    type: string;
    applicationStatus?: string;
    windowReview?: WindowReview;
    applicationStart?: string | null;
  },
  today: string,
) {
  return (
    p.type === 'convocatoria' &&
    p.applicationStatus === 'unverified' &&
    !!p.applicationStart &&
    !!p.windowReview &&
    today >= p.applicationStart &&
    today <= p.windowReview.through
  );
}
