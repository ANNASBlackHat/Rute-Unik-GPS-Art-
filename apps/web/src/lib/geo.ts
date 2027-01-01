// Re-export from shared package to maintain backwards compatibility within web app
export * from '@rute-unik/shared';
import { parseGpxCoordinates } from '@rute-unik/shared';

export function extractMapPreview(
  gpxRaw?: string | null,
  maxPoints = 40
): {
  start_coord: [number, number] | null;
  preview_coords: [number, number][];
} {
  if (!gpxRaw) {
    return { start_coord: null, preview_coords: [] };
  }
  try {
    const coords = parseGpxCoordinates(gpxRaw);
    if (coords.length === 0) {
      return { start_coord: null, preview_coords: [] };
    }
    if (coords.length <= maxPoints) {
      return { start_coord: coords[0], preview_coords: coords };
    }
    const step = (coords.length - 1) / (maxPoints - 1);
    const sampled: [number, number][] = [];
    for (let i = 0; i < maxPoints; i++) {
      sampled.push(coords[Math.round(i * step)]);
    }
    return { start_coord: coords[0], preview_coords: sampled };
  } catch {
    return { start_coord: null, preview_coords: [] };
  }
}
