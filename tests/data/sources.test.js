/**
 * @typedef {import("../../src/types.js").DataSource} DataSource
 * @typedef {import("../../src/types.js").StateSource} StateSource
 * @typedef {import("../../src/types.js").AttributeSource} AttributeSource
 * @typedef {import("../../src/types.js").HistorySource} HistorySource
 * @typedef {import("../../src/types.js").EntityState} EntityState
 * @typedef {import("../../src/types.js").HomeAssistant} HomeAssistant
 */
import { describe, expect, it, vi } from "vitest";
import { readHistory, readSource } from "../../src/data/sources.js";
import { buildHomeAssistant } from "../fixtures/home-assistant.js";

/** @type {EntityState} */
const entity = {
  entity_id: "sensor.temperature",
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
      value: 21.5,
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
      value: 21.5,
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
      value: 21.5,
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
        time: fixedTime.toISOString(),
        value: 21.5,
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
  it("returns null for a missing attribute", () => {
    const source = {
      ...attribute_source,
      attribute: "nonexistent",
    };

    expect(readSource(source, entity)).toBeNull();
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

/** @type {HistorySource} */
const history_source = {
  name: "temperature_history",
  entity: "sensor.temperature",
  source: "history",
};

describe("readHistory", () => {
  it("returns an array of history records", async () => {
    const response = [
      [
        {
          entity_id: "sensor.temperature",
          last_changed: "2026-12-09T12:00:00Z",
          state: "21.5",
        },
        {
          entity_id: "sensor.temperature",
          last_changed: "2026-12-09T12:05:00Z",
          state: "22.1",
        },
      ],
    ];

    const hass = buildHomeAssistant({ apiResponse: response });
    const result = await readHistory(hass, history_source);
    expect(result).toEqual([
      {
        time: "2026-12-09T12:00:00Z",
        value: 21.5,
      },
      {
        time: "2026-12-09T12:05:00Z",
        value: 22.1,
      },
    ]);
    expect(hass.callApi).toHaveBeenCalledOnce();
  });
  it("returns an empty array when history is empty", async () => {
    const fixedTime = new Date("2026-12-09T12:00:00Z");
    vi.useFakeTimers();
    vi.setSystemTime(fixedTime);
    try {
      const hass = buildHomeAssistant({ apiResponse: [[]] });
      const result = await readHistory(hass, history_source);
      expect(result).toEqual([]);
      expect(hass.callApi).toHaveBeenCalledOnce();
      expect(hass.callApi).toHaveBeenCalledWith(
        "GET",
        expect.stringContaining("history/period/2026-12-08T12%3A00%3A00.000Z"),
      );
    } finally {
      vi.useRealTimers();
    }
  });
  it("requests history for the specified time range", async () => {
    const fixedTime = new Date("2026-12-09T12:00:00Z");
    vi.useFakeTimers();
    vi.setSystemTime(fixedTime);
    try {
      const hass = buildHomeAssistant();
      const source = {
        ...history_source,
        hours: 1,
      };

      await readHistory(hass, source);
      expect(hass.callApi).toHaveBeenCalledOnce();
      expect(hass.callApi).toHaveBeenCalledWith(
        "GET",
        expect.stringContaining("history/period/2026-12-09T11%3A00%3A00.000Z"),
      );
    } finally {
      vi.useRealTimers();
    }
  });
  it("requests history with the correct API parameters", async () => {
    const hass = buildHomeAssistant();

    await readHistory(hass, history_source);

    expect(hass.callApi).toHaveBeenCalledOnce();

    const url = vi.mocked(hass.callApi).mock.calls[0][1];
    const params = new URL(url, "http://localhost").searchParams;

    expect(params.get("filter_entity_id")).toBe("sensor.temperature");
    expect(params.get("minimal_response")).toBe("1");
    expect(params.get("no_attributes")).toBe("1");
    expect(params.get("end_time")).not.toBeNull();
  });
});
describe("Errorneous readHistory calls", () => {
  it("throws an error when the API call fails", async () => {
    const hass = buildHomeAssistant();
    vi.mocked(hass.callApi).mockRejectedValueOnce(new Error("API error"));

    await expect(readHistory(hass, history_source)).rejects.toThrow("API error");
  });
  it("does not return records without a last_changed timestamp", async () => {
    const hass = buildHomeAssistant({
      apiResponse: [
        [
          // @ts-expect-error missing last_changed timestamp
          {
            entity_id: "sensor.temperature",
            state: "21.5",
          },
          {
            entity_id: "sensor.temperature",
            state: "22.1",
            last_changed: "2026-12-09T12:05:00Z",
          },
        ],
      ],
    });

    const result = await readHistory(hass, history_source);
    expect(result).toEqual([
      {
        time: "2026-12-09T12:05:00Z",
        value: 22.1,
      },
    ]);
  });
  it("does not return records without a state or null state", async () => {
    const hass = buildHomeAssistant({
      apiResponse: [
        [
          {
            entity_id: "sensor.temperature",
            // @ts-expect-error state is null
            state: null,
            last_changed: "2026-12-09T12:05:00Z",
          },
          // @ts-expect-error missing state
          {
            entity_id: "sensor.temperature",
            last_changed: "2026-12-09T12:07:00Z",
          },
          {
            entity_id: "sensor.temperature",
            state: "22.1",
            last_changed: "2026-12-09T12:10:00Z",
          },
        ],
      ],
    });

    const result = await readHistory(hass, history_source);
    expect(result).toEqual([
      {
        time: "2026-12-09T12:10:00Z",
        value: 22.1,
      },
    ]);
  });
  it("returns an empty array when the source is not a history source", async () => {
    const hass = buildHomeAssistant();
    const source = {
      ...history_source,
      source: "not_a_history_source",
    };

    // @ts-expect-error purposefully passing an invalid source type
    const result = await readHistory(hass, source);
    expect(result).toEqual([]);
    expect(hass.callApi).not.toHaveBeenCalled();
  });
});
