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
          throw new Error(
            `refresh_interval moet minimaal 10 seconden zijn bij ${source.name}`
          );
        }
      }

      if (names.has(source.name)) {
        throw new Error(`Dubbele datasetnaam: ${source.name}`);
      }

      names.add(source.name);
    }

    // Invalidate previous async operations
    this._generation++;

    // Stop previous timers
    this.stopHistoryTimers();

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

      if (
        this._entities.has(source.name) &&
        this._entities.get(source.name) === entity
      ) {
        continue;
      }

      this._entities.set(source.name, entity);

      const data = this.readSource(source, entity);

      this._datasets.set(source.name, data);

      console.debug(
        `[ha-vega-card] Dataset updated: ${source.name}`,
        data
      );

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

  // --------------------------------------------------
  // HISTORY ADAPTER
  // --------------------------------------------------

  async readHistory(source) {

    const hours = source.hours ?? 24;

    const end = new Date();
    const start = new Date(
      end.getTime() - hours * 60 * 60 * 1000
    );

    const params = new URLSearchParams({
      filter_entity_id: source.entity,
      end_time: end.toISOString(),
      minimal_response: "1",
      no_attributes: "1"
    });

    const url =
      `history/period/${encodeURIComponent(start.toISOString())}` +
      `?${params.toString()}`;

    console.debug(
      `[ha-vega-card] Fetching history: ${source.name}`,
      url
    );

    const response = await this._hass.callApi("GET", url);

    // HA returns an array of arrays
    const states = response.flat();

    // Convert to records
    return states
      .filter(state => state.last_changed && state.state != null)
      .map(state => {

        const numeric = Number(state.state);

        return {
          time: state.last_changed,
          value: state.state.trim() !== "" &&
                 Number.isFinite(numeric)
            ? numeric
            : state.state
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
      error: null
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

      status.lastUpdated = new Date();
      status.error = null;

      console.debug(
        `[ha-vega-card] History updated: ${name}`,
        data.length,
        "records"
      );

    } catch (error) {

      if (generation !== this._generation || !this.isConnected) {
        return;
      }

      status.error = error.message;

      console.error(
        `[ha-vega-card] History error: ${name}`,
        error
      );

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
  }

  disconnectedCallback() {

    console.debug("[ha-vega-card] Disconnected");

    this.stopHistoryTimers();

    // Invalidate pending requests
    this._generation++;

    for (const status of this._historyStatus.values()) {
      status.loading = false;
    }
  }

  // --------------------------------------------------
  // RENDERING
  // --------------------------------------------------

  render() {

    if (!this._config || !this._hass) return;

    if (!this._card) {

      this.innerHTML = `
        <ha-card>
          <div style="padding: 16px"></div>
        </ha-card>
      `;

      this._card = this.querySelector("ha-card div");

      this._card.style.whiteSpace = "pre-wrap";
      this._card.style.overflowWrap = "anywhere";
    }

    const output = {};

    for (const source of this._config.data) {

      const name = source.name;
      const data = this._datasets.get(name);

      if (source.source === "history") {

        const status = this._historyStatus.get(name);

        output[name] = {
          loading: status?.loading ?? false,
          lastUpdated: status?.lastUpdated ?? null,
          error: status?.error ?? null,
          count: Array.isArray(data) ? data.length : 0,
          preview: Array.isArray(data)
            ? data.slice(0, 5)
            : []
        };

      } else {

        output[name] = data ?? null;
      }
    }

    this._card.textContent = JSON.stringify(output, null, 2);
  }

  // --------------------------------------------------
  // CARD SIZING
  // --------------------------------------------------

  getCardSize() {
    return 3;
  }

  getGridOptions() {
    return {
      columns: 6,
      rows: 3,
      min_rows: 1
    };
  }
}

console.debug("[ha-vega-card] Registering custom element");

customElements.define("ha-vega-card", HaVegaCard);

console.log("[ha-vega-card] Custom element registered");
