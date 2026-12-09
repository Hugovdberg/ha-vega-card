/** 
 * @typedef {import("./types.js").DataSource} DataSource
 * @typedef {import("./types.js").CardConfig} CardConfig
 * @typedef {import("./types.js").LayoutSpec} LayoutSpec
 * @typedef {import("./types.js").VegaSpec} VegaSpec
 */

/**
 * @param {unknown} input
 * @returns {CardConfig}
 */
export function parseConfig(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Invalid configuration, expected an object");
  }
  const sources = _parseDataSources(input);
  const layout = _parseLayout("layout" in input ? input.layout : undefined);
  if (
    !("vega" in input) ||
    !input.vega ||
    typeof input.vega !== "object" ||
    Array.isArray(input.vega)
  ) {
    throw new Error("Vega-Lite-specification missing");
  }

  const vega = /** @type {VegaSpec} */ (input.vega);
  return {
    sources,
    vega,
    layout,
  };
}

/**
 * @param {Object} input
 * @returns {Map<string, DataSource>}
 */
function _parseDataSources(input) {
  if (!("data" in input) || !Array.isArray(input.data) || input.data.length < 1) {
    throw new Error("Invalid configuration, need at least one datasource");
  }

  const sources = new Map();

  for (const source of input.data) {
    if (!source.name || !source.entity) {
      throw new Error("Invalid configuration, missing name or entity");
    }

    if (!["state", "attribute", "history"].includes(source.source)) {
      throw new Error(`Invalid configuration, unknown source type (source: ${source.source})`);
    }

    if (source.source === "attribute" && !source.attribute) {
      throw new Error(`Invalid config, attribute is missing (source: ${source.name})`);
    }

    if (source.source === "history") {
      const hours = source.hours ?? 24;
      const interval = source.refresh_interval ?? 300;

      if (!Number.isFinite(hours) || hours <= 0) {
        throw new Error(`Invalid configuration, invalid number of hours (source: ${source.name})`);
      }

      if (!Number.isFinite(interval) || interval < 10) {
        throw new Error(
          `Invalid configuration, interval must be at least 10 seconds (source: ${source.name})`,
        );
      }
    }

    if (sources.has(source.name)) {
      throw new Error(`Invalid configuration, duplicate datasource name (source: ${source.name})`);
    }

    if (source.transform) {
      const transform = source.transform;

      if (transform.type !== "entries") {
        throw new Error(
          `Invalid configuration, unknown transformation (source: ${transform.type})`,
        );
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
        throw new Error(
          `Invalid configuration, invalid transform field names (source: ${source.name})`,
        );
      }
    }
    sources.set(source.name, {
      ...source,
      hours: source.hours ?? 24,
      refresh_interval: source.refresh_interval ?? 300,
    });
  }

  return sources;
}

/**
 * @param {unknown} input
 * @return {LayoutSpec}
 */
function _parseLayout(input) {
  if (input === undefined) {
    return { height: 250 };
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Invalid config, layout must be an object");
  }
  const height = "height" in input ? (input.height ?? 250) : 250;

  if (typeof height !== "number" || !Number.isFinite(height) || height <= 0) {
    throw new Error("Invalid config, layout.height must be strictly positive");
  }

  return { height };
}
