import embed from "vega-embed";
import { DataSourceConfig, HassLike, fetchAll } from "./data";

interface CardConfig {
  type: string;
  title?: string;
  data?: DataSourceConfig[];
  vega: Record<string, unknown>;
}

class HaVegaCard extends HTMLElement {
  private _config?: CardConfig;
  private _hass?: HassLike;
  private _container?: HTMLDivElement;
  private _timer?: number;
  private _loading = false;

  setConfig(config: CardConfig) {
    if (!config || !config.vega) throw new Error("`vega` is required");
    const names = new Set<string>();
    for (const d of config.data ?? []) {
      if (!d.name || !d.entity) throw new Error("Each data source needs `name` and `entity`");
      if (!["state", "attribute", "history", "statistics"].includes(d.source))
        throw new Error(`Invalid source '${d.source}'`);
      if (d.source === "attribute" && !d.attribute) throw new Error("`attribute` source needs `attribute`");
      if (names.has(d.name)) throw new Error(`Duplicate data name '${d.name}'`);
      names.add(d.name);
    }
    this._config = config;
    if (!this._container) {
      const card = document.createElement("ha-card");
      if (config.title) card.setAttribute("header", config.title);
      this._container = document.createElement("div");
      this._container.style.padding = "16px";
      card.appendChild(this._container);
      this.appendChild(card);
    }
    this._render();
  }

  set hass(hass: HassLike) {
    const first = !this._hass;
    this._hass = hass;
    if (first) this._render();
  }

  connectedCallback() {
    this._timer = window.setInterval(() => this._render(), 5 * 60_000);
  }

  disconnectedCallback() {
    window.clearInterval(this._timer);
  }

  getCardSize() {
    return 4;
  }

  private async _render() {
    if (!this._config || !this._hass || !this._container || this._loading) return;
    this._loading = true;
    try {
      const datasets = await fetchAll(this._hass, this._config.data ?? []);
      const spec = { ...this._config.vega, datasets: { ...(this._config.vega.datasets as object), ...datasets } };
      await embed(this._container, spec as never, { actions: false });
    } catch (e) {
      this._container.textContent = `Error: ${(e as Error).message}`;
    } finally {
      this._loading = false;
    }
  }
}

customElements.define("ha-vega-card", HaVegaCard);
