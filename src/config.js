export function validateConfig(config) {
  if (!Array.isArray(config.data) || !config.data.length) {
    throw new Error("Minimaal één databron vereist");
  }

  const names = new Set();

  for (const source of config.data) {
    if (!source.name || !source.entity) {
      throw new Error("Elke databron vereist name en entity");
    }

    if (!["state", "attribute", "history"].includes(source.source)) {
      throw new Error(`Onbekende databron: ${source.source}`);
    }

    if (source.source === "attribute" && !source.attribute) {
      throw new Error(`Attribuut ontbreekt bij ${source.name}`);
    }

    if (source.source === "history") {
      const hours = source.hours ?? 24;
      const interval = source.refresh_interval ?? 300;

      if (!Number.isFinite(hours) || hours <= 0) {
        throw new Error(`Ongeldige hours bij ${source.name}`);
      }

      if (!Number.isFinite(interval) || interval < 10) {
        throw new Error(`refresh_interval moet minimaal 10 seconden zijn bij ${source.name}`);
      }
    }

    if (names.has(source.name)) {
      throw new Error(`Dubbele datasetnaam: ${source.name}`);
    }

    if (source.transform) {
      const transform = source.transform;

      if (transform.type !== "entries") {
        throw new Error(`Unknown transformation: ${transform.type}`);
      }

      const keyName = transform.key ?? "key";
      const valueName = transform.value ?? "value";

      if (
        typeof keyName !== "string" ||
        typeof valueName !== "string" ||
        !keyName ||
        !valueName ||
        keyName === valueName
      ) {
        throw new Error(`Invalid transform field names: ${source.name}`);
      }
    }
    names.add(source.name);
  }
  if (!config.vega || typeof config.vega !== "object" || Array.isArray(config.vega)) {
    throw new Error("Vega-Lite-specificatie ontbreekt of is ongeldig", config.vega);
  }
  return config;
}
