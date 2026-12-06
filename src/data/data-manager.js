import { readHistory, readSource } from "./sources.js";
import { transformData } from "./transform.js";
export class DataManager {
  constructor() {
    // Data storage
    this._entities = new Map();
    this._datasets = new Map();

    // History management
    this._historyStatus = new Map();

    this._generation = 0;
  }

  reset() {
    this._generation++;
    this._entities.clear();
    this._datasets.clear();
    this._historyStatus.clear();
  }

  // Manage entities
  hasEntity(name) {
    return this._entities.has(name);
  }
  setEntity(name, entity) {
    this._entities.set(name, entity);
  }
  getEntity(name) {
    return this._entities.get(name);
  }

  //Manage datasets
  hasDatasets() {
    return this._datasets.size > 0;
  }
  hasDataset(name) {
    return this._datasets.has(name);
  }
  setDataset(name, data) {
    return this._datasets.set(name, data);
  }
  getDataset(name) {
    return this._datasets.get(name);
  }
  getDatasets() {
    return this._datasets;
  }
  deleteDataset(name) {
    this._datasets.delete(name);
  }

  updateStates(hass, config) {
    const dirtyDatasets = new Set();
    if (!config || !hass) return dirtyDatasets;

    for (const source of config.data) {
      // History has its own update mechanism
      if (source.source === "history") continue;

      const entity = hass.states[source.entity];

      if (this.hasEntity(source.name) && this.getEntity(source.name) === entity) {
        continue;
      }

      this.setEntity(source.name, entity);

      try {
        const rawData = readSource(source, entity);
        const data = transformData(rawData, source.transform);

        this.setDataset(source.name, data);
      } catch (error) {
        console.error(`[ha-vega-card] Dataset error: ${source.name}`, error);

        this.deleteDataset(source.name);
      }
      dirtyDatasets.add(source.name);
    }

    return dirtyDatasets;
  }
  async updateHistory(hass, source) {
    const name = source.name;
    const generation = this._generation;

    const status = this._historyStatus.get(name) ?? {
      loading: false,
      lastUpdated: null,
      error: null,
    };

    // Prevent simultaneous requests
    if (status.loading) return false;

    status.loading = true;
    status.error = null;

    this._historyStatus.set(name, status);
    try {
      const data = await readHistory(hass, source);

      // Ignore responses from old configurations
      if (generation !== this._generation) {
        return false;
      }

      this.setDataset(name, data);

      status.lastUpdated = new Date();
      status.error = null;

      console.debug(`[ha-vega-card] History updated: ${name}`, data.length, "records");
      return true;
    } catch (error) {
      if (generation !== this._generation) {
        return false;
      }

      status.error = error.message;

      console.error(`[ha-vega-card] History error: ${name}`, error);
      return false;
    } finally {
      if (generation === this._generation) {
        status.loading = false;
      }
    }
  }
}
