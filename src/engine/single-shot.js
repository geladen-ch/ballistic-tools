// Orchestrates the "Single shot" scenario: solves the dial-in angle (at
// the battle zero if one is set, otherwise at the target range itself, so
// the nominal vertical offset is ~0 by construction), builds every active
// uncertainty source's own (x,y) contribution, combines them, and returns
// the (sdX, sdY, offsetX, offsetY) a target's own hitProbability()
// function consumes. All linear values are m, angles are rad — the
// caller (the view) converts whatever display unit the user typed into
// these engine units first, same as every other tool in this app.
import { solveZeroAngle, computeImpact } from './trajectory.js';
import {
  r50ToSD, CONVENTION_TO_SD, angularSDToLinear,
  trajectoryPerturbationSD, conditionContributions, combineSD
} from './dispersion-sources.js';

export function computeSingleShot({
  nominalState, targetRange, battleZeroRange,
  aimOffsetXM = 0, aimOffsetYM = 0,
  ownErrors, conditionErrors
}) {
  const zeroRange = battleZeroRange ?? targetRange;
  const launchAngle = solveZeroAngle({ ...nominalState, zeroRange });
  const nominalImpact = computeImpact({ ...nominalState, launchAngle }, targetRange);

  const contributions = [];

  if (ownErrors.muzzleVelocitySD) {
    contributions.push({
      id: 'muzzleVelocity',
      ...trajectoryPerturbationSD(nominalState, 'muzzleVelocity', nominalState.muzzleVelocity, ownErrors.muzzleVelocitySD, targetRange, launchAngle, nominalImpact)
    });
  }

  if (ownErrors.precisionMode === 'simplified') {
    const { value, convention } = ownErrors.simplified;
    if (value) {
      const linear = angularSDToLinear(CONVENTION_TO_SD[convention](value), targetRange);
      contributions.push({ id: 'combinedPrecision', x: linear, y: linear });
    }
  } else {
    const { benchR50, sightsR50 = 0, shooterR50, positionH, positionV } = ownErrors.detailed;
    if (benchR50) {
      const linear = angularSDToLinear(r50ToSD(benchR50), targetRange);
      contributions.push({ id: 'benchPrecision', x: linear, y: linear });
    }
    // The sights' own aiming error: isotropic, and not scaled by the shooting position.
    if (sightsR50) {
      const linear = angularSDToLinear(r50ToSD(sightsR50), targetRange);
      contributions.push({ id: 'sights', x: linear, y: linear });
    }
    if (shooterR50) {
      const linear = angularSDToLinear(r50ToSD(shooterR50), targetRange);
      contributions.push({ id: 'shooterSkill', x: linear * positionH, y: linear * positionV });
    }
  }

  contributions.push(...conditionContributions(nominalState, conditionErrors, targetRange, launchAngle, nominalImpact));

  const { sdX, sdY } = combineSD(contributions);

  return {
    sdX, sdY,
    offsetX: nominalImpact.windageM + aimOffsetXM,
    offsetY: nominalImpact.dropM + aimOffsetYM,
    contributions,
    launchAngleRad: launchAngle
  };
}
