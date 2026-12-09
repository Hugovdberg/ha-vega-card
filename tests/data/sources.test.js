/**
 * @typedef {import("../../src/types.js").DataSource} DataSource
 * @typedef {import("../../src/types.js").StateSource} StateSource
 * @typedef {import("../../src/types.js").AttributeSource} AttributeSource
 * @typedef {import("../../src/types.js").HistorySource} HistorySource
 * @typedef {import("../../src/types.js").EntityState} EntityState
 */
import { describe, expect, it, vi } from "vitest";
import { readSource } from "../../src/data/sources.js";

/** @type {EntityState} */
const entity = {
  state: "21.5",
  last_changed: "2026-12-09T12:00:00Z",
  last_updated: "2026-12-09T12:05:00Z",
  attributes: {
    unit_of_measurement: "°C",
    forecast: {
      "2026-12-09T13:00:00Z": 22.1,
      "2026-12-09T14:00:00Z": 22.3,
    },
  },
};

/** @type {StateSource} */
const state_source = {
  name: "temperature",
  source: "state",
  entity: "sensor.temperature",
};
/** @type {AttributeSource} */
const attribute_source = {
  ...state_source,
  source: "attribute",
  attribute: "forecast",
};
describe("readSource for StateSource", () => {
  it("returns a timestamped record for a state source", () => {
    const result = readSource(state_source, entity);

    expect(result).toEqual({
      time: "2026-12-09T12:05:00Z",
      value: "21.5",
    });
  });
  it("returns a record with the last_updated timestamp as time when requested", () => {
    /** @type {StateSource} */
    const source = {
      ...state_source,
      timestamp: "last_updated",
    };
    const result = readSource(source, entity);
    expect(result).toEqual({
      time: "2026-12-09T12:05:00Z",
      value: "21.5",
    });
  });
  it("returns a record with the last_changed timestamp as time when requested", () => {
    /** @type {StateSource} */
    const source = {
      ...state_source,
      timestamp: "last_changed",
    };
    const result = readSource(source, entity);
    expect(result).toEqual({
      time: "2026-12-09T12:00:00Z",
      value: "21.5",
    });
  });
  it("uses the current time when timestamp is now", () => {
    const fixedTime = new Date("2026-12-09T12:30:00Z");

    vi.useFakeTimers();
    vi.setSystemTime(fixedTime);

    try {
      /** @type {StateSource} */
      const source = {
        ...state_source,
        timestamp: "now",
      };

      const result = readSource(source, entity);

      expect(result).toEqual({
        time: "2026-12-09T12:30:00.000Z",
        value: entity.state,
      });
    } finally {
      vi.useRealTimers();
    }
  });
});
describe("readSource for AttributeSource", () => {
  it("returns an attribute unchanged", () => {
    const result = readSource(attribute_source, entity);

    expect(result).toEqual({
      "2026-12-09T13:00:00Z": 22.1,
      "2026-12-09T14:00:00Z": 22.3,
    });
  });
});

describe("readSource without entity or source", () => {
  it("returns null for state source without entity", () => {
    expect(readSource(state_source, null)).toBeNull();
  });
  it("returns null for attribute source without entity", () => {
    expect(readSource(attribute_source, null)).toBeNull();
  });
  it("returns null for invalid sourcetype", () => {
    /** @type {DataSource} */
    const source = {
      ...state_source,
      // @ts-expect-error: source is intentionally set to null
      source: null,
    };
    expect(readSource(source, entity)).toBeNull();
  });
});
