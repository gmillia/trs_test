import { createDeviceState, pushDeviceReading, type DeviceState } from './services/deviceStream.ts';
import { toWindowSummary } from './services/windows.ts';
import type { Config, Reading, WindowSummary } from './types.ts';

export type Stream = {
  /** Accept one reading, in arrival order. Returns any windows that just became final. */
  push(reading: Reading): WindowSummary[];
  /** The input is over. Returns every window still open. */
  end(): WindowSummary[];
};

/** The state of every device that has sent a reading, keyed by `deviceId`. */
type StateByDevice = Map<string, DeviceState>;

/**
 * Tier 2. A streaming version of `summarize` that holds bounded memory.
 * See "Tier 2" in the README, and "Streaming memory" in NOTES.md.
 *
 * `push` passes the reading to its own device's state, which returns the windows that just became
 * final. `end` returns the windows still open and clears everything, so do not push after it.
 */
export function createStream(config: Config): Stream {
  const stateByDevice: StateByDevice = new Map();

  return {
    push(reading) {
      let device = stateByDevice.get(reading.deviceId);

      if (device === undefined) {
        device = createDeviceState();
        stateByDevice.set(reading.deviceId, device);
      }

      return pushDeviceReading(device, reading, config);
    },

    end() {
      const openWindows = summarizeOpenWindows(stateByDevice);
      stateByDevice.clear();

      return openWindows;
    },
  };
}

/** The summaries of every window that is still open, for all devices. */
function summarizeOpenWindows(stateByDevice: StateByDevice): WindowSummary[] {
  const summaries: WindowSummary[] = [];

  for (const [deviceId, { openWindows }] of stateByDevice) {
    for (const [windowStart, stats] of openWindows) {
      summaries.push(toWindowSummary(deviceId, windowStart, stats));
    }
  }

  return summaries;
}
