export interface TimeSeriesRow {
  series: string;
  time: string;
  value: number | string | null;
  [key: string]: unknown;
}

export type DataSourceConfig =
  | { name: string; source: "state"; entity: string }
  | { name: string; source: "attribute"; entity: string; attribute: string }
  | { name: string; source: "history"; entity: string; hours?: number; attribute?: string }
  | {
      name: string;
      source: "statistics";
      entity: string;
      hours?: number;
      period?: "5minute" | "hour" | "day" | "week" | "month";
      stat?: "mean" | "min" | "max" | "sum" | "state" | "change";
    };

export interface HassLike {
  states: Record<string, { state: string; last_updated: string; attributes: Record<string, unknown> }>;
  callWS<T>(msg: Record<string, unknown>): Promise<T>;
}

const TIME_KEYS = ["time", "datetime", "start", "start_time", "from", "timestamp", "date"];
const VALUE_KEYS = ["value", "price", "state", "mean", "native_value"];

export function toValue(v: unknown): number | string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === "number") return v;
  const n = Number(v);
  return v !== "" && !Number.isNaN(n) ? n : String(v);
}

function toIso(t: unknown): string {
  if (typeof t === "number") return new Date(t < 1e11 ? t * 1000 : t).toISOString();
  return new Date(String(t)).toISOString();
}

/** Normalise an attribute value (scalar, list of scalars or list of objects) to rows. */
export function attributeToRows(name: string, value: unknown, fallbackTime: string): TimeSeriesRow[] {
  if (!Array.isArray(value)) {
    return [{ series: name, time: toIso(fallbackTime), value: toValue(value) }];
  }
  const rows: TimeSeriesRow[] = [];
  for (const item of value) {
    if (item !== null && typeof item === "object") {
      const obj = item as Record<string, unknown>;
      const tk = TIME_KEYS.find((k) => k in obj);
      const vk = VALUE_KEYS.find((k) => k in obj && k !== tk);
      if (!tk || !vk) continue;
      rows.push({ ...obj, series: name, time: toIso(obj[tk]), value: toValue(obj[vk]) });
    }
  }
  return rows;
}

interface HistoryEntry {
  s?: string;
  state?: string;
  a?: Record<string, unknown>;
  attributes?: Record<string, unknown>;
  lu?: number;
  last_updated?: string | number;
}

export function historyToRows(name: string, entries: HistoryEntry[], attribute?: string): TimeSeriesRow[] {
  const rows: TimeSeriesRow[] = [];
  for (const e of entries ?? []) {
    const t = e.lu ?? e.last_updated;
    if (t === undefined) continue;
    const raw = attribute ? (e.a ?? e.attributes)?.[attribute] : (e.s ?? e.state);
    if (raw === "unavailable" || raw === "unknown") continue;
    rows.push({ series: name, time: toIso(t), value: toValue(raw) });
  }
  return rows;
}

export function statisticsToRows(
  name: string,
  entries: Record<string, unknown>[],
  stat: string = "mean",
): TimeSeriesRow[] {
  return (entries ?? []).map((e) => ({
    series: name,
    time: toIso(e.start as string | number),
    value: toValue(e[stat]),
  }));
}

export async function fetchSource(hass: HassLike, cfg: DataSourceConfig, now = new Date()): Promise<TimeSeriesRow[]> {
  const state = hass.states[cfg.entity];
  switch (cfg.source) {
    case "state":
      if (!state) return [];
      return [{ series: cfg.name, time: toIso(state.last_updated), value: toValue(state.state) }];
    case "attribute":
      if (!state) return [];
      return attributeToRows(cfg.name, state.attributes[cfg.attribute], state.last_updated);
    case "history": {
      const start = new Date(now.getTime() - (cfg.hours ?? 24) * 3600_000);
      const res = await hass.callWS<Record<string, HistoryEntry[]>>({
        type: "history/history_during_period",
        start_time: start.toISOString(),
        end_time: now.toISOString(),
        entity_ids: [cfg.entity],
        minimal_response: true,
        no_attributes: !cfg.attribute,
        significant_changes_only: false,
      });
      return historyToRows(cfg.name, res[cfg.entity] ?? [], cfg.attribute);
    }
    case "statistics": {
      const start = new Date(now.getTime() - (cfg.hours ?? 24) * 3600_000);
      const stat = cfg.stat ?? "mean";
      const res = await hass.callWS<Record<string, Record<string, unknown>[]>>({
        type: "recorder/statistics_during_period",
        start_time: start.toISOString(),
        end_time: now.toISOString(),
        statistic_ids: [cfg.entity],
        period: cfg.period ?? "hour",
        types: [stat],
      });
      return statisticsToRows(cfg.name, res[cfg.entity] ?? [], stat);
    }
    default:
      throw new Error(`Unknown data source: ${(cfg as { source: string }).source}`);
  }
}

/** Fetch all sources; returns a map of dataset name to rows, usable as Vega-Lite `datasets`. */
export async function fetchAll(hass: HassLike, configs: DataSourceConfig[], now = new Date()) {
  const entries = await Promise.all(configs.map(async (c) => [c.name, await fetchSource(hass, c, now)] as const));
  return Object.fromEntries(entries) as Record<string, TimeSeriesRow[]>;
}
