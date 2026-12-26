// The position boxes of a place on the Earth as the shooter enters or measures it: latitude and longitude (each with a
// ± button), optionally the altitude, and a "Use GPS" button with its status line. Pasting "47.37, 8.54" into either
// coordinate box fills both. Shared by the online-weather block (weather/weather-block.js, with the altitude) and the
// atmosphere section's own position block for the Earth effects (sections/atmosphere-section.js, without it) — never
// both on one screen, so the field ids stay unique.
//
// Neutral about where the values go: `onEdited(extra)` after a box was edited by hand (`extra` is
// { altitudeSource: 'manual' } for the altitude box), `onGps(patch)` with a finished GPS run's device-position patch
// ({ latRad, lonRad, gps, and altitudeM/altitudeSource when the run measured a usable height }), its boxes already filled.
// SI throughout: radians and metres; the fields convert at their edge.
import { el } from '../dom.js';
import { t } from '../i18n.js';
import { unitField } from './unit-field.js';
import { FIELD_BOUNDS } from '../units.js';
import { degToRad } from '../quantity.js';
import { parseLatLon } from '../weather/location.js';
import { gpsButton } from './gps-button.js';

/**
 * @param {{
 *   latRad?: number|null, lonRad?: number|null, altitudeM?: number|null,
 *   withAltitude?: boolean,
 *   onEdited?: (extra:object) => void,
 *   onGps?: (patch:object) => void,
 *   onGpsEnd?: () => void
 * }} o
 * @returns {{node: HTMLElement, latField: object, lonField: object, altField: object|null}}
 */
export function positionInputs({ latRad = null, lonRad = null, altitudeM = null, withAltitude = true, onEdited = () => {}, onGps = () => {}, onGpsEnd = () => {} }) {
  const latSign = signToggleButton();
  const lonSign = signToggleButton();
  const latField = unitField({
    id: 'latitudeRad', ...FIELD_BOUNDS.latitudeRad, step: degToRad(0.0001), optional: true, before: latSign,
    value: latRad, onInput: () => onEdited({}),
  });
  const lonField = unitField({
    id: 'longitudeRad', ...FIELD_BOUNDS.longitudeRad, step: degToRad(0.0001), optional: true, before: lonSign,
    value: lonRad, onInput: () => onEdited({}),
  });
  wireSignToggle(latSign, latField.input);
  wireSignToggle(lonSign, lonField.input);
  const altField = withAltitude ? unitField({
    id: 'deviceAltitudeM', ...FIELD_BOUNDS.deviceAltitudeM, step: 10, optional: true,
    value: altitudeM, onInput: () => onEdited({ altitudeSource: 'manual' }),
  }) : null;
  // Pasting "47.37, 8.54" into either coordinate box fills both.
  for (const field of [latField, lonField]) {
    field.input.addEventListener('paste', (event) => {
      const text = event.clipboardData?.getData('text') ?? '';
      const position = text && Number.isNaN(Number(text.trim())) ? parseLatLon(text) : null;
      if (!position) return;
      event.preventDefault();
      latField.setEngineValue(position.latRad);
      lonField.setEngineValue(position.lonRad);
      onEdited({});
    });
  }
  const gps = gpsButton({
    onResult: ({ position, altitude, altitudeValid }) => {
      latField.setEngineValue(position.latRad);
      lonField.setEngineValue(position.lonRad);
      const patch = {
        latRad: position.latRad, lonRad: position.lonRad,
        gps: { accuracyM: position.accuracyM, sigmaM: altitude?.sigmaM ?? null, fixes: altitude?.count ?? 0, at: Date.now() },
      };
      if (altitudeValid) {
        if (altField) altField.setEngineValue(altitude.heightM);
        patch.altitudeM = altitude.heightM;
        patch.altitudeSource = 'gps';
      }
      onGps(patch);
    },
    onEnd: () => onGpsEnd(),
  });
  const node = el('div', { class: 'weather-position' }, [
    el('div', { class: 'weather-position-coords' }, [latField.node, lonField.node]),
    altField ? altField.node : null,
    el('div', { class: 'field-action-row' }, [gps.button]),
    gps.status,
  ]);
  return { node, latField, lonField, altField };
}

// A ± button beside a coordinate box. Android keyboards (Gboard, Samsung) open a number pad without a minus key for a
// number input, so a southern latitude or western longitude could not be typed there at all.
function signToggleButton() {
  const label = t('onlineWeather.tool.changeSign');
  return el('button', { type: 'button', class: 'secondary weather-sign-toggle', title: label, 'aria-label': label }, ['±']);
}

// Flips the sign of the number in `input` and reports it as an edit, so validation and the field's onInput run.
// A blank or unparseable box has no sign to flip and is left alone.
function wireSignToggle(button, input) {
  button.addEventListener('click', () => {
    const raw = input.value.trim();
    if (raw === '' || Number.isNaN(parseFloat(raw))) return;
    input.value = raw.startsWith('-') ? raw.slice(1) : `-${raw}`;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
