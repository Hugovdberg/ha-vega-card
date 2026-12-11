/**
 * @typedef {import("../../src/types.js").CardConfig} CardConfig
 * @typedef {import("../../src/types.js").DataSource} DataSource
 */
import { describe, expect, it, vi } from "vitest";
import { DataManager } from "../../src/data/data-manager.js";
import * as sources from "../../src/data/sources.js";
import { buildHomeAssistant } from "../fixtures/home-assistant.js";

/**
 * @param {Map<string, DataSource>} sources
 * @returns {CardConfig}
 */
function buildCardConfig(sources) {
  return {
    sources,
    vega: {
      data: { values: [] },
      mark: "point",
      encoding: {},
    },
    layout: { height: 400 },
  };
}
describe("DataManager subscriptions", () => {
  it("notifies subscribers once and stops notifying an unsubscribed callback", () => {
    vi.useFakeTimers();

    const manager = new DataManager();
    try {
      const callback = vi.fn();
      const otherCallback = vi.fn();
      const config = buildCardConfig(
        new Map([
          ["history", { source: "history", name: "history", entity: "sensor.temperature" }],
        ]),
      );

      manager.subscribe(callback);
      manager.subscribe(callback);
      manager.subscribe(otherCallback);
      manager.start(config);

      expect(callback).toHaveBeenCalledOnce();
      expect(otherCallback).toHaveBeenCalledOnce();

      manager.unsubscribe(callback);
      manager.unsubscribe(callback);
      manager.start(config);

      expect(callback).toHaveBeenCalledOnce();
      expect(otherCallback).toHaveBeenCalledTimes(2);

      manager.subscribe(callback);
      manager.start(config);

      expect(callback).toHaveBeenCalledTimes(2);
      expect(otherCallback).toHaveBeenCalledTimes(3);
    } finally {
      manager.stop();
      vi.useRealTimers();
    }
  });
});
describe("DataManager entities", () => {
  it("stores, retrieves, and replaces entities by name", () => {
    const manager = new DataManager();
    const entity = {
      entity_id: "sensor.temperature",
      state: "21",
      attributes: {},
      last_changed: "2026-12-09T12:00:00Z",
      last_updated: "2026-12-09T12:00:00Z",
    };
    const replacement = { ...entity, state: "22" };

    expect(manager.hasEntity("temperature")).toBe(false);
    expect(manager.getEntity("temperature")).toBeUndefined();

    manager.setEntity("temperature", entity);
    expect(manager.hasEntity("temperature")).toBe(true);
    expect(manager.getEntity("temperature")).toBe(entity);
    expect(manager.hasEntity("humidity")).toBe(false);

    manager.setEntity("temperature", replacement);
    expect(manager.getEntity("temperature")).toBe(replacement);
  });
});
describe("DataManager datasets", () => {
  it("stores, retrieves, replaces, and deletes datasets by name", () => {
    const manager = new DataManager();
    const data = [{ value: 21 }];
    const replacement = [{ value: 22 }];

    expect(manager.hasDatasets()).toBe(false);
    expect(manager.hasDataset("temperature")).toBe(false);
    expect(manager.getDataset("temperature")).toBeUndefined();
    expect(manager.getDatasets().size).toBe(0);

    manager.setDataset("temperature", data);
    manager.setDataset("humidity", undefined);

    expect(manager.hasDatasets()).toBe(true);
    expect(manager.hasDataset("temperature")).toBe(true);
    expect(manager.getDataset("temperature")).toBe(data);
    expect(manager.hasDataset("humidity")).toBe(true);
    expect(manager.getDataset("humidity")).toBeUndefined();
    expect(manager.getDatasets()).toEqual(
      new Map([
        ["temperature", data],
        ["humidity", undefined],
      ]),
    );

    manager.setDataset("temperature", replacement);
    expect(manager.getDataset("temperature")).toBe(replacement);

    manager.deleteDataset("temperature");
    manager.deleteDataset("missing");
    expect(manager.hasDataset("temperature")).toBe(false);
    expect(manager.getDataset("temperature")).toBeUndefined();
    expect(manager.hasDatasets()).toBe(true);
    expect(manager.getDatasets()).toEqual(new Map([["humidity", undefined]]));

    manager.deleteDataset("humidity");
    expect(manager.hasDatasets()).toBe(false);
    expect(manager.getDatasets().size).toBe(0);
  });
});
describe("DataManager.start", () => {
  it("initializes history sources and notifies subscribers once", () => {
    vi.useFakeTimers();

    try {
      const manager = new DataManager();
      const callback = vi.fn();

      manager.subscribe(callback);

      const config = buildCardConfig(
        new Map([
          ["history1", { source: "history", name: "history1", entity: "sensor.temperature" }],
          ["history2", { source: "history", name: "history2", entity: "sensor.humidity" }],
        ]),
      );
      manager.start(config);

      expect(manager._staleHistory).toEqual(new Set(["history1", "history2"]));

      expect(manager._historyTimers.size).toBe(2);
      expect(callback).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });
  it("does not add non-history sources to staleHistory", () => {
    const manager = new DataManager();
    const callback = vi.fn();

    manager.subscribe(callback);

    const config = buildCardConfig(
      new Map([
        ["history1", { source: "history", name: "history1", entity: "sensor.temperature" }],
        ["sensor1", { source: "state", name: "sensor1", entity: "sensor.pressure" }],
      ]),
    );
    manager.start(config);

    expect(manager._staleHistory).toEqual(new Set(["history1"]));
    expect(manager._historyTimers.size).toBe(1);
    expect(callback).toHaveBeenCalledOnce();
  });
  it("does not call subscribers when no history sources are present", () => {
    const manager = new DataManager();
    const callback = vi.fn();

    manager.subscribe(callback);

    const config = buildCardConfig(
      new Map([["sensor1", { source: "state", name: "sensor1", entity: "sensor.pressure" }]]),
    );
    manager.start(config);

    expect(manager._staleHistory).toEqual(new Set());
    expect(manager._historyTimers.size).toBe(0);
    expect(callback).not.toHaveBeenCalled();
  });
  it("does nothing when started with an empty config", () => {
    const manager = new DataManager();
    const callback = vi.fn();

    manager.subscribe(callback);

    const config = buildCardConfig(new Map());
    manager.start(config);

    expect(manager._staleHistory).toEqual(new Set());
    expect(manager._historyTimers.size).toBe(0);
    expect(callback).not.toHaveBeenCalled();
  });
  it("does nothing when started with a null config", () => {
    const manager = new DataManager();
    const callback = vi.fn();

    manager.subscribe(callback);

    // @ts-expect-error Testing null config handling
    manager.start(null);

    expect(manager._staleHistory).toEqual(new Set());
    expect(manager._historyTimers.size).toBe(0);
    expect(callback).not.toHaveBeenCalled();
  });
});
describe("DataManager.stop", () => {
  it("clears history timers when stopped", () => {
    vi.useFakeTimers();

    try {
      const manager = new DataManager();
      const config = buildCardConfig(
        new Map([
          ["history1", { source: "history", name: "history1", entity: "sensor.temperature" }],
          ["sensor1", { source: "state", name: "sensor1", entity: "sensor.pressure" }],
        ]),
      );
      manager.start(config);

      expect(manager._historyTimers.size).toBeGreaterThan(0);

      manager.stop();

      expect(manager._historyTimers.size).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
describe("DataManager.reset", () => {
  it("clears history timers when reset", () => {
    vi.useFakeTimers();

    try {
      const manager = new DataManager();
      const config = buildCardConfig(
        new Map([
          ["history1", { source: "history", name: "history1", entity: "sensor.temperature" }],
          ["sensor1", { source: "state", name: "sensor1", entity: "sensor.pressure" }],
        ]),
      );
      manager.start(config);

      expect(manager._historyTimers.size).toBeGreaterThan(0);

      manager.reset();

      expect(manager._entities.size).toBe(0);
      expect(manager._datasets.size).toBe(0);
      expect(manager._historyTimers.size).toBe(0);
      expect(manager._staleHistory.size).toBe(0);
      expect(vi.getTimerCount()).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
const states = {
  "sensor.pressure": {
    entity_id: "sensor.pressure",
    state: "1013",
    attributes: {},
    last_changed: "2026-12-09T12:00:00Z",
    last_updated: "2026-12-09T12:00:00Z",
  },
};
/** @returns {{ manager: DataManager, callback: ReturnType<typeof vi.fn> }} */
function buildDataManager() {
  const manager = new DataManager();
  const callback = vi.fn();
  manager.subscribe(callback);
  return { manager, callback };
}
/**
 * @template T
 * @returns {{
 *   promise: Promise<T>,
 *   resolve: (value: T | PromiseLike<T>) => void,
 *   reject: (reason?: unknown) => void
 * }}
 */
function createDeferred() {
  /** @type {(value: T | PromiseLike<T>) => void} */
  let resolve = () => {};
  /** @type {(reason?: unknown) => void} */
  let reject = () => {};
  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}
describe("Datamanager.update - synchronous sources", () => {
  it("updates datasets for synchronous sources", () => {
    const { manager, callback } = buildDataManager();
    const config = buildCardConfig(
      new Map([["sensor1", { source: "state", name: "sensor1", entity: "sensor.pressure" }]]),
    );
    const hass = buildHomeAssistant({ states });

    const result = manager.update(hass, config);

    expect(manager.hasDataset("sensor1")).toBe(true);
    expect(result.dirtyDatasets.has("sensor1")).toBe(true);
    expect(callback).not.toHaveBeenCalled();
  });
  it("updates datasets for asynchronous sources", async () => {
    vi.useFakeTimers();

    const { manager, callback } = buildDataManager();

    try {
      const config = buildCardConfig(
        new Map([
          [
            "sensor1",
            {
              source: "history",
              name: "sensor1",
              entity: "sensor.pressure",
            },
          ],
        ]),
      );

      const hass = buildHomeAssistant({
        apiResponse: [
          [
            {
              entity_id: "sensor.pressure",
              state: "1013",
              last_changed: "2026-12-09T12:00:00Z",
            },
          ],
        ],
      });

      manager.start(config);

      const { dirtyDatasets, pendingHistory } = manager.update(hass, config);
      const result = await pendingHistory;

      expect(dirtyDatasets.size).toBe(0);
      expect(result.has("sensor1")).toBe(true);

      expect(manager.getDataset("sensor1")).toEqual([
        {
          time: "2026-12-09T12:00:00Z",
          value: 1013,
        },
      ]);

      expect(hass.callApi).toHaveBeenCalledOnce();
      expect(callback).toHaveBeenCalledOnce();
    } finally {
      manager.stop();
      vi.useRealTimers();
    }
  });
  it("updates state and history datasets together", async () => {
    vi.useFakeTimers();
    const { manager } = buildDataManager();

    try {
      const config = buildCardConfig(
        new Map([
          [
            "temperature",
            {
              source: "state",
              name: "temperature",
              entity: "sensor.temperature",
            },
          ],
          [
            "pressure",
            {
              source: "history",
              name: "pressure",
              entity: "sensor.pressure",
            },
          ],
        ]),
      );

      const hass = buildHomeAssistant({
        states: {
          "sensor.temperature": {
            entity_id: "sensor.temperature",
            state: "21.5",
            attributes: {},
            last_changed: "2026-12-09T12:00:00Z",
            last_updated: "2026-12-09T12:05:00Z",
          },
        },
        apiResponse: [
          [
            {
              entity_id: "sensor.pressure",
              state: "1013",
              last_changed: "2026-12-09T12:00:00Z",
            },
          ],
        ],
      });

      manager.start(config);

      const { dirtyDatasets, pendingHistory } = manager.update(hass, config);

      // State is onmiddellijk beschikbaar
      expect(dirtyDatasets.has("temperature")).toBe(true);
      expect(manager.getDataset("temperature")).toEqual({
        time: "2026-12-09T12:05:00Z",
        value: 21.5,
      });

      // History wordt asynchroon opgehaald
      const historyDatasets = await pendingHistory;

      expect(historyDatasets.has("pressure")).toBe(true);
      expect(manager.getDataset("pressure")).toEqual([
        {
          time: "2026-12-09T12:00:00Z",
          value: 1013,
        },
      ]);

      expect(hass.callApi).toHaveBeenCalledOnce();
    } finally {
      manager.stop();
      vi.useRealTimers();
    }
  });
});
describe("Datamanager.update - asynchronous pitfalls", () => {
  it("ignores outdated history responses after stop", async () => {
    const deferred = createDeferred();
    const readHistorySpy = vi.spyOn(sources, "readHistory").mockReturnValueOnce(deferred.promise);
    const { manager } = buildDataManager();
    const config = buildCardConfig(
      new Map([["pressure", { source: "history", name: "pressure", entity: "sensor.pressure" }]]),
    );
    const hass = buildHomeAssistant();

    try {
      manager.start(config);
      const { pendingHistory } = manager.update(hass, config);

      expect(readHistorySpy).toHaveBeenCalledOnce();

      manager.stop();
      deferred.resolve([{ time: "2026-12-09T12:00:00Z", value: 1013 }]);

      const result = await pendingHistory;

      expect(result.size).toBe(0);
      expect(manager.hasDataset("pressure")).toBe(false);
      expect(manager._historyStatus.get("pressure")?.loading).toBe(false);
    } finally {
      manager.stop();
      readHistorySpy.mockRestore();
    }
  });

  it("does not trigger duplicate history fetches while a fetch is already loading", async () => {
    const deferred = createDeferred();
    const readHistorySpy = vi.spyOn(sources, "readHistory").mockReturnValue(deferred.promise);
    const { manager } = buildDataManager();
    const config = buildCardConfig(
      new Map([["pressure", { source: "history", name: "pressure", entity: "sensor.pressure" }]]),
    );
    const hass = buildHomeAssistant();

    try {
      manager.start(config);

      const firstUpdate = manager.update(hass, config);
      manager._staleHistory.add("pressure");
      const secondUpdate = manager.update(hass, config);

      const secondResult = await secondUpdate.pendingHistory;
      expect(readHistorySpy).toHaveBeenCalledOnce();
      expect(secondResult.size).toBe(0);

      deferred.resolve([{ time: "2026-12-09T12:00:00Z", value: 1013 }]);
      const firstResult = await firstUpdate.pendingHistory;

      expect(firstResult.has("pressure")).toBe(true);
      expect(manager.getDataset("pressure")).toEqual([
        { time: "2026-12-09T12:00:00Z", value: 1013 },
      ]);
    } finally {
      readHistorySpy.mockRestore();
      manager.stop();
    }
  });

  it("ignores an older history response after reset when a newer request is in flight", async () => {
    const requestA = createDeferred();
    const requestB = createDeferred();
    const readHistorySpy = vi
      .spyOn(sources, "readHistory")
      .mockReturnValueOnce(requestA.promise)
      .mockReturnValueOnce(requestB.promise);
    const { manager } = buildDataManager();
    const config = buildCardConfig(
      new Map([["pressure", { source: "history", name: "pressure", entity: "sensor.pressure" }]]),
    );
    const hass = buildHomeAssistant();

    try {
      manager.start(config);
      const updateA = manager.update(hass, config);

      manager.reset();
      manager.start(config);
      const updateB = manager.update(hass, config);

      expect(readHistorySpy).toHaveBeenCalledTimes(2);

      requestA.resolve([{ time: "2026-12-09T12:00:00Z", value: 1000 }]);
      const resultA = await updateA.pendingHistory;

      expect(resultA.size).toBe(0);
      expect(manager.hasDataset("pressure")).toBe(false);
      expect(manager._historyStatus.get("pressure")?.loading).toBe(true);

      requestB.resolve([{ time: "2026-12-09T12:01:00Z", value: 1013 }]);
      const resultB = await updateB.pendingHistory;

      expect(resultB).toEqual(new Set(["pressure"]));
      expect(manager.getDataset("pressure")).toEqual([
        { time: "2026-12-09T12:01:00Z", value: 1013 },
      ]);
      expect(manager._historyStatus.get("pressure")?.loading).toBe(false);
    } finally {
      readHistorySpy.mockRestore();
      manager.stop();
    }
  });

  it("does not allow a late older response to overwrite newer history data", async () => {
    const requestA = createDeferred();
    const requestB = createDeferred();
    const readHistorySpy = vi
      .spyOn(sources, "readHistory")
      .mockReturnValueOnce(requestA.promise)
      .mockReturnValueOnce(requestB.promise);
    const { manager } = buildDataManager();
    const config = buildCardConfig(
      new Map([["pressure", { source: "history", name: "pressure", entity: "sensor.pressure" }]]),
    );
    const hass = buildHomeAssistant();

    try {
      manager.start(config);
      const updateA = manager.update(hass, config);

      manager.reset();
      manager.start(config);
      const updateB = manager.update(hass, config);

      requestB.resolve([{ time: "2026-12-09T12:01:00Z", value: 1013 }]);
      const resultB = await updateB.pendingHistory;

      expect(resultB).toEqual(new Set(["pressure"]));
      expect(manager.getDataset("pressure")).toEqual([
        { time: "2026-12-09T12:01:00Z", value: 1013 },
      ]);

      requestA.resolve([{ time: "2026-12-09T12:00:00Z", value: 1000 }]);
      const resultA = await updateA.pendingHistory;

      expect(readHistorySpy).toHaveBeenCalledTimes(2);
      expect(resultA.size).toBe(0);
      expect(manager.getDataset("pressure")).toEqual([
        { time: "2026-12-09T12:01:00Z", value: 1013 },
      ]);
      expect(manager._historyStatus.get("pressure")?.loading).toBe(false);
    } finally {
      readHistorySpy.mockRestore();
      manager.stop();
    }
  });

  it("schedules a retry after history failure and succeeds on the next stale update", async () => {
    vi.useFakeTimers();
    const readHistorySpy = vi
      .spyOn(sources, "readHistory")
      .mockRejectedValueOnce(new Error("network down"))
      .mockResolvedValueOnce([{ time: "2026-12-09T12:10:00Z", value: 1012 }]);
    const { manager, callback } = buildDataManager();
    const config = buildCardConfig(
      new Map([["pressure", { source: "history", name: "pressure", entity: "sensor.pressure" }]]),
    );
    const hass = buildHomeAssistant();

    try {
      manager.start(config);
      callback.mockClear();

      const first = await manager.update(hass, config).pendingHistory;

      expect(first.size).toBe(0);
      expect(readHistorySpy).toHaveBeenCalledTimes(1);
      expect(manager._historyStatus.get("pressure")?.error).toBe("network down");
      expect(manager._historyStatus.get("pressure")?.loading).toBe(false);
      expect(manager._historyTimers.has("pressure")).toBe(true);

      vi.advanceTimersByTime(10_000);
      expect(manager._staleHistory.has("pressure")).toBe(true);
      expect(callback).toHaveBeenCalledOnce();

      const second = await manager.update(hass, config).pendingHistory;

      expect(second.has("pressure")).toBe(true);
      expect(readHistorySpy).toHaveBeenCalledTimes(2);
      expect(manager.getDataset("pressure")).toEqual([
        { time: "2026-12-09T12:10:00Z", value: 1012 },
      ]);
      expect(manager._historyStatus.get("pressure")?.error).toBeNull();
    } finally {
      manager.stop();
      readHistorySpy.mockRestore();
      vi.useRealTimers();
    }
  });

  it("keeps state updates immediate while history remains pending", async () => {
    const deferred = createDeferred();
    const readHistorySpy = vi.spyOn(sources, "readHistory").mockReturnValueOnce(deferred.promise);
    const { manager } = buildDataManager();
    const config = buildCardConfig(
      new Map([
        ["temperature", { source: "state", name: "temperature", entity: "sensor.temperature" }],
        ["pressure", { source: "history", name: "pressure", entity: "sensor.pressure" }],
      ]),
    );
    const hass = buildHomeAssistant({
      states: {
        "sensor.temperature": {
          entity_id: "sensor.temperature",
          state: "21.5",
          attributes: {},
          last_changed: "2026-12-09T12:00:00Z",
          last_updated: "2026-12-09T12:05:00Z",
        },
      },
    });

    try {
      manager.start(config);

      const { dirtyDatasets, pendingHistory } = manager.update(hass, config);

      expect(dirtyDatasets).toEqual(new Set(["temperature"]));
      expect(manager.getDataset("temperature")).toEqual({
        time: "2026-12-09T12:05:00Z",
        value: 21.5,
      });

      let historyResolved = false;
      void pendingHistory.then(() => {
        historyResolved = true;
      });
      await Promise.resolve();
      expect(historyResolved).toBe(false);

      deferred.resolve([{ time: "2026-12-09T12:00:00Z", value: 1013 }]);
      const history = await pendingHistory;

      expect(readHistorySpy).toHaveBeenCalledOnce();
      expect(history).toEqual(new Set(["pressure"]));
      expect(manager.getDataset("pressure")).toEqual([
        { time: "2026-12-09T12:00:00Z", value: 1013 },
      ]);
    } finally {
      readHistorySpy.mockRestore();
      manager.stop();
    }
  });
});
