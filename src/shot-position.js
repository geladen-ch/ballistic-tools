// Where on the Earth a shot is fired from, for the Earth's own effects on
// it (engine/earth-effects.js: Coriolis needs the latitude, local gravity
// the latitude and altitude) and for turning a compass bearing into a
// true one (magnetic-declination.js, which also needs the longitude).
//
// A location with coordinates is the place itself; without one (or
// without a location at all) the device position entered or measured for
// the online weather stands in for it. null when neither is known: the
// effects are then left out, as their Settings hints say.
import { getDevicePosition } from './device-position-state.js';

const isCoordinate = (v) => Number.isFinite(v);

export function shotPosition(location = null) {
  if (location && isCoordinate(location.latitudeRad) && isCoordinate(location.longitudeRad)) {
    return { latitudeRad: location.latitudeRad, longitudeRad: location.longitudeRad, altitudeM: Number.isFinite(location.altitudeM) ? location.altitudeM : 0 };
  }
  const device = getDevicePosition();
  if (isCoordinate(device.latRad) && isCoordinate(device.lonRad)) {
    return { latitudeRad: device.latRad, longitudeRad: device.lonRad, altitudeM: Number.isFinite(device.altitudeM) ? device.altitudeM : 0 };
  }
  return null;
}

// The latitude alone, as the engine state's `latitudeRad` (null: unknown).
// Unlike shotPosition() it needs no longitude: the Earth effects don't.
export function shotLatitudeRad(location = null) {
  if (location && isCoordinate(location.latitudeRad)) return location.latitudeRad;
  const device = getDevicePosition();
  return isCoordinate(device.latRad) ? device.latRad : null;
}
