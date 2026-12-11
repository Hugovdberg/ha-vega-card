/**
 * @typedef {import("../types.js").VegaSpec} VegaSpec
 * @typedef {import("../types.js").CardConfig} CardConfig
 */

/**
 * @param {CardConfig} config
 * @param {Record<string, unknown[]>} datasets
 * @param {import("../types.js").Dimensions} dimensions
 * @returns {VegaSpec}
 */
export function buildVegaSpec(config, datasets, dimensions) {
  const spec = structuredClone(config.vega);
  if ("mark" in spec || "layer" in spec) {
    spec.width = dimensions.width;
    spec.height = dimensions.height;
    spec.autosize = {
      type: "fit",
      contains: "padding",
    };
  }

  spec.datasets = {
    ...(spec.datasets ?? {}),
    ...datasets,
  };
  return spec;
}
