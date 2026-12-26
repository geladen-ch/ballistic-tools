// The shooter's position for the Earth's own effects on a shot (Settings → Ballistics: Coriolis, local gravity) and the
// camera clinometer's true-north correction: the same latitude/longitude boxes and "Use GPS" button as the online
// weather's position (position-inputs.js), writing the same device position (device-position-state.js).
//
// The atmosphere section shows it in the weather block's place (Trajectory: as a section of its own instead), and only
// where that block is absent (online weather off or unusable): with the weather block on screen, its own position boxes are the ones edited, so the two never appear
// together. Shown only while an Earth effect is switched on, and not while the active location (`locationSource`, Range
// Solver) has a latitude of its own, which is then the one used (shot-position.js).
import { el } from '../dom.js';
import { positionInputs } from './position-inputs.js';
import { getDevicePosition, setDevicePosition } from '../device-position-state.js';
import { earthEffectsSwitches } from '../earth-effects-prefs.js';
import { isOnlineWeatherUsable } from '../weather/runtime.js';

// Whether a tool with the online-weather slot shows this block: the weather block is absent (its condition,
// isOnlineWeatherUsable), an Earth effect is on, and the active location has no latitude of its own.
export function earthPositionShown(locationSource = null) {
  return !isOnlineWeatherUsable() && earthPositionWanted(locationSource);
}

export function earthPositionWanted(locationSource = null) {
  const { coriolisEnabled, localGravityEnabled } = earthEffectsSwitches();
  if (!coriolisEnabled && !localGravityEnabled) return false;
  const location = locationSource?.getLocation() ?? null;
  return !(location && Number.isFinite(location.latitudeRad));
}

export function earthPositionBlock() {
  const saved = getDevicePosition();
  const position = positionInputs({
    latRad: saved.latRad, lonRad: saved.lonRad, withAltitude: false,
    onEdited: () => setDevicePosition({ latRad: position.latField.getEngineValue(), lonRad: position.lonField.getEngineValue() }),
    onGps: (patch) => setDevicePosition(patch),
  });
  const node = el('div', { class: 'earth-position-block' }, [
    el('p', { class: 'hint', i18n: 'sections.earthPositionHint' }),
    position.node,
  ]);
  return { node };
}
