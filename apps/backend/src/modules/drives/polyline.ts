/** Google encoded polyline algorithm (precision 5). https://developers.google.com/maps/documentation/utilities/polylinealgorithm */

const PRECISION = 5;
const FACTOR = 10 ** PRECISION;

function encodeSigned(delta: number): string {
  const int = Math.round(delta * FACTOR);
  let remaining = int < 0 ? ~(int << 1) : int << 1;
  let chunk = '';
  while (remaining >= 0x20) {
    chunk += String.fromCharCode((0x20 | (remaining & 0x1f)) + 63);
    remaining >>= 5;
  }
  return chunk + String.fromCharCode(remaining + 63);
}

/** Encodes [lat, lng] pairs. Rounding to 1e-5 degrees (~1 m) is the algorithm's own precision. */
export function encodePolyline(points: Array<[number, number]>): string {
  let result = '';
  let prevLat = 0;
  let prevLng = 0;
  for (const [lat, lng] of points) {
    result += encodeSigned(lat - prevLat) + encodeSigned(lng - prevLng);
    prevLat = lat;
    prevLng = lng;
  }
  return result;
}
