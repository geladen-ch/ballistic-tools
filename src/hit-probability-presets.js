// Hit Probability's preset ladders for its own fields, in SI (temperature
// errors in °C), shared by the tool's view and by anything that needs the
// same named values outside it: the typical condition errors
// (typical-condition-errors.js) and the Range Solver's hit probability
// (range-solver-hit-probability.js). Each preset's `key` is also its
// translation key under hitProbability.presetLabels.
//
// The ladders the Truing Session shares too (muzzle-velocity SD, bench
// precision, shooter skill) live in ui/precision-preset-field.js.
import { MUZZLE_VELOCITY_SD_PRESETS, DEFAULT_MUZZLE_VELOCITY_SD_PRESET_KEY } from './ui/precision-preset-field.js';
import { percentToFraction, hpaToPa, mradToRad } from './quantity.js';

export const HIT_PROBABILITY_PRESETS = Object.freeze({
  muzzleVelocitySD: MUZZLE_VELOCITY_SD_PRESETS,
  distanceMedianError: [
    { key: 'ideal', value: 0 }, { key: 'laser', value: percentToFraction(0.14) }, { key: 'expertReticle', value: percentToFraction(4) },
    { key: 'lowTech', value: percentToFraction(8) }, { key: 'nakedEyeTrained', value: percentToFraction(12.5) }, { key: 'nakedEyeAverage', value: percentToFraction(15) }
  ],
  tempMedianError: [
    { key: 'ideal', value: 0 }, { key: 'pocketThermometer', value: 0.5 }, { key: 'average', value: 5 }, { key: 'poor', value: 8 }
  ],
  pressureMedianError: [
    { key: 'ideal', value: 0 }, { key: 'pocketBarometer', value: hpaToPa(2) }, { key: 'byAltitude', value: hpaToPa(7) }, { key: 'approximate', value: hpaToPa(14) }
  ],
  windMedianError: [
    { key: 'ideal', value: 0 }, { key: 'excellent', value: 0.25 }, { key: 'good', value: 0.5 }, { key: 'average', value: 1 }, { key: 'poor', value: 2 }
  ],
  movingTargetSpeed: [
    { key: 'static', value: 0 }, { key: 'walking', value: 1.5 }, { key: 'running', value: 3 }, { key: 'landVehicle', value: 12 }
  ],
  movingTargetSpeedError: [
    { key: 'excellent', value: percentToFraction(5) }, { key: 'good', value: percentToFraction(10) }, { key: 'average', value: percentToFraction(20) }, { key: 'poor', value: percentToFraction(30) }
  ],
  spotterMeasure: [
    { key: 'perfect', value: 0 }, { key: 'master', value: mradToRad(0.05) }, { key: 'typical', value: mradToRad(0.1) }, { key: 'novice', value: mradToRad(0.15) }
  ]
});

export const HIT_PROBABILITY_DEFAULT_PRESET_KEY = Object.freeze({
  muzzleVelocitySD: DEFAULT_MUZZLE_VELOCITY_SD_PRESET_KEY,
  distanceMedianError: 'laser', tempMedianError: 'pocketThermometer', pressureMedianError: 'pocketBarometer',
  windMedianError: 'good', movingTargetSpeed: 'static', movingTargetSpeedError: 'good',
  spotterMeasure: 'master'
});

// The value of the preset `key` in field `fieldId`'s ladder.
export function presetValue(fieldId, key) {
  const preset = HIT_PROBABILITY_PRESETS[fieldId].find((p) => p.key === key);
  if (!preset) throw new Error(`no preset "${key}" for ${fieldId}`);
  return preset.value;
}
