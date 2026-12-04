import { describe, expect, it } from "vitest";
import { fetchAll, HassLike } from "./data";

const hass: HassLike = {
  states: {
    "sensor.p": {
      state: "0.25",
      last_updated: "2024-01-01T00:00:00Z",
      attributes: { forecast: [{ datetime: "2024-01-01T01:00:00Z", price: 0.3 }, { foo: 1 }] },
    },
  },
  async callWS(msg: Record<string, unknown>) {
    if (msg.type === "history/history_during_period")
      return { "sensor.p": [{ s: "0.1", lu: 1704067200 }, { s: "unavailable", lu: 1704067300 }] } as never;
    return { "sensor.p": [{ start: 1704067200000, mean: 2 }] } as never;
  },
};

describe("fetchAll", () => {
  it("normalises all four sources", async () => {
    const r = await fetchAll(hass, [
      { name: "s", source: "state", entity: "sensor.p" },
      { name: "a", source: "attribute", entity: "sensor.p", attribute: "forecast" },
      { name: "h", source: "history", entity: "sensor.p" },
      { name: "t", source: "statistics", entity: "sensor.p" },
    ]);
    expect(r.s).toEqual([{ series: "s", time: "2024-01-01T00:00:00.000Z", value: 0.25 }]);
    expect(r.a).toHaveLength(1);
    expect(r.a[0]).toMatchObject({ time: "2024-01-01T01:00:00.000Z", value: 0.3 });
    expect(r.h).toEqual([{ series: "h", time: "2024-01-01T00:00:00.000Z", value: 0.1 }]);
    expect(r.t).toEqual([{ series: "t", time: "2024-01-01T00:00:00.000Z", value: 2 }]);
  });
});
