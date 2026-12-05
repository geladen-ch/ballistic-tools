// A target's shape (target-shape.js) as the scope view draws it: its size
// and where its point of aim lies from its top-left corner, in metres, with
// `href` its artwork — the picture Hit Probability shows — or, for the two
// the user sizes, none: a plain filled plate, or with `round` a disk.
import { loadTarget, targetResultUrl } from '../../targets.js';

export async function scopeTargetArtwork(shape) {
  if (shape.id === 'circle-gong') {
    const d = shape.diameterM;
    return { round: true, widthM: d, heightM: d, aimXM: d / 2, aimYM: d / 2 };
  }
  if (shape.id === 'rect-plate') {
    return { widthM: shape.widthM, heightM: shape.heightM, aimXM: shape.widthM / 2, aimYM: shape.heightM / 2 };
  }
  const target = await loadTarget(shape.id);
  // The artwork's own extent where it is larger than the scored shape.
  const { pointOfAim, pxPerMeter, artworkWidthM = target.widthM, artworkHeightM = target.heightM } = target.resultSvg;
  return {
    href: targetResultUrl(shape.id).href,
    widthM: artworkWidthM, heightM: artworkHeightM,
    aimXM: pointOfAim.x / pxPerMeter, aimYM: pointOfAim.y / pxPerMeter
  };
}
