/**
 * @typedef {{
 *   callApi: <T>(method: string, path: string) => Promise<T>
 *   states: Record<string, EntityState>
 * }} HomeAssistant
 */

/**
 * @typedef {{
 *   entity_id: string,
 *   state: string,
 *   attributes: Record<string, unknown>,
 *   last_changed: string,
 *   last_updated: string
 * }} EntityState
 */

/**
 * @typedef {{
 *   entity_id: string,
 *   state: string,
 *   last_changed: string
 * }} RecorderState
 */

/** @typedef {RecorderState[][]} RecorderResponse */

/**
 * @typedef {{
 *   time: string,
 *   value: number | string
 * }} StateRecord
 */
/**
 * @typedef {{
 *   time: string,
 *   value: number | string
 * }} HistoryRecord
 */

/**
 * @typedef {Record<string, unknown>} EntriesRecord
 */
/**
 * @typedef {{
 *   type: "entries",
 *   key?: string,
 *   value?: string
 * }} EntriesTransform
 *
 * @typedef {EntriesTransform} Transform
 */

/**
 * @typedef {{
 *   name: string,
 *   entity: string,
 *   source: "state",
 *   transform?: Transform,
 *   timestamp?: "last_changed" | "last_updated" | "now"
 * }} StateSource
 *
 * @typedef {{
 *   name: string,
 *   entity: string,
 *   source: "attribute",
 *   attribute: string,
 *   transform?: Transform
 * }} AttributeSource
 *
 * @typedef {{
 *   name: string,
 *   entity: string,
 *   source: "history",
 *   hours?: number,
 *   refresh_interval?: number,
 *   transform?: Transform
 * }} HistorySource
 *
 * @typedef {StateSource | AttributeSource | HistorySource} DataSource
 */

/**
 * @typedef {{
 *  height: number
 * }} LayoutSpec
 *
 * @typedef {import("vega-lite").TopLevelSpec} VegaSpec
 *
 * @typedef {{
 *   sources: Map<string, DataSource>
 *   vega: VegaSpec
 *   layout: LayoutSpec
 * }} CardConfig
 */

/**
 * @typedef {{
 *  width: number,
 *  height: number
 * }} Dimensions
 */
export {};
