/**
 * @typedef {import("../types").VegaSpec} VegaSpec
 * @typedef {import("../types").Dimensions} Dimensions
 */

import { changeset } from "vega";
import embed from "vega-embed";

export class VegaRenderer {
  /**
   * @param {HTMLElement} container
   */
  constructor(container) {
    this._container = container;
    this._vegaResult = null;
    /** @type {Map<string, string>} Mapping of dataset names to Vega runtime dataset names */
    this._vegaDatasetNames = new Map();
    this._generation = 0;
    this.initialized = false;
  }

  /**
   * @param {VegaSpec} spec
   * @param {string[]} datasets
   */
  async initialize(spec, datasets) {
    const generation = ++this._generation;
    const result = await embed(this._container, spec, {
      mode: "vega-lite",
      actions: false,
      renderer: "svg",
    });
    if (generation !== this._generation) {
      result.view.finalize();
      return;
    }
    this._vegaResult?.view?.finalize();
    this._vegaResult = result;
    this.initialized = true;

    // Map available runtime datasets
    this._vegaDatasetNames.clear();

    for (const name of datasets) {
      const exists = this._vegaResult.vgSpec.data?.some((d) => d.name === name);

      if (exists) {
        this._vegaDatasetNames.set(name, name);
      }
    }
  }
  /**
   *
   * @param {Map<string, unknown>} dirtyDatasets
   * @returns {Promise<Set<string>>} A set of dataset names that failed to update
   */
  async updateData(dirtyDatasets) {
    if (!this._vegaResult || dirtyDatasets.size === 0) {
      return new Set(dirtyDatasets.keys());
    }
    console.count("[ha-vega-card] update vega data");

    const view = this._vegaResult.view;

    const failedUpdates = new Set();
    for (const [name, data] of dirtyDatasets) {
      const runtimeName = this._vegaDatasetNames.get(name);

      if (!runtimeName) {
        console.warn(`[ha-vega-card] No Vega dataset mapping for ${name}`);
        failedUpdates.add(name);
        continue;
      }

      const records = Array.isArray(data) ? data : [];

      try {
        view.change(
          runtimeName,
          changeset()
            .remove(() => true)
            .insert(records),
        );

        console.debug(`[ha-vega-card] Updated Vega dataset: ${name}`, records.length);
      } catch (error) {
        console.error("[ha-vega-card] Update Vega failed", error);
        failedUpdates.add(name);
      }
    }

    try {
      await view.runAsync();
      return failedUpdates;
    } catch (error) {
      console.error("[ha-vega-card] Update Vega failed", error);
      return new Set(dirtyDatasets.keys());
    }
  }

  /**
   * @param {Dimensions} dimensions
   */
  async updateDimensions(dimensions) {
    if (!this._vegaResult || !dimensions) {
      return;
    }

    const view = this._vegaResult.view;
    view.width(dimensions.width).height(dimensions.height);
    await view.runAsync();
  }

  destroy() {
    ++this._generation;
    this.initialized = false;
    if (this._vegaResult) {
      this._vegaResult.view.finalize();
      this._vegaResult = null;
    }
    this._vegaDatasetNames.clear();
  }
}
