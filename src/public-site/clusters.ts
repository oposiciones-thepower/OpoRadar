import type { Process } from './catalogue';
import { pointFor, type GeoPoint } from './geo';

type Project = (p: GeoPoint) => { x: number; y: number };
type Cluster = { items: Process[]; p: GeoPoint[]; x: number; y: number; center: GeoPoint };
// Collapse overlapping markers in screen coordinates, not fixed grid cells.
// A new centroid may collide with another cluster, so re-check after each merge.
export function clusterPins(items: Process[], project: Project, spacing = 43) {
  const clusters: Cluster[] = [];
  for (const item of items) {
    const pos = pointFor(item);
    if (!pos) continue;
    const c: Cluster = { items: [item], p: [pos], center: pos, ...project(pos) };
    for (let i = clusters.length - 1; i >= 0; i--) {
      const other = clusters[i];
      if (Math.hypot(c.x - other.x, c.y - other.y) >= spacing) continue;
      const a = c.items.length,
        b = other.items.length;
      c.items.push(...other.items);
      c.p.push(...other.p);
      c.center = [
        (c.center[0] * a + other.center[0] * b) / (a + b),
        (c.center[1] * a + other.center[1] * b) / (a + b),
      ];
      const screen = project(c.center);
      c.x = screen.x;
      c.y = screen.y;
      clusters.splice(i, 1);
      i = clusters.length;
    }
    clusters.push(c);
  }
  return clusters;
}
