// Own the current drum instance and prevent stale loads from enabling a view
// after a different pack wins or the user switches instruments.
import { createDrums } from './engine.js';

export class PackLoader {
  #generation = 0;
  #instrument = null;
  current = null;

  async load(pack, { progress, ready, failed }) {
    this.clear();
    const generation = this.#generation;
    const isCurrent = () => generation === this.#generation;
    try {
      const instrument = await createDrums({ pack, onLoadProgress: info => {
        if (isCurrent()) progress(info);
      } });
      if (isCurrent()) this.#instrument = instrument;
      // Always consume the promise, including for a view navigated away from.
      try { await instrument.load; } finally {
        if (!isCurrent()) instrument.dispose();
      }
      if (!isCurrent()) return;
      this.current = instrument;
      ready();
    } catch (error) {
      if (!isCurrent()) return;
      this.clear();
      failed(error);
    }
  }

  clear() {
    this.#generation++;
    this.current = null;
    this.#instrument?.dispose();
    this.#instrument = null;
  }
}
