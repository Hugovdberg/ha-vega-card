/**
 * Builds a mock HomeAssistant object for testing purposes.
 * @typedef {import("../../src/types").HomeAssistant} HomeAssistant
 * @typedef {import("../../src/types").RecorderResponse} RecorderResponse
 * @typedef {import("../../src/types").EntityState} EntityState
 */
import { vi } from "vitest";
/**
 * @param {object} [options]
 * @param {RecorderResponse} [options.apiResponse]
 * @param {Record<string, EntityState>} [options.states]
 * @returns {HomeAssistant}
 */
export function buildHomeAssistant({ apiResponse = [], states = {} } = {}) {
  return {
    callApi: vi.fn().mockResolvedValue(apiResponse),
    states,
  };
}
