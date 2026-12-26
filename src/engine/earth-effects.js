// The two effects of the Earth itself on a shot, each behind its own
// Settings switch (earth-effects-prefs.js) and each ignored when the data
// it needs is missing:
//   - local gravity: the WGS84 normal gravity at the shooter's latitude
//     and altitude, instead of the fixed standard value (GRAVITY);
//   - Coriolis and Eötvös: the Earth turns under the bullet. The
//     horizontal part (to the right in the northern hemisphere) needs the
//     latitude only; the vertical part (Eötvös: firing east lands high,
//     west low) also needs the firing direction (azimuth, from true
//     north).
// Pure, SI throughout: radians, metres, seconds.
import { GRAVITY } from './constants.js';

// WGS84 defining and derived constants (NIMA TR8350.2).
const WGS84_A = 6378137.0; // semi-major axis, m
const WGS84_F = 1 / 298.257223563; // flattening
const WGS84_GAMMA_E = 9.7803253359; // normal gravity at the equator, m/s²
const WGS84_K = 0.00193185265241; // Somigliana constant
const WGS84_E2 = 0.00669437999013; // first eccentricity squared
const WGS84_M = 0.00344978650684; // ω²a²b/GM
export const EARTH_ROTATION_RAD_S = 7.292115e-5; // WGS84 angular velocity, rad/s

function isLatitude(latitudeRad) {
  return Number.isFinite(latitudeRad) && Math.abs(latitudeRad) <= Math.PI / 2;
}

// WGS84 normal gravity: Somigliana's closed form on the ellipsoid, then
// the second-order expansion in height above it (TR8350.2, eq. 4-3). At
// 47° and 500 m it is the standard 9.80665 to within 0.01 %.
export function normalGravity(latitudeRad, altitudeM = 0) {
  const s2 = Math.sin(latitudeRad) ** 2;
  const onEllipsoid = WGS84_GAMMA_E * (1 + WGS84_K * s2) / Math.sqrt(1 - WGS84_E2 * s2);
  const h = altitudeM;
  return onEllipsoid * (1 - (2 / WGS84_A) * (1 + WGS84_F + WGS84_M - 2 * WGS84_F * s2) * h + (3 / (WGS84_A * WGS84_A)) * h * h);
}

// The Earth's angular velocity in the shot's own frame: `along` the
// horizontal line of fire, `up`, and `right` of it. Without an azimuth
// only the vertical component is known, which is the whole of the
// horizontal deflection for any shot fired near level; the two
// horizontal components (the Eötvös term and a negligible sideways one)
// are then left at zero.
export function earthRotationInShotFrame(latitudeRad, azimuthRad = null) {
  const up = EARTH_ROTATION_RAD_S * Math.sin(latitudeRad);
  if (!Number.isFinite(azimuthRad)) return { along: 0, up, right: 0 };
  // East-North-Up: Ω = ω·(0, cos φ, sin φ). Line of fire d = (sin A, cos A, 0),
  // right = d × up = (cos A, −sin A, 0).
  const horizontal = EARTH_ROTATION_RAD_S * Math.cos(latitudeRad);
  return { along: horizontal * Math.cos(azimuthRad), up, right: -horizontal * Math.sin(azimuthRad) };
}

// The Coriolis acceleration −2Ω×v in the engine's own axes (x downrange,
// y up, z LEFT — see trajectory.js's wind convention), for the
// ground-frame velocity (vx, vy, vz). Those axes are left-handed, so the
// cross product is taken in the right-handed (along, up, right) frame,
// where v = (vx, vy, −vz), and its right-hand component is turned back
// into z's left: az = −a_right.
export function coriolisAcceleration(omega, vx, vy, vz) {
  const { along, up, right } = omega;
  return {
    ax: 2 * (up * vz + right * vy),
    ay: -2 * (right * vx + along * vz),
    az: 2 * (along * vy - up * vx)
  };
}

// What a shot's state asks for, resolved: `gravity` (m/s², the standard
// value unless local gravity is on and the latitude known) and `omega`
// (null unless Coriolis is on and the latitude known).
//   state.localGravityEnabled, state.coriolisEnabled: the Settings switches
//   state.latitudeRad, state.azimuthRad (optional), state.altitudeM
export function resolveEarthEffects(state) {
  const { latitudeRad, azimuthRad = null, altitudeM = 0 } = state;
  const haveLatitude = isLatitude(latitudeRad);
  return {
    gravity: state.localGravityEnabled && haveLatitude ? normalGravity(latitudeRad, Number.isFinite(altitudeM) ? altitudeM : 0) : GRAVITY,
    omega: state.coriolisEnabled && haveLatitude ? earthRotationInShotFrame(latitudeRad, azimuthRad) : null
  };
}

// Whether each switch, as set on this state, actually applies — for the
// status lines that tell a shooter an effect is on but has no data.
export function earthEffectsStatus(state) {
  const haveLatitude = isLatitude(state.latitudeRad);
  return {
    coriolis: !state.coriolisEnabled ? 'off' : haveLatitude ? (Number.isFinite(state.azimuthRad) ? 'included' : 'horizontalOnly') : 'unavailable',
    localGravity: !state.localGravityEnabled ? 'off' : haveLatitude ? 'included' : 'unavailable'
  };
}
