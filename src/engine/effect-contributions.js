// How much of a trajectory's windage and drop each optional effect is
// responsible for: spin drift, the Coriolis effect's horizontal part and
// its vertical part (Eötvös). Each is the difference, row by row, between
// the shot as it is and the same shot flown with just that effect switched
// off — so it is exactly the effect's share of what the windage and drop
// columns show (spin drift's includes the zero's own compensation when
// "account for spin drift when zeroing" is on). Only the effects that are
// on and computable for this state get a reference run; a state with none
// costs nothing beyond the plain integrate().
//
// Each point gains (metres, the engine's own signs: windage + left, drop
// + up): `spinDriftM`, `coriolisWindageM`, `eotvosDropM` — present only
// for an effect that applies (see `contributions`), and only on a row the
// reference run also reached.
import { integrate, resolveMuzzleVelocity } from './trajectory.js';
import { resolveSpinDriftMode } from './spin-drift.js';
import { earthEffectsStatus } from './earth-effects.js';

// Which contributions this state has: { spinDrift, coriolis, eotvos }.
export function availableContributions(state) {
  const coriolis = earthEffectsStatus(state).coriolis;
  return {
    spinDrift: resolveSpinDriftMode(state, resolveMuzzleVelocity(state)) !== 'off',
    coriolis: coriolis === 'included' || coriolis === 'horizontalOnly',
    eotvos: coriolis === 'included'
  };
}

function byRange(points) {
  return new Map(points.map((p) => [p.range, p]));
}

export function integrateWithContributions(state) {
  const result = integrate(state);
  const contributions = availableContributions(state);
  if (!contributions.spinDrift && !contributions.coriolis) return { ...result, contributions };
  const withoutSpin = contributions.spinDrift ? byRange(integrate({ ...state, spinDriftMode: 'off', calculateSpinDrift: false }).points) : null;
  const withoutCoriolis = contributions.coriolis ? byRange(integrate({ ...state, coriolisEnabled: false }).points) : null;
  const points = result.points.map((p) => {
    const out = { ...p };
    const s = withoutSpin && withoutSpin.get(p.range);
    if (s) out.spinDriftM = p.windageM - s.windageM;
    const c = withoutCoriolis && withoutCoriolis.get(p.range);
    if (c) {
      out.coriolisWindageM = p.windageM - c.windageM;
      if (contributions.eotvos) out.eotvosDropM = p.dropM - c.dropM;
    }
    return out;
  });
  return { ...result, points, contributions };
}
