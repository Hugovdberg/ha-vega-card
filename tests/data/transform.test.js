/**
 * @typedef {import("../../src/types.js").EntriesRecord} EntriesRecord
 */
import { describe, expect, it } from "vitest";
import { transformData } from "../../src/data/transform.js";

describe("transformData", () => {
  it("returns the same array instance if no transformation is needed", () => {
    const input = [
      { value: 1 },
      { value: 2 },
      { value: 3 }
    ];
    const result = transformData(input);
    expect(result).toBe(input);
  });
  it("returns the same array instance for an empty array", () => {
    /** @type {unknown[]} */
    const input = [];
    const result = transformData(input);
    expect(result).toBe(input);
  });

  it("transforms a map of key-value pairs to records using the entries transform", () => {
    const input = {
      a: 1,
      b: 2,
      c: 3
    };
    const expectedOutput = [
      { key: "a", value: 1 },
      { key: "b", value: 2 },
      { key: "c", value: 3 }
    ];
    const result = transformData(input, { type: "entries" });
    expect(result).toEqual(expectedOutput);
  });

  it("transforms a map of key-value pairs to records using the entries transform with empty input", () => {
    const input = {};
    /** @type {EntriesRecord[]} */
    const expectedOutput = [];
    const result = transformData(input, { type: "entries" });
    expect(result).toEqual(expectedOutput);
  });

  it("transforms a map of key-value pairs to records with the specified keyName", () => {
    const input = {
        a: 1,
        b: 2,
        c: 3
    };
    const expectedOutput = [
      { myKey: "a", value: 1 },
      { myKey: "b", value: 2 },
      { myKey: "c", value: 3 }
    ];
    const result = transformData(input, { type: "entries", key: "myKey" });
    expect(result).toEqual(expectedOutput);
  });

  it("transforms a map of key-value pairs to records with the specified valueName", () => {
    const input = {
        a: 1,
        b: 2,
        c: 3
    };
    const expectedOutput = [
      { key: "a", myValue: 1 },
      { key: "b", myValue: 2 },
      { key: "c", myValue: 3 }
    ];
    const result = transformData(input, { type: "entries", value: "myValue" });
    expect(result).toEqual(expectedOutput);
  });

  it("transforms a map of key-value pairs to records with the specified keyName and valueName", () => {
    const input = {
        a: 1,
        b: 2,
        c: 3
    };
    const expectedOutput = [
      { myKey: "a", myValue: 1 },
      { myKey: "b", myValue: 2 },
      { myKey: "c", myValue: 3 }
    ];
    const result = transformData(input, { type: "entries", key: "myKey", value: "myValue" });
    expect(result).toEqual(expectedOutput);
  });
});

describe("invalid entries input", () => {
  it.each([
    null,
    undefined,
    42,
    "hello",
    [],
    [1, 2, 3],
  ])("rejects invalid input: %s", (input) => {
    expect(() =>
      transformData(input, { type: "entries" })
    ).toThrow("Entries transformation requires an object");
  });

  it("rejects unknown transformation types", () => {
    expect(() =>
        // @ts-expect-error Intentionally testing invalid input
        transformData( { a: 1 }, { type: "unknown" })
    ).toThrow(/Unknown transformation/);
    });
});
