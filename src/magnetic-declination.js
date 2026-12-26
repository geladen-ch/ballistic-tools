// Magnetic declination — the angle from true north to magnetic north,
// east positive — from the World Magnetic Model, so that a compass
// bearing (what a phone's magnetometer gives) can be turned into a
// bearing from true north (what the engine's Coriolis term needs, and
// what a map gives): true = magnetic + declination.
//
// Model: WMM2025 (NOAA NCEI and the British Geological Survey; public
// domain), epoch 2025.0, valid 2025.0 to 2030.0. Outside that window the
// date is clamped to it: the model's secular variation is not meant to be
// extrapolated, and a degree or two of declination is far below what
// matters for the Coriolis term. When WMM2030 is published (December
// 2029), replace COEFFICIENTS and EPOCH with its coefficient file's rows.
//
// The evaluation follows the WMM technical report: geodetic position to
// geocentric spherical, Schmidt semi-normalised associated Legendre
// functions to degree 12, the field's north (X) and east (Y) components
// rotated back to the geodetic frame, declination = atan2(Y, X). SI and
// radians throughout; the coefficients are in nT, which cancel in the
// ratio.

const EPOCH = 2025.0;
const VALID_UNTIL = 2030.0;
const DEGREE = 12;
// Geomagnetic reference radius, m.
const REFERENCE_RADIUS_M = 6371200;
// WGS84 ellipsoid.
const WGS84_A = 6378137.0;
const WGS84_E2 = (1 / 298.257223563) * (2 - 1 / 298.257223563);

// [n, m, g, h, dg/dt, dh/dt] — g and h in nT, their rates in nT per year.
const COEFFICIENTS = [
  [1, 0, -29351.8, 0.0, 12.0, 0.0], [1, 1, -1410.8, 4545.4, 9.7, -21.5], [2, 0, -2556.6, 0.0, -11.6, 0.0], [2, 1, 2951.1, -3133.6, -5.2, -27.7],
  [2, 2, 1649.3, -815.1, -8.0, -12.1], [3, 0, 1361.0, 0.0, -1.3, 0.0], [3, 1, -2404.1, -56.6, -4.2, 4.0], [3, 2, 1243.8, 237.5, 0.4, -0.3],
  [3, 3, 453.6, -549.5, -15.6, -4.1], [4, 0, 895.0, 0.0, -1.6, 0.0], [4, 1, 799.5, 278.6, -2.4, -1.1], [4, 2, 55.7, -133.9, -6.0, 4.1],
  [4, 3, -281.1, 212.0, 5.6, 1.6], [4, 4, 12.1, -375.6, -7.0, -4.4], [5, 0, -233.2, 0.0, 0.6, 0.0], [5, 1, 368.9, 45.4, 1.4, -0.5],
  [5, 2, 187.2, 220.2, 0.0, 2.2], [5, 3, -138.7, -122.9, 0.6, 0.4], [5, 4, -142.0, 43.0, 2.2, 1.7], [5, 5, 20.9, 106.1, 0.9, 1.9],
  [6, 0, 64.4, 0.0, -0.2, 0.0], [6, 1, 63.8, -18.4, -0.4, 0.3], [6, 2, 76.9, 16.8, 0.9, -1.6], [6, 3, -115.7, 48.8, 1.2, -0.4],
  [6, 4, -40.9, -59.8, -0.9, 0.9], [6, 5, 14.9, 10.9, 0.3, 0.7], [6, 6, -60.7, 72.7, 0.9, 0.9], [7, 0, 79.5, 0.0, -0.0, 0.0],
  [7, 1, -77.0, -48.9, -0.1, 0.6], [7, 2, -8.8, -14.4, -0.1, 0.5], [7, 3, 59.3, -1.0, 0.5, -0.8], [7, 4, 15.8, 23.4, -0.1, 0.0],
  [7, 5, 2.5, -7.4, -0.8, -1.0], [7, 6, -11.1, -25.1, -0.8, 0.6], [7, 7, 14.2, -2.3, 0.8, -0.2], [8, 0, 23.2, 0.0, -0.1, 0.0],
  [8, 1, 10.8, 7.1, 0.2, -0.2], [8, 2, -17.5, -12.6, 0.0, 0.5], [8, 3, 2.0, 11.4, 0.5, -0.4], [8, 4, -21.7, -9.7, -0.1, 0.4],
  [8, 5, 16.9, 12.7, 0.3, -0.5], [8, 6, 15.0, 0.7, 0.2, -0.6], [8, 7, -16.8, -5.2, -0.0, 0.3], [8, 8, 0.9, 3.9, 0.2, 0.2],
  [9, 0, 4.6, 0.0, -0.0, 0.0], [9, 1, 7.8, -24.8, -0.1, -0.3], [9, 2, 3.0, 12.2, 0.1, 0.3], [9, 3, -0.2, 8.3, 0.3, -0.3],
  [9, 4, -2.5, -3.3, -0.3, 0.3], [9, 5, -13.1, -5.2, 0.0, 0.2], [9, 6, 2.4, 7.2, 0.3, -0.1], [9, 7, 8.6, -0.6, -0.1, -0.2],
  [9, 8, -8.7, 0.8, 0.1, 0.4], [9, 9, -12.9, 10.0, -0.1, 0.1], [10, 0, -1.3, 0.0, 0.1, 0.0], [10, 1, -6.4, 3.3, 0.0, 0.0],
  [10, 2, 0.2, 0.0, 0.1, -0.0], [10, 3, 2.0, 2.4, 0.1, -0.2], [10, 4, -1.0, 5.3, -0.0, 0.1], [10, 5, -0.6, -9.1, -0.3, -0.1],
  [10, 6, -0.9, 0.4, 0.0, 0.1], [10, 7, 1.5, -4.2, -0.1, 0.0], [10, 8, 0.9, -3.8, -0.1, -0.1], [10, 9, -2.7, 0.9, -0.0, 0.2],
  [10, 10, -3.9, -9.1, -0.0, -0.0], [11, 0, 2.9, 0.0, 0.0, 0.0], [11, 1, -1.5, 0.0, -0.0, -0.0], [11, 2, -2.5, 2.9, 0.0, 0.1],
  [11, 3, 2.4, -0.6, 0.0, -0.0], [11, 4, -0.6, 0.2, 0.0, 0.1], [11, 5, -0.1, 0.5, -0.1, -0.0], [11, 6, -0.6, -0.3, 0.0, -0.0],
  [11, 7, -0.1, -1.2, -0.0, 0.1], [11, 8, 1.1, -1.7, -0.1, -0.0], [11, 9, -1.0, -2.9, -0.1, 0.0], [11, 10, -0.2, -1.8, -0.1, 0.0],
  [11, 11, 2.6, -2.3, -0.1, 0.0], [12, 0, -2.0, 0.0, 0.0, 0.0], [12, 1, -0.2, -1.3, 0.0, -0.0], [12, 2, 0.3, 0.7, -0.0, 0.0],
  [12, 3, 1.2, 1.0, -0.0, -0.1], [12, 4, -1.3, -1.4, -0.0, 0.1], [12, 5, 0.6, -0.0, -0.0, -0.0], [12, 6, 0.6, 0.6, 0.1, -0.0],
  [12, 7, 0.5, -0.1, -0.0, -0.0], [12, 8, -0.1, 0.8, 0.0, 0.0], [12, 9, -0.4, 0.1, 0.0, -0.0], [12, 10, -0.2, -1.0, -0.1, -0.0],
  [12, 11, -1.3, 0.1, -0.0, 0.0], [12, 12, -0.7, 0.2, -0.1, -0.1],
];

// Decimal year (e.g. 2026.5) of a Date, in UTC.
export function decimalYear(date) {
  const year = date.getUTCFullYear();
  const start = Date.UTC(year, 0, 1);
  const end = Date.UTC(year + 1, 0, 1);
  return year + (date.getTime() - start) / (end - start);
}

function coefficientsAt(year) {
  const dt = Math.min(Math.max(year, EPOCH), VALID_UNTIL) - EPOCH;
  const g = [], h = [];
  for (let n = 0; n <= DEGREE; n++) { g.push(new Array(n + 1).fill(0)); h.push(new Array(n + 1).fill(0)); }
  for (const [n, m, gnm, hnm, gdot, hdot] of COEFFICIENTS) {
    g[n][m] = gnm + dt * gdot;
    h[n][m] = hnm + dt * hdot;
  }
  return { g, h };
}

// Schmidt semi-normalised P(n, m) at geocentric latitude φ' and their
// derivatives with respect to φ'.
function legendre(sinLat, cosLat) {
  const P = [], dP = [];
  for (let n = 0; n <= DEGREE; n++) { P.push(new Array(n + 1).fill(0)); dP.push(new Array(n + 1).fill(0)); }
  P[0][0] = 1;
  P[1][0] = sinLat; dP[1][0] = cosLat;
  P[1][1] = cosLat; dP[1][1] = -sinLat;
  for (let n = 2; n <= DEGREE; n++) {
    const k = Math.sqrt((2 * n - 1) / (2 * n));
    P[n][n] = k * cosLat * P[n - 1][n - 1];
    dP[n][n] = k * (cosLat * dP[n - 1][n - 1] - sinLat * P[n - 1][n - 1]);
    for (let m = 0; m < n; m++) {
      const denom = Math.sqrt(n * n - m * m);
      const back = n - 2 >= m ? Math.sqrt((n - 1 + m) * (n - 1 - m)) : 0;
      const p2 = n - 2 >= m ? P[n - 2][m] : 0;
      const dp2 = n - 2 >= m ? dP[n - 2][m] : 0;
      P[n][m] = ((2 * n - 1) * sinLat * P[n - 1][m] - back * p2) / denom;
      dP[n][m] = ((2 * n - 1) * (sinLat * dP[n - 1][m] + cosLat * P[n - 1][m]) - back * dp2) / denom;
    }
  }
  return { P, dP };
}

// The field's north (X) and east (Y) components, nT, in the geodetic
// frame. Exported for the tests, which check it against NOAA's own values.
export function magneticFieldNorthEast({ latitudeRad, longitudeRad, altitudeM = 0, year }) {
  const sinPhi = Math.sin(latitudeRad), cosPhi = Math.cos(latitudeRad);
  const rc = WGS84_A / Math.sqrt(1 - WGS84_E2 * sinPhi * sinPhi);
  const p = (rc + altitudeM) * cosPhi;
  const z = (rc * (1 - WGS84_E2) + altitudeM) * sinPhi;
  const r = Math.hypot(p, z);
  const latC = Math.asin(z / r);
  const sinC = Math.sin(latC), cosC = Math.cos(latC);
  const { g, h } = coefficientsAt(year);
  const { P, dP } = legendre(sinC, cosC);
  let xC = 0, yC = 0, zC = 0;
  for (let n = 1; n <= DEGREE; n++) {
    const radial = (REFERENCE_RADIUS_M / r) ** (n + 2);
    for (let m = 0; m <= n; m++) {
      const cosM = Math.cos(m * longitudeRad), sinM = Math.sin(m * longitudeRad);
      const gh = g[n][m] * cosM + h[n][m] * sinM;
      xC -= radial * gh * dP[n][m];
      yC += radial * m * (g[n][m] * sinM - h[n][m] * cosM) * P[n][m];
      zC -= radial * (n + 1) * gh * P[n][m];
    }
  }
  yC /= cosC;
  const tilt = latC - latitudeRad;
  return { north: xC * Math.cos(tilt) - zC * Math.sin(tilt), east: yC };
}

// Declination, radians, east positive. `date` defaults to now.
export function magneticDeclinationRad({ latitudeRad, longitudeRad, altitudeM = 0, date = new Date() }) {
  const { north, east } = magneticFieldNorthEast({ latitudeRad, longitudeRad, altitudeM, year: decimalYear(date) });
  return Math.atan2(east, north);
}

// A compass (magnetic) bearing turned into a bearing from true north,
// wrapped to [0, 2π).
export function trueFromMagneticRad(magneticRad, position, date = new Date()) {
  const t = magneticRad + magneticDeclinationRad({ ...position, date });
  const twoPi = 2 * Math.PI;
  return ((t % twoPi) + twoPi) % twoPi;
}
