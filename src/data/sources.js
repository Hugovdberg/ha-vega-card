// Read state or attribute from the entity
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
// Read historical data from the API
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

  console.debug(`[ha-vega-card.sources] Fetching history: ${source.name}`, url);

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
