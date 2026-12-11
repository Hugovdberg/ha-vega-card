/**
 * @typedef {import("../../src/types.js").VegaSpec} VegaSpec
 * @typedef {import("../../src/types.js").CardConfig} CardConfig
 * @typedef {import("../../src/types.js").Dimensions} Dimensions
 */

import { describe, expect, it } from "vitest";
import { buildVegaSpec } from "../../src/rendering/specs.js";

/** @satisfies {CardConfig} */
const default_config = {
  sources: new Map(),
  layout: { height: 200 },
  vega: {
    datasets: {
      existing: [],
    },
    data: {
      values: [
        { x: 1, y: 10 },
        { x: 2, y: 20 },
      ],
    },
    mark: "line",
    encoding: {
      x: { field: "x", type: "quantitative" },
      y: { field: "y", type: "quantitative" },
    },
  },
};

describe("buildVegaSpec", () => {
  it("should build a Vega spec with the given config, datasets, and dimensions", () => {
    const datasets = {
      newData: [{ id: 1 }],
    };
    const dimensions = { width: 100, height: 200 };

    const spec = buildVegaSpec(default_config, datasets, dimensions);

    if (!("mark" in spec || "layer" in spec)) {
      throw new Error("Expected a single-view or layered specification");
    }

    expect(spec.width).toBe(dimensions.width);
    expect(spec.height).toBe(dimensions.height);
    expect(spec).toHaveProperty("datasets");
    expect(spec.datasets).toEqual({
      existing: [],
      newData: [{ id: 1 }],
    });
  });
  it("preserves inline data from the Vega specification", () => {
    const spec = buildVegaSpec(default_config, {}, { width: 600, height: 400 });

    if (!spec.data || !("values" in spec.data)) {
      throw new Error("Expected inline Vega data");
    }
    expect(spec.data).toEqual(default_config.vega.data);

    const values = spec.data.values;

    if (!Array.isArray(values)) {
      throw new Error("Expected an array of records");
    }

    expect(values[0]).toEqual(default_config.vega.data.values[0]);
    expect(values[0]).not.toBe(default_config.vega.data.values[0]);
    expect(Object.isExtensible(values[0])).toBe(true);
  });
});
