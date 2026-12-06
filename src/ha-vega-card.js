import embed from "vega-embed";
import { compile } from "vega-lite";
import { changeset } from "vega";

class HaVegaCard extends HTMLElement {
  constructor() {
    super();

    this._config = null;
    this._hass = null;
    this._card = null;

    // Data storage
    this._entities = new Map();
    this._datasets = new Map();

    // History management
    this._historyStatus = new Map();
    this._historyTimers = new Map();

    // Prevent outdated async responses
    this._generation = 0;

    // Vega rendering
    this._vegaContainer = null;
    this._vegaResult = null;
    this._vegaRenderQueue = Promise.resolve();
    this._dirtyDatasets = new Set();
    this._vegaDatasetNames = new Map();

    // Manage container size correctly
    this._resizeObserver = null;
    this._dimensions = null;
    this._heightFromParent = false;
  }

  // --------------------------------------------------
  // CONFIGURATION
  // --------------------------------------------------

  setConfig(config) {
    console.debug("[ha-vega-card] Loading config", config);

    if (!Array.isArray(config.data) || !config.data.length) {
      throw new Error("Minimaal één databron vereist");
    }

    const names = new Set();

    for (const source of config.data) {
      if (!source.name || !source.entity) {
        throw new Error("Elke databron vereist name en entity");
      }

      if (!["state", "attribute", "history"].includes(source.source)) {
        throw new Error(`Onbekende databron: ${source.source}`);
      }

      if (source.source === "attribute" && !source.attribute) {
        throw new Error(`Attribuut ontbreekt bij ${source.name}`);
      }

      if (source.source === "history") {
        const hours = source.hours ?? 24;
        const interval = source.refresh_interval ?? 300;

        if (!Number.isFinite(hours) || hours <= 0) {
          throw new Error(`Ongeldige hours bij ${source.name}`);
        }

        if (!Number.isFinite(interval) || interval < 10) {
          throw new Error(`refresh_interval moet minimaal 10 seconden zijn bij ${source.name}`);
        }
      }

      if (names.has(source.name)) {
        throw new Error(`Dubbele datasetnaam: ${source.name}`);
      }

      if (source.transform) {
        const transform = source.transform;

        if (transform.type !== "entries") {
          throw new Error(`Unknown transformation: ${transform.type}`);
        }

        const keyName = transform.key ?? "key";
        const valueName = transform.value ?? "value";

        if (
          typeof keyName !== "string" ||
          typeof valueName !== "string" ||
          !keyName ||
          !valueName ||
          keyName === valueName
        ) {
          throw new Error(`Invalid transform field names: ${source.name}`);
        }
      }
      names.add(source.name);
    }

    // Invalidate previous async operations
    this._generation++;
    this._dimensions = null;
    this._heightFromParent = false;

    // Stop previous timers
    this.stopHistoryTimers();

    if (!config.vega || typeof config.vega !== "object") {
      throw new Error("Vega-Lite-specificatie ontbreekt");
    }

    this.style.display = "block";
    this.style.width = "100%";
    this.style.height = "100%";

    this._config = config;

    this._entities.clear();
    this._datasets.clear();
    this._historyStatus.clear();

    // Update synchronous sources
    if (this._hass) {
      this.updateSources();
    }

    // Start history loading when attached to DOM
    if (this.isConnected) {
      this.startHistoryTimers();
    }

    this.render();
  }

  // --------------------------------------------------
  // HOME ASSISTANT STATE UPDATES
  // --------------------------------------------------

  set hass(hass) {
    this._hass = hass;

    if (!this._config) return;

    this.updateSources();
  }

  updateSources() {
    if (!this._config || !this._hass) return;

    let changed = false;

    for (const source of this._config.data) {
      // History has its own update mechanism
      if (source.source === "history") continue;

      const entity = this._hass.states[source.entity];

      if (this._entities.has(source.name) && this._entities.get(source.name) === entity) {
        continue;
      }

      this._entities.set(source.name, entity);

      try {
        const rawData = this.readSource(source, entity);
        const data = this.transformData(rawData, source.transform);

        this._datasets.set(source.name, data);
        this._dirtyDatasets.add(source.name);
        console.debug(`[ha-vega-card] Dataset updated: ${source.name}`, data);
      } catch (error) {
        console.error(`[ha-vega-card] Dataset error: ${source.name}`, error);

        this._datasets.delete(source.name);
        this._dirtyDatasets.add(source.name);
      }

      changed = true;
    }

    if (changed) {
      this.render();
    }
  }

  // --------------------------------------------------
  // SYNCHRONOUS DATA ADAPTERS
  // --------------------------------------------------

  readSource(source, entity) {
    if (!entity) return null;

    switch (source.source) {
      case "state":
        return entity.state;

      case "attribute":
        return entity.attributes[source.attribute] ?? null;

      default:
        return null;
    }
  }

  transformData(data, transform) {
    if (!transform) return data;

    switch (transform.type) {
      case "entries": {
        if (data === null || typeof data !== "object" || Array.isArray(data)) {
          throw new Error("Entries transformation requires an object");
        }

        const keyName = transform.key ?? "key";
        const valueName = transform.value ?? "value";

        return Object.entries(data).map(([key, value]) => ({
          [keyName]: key,
          [valueName]: value,
        }));
      }

      default:
        throw new Error(`Unknown transformation: ${transform.type}`);
    }
  }

  // --------------------------------------------------
  // HISTORY ADAPTER
  // --------------------------------------------------

  async readHistory(source) {
    const hours = source.hours ?? 24;

    const end = new Date();
    const start = new Date(end.getTime() - hours * 60 * 60 * 1000);

    const params = new URLSearchParams({
      filter_entity_id: source.entity,
      end_time: end.toISOString(),
      minimal_response: "1",
      no_attributes: "1",
    });

    const url =
      `history/period/${encodeURIComponent(start.toISOString())}` + `?${params.toString()}`;

    console.debug(`[ha-vega-card] Fetching history: ${source.name}`, url);

    const response = await this._hass.callApi("GET", url);

    // HA returns an array of arrays
    const states = response.flat();

    // Convert to records
    return states
      .filter((state) => state.last_changed && state.state != null)
      .map((state) => {
        const numeric = Number(state.state);

        return {
          time: state.last_changed,
          value: state.state.trim() !== "" && Number.isFinite(numeric) ? numeric : state.state,
        };
      });
  }

  // --------------------------------------------------
  // ASYNC HISTORY REFRESH
  // --------------------------------------------------

  async refreshHistory(source) {
    const name = source.name;
    const generation = this._generation;

    const status = this._historyStatus.get(name) ?? {
      loading: false,
      lastUpdated: null,
      error: null,
    };

    // Prevent simultaneous requests
    if (status.loading) return;

    status.loading = true;
    status.error = null;

    this._historyStatus.set(name, status);

    this.render();

    try {
      const data = await this.readHistory(source);

      // Ignore responses from old configurations
      if (generation !== this._generation || !this.isConnected) {
        return;
      }

      this._datasets.set(name, data);
      this._dirtyDatasets.add(name);

      status.lastUpdated = new Date();
      status.error = null;

      console.debug(`[ha-vega-card] History updated: ${name}`, data.length, "records");
    } catch (error) {
      if (generation !== this._generation || !this.isConnected) {
        return;
      }

      status.error = error.message;

      console.error(`[ha-vega-card] History error: ${name}`, error);
    } finally {
      if (generation === this._generation) {
        status.loading = false;
        this.render();
      }
    }
  }

  // --------------------------------------------------
  // HISTORY TIMERS
  // --------------------------------------------------

  startHistoryTimers() {
    if (!this._config || !this._hass || !this.isConnected) {
      return;
    }

    for (const source of this._config.data) {
      if (source.source !== "history") continue;

      if (this._historyTimers.has(source.name)) continue;

      // Initial fetch
      this.refreshHistory(source);

      const interval = (source.refresh_interval ?? 300) * 1000;

      const timer = setInterval(() => {
        this.refreshHistory(source);
      }, interval);

      this._historyTimers.set(source.name, timer);
    }
  }

  stopHistoryTimers() {
    for (const timer of this._historyTimers.values()) {
      clearInterval(timer);
    }

    this._historyTimers.clear();
  }

  // --------------------------------------------------
  // LIFECYCLE
  // --------------------------------------------------

  connectedCallback() {
    console.debug("[ha-vega-card] Connected");

    this.startHistoryTimers();
    // Restore visualization if data already exists
    if (this._datasets.size > 0) {
      this.render();
    }

    this.observeDimensions();
    this.debugAncestors();
  }

  disconnectedCallback() {
    console.debug("[ha-vega-card] Disconnected");

    this.stopHistoryTimers();

    // Invalidate pending requests
    this._generation++;

    for (const status of this._historyStatus.values()) {
      status.loading = false;
    }

    if (this._vegaResult) {
      this._vegaResult.finalize();
      this._vegaResult = null;
    }
    this._resizeObserver?.disconnect();
    this._resizeObserver = null;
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

    for (const name of this._dirtyDatasets) {
      const runtimeName = this._vegaDatasetNames.get(name);

      if (!runtimeName) {
        console.warn(`[ha-vega-card] No Vega dataset mapping for ${name}`);
        continue;
      }

      const data = this._datasets.get(name);

      const records = Array.isArray(data) ? data : [];

      view.change(
        runtimeName,
        changeset()
          .remove(() => true)
          .insert(records),
      );

      console.debug(`[ha-vega-card] Updated Vega dataset: ${name}`, records.length);
    }

    await view.runAsync();

    this._dirtyDatasets.clear();
  }
  debugAncestors() {
    let element = this;

    const ancestors = [];

    for (let i = 0; i < 8 && element; i++) {
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);

      ancestors.push({
        level: i,
        tag: element.tagName.toLowerCase(),
        height: Math.round(rect.height),
        cssHeight: style.height,
        display: style.display,
        gridRow: style.gridRow,
      });

      element = element.parentElement;
    }

    console.table(ancestors);
  }

  async initializeDimensions() {
    if (this._dimensions) return this._dimensions;

    await new Promise((resolve) => requestAnimationFrame(resolve));

    if (!this.isConnected || !this._vegaContainer) return null;

    const rect = this._card.getBoundingClientRect();
    const width = this._vegaContainer.getBoundingClientRect().width;
    const fallback = this._config.layout?.height ?? 250;

    this._heightFromParent = rect.height > 10;

    this._dimensions = {
      width: Math.max(1, Math.floor(width)),
      height: this._heightFromParent ? Math.floor(rect.height) : fallback,
    };

    this._vegaContainer.style.height = this._heightFromParent
      ? "100%"
      : `${this._dimensions.height}px`;

    console.debug("[ha-vega-card] Initialized dimensions", {
      ...this._dimensions,
      heightFromParent: this._heightFromParent,
    });

    return this._dimensions;
  }

  observeDimensions() {
    if (this._resizeObserver) return;

    this._resizeObserver = new ResizeObserver(() => {
      if (!this._dimensions || !this._vegaContainer) return;

      const rect = this._vegaContainer.getBoundingClientRect();

      const width = Math.floor(rect.width);

      const height = this._heightFromParent ? Math.floor(rect.height) : this._dimensions.height;

      if (width <= 0 || height <= 0) return;

      if (width === this._dimensions.width && height === this._dimensions.height) {
        return;
      }

      console.debug("[ha-vega-card] Dimensions changed", {
        previous: { ...this._dimensions },
        current: { width, height },
      });

      this._dimensions = { width, height };

      this.scheduleVegaRender();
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
    console.debug("[ha-vega-card] renderVega");
    if (!this._vegaContainer) return;

    const dimensions = await this.initializeDimensions();

    if (!dimensions) return;

    // Existing Vega view: update instead of rebuilding
    if (this._vegaResult) {
      await this.updateVegaData();
      await this.updateVegaDimensions();
      return;
    }

    // First initialization
    const datasets = Object.fromEntries(
      [...this._datasets].filter(([, data]) => Array.isArray(data)),
    );

    const dataName = this._config.vega.data?.name;

    if (dataName && !Object.hasOwn(datasets, dataName)) {
      return;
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

    console.count("[ha-vega-card] vega embed");
    this._vegaResult = await embed(this._vegaContainer, spec, {
      mode: "vega-lite",
      actions: false,
      renderer: "svg",
    });

    // Map available runtime datasets
    this._vegaDatasetNames.clear();

    for (const name of Object.keys(datasets)) {
      const exists = this._vegaResult.vgSpec.data?.some((d) => d.name === name);

      if (exists) {
        this._vegaDatasetNames.set(name, name);
      }
    }

    this._dirtyDatasets.clear();

    console.debug("[ha-vega-card] Vega initialized");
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

console.debug("[ha-vega-card] Registering custom element");

customElements.define("ha-vega-card", HaVegaCard);

console.log("[ha-vega-card] Custom element registered");
