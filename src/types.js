/**
 * @typedef {{
 *   callApi: <T>(method: string, path: string) => Promise<T>
 *   states: Record<string, EntityState>
 * }} HomeAssistant
 */

/**
 * @typedef {Object} EntityState
 * @property {string} state
 * @property {Record<string, unknown>} attributes
 * @property {string} last_changed
 * @property {string} last_updated
 */

/**
 * @typedef {Object} RecorderState
 * @property {string} state
 * @property {string} last_changed
 */

/** @typedef {RecorderState[][]} RecorderResponse */

/**
 * @typedef {Object} HistoryRecord
 * @property {string} time
 * @property {number | string} value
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
 *   attribute: string
 *   transform?: Transform
 * }} AttributeSource
 *
 * @typedef {{
 *   name: string,
 *   entity: string,
 *   source: "history",
 *   hours?: number,
 *   refresh_interval?: number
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
 * @typedef {{
 *   datasets?: Record<string, unknown[]>,
 *   [key: string]: unknown
 * }} VegaSpec
 *
 * @typedef {{
 *   sources: Map<string, DataSource>
 *   vega: VegaSpec
 *   layout: LayoutSpec
 * }} CardConfig
 */
export {};
