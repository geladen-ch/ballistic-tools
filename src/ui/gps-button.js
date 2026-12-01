// A "Use GPS" button with its status line: one press starts a GPS run (locateGps — best horizontal fix, averaged
// altitude), a second press stops it early and keeps what was measured so far. The line under the button reports
// progress, the result or why there is none. Shared by the weather block's position inputs and the location form.
// SI throughout: radians and metres; lengths are formatted only for the status text.
import { el } from '../dom.js';
import { t } from '../i18n.js';
import { formatFieldValue, UNIT_GROUPS } from '../units.js';
import { getUnit } from '../prefs.js';
import { locateGps, geoErrorCode } from '../weather/location.js';
import { isValidAltitude } from '../device-position-state.js';

const timeText = (ms) => new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
const lengthText = (m) => {
  const group = UNIT_GROUPS.altitude;
  const unit = getUnit('altitude');
  return formatFieldValue('altitudeM', m, group.choices.some((c) => c.unit === unit) ? unit : group.defaultUnit);
};

/**
 * @param {{
 *   onResult: (r:{position:{latRad:number, lonRad:number, accuracyM:number}, altitude:object|null, altitudeValid:boolean}) => void,
 *   onEnd?: () => void,
 *   locate?: typeof locateGps
 * }} o
 *   onResult: a run ended with a position; `altitude` is locateGps's summary (null if the device reported none),
 *     `altitudeValid` whether its height is inside the altitude field's bounds
 *   onEnd: after every run, successful or not
 * @returns {{button: HTMLButtonElement, status: HTMLElement}}
 */
export function gpsButton({ onResult, onEnd = () => {}, locate = locateGps }) {
  const button = el('button', { type: 'button', class: 'secondary', i18n: 'onlineWeather.tool.useGps' });
  const status = el('p', { class: 'hint weather-gps-status' });
  let run = null;

  function setStatus(text, warning = false) {
    status.textContent = text;
    status.classList.toggle('warning', warning);
  }

  button.addEventListener('click', () => {
    if (run) { run.cancel(); return; }
    button.textContent = t('onlineWeather.tool.stopGps');
    setStatus(t('onlineWeather.tool.gps.waiting'));
    run = locate({
      onFix: ({ position, count, estimate }) => setStatus(t('onlineWeather.tool.gps.progress', {
        accuracy: lengthText(position.accuracyM), count,
        altitude: estimate ? lengthText(estimate.heightM) : '–',
      })),
    });
    run.promise.then(({ position, altitude }) => {
      const altitudeValid = !!altitude && isValidAltitude(altitude.heightM);
      if (altitudeValid) {
        setStatus(t('onlineWeather.tool.gps.done', {
          accuracy: lengthText(position.accuracyM), altitude: lengthText(altitude.heightM),
          sigma: lengthText(altitude.sigmaM), time: timeText(Date.now()),
        }));
      } else setStatus(t('onlineWeather.tool.gps.noAltitude'));
      onResult({ position, altitude, altitudeValid });
    }).catch((e) => setStatus(t(`onlineWeather.tool.gps.error.${geoErrorCode(e)}`), true))
      .finally(() => { run = null; button.textContent = t('onlineWeather.tool.useGps'); onEnd(); });
  });

  return { button, status };
}
