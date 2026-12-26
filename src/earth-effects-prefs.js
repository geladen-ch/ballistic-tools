// Cookie-backed on/off switches for the two effects of the Earth itself on
// a shot (engine/earth-effects.js): Coriolis/Eötvös and local gravity. One
// switch per effect, both **off** by default — the same "opt in to a real
// numbers change" posture as spin drift. A switch that is on is ignored
// by the engine wherever the data it needs (a latitude) is missing.
// Coriolis being off also hides every target-azimuth input in the app:
// nothing else uses the firing direction.
import { getCookie, setCookie } from './cookies.js';

const CORIOLIS_COOKIE = 'ballistics_coriolis_enabled_v1';
const LOCAL_GRAVITY_COOKIE = 'ballistics_local_gravity_enabled_v1';

function read(name) {
  return getCookie(name) === 'true';
}

function write(name, enabled) {
  try {
    setCookie(name, String(!!enabled));
  } catch {
    // best-effort — losing persistence isn't fatal
  }
}

export const isCoriolisEnabled = () => read(CORIOLIS_COOKIE);
export const setCoriolisEnabled = (enabled) => write(CORIOLIS_COOKIE, enabled);
export const isLocalGravityEnabled = () => read(LOCAL_GRAVITY_COOKIE);
export const setLocalGravityEnabled = (enabled) => write(LOCAL_GRAVITY_COOKIE, enabled);

// The switches as engine state fields, for a view to spread into the
// state it hands the engine.
export function earthEffectsSwitches() {
  return { coriolisEnabled: isCoriolisEnabled(), localGravityEnabled: isLocalGravityEnabled() };
}
