/**
 * @typedef {import("../types.js").Transform} Transform
 * @typedef {import("../types.js").EntriesRecord} EntriesRecord
 */

/**
 * @template T
 * @overload
 * @param {T} data
 * @param {undefined} [transform]
 * @returns {T}
 */
/**
 * @overload
 * @param {unknown} data
 * @param {Transform } transform
 * @returns {EntriesRecord[]}
 */

/**
 * @param {unknown} data
 * @param {Transform } [transform]
 * @returns {unknown}
 */
export function transformData(data, transform) {
  if (!transform) return data;

  switch (transform.type) {
    case "entries": {
      if (data === null || typeof data !== "object" || Array.isArray(data)) {
        throw new Error("Entries transformation requires an object");
      }

      const keyName = transform.key ?? "key";
      const valueName = transform.value ?? "value";

      return Object.entries(data).map(([key, value]) => ({
        [keyName]: key,
        [valueName]: value,
      }));
    }

    default:
      throw new Error(`Unknown transformation: ${transform.type}`);
  }
}

/**
 * @param {string} value
 * @returns {number | string}
 */
export function parseNumeric(value) {
  if (value.trim() === "") return value;
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : value;
}
