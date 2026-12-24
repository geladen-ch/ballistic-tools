// Per-uncertainty-source standard-deviation math for the Hit Probability
// feature — converts each source's own native input (a probable error, a
// median radius, a trajectory-perturbing physical quantity, ...) into a
// (x, y) contribution in cm at the target range, and combines independent
// sources into one overall dispersion. Scenario-specific orchestration
// (which sources apply, in what combination) lives in files like
// single-shot.js, not here — this module only holds the shared, reusable
// per-source primitives.
import { computeImpact, solveZeroAngle } from './trajectory.js';
import { angleToLinearAtRange } from '../quantity.js';

// "Median error" as used throughout this feature's uncertainty fields is
// the probable error (PE): the value within +/- which 50% of outcomes
// fall, under an assumed Gaussian. PE = 0.6745 * SD.
export function probableErrorToSD(medianError) {
  return medianError / 0.6745;
}

// R_p (the radius containing fraction p of a circular/isotropic Gaussian)
// follows the Rayleigh distribution's quantile function: R_p = SD *
// sqrt(-2 * ln(1-p)). R50 and R99 are the two fixed points on that curve
// used here; ES-5/ES-10 (average extreme spread over 5- or 10-shot
// groups) don't reduce to a clean function of p the same way (they depend
// on shot count through order statistics), so those two conversion
// factors are supplied directly rather than derived.
//
// The ES factors are E[extreme spread] / SD, which has no closed form for
// more than two shots and has to come from simulation. Both are quoted here
// to six significant figures, from the mcgs project's Monte-Carlo runs
// (https://github.com/lstange/mcgs):
//
//   5 shots:  3.0658795  ->  3.06588
//  10 shots:  3.8115826  ->  3.81158
//
// The five-shot figure is corroborated by an independent deterministic
// route: numerical integration of the 10-dimensional expectation with the
// Cuba library's VEGAS gives 3.0658794642 +- 0.0000015887.
export function r50ToSD(r50) {
  return r50 / 1.1774;
}

// Chi-square 95th percentile at 2 degrees of freedom — the standard
// scaling from per-axis SD to a 95% confidence ellipse for an independent
// (uncorrelated) 2D Gaussian: sqrt(5.991). Equal to the Rayleigh quantile
// sqrt(-2*ln(0.05)) at p=0.95, so it is also r95ToSD's factor below — the
// same quantity consumed in the other direction. The 95% ellipses Hit
// Probability's illustration and the Range Solver's scope view draw use it.
export const ELLIPSE_95_FACTOR = 2.4477;

// Same Rayleigh-quantile formula as r50ToSD/r99ToSD above, at p=0.95.
export function r95ToSD(r95) {
  return r95 / ELLIPSE_95_FACTOR;
}

export function r99ToSD(r99) {
  return r99 / 3.0349;
}

export function es5ToSD(es5) {
  return es5 / 3.06588;
}

export function es10ToSD(es10) {
  return es10 / 3.81158;
}

// Inverse of r50ToSD — used to normalize a dispersion already expressed as
// an SD (however it was derived: any of the conventions above) into R50,
// the one convention this app stores an Arsenal cartridge's own rifle
// precision as (see conventionValueToR50Mrad below).
export function sdToR50(sd) {
  return sd * 1.1774;
}

// Every precision "convention" this app lets a user express a dispersion
// in, mapped to its own value->SD converter above. Shared by Hit
// Probability's simplified-combined-precision convention selector (single-
// shot.js/spotter-corrected.js) and the Arsenal cartridge form's own
// precision field (cartridge-precision-field.js) — a single place to add a
// new convention (see r95's own addition above) rather than three.
export const CONVENTION_TO_SD = { r50: r50ToSD, r95: r95ToSD, r99: r99ToSD, es5: es5ToSD, es10: es10ToSD };

// Re-expresses an angular dispersion quoted under a chosen convention as
// its R50, in the same angle unit it was given in — the one form an
// Arsenal cartridge's own rifle precision is stored in, regardless of
// which convention the user found easiest to measure/quote it in.
export function conventionValueToR50(value, convention) {
  return sdToR50(CONVENTION_TO_SD[convention](value));
}

// The one per-shot R50 (rad) a rifle-precision input resolves to, for a consumer that wants a single isotropic
// figure (the Truing Session's group noise) rather than Hit Probability's per-axis one: the shape
// of Hit Probability's `ownErrors` (precisionMode, detailed, simplified). Detailed adds bench rifle, sights and shooter
// skill in quadrature on the VERTICAL axis -- the shooter's position scales their skill by positionV, not the rifle or
// the sights -- since come-up is what such a consumer reads off the target; simplified is the combined value as entered,
// in its own convention (it already includes the sights).
export function precisionToR50({ precisionMode, detailed, simplified }) {
  if (precisionMode === 'simplified') return conventionValueToR50(simplified.value, simplified.convention);
  const { benchR50, sightsR50 = 0, shooterR50, positionV } = detailed;
  return sdToR50(Math.hypot(r50ToSD(benchR50), r50ToSD(sightsR50), r50ToSD(shooterR50) * positionV));
}

// A dispersion already expressed as an angle (rad) — bench rifle
// precision, shooter skill, the simplified combined-precision field —
// converted to a linear SD (m) at the target range via the standard
// small-angle definition (1 mrad subtends 1 mm per metre of range).
export function angularSDToLinear(sdRad, rangeM) {
  return angleToLinearAtRange(sdRad, rangeM);
}

// Evaluates the trajectory-implied (x,y) miss at `paramName` = nominal±sd
// (all else held fixed), relative to the already-computed nominal impact,
// and averages the two (possibly asymmetric) magnitudes — the standard
// finite-difference sensitivity technique used throughout this feature for
// any source that perturbs the physics itself (as opposed to one already
// expressed as a direct dispersion). `launchAngle` and `nominalImpact` are
// passed in rather than recomputed here since the caller computes them
// once and reuses them across every source.
export function trajectoryPerturbationSD(nominalState, paramName, nominalValue, sd, targetRange, launchAngle, nominalImpact) {
  if (!sd) return { x: 0, y: 0 };
  const plus = computeImpact({ ...nominalState, [paramName]: nominalValue + sd, launchAngle }, targetRange);
  const minus = computeImpact({ ...nominalState, [paramName]: nominalValue - sd, launchAngle }, targetRange);
  const x = (Math.abs(plus.windageM - nominalImpact.windageM) + Math.abs(nominalImpact.windageM - minus.windageM)) / 2;
  const y = (Math.abs(plus.dropM - nominalImpact.dropM) + Math.abs(nominalImpact.dropM - minus.dropM)) / 2;
  return { x, y };
}

// Range-estimation error is a distinct mechanism from the physics
// perturbations above: the shooter dials/holds for their *estimated*
// range, not the true one, so this re-solves the launch angle at
// `targetRange +/- sd` (as if that were the real range) and evaluates the
// resulting impact at the *actual* target range — "dialed for the wrong
// range." Vertical only: a mis-dialed elevation doesn't move windage.
export function rangeEstimationSD(nominalState, sd, targetRange, nominalImpact) {
  if (!sd) return { x: 0, y: 0 };
  const anglePlus = solveZeroAngle({ ...nominalState, zeroRange: targetRange + sd });
  const angleMinus = solveZeroAngle({ ...nominalState, zeroRange: targetRange - sd });
  const plus = computeImpact({ ...nominalState, launchAngle: anglePlus }, targetRange);
  const minus = computeImpact({ ...nominalState, launchAngle: angleMinus }, targetRange);
  const y = (Math.abs(plus.dropM - nominalImpact.dropM) + Math.abs(nominalImpact.dropM - minus.dropM)) / 2;
  return { x: 0, y };
}

// A shooter leading a laterally-moving target by `estimatedSpeed * tof`
// (correctly, for their own estimate) misses by the error in that speed
// estimate alone: SD_x = estimatedSpeed * tof * SD(speedError), in
// metres like every other contribution in this module. `speedError` is
// the median error as a fraction of the estimated speed.
// Horizontal only — target motion is lateral-only in this model, mirroring
// wind's own lateral-only treatment.
export function movingTargetLeadSD(estimatedSpeed, speedError, tof) {
  if (!estimatedSpeed || !speedError) return { x: 0, y: 0 };
  const x = estimatedSpeed * tof * probableErrorToSD(speedError);
  return { x, y: 0 };
}

// The condition-error sources of every hit-probability scenario — range,
// temperature, pressure and wind estimation, and the moving target's lead —
// as a list of { id, x, y } contributions (m), in that order. They are the
// errors a shot shares with every other shot fired under the same
// conditions, as opposed to the shooter's and the rifle's own. Each source
// is skipped when its error is zero; `launchAngle` and `nominalImpact` come
// from the caller's own solve of the dial-in, reused across all sources.
export function conditionContributions(nominalState, conditionErrors, targetRange, launchAngle, nominalImpact) {
  const { distanceMedianError, tempMedianErrorC, pressureMedianErrorPa, windMedianErrorMs, movingTarget } = conditionErrors;
  const contributions = [];
  if (distanceMedianError) {
    const sdMeters = probableErrorToSD(distanceMedianError) * targetRange;
    contributions.push({ id: 'distanceEstimation', ...rangeEstimationSD(nominalState, sdMeters, targetRange, nominalImpact) });
  }
  if (tempMedianErrorC) {
    const sd = probableErrorToSD(tempMedianErrorC);
    contributions.push({ id: 'temperatureEstimation', ...trajectoryPerturbationSD(nominalState, 'tempC', nominalState.tempC, sd, targetRange, launchAngle, nominalImpact) });
  }
  if (pressureMedianErrorPa) {
    const sd = probableErrorToSD(pressureMedianErrorPa);
    contributions.push({ id: 'pressureEstimation', ...trajectoryPerturbationSD(nominalState, 'pressurePa', nominalState.pressurePa, sd, targetRange, launchAngle, nominalImpact) });
  }
  if (windMedianErrorMs) {
    const sd = probableErrorToSD(windMedianErrorMs);
    // Wind has no nominal component in this model — perturb around a zero baseline explicitly, not
    // nominalState.windSpeed (which the caller always sets to 0 anyway, but this stays correct even if that ever changes).
    contributions.push({ id: 'windEstimation', ...trajectoryPerturbationSD(nominalState, 'windSpeed', 0, sd, targetRange, launchAngle, nominalImpact) });
  }
  if (movingTarget && movingTarget.speedMs && movingTarget.speedMedianError) {
    contributions.push({ id: 'movingTarget', ...movingTargetLeadSD(movingTarget.speedMs, movingTarget.speedMedianError, nominalImpact.tof) });
  }
  return contributions;
}

// Independent sources' variances add — this is the only place that
// assumption is used, so it's centralized here. `contributions` is a list
// of { id, x, y } (each source's own linear SD, m, from the functions
// above); the same list is returned alongside the combined totals so
// callers can build a contribution-% breakdown without recomputing
// anything.
export function combineSD(contributions) {
  let varX = 0, varY = 0;
  for (const c of contributions) {
    varX += c.x * c.x;
    varY += c.y * c.y;
  }
  return { sdX: Math.sqrt(varX), sdY: Math.sqrt(varY), contributions };
}
