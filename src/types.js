/**
 * @typedef {Object} HomeAssistant
 * @property {<T>(method: string, path: string) => Promise<T>} callApi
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
 * @typedef {Object} LayoutSpec
 * @property {number} height
 *
 * @typedef {Object} CardConfig
 * @property {Map<string, DataSource>} sources
 * @property {Object} vega
 * @property {LayoutSpec} layout
 */
export {};
