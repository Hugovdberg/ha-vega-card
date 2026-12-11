import { describe, expect, it } from "vitest";
import { parseConfig } from "../src/config.js";

const validConfig = {
  data: [
    {
      name: "temperature",
      source: "state",
      entity: "sensor.temperature",
    },
  ],
  vega: {
    mark: "line",
  },
};

describe("parseConfig", () => {
  it("accepts a valid configuration", () => {
    const config = parseConfig(validConfig);

    expect(config.sources).toBeInstanceOf(Map);
    expect(config.sources.has("temperature")).toBe(true);
  });

  it("uses the default layout height", () => {
    const config = parseConfig(validConfig);

    expect(config.layout.height).toBe(250);
  });

  it("accepts a custom layout height", () => {
    const config = parseConfig({
      ...validConfig,
      layout: { height: 400 },
    });

    expect(config.layout.height).toBe(400);
  });

  it("rejects duplicate datasource names", () => {
    const config = {
      ...validConfig,
      data: [validConfig.data[0], validConfig.data[0]],
    };

    expect(() => parseConfig(config)).toThrow(/duplicate/i);
  });

  it("rejects invalid layout heights", () => {
    expect(() =>
      parseConfig({
        ...validConfig,
        layout: { height: -100 },
      }),
    ).toThrow(/height/i);
  });

  it("accepts a config without data sources", () => {
    const config = parseConfig({
      ...validConfig,
      data: [],
    });

    expect(config.sources.size).toBe(0);
  });
});
