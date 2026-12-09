/**
 * @typedef {import("../types.js").DataSource} DataSource
 * @typedef {import("../types.js").HistorySource} HistorySource
 * @typedef {import("../types.js").StateSource} StateSource
 * @typedef {import("../types.js").EntityState} EntityState
 * @typedef {import("../types.js").AttributeSource} AttributeSource
 * @typedef {import("../types.js").HomeAssistant} HomeAssistant
 * @typedef {import("../types.js").HistoryRecord} HistoryRecord
 * @typedef {import("../types.js").StateRecord} StateRecord
 * @typedef {import("../types.js").RecorderResponse} RecorderResponse
 */

import { parseNumeric } from "./transform.js";

/**
 * @overload
 * @param {StateSource} source
 * @param {EntityState} entity
 * @returns {StateRecord}
 */
/**
 * @overload
 * @param {AttributeSource} source
 * @param {EntityState} entity
 * @returns {unknown}
 */
/**
 * @overload
 * @param {DataSource} source
 * @param {null | undefined} entity
 * @returns {null}
 */
/**
 * @overload
 * @param {DataSource} source
 * @param {EntityState} entity
 * @returns {unknown}
 */
/**
 * @param {DataSource} source
 * @param {EntityState | null | undefined} entity
 * @returns {unknown}
 */
export function readSource(source, entity) {
  if (!entity) return null;

  switch (source.source) {
    case "state": {
      const time =
        source.timestamp === "now"
          ? new Date().toISOString()
          : source.timestamp === "last_changed"
            ? entity.last_changed
            : entity.last_updated;
      return { time, value: parseNumeric(entity.state) };
    }

    case "attribute":
      return entity.attributes[source.attribute] ?? null;

    default:
      return null;
  }
}

/**
 * @param {HomeAssistant} hass
 * @param {HistorySource} source
 * @returns {Promise<HistoryRecord[]>}
 */
export async function readHistory(hass, source) {
  if (source.source !== "history") return [];
  const hours = source.hours ?? 24;

  const end = new Date();
  const start = new Date(end.getTime() - hours * 60 * 60 * 1000);

  const params = new URLSearchParams({
    filter_entity_id: source.entity,
    end_time: end.toISOString(),
    minimal_response: "1",
    no_attributes: "1",
  });

  const url = `history/period/${encodeURIComponent(start.toISOString())}` + `?${params.toString()}`;
  /** @type {RecorderResponse} */
  const response = await hass.callApi("GET", url);

  // HA returns an array of arrays
  const states = response.flat();

  // Convert to records
  return states
    .filter((state) => state.last_changed && state.state != null)
    .map((state) => ({
      time: state.last_changed,
      value: parseNumeric(state.state),
    }));
}
