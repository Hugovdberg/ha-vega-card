/**
 * @typedef {import("../../src/types.js").CardConfig} CardConfig
 * @typedef {import("../../src/types.js").DataSource} DataSource
 */
import { describe, expect, it, vi } from "vitest";
import { DataManager } from "../../src/data/data-manager.js";

/**
 * @param {Map<string, DataSource>} sources
 * @returns {CardConfig}
 */
function buildCardConfig(sources) {
  return {
    sources,
    vega: {},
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
