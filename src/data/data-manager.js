/**
 * @typedef {import("../types.js").CardConfig} CardConfig
 * @typedef {import("../types.js").EntityState} EntityState
 * @typedef {import("../types.js").HomeAssistant} HomeAssistant
 * @typedef {import("../types.js").HistorySource} HistorySource
 */
/**
 * @typedef {() => void} DataCallback
 *
 * @typedef {{
 *   loading: boolean,
 *   lastUpdated: Date | null,
 *   error: string | null
 * }} HistoryStatus
 */
import { readHistory, readSource } from "./sources.js";
import { transformData } from "./transform.js";
export class DataManager {
  constructor() {
    // Data storage
    this._entities = new Map();
    /** @type {Map<string, unknown>} */
    this._datasets = new Map();

    // History management
    /** @type {Map<string, HistoryStatus>} */
    this._historyStatus = new Map();
    this._historyTimers = new Map();
    this._staleHistory = new Set();

    // Prevent outdated async responses
    this._generation = 0;

    /** @type {Set<DataCallback>} */
    this._subscribers = new Set();
  }

  /**
   * @param {CardConfig} config
   */
  start(config) {
    if (!config) return;

    for (const source of config.sources.values()) {
      if (source.source !== "history") continue;

      // Initial fetch
      this._staleHistory.add(source.name);

      const interval = (source.refresh_interval ?? 300) * 1000;

      this._markStaleAfterTimeout(source.name, interval);
    }
    if (this._staleHistory.size > 0) {
      this._notifySubscribers();
    }
  }
  stop() {
    this._generation++;
    for (const status of this._historyStatus.values()) {
      status.loading = false;
    }
    for (const { timer } of this._historyTimers.values()) {
      clearTimeout(timer);
    }
    this._historyTimers.clear();
  }
  /**
   * @param {string} name
   * @param {number} timeout
   */
  _markStaleAfterTimeout(name, timeout) {
    const deadline = Date.now() + timeout;
    const existing = this._historyTimers.get(name);

    if (existing) {
      if (existing.deadline <= deadline) {
        // no need to postpone the timeout
        return;
      }
      // cancel current timer
      clearTimeout(existing.timer);
    }

    const timer = setTimeout(() => {
      this._historyTimers.delete(name);
      this._staleHistory.add(name);
      this._notifySubscribers();
    }, timeout);

    this._historyTimers.set(name, { timer, deadline });
  }

  reset() {
    this.stop();
    this._entities.clear();
    this._datasets.clear();
    this._historyStatus.clear();
    this._staleHistory.clear();
  }

  /**
   * @param {DataCallback} callback
   */
  subscribe(callback) {
    this._subscribers.add(callback);
  }
  /**
   * @param {DataCallback} callback
   */
  unsubscribe(callback) {
    this._subscribers.delete(callback);
  }
  _notifySubscribers() {
    for (const callback of this._subscribers) {
      callback();
    }
  }
  // Manage entities
  /**
   * @param {string} name
   */
  hasEntity(name) {
    return this._entities.has(name);
  }
  /**
   * @param {string} name
   * @param {EntityState} entity
   */
  setEntity(name, entity) {
    this._entities.set(name, entity);
  }
  /**
   * @param {string} name
   */
  getEntity(name) {
    return this._entities.get(name);
  }

  //Manage datasets
  hasDatasets() {
    return this._datasets.size > 0;
  }
  /**
   * @param {string} name
   */
  hasDataset(name) {
    return this._datasets.has(name);
  }
  /**
   * @param {string} name
   * @param {unknown} data
   */
  setDataset(name, data) {
    return this._datasets.set(name, data);
  }
  /**
   * @param {string} name
   */
  getDataset(name) {
    return this._datasets.get(name);
  }
  getDatasets() {
    return this._datasets;
  }
  /**
   * @param {string} name
   */
  deleteDataset(name) {
    this._datasets.delete(name);
  }
  /**
   * @param {HomeAssistant} hass
   * @param {CardConfig} config
   */
  update(hass, config) {
    const dirtyDatasets = this._updateStates(hass, config);
    const pendingHistory = this._updateStaleHistory(hass, config);
    return { dirtyDatasets, pendingHistory };
  }
  /**
   * @param {HomeAssistant} hass
   * @param {CardConfig} config
   */
  async _updateStaleHistory(hass, config) {
    // console.debug("[DataManager] Stale history", {
    //   stale: [...this._staleHistory],
    //   generation: this._generation,
    //   hasHass: !!hass,
    //   hasConfig: !!config,
    // });
    const changed = new Set();
    if (!config || !hass) return changed;

    const staleHistory = new Set(this._staleHistory);
    this._staleHistory.clear();
    for (const name of staleHistory) {
      const source = config.sources.get(name);
      if (!source) {
        console.warn(`[ha-vega-card] Unknown history source: ${name}`);
        continue;
      }

      if (source.source !== "history") continue;
      const result = await this._updateHistory(hass, name, source);
      // console.debug("[DataManager] History result", {
      //   name,
      //   result,
      //   generation: this._generation,
      // });

      switch (result) {
        case "updated":
          changed.add(name);
          this._markStaleAfterTimeout(name, (source.refresh_interval ?? 300) * 1000);
          break;
        case "error":
          this._markStaleAfterTimeout(name, 10_000);
          break;
        case "loading":
          break;
        case "outdated":
          break;
      }
    }
    return changed;
  }
  /**
   * @param {HomeAssistant} hass
   * @param {CardConfig} config
   * @returns {Set<string>} The set of dirty dataset names
   */
  _updateStates(hass, config) {
    const dirtyDatasets = new Set();
    if (!config || !hass) return dirtyDatasets;

    for (const [name, source] of config.sources) {
      // History has its own update mechanism
      if (source.source === "history") continue;

      const entity = hass.states[source.entity];

      if (this.hasEntity(name) && this.getEntity(name) === entity) {
        continue;
      }

      this.setEntity(name, entity);

      try {
        const rawData = readSource(source, entity);
        const data = source.transform ? transformData(rawData, source.transform) : rawData;

        this.setDataset(name, data);
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);

        console.error(`[ha-vega-card] Dataset error: ${name}`, message);

        this.deleteDataset(name);
      }
      dirtyDatasets.add(name);
    }

    return dirtyDatasets;
  }
  /**
   * @param {HomeAssistant} hass
   * @param {string} name
   * @param {HistorySource} source
   */
  async _updateHistory(hass, name, source) {
    const generation = this._generation;

    const status =
      this._historyStatus.get(name) ??
      /** @type {HistoryStatus} */ ({
        loading: false,
        lastUpdated: null,
        error: null,
      });

    // Prevent simultaneous requests
    if (status.loading) return "loading";

    status.loading = true;
    status.error = null;

    this._historyStatus.set(name, status);
    try {
      const data = await readHistory(hass, source);

      // Ignore responses from old configurations
      if (generation !== this._generation) {
        return "outdated";
      }

      this.setDataset(name, data);

      status.lastUpdated = new Date();
      status.error = null;

      console.debug(`[ha-vega-card] History updated: ${name}`, data.length, "records");
      return "updated";
    } catch (error) {
      if (generation !== this._generation) {
        return "outdated";
      }
      const message = error instanceof Error ? error.message : String(error);

      status.error = message;

      console.error(`[ha-vega-card] History error: ${name}`, message);
      return "error";
    } finally {
      if (generation === this._generation) {
        status.loading = false;
      }
    }
  }
}
