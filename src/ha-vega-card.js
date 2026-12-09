/**
 * @typedef {import("./types.js").CardConfig} CardConfig
 * @typedef {import("./types.js").EntityState} EntityState
 * @typedef {import("./types.js").HomeAssistant} HomeAssistant
 * @typedef {import("./types.js").HistorySource} HistorySource
 */
/** @typedef {import("vega-embed").VisualizationSpec} VisualizationSpec */
import { changeset } from "vega";
import embed from "vega-embed";
import { parseConfig } from "./config.js";
import { DataManager } from "./data/data-manager.js";

class HaVegaCard extends HTMLElement {
  constructor() {
    super();

    /** @type {CardConfig | null} */
    this._config = null;
    /** @type {HomeAssistant | null} */
    this._hass = null;
    /** @type {HTMLElement | null} */
    this._card = null;

    this._dataManager = new DataManager();
    this.updateData = this.updateData.bind(this);
    /** @type {() => void} */
    this.updateData = this.updateData.bind(this);
    this._dataManager.subscribe(this.updateData);

    // Data update management
    /** @type {Set<string>} */
    this._dirtyDatasets = new Set();

    // Prevent outdated async responses
    this._generation = 0;

    // Vega rendering
    /** @type {HTMLElement | null} */
    this._vegaContainer = null;
    this._vegaResult = null;
    this._vegaRenderQueue = Promise.resolve();
    this._vegaDatasetNames = new Map();

    // Manage container size correctly
    /** @type {ResizeObserver | null} */
    this._resizeObserver = null;
    /** @type {{width: number , height: number } | null} */
    this._dimensions = null;
    /** @type {boolean} */
    this._heightFromParent = false;
  }

  // --------------------------------------------------
  // CONFIGURATION
  // --------------------------------------------------

  /**
   * @param {unknown} input
   */
  setConfig(input) {
    console.debug("[ha-vega-card] setConfig");

    // 1. Validate before changing anything
    const config = parseConfig(input);

    // 2. Invalidate pending async operations
    this._generation++;

    // 3. Stop existing background activity
    this._dataManager.stop();

    // Reset Vega for the new configuration
    this.destroyVega();

    // Remove any previously imposed fallback height
    if (this._vegaContainer && this._vegaContainer instanceof HTMLElement) {
      this._vegaContainer.style.height = "";
    }

    // 4. Store new configuration
    this._config = config;

    // 5. Reset data state
    this._dataManager.reset();
    this._dirtyDatasets.clear();
    this._vegaDatasetNames.clear();

    // 6. Reset layout state
    this._dimensions = null;
    this._heightFromParent = false;

    // 7. Configure host element
    this.style.display = "block";
    this.style.width = "100%";
    this.style.height = "100%";

    // 8. Read current HA states
    this.updateData();

    // 9. Restart history updates
    if (this.isConnected) {
      this._dataManager.start(config);
    }
  }

  // --------------------------------------------------
  // HOME ASSISTANT STATE UPDATES
  // --------------------------------------------------

  /**
   * @param {HomeAssistant} hass
   */
  set hass(hass) {
    this._hass = hass;
    this.updateData();
  }
  updateData() {
    if (!this._hass || !this._config) return;
    const { dirtyDatasets, pendingHistory } = this._dataManager.update(this._hass, this._config);
    // console.debug("[ha-vega-card] updateData", {
    //   dirtyDatasets: [...dirtyDatasets],
    //   pendingHistory,
    // });
    for (const name of dirtyDatasets) {
      this._dirtyDatasets.add(name);
    }
    if (dirtyDatasets.size > 0 && this.isConnected) {
      this.render();
    }
    pendingHistory.then((historyChanged) => {
      // console.debug("[ha-vega-card] History completed", [...historyChanged]);
      for (const name of historyChanged) {
        this._dirtyDatasets.add(name);
      }
      if (historyChanged.size > 0 && this.isConnected) {
        this.render();
      }
    });
  }

  // --------------------------------------------------
  // LIFECYCLE
  // --------------------------------------------------

  connectedCallback() {
    console.debug("[ha-vega-card] connected", {
      hasConfig: !!this._config,
      hasHass: !!this._hass,
    });
    if (!this._config) return;
    this._dataManager.start(this._config);
    // Restore visualization if data already exists
    if (this._dataManager.hasDatasets()) {
      this.render();
    }

    this.observeDimensions();
  }

  disconnectedCallback() {
    this._dataManager.stop();

    // Invalidate pending requests
    this._generation++;

    this.destroyVega();
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
  }

  destroyVega() {
    if (this._vegaResult) {
      this._vegaResult.finalize();
      this._vegaResult = null;
    }
    this._vegaDatasetNames.clear();
  }
  // --------------------------------------------------
  // RENDERING
  // --------------------------------------------------

  render() {
    if (!this._config || !this._hass) return;

    // Create container once
    if (!this._card) {
      this.innerHTML = `
          <ha-card style="width:100%; height:100%;">
              <div class="vega-container" style="width:100%;"></div>
          </ha-card>
        `;

      this._card = this.querySelector("ha-card");
      this._vegaContainer = this.querySelector(".vega-container");
      if (this.isConnected) {
        this.observeDimensions();
      }
    }

    // Update Vega when data changes
    this.scheduleVegaRender();
  }

  scheduleVegaRender() {
    if (!this.isConnected || !this._config?.vega) return;

    const generation = this._generation;

    this._vegaRenderQueue = this._vegaRenderQueue
      .catch(() => {})
      .then(async () => {
        if (!this.isConnected || generation !== this._generation) {
          return;
        }

        await this.renderVega();
      })
      .catch((error) => {
        console.error("[ha-vega-card] Vega render error", error);
      });
  }

  async updateVegaData() {
    if (!this._vegaResult || this._dirtyDatasets.size === 0) {
      return;
    }
    console.count("[ha-vega-card] update vega data");

    const view = this._vegaResult.view;

    const dirtyDatasets = new Set(this._dirtyDatasets);
    this._dirtyDatasets.clear();
    for (const name of dirtyDatasets) {
      const runtimeName = this._vegaDatasetNames.get(name);

      if (!runtimeName) {
        console.warn(`[ha-vega-card] No Vega dataset mapping for ${name}`);
        continue;
      }

      const data = this._dataManager.getDataset(name);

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
        this._dirtyDatasets.add(name);
      }
    }

    try {
      await view.runAsync();
    } catch (error) {
      console.error("[ha-vega-card] Update Vega failed", error);
      for (const name of dirtyDatasets) this._dirtyDatasets.add(name);
    }
  }

  async initializeDimensions() {
    if (this._dimensions) return this._dimensions;

    await new Promise((resolve) => requestAnimationFrame(resolve));

    if (
      !this.isConnected ||
      !this._vegaContainer ||
      !this._card ||
      !this._config ||
      !(this._vegaContainer instanceof HTMLElement)
    )
      return null;

    const rect = this._card.getBoundingClientRect();
    const width = this._vegaContainer.getBoundingClientRect().width;
    const fallback = this._config.layout.height;

    this._heightFromParent = rect.height > 10;

    this._dimensions = {
      width: Math.max(1, Math.floor(width)),
      height: this._heightFromParent ? Math.floor(rect.height) : fallback,
    };

    this._vegaContainer.style.height = this._heightFromParent
      ? "100%"
      : `${this._dimensions.height}px`;

    return this._dimensions;
  }

  observeDimensions() {
    if (this._resizeObserver || !this._vegaContainer) return;

    this._resizeObserver = new ResizeObserver(() => {
      if (!this._dimensions || !this._vegaContainer) return;

      const rect = this._vegaContainer.getBoundingClientRect();

      const width = Math.floor(rect.width);

      const height = this._heightFromParent ? Math.floor(rect.height) : this._dimensions.height;

      if (width <= 0 || height <= 0) return;

      if (width === this._dimensions.width && height === this._dimensions.height) {
        return;
      }

      this._dimensions = { width, height };

      this.scheduleVegaRender();
    });

    console.debug("[ha-vega-card] Observer target", {
      target: this._vegaContainer,
      isElement: this._vegaContainer instanceof Element,
      isConnected: this._vegaContainer?.isConnected,
      cardConnected: this.isConnected,
    });
    this._resizeObserver.observe(this._vegaContainer);
  }

  async updateVegaDimensions() {
    if (!this._vegaResult || !this._dimensions) {
      return;
    }

    const view = this._vegaResult.view;

    view.width(this._dimensions.width).height(this._dimensions.height);

    await view.runAsync();
  }
  async renderVega() {
    if (!this._vegaContainer || !(this._vegaContainer instanceof HTMLElement) || !this._config)
      return;

    const dimensions = await this.initializeDimensions();

    if (!dimensions) return;

    // Existing Vega view: update instead of rebuilding
    if (this._vegaResult) {
      await this.updateVegaData();
      await this.updateVegaDimensions();
      return;
    }

    // First initialization
    /** @type {Record<string, unknown[]>} */
    const datasets = {};
    for (const name of this._config.sources.keys()) {
      const data = this._dataManager.getDataset(name);

      datasets[name] = Array.isArray(data) ? data : [];
    }

    const spec = {
      ...this._config.vega,

      width: dimensions.width,
      height: dimensions.height,

      autosize: {
        type: "fit",
        contains: "padding",
      },

      datasets: {
        ...(this._config.vega.datasets ?? {}),
        ...datasets,
      },
    };

    const generation = this._generation;
    const result = await embed(this._vegaContainer, /** @type {VisualizationSpec} */ (spec), {
      mode: "vega-lite",
      actions: false,
      renderer: "svg",
    });
    if (generation !== this._generation || !this.isConnected) {
      result.finalize();
      return;
    }
    this._vegaResult = result;

    // Map available runtime datasets
    this._vegaDatasetNames.clear();

    for (const name of Object.keys(datasets)) {
      const exists = this._vegaResult.vgSpec.data?.some((d) => d.name === name);

      if (exists) {
        this._vegaDatasetNames.set(name, name);
      }
    }

    this._dirtyDatasets.clear();
  }
  // --------------------------------------------------
  // CARD SIZING
  // --------------------------------------------------

  getCardSize() {
    return 3;
  }

  getGridOptions() {
    return {
      columns: 12,
      rows: 4,
      min_rows: 2,
    };
  }
}

customElements.define("ha-vega-card", HaVegaCard);
