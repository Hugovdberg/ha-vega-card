/**
 * @typedef {Object} HomeAssistant
 * @property {(method: string, path: string) => Promise<unknown>} callApi
 */

/**
 * @typedef {Object} EntityState
 * @property {string} state
 * @property {Record<string, unknown>} attributes
 */

/**
 * @typedef {Object} HistoryRecord
 * @property {string} time
 * @property {number | string} value
 */

/**
 * @typedef {Object} DataSource
 * @property {"state" | "attribute" | "history"} source
 * @property {string} name
 * @property {string} entity
 * @property {string} [attribute]
 */

/**
 * @param {DataSource} source
 * @param {EntityState | null | undefined} entity
 * @returns {string | null}
 */
export function readSource(source, entity) {
  if (!entity) return null;

  switch (source.source) {
    case "state":
      return entity.state;

    case "attribute":
      return entity.attributes[source.attribute] ?? null;

    default:
      return null;
  }
}

/**
 * @param {HomeAssistant} hass
 * @param {DataSource} source
 * @returns {Promise<HistoryRecord[]>}
 */
export async function readHistory(hass, source) {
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
  const response = await hass.callApi("GET", url);

  // HA returns an array of arrays
  const states = response.flat();

  // Convert to records
  return states
    .filter((state) => state.last_changed && state.state != null)
    .map((state) => {
      const numeric = Number(state.state);

      return {
        time: state.last_changed,
        value: state.state.trim() !== "" && Number.isFinite(numeric) ? numeric : state.state,
      };
    });
}
