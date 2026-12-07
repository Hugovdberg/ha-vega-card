/** @typedef {import("../types.js").Transform} Transform */

/**
 * @param {unknown} data
 * @param {Transform | undefined} transform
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
