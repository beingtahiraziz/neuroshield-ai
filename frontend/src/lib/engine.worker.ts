/// <reference lib="webworker" />

import { predict, validateWeights, type Weights } from "./browserEngine";

type SampleDocument = { feature_keys: string[]; scenarios: Record<string, number[][]> };
let model: Weights | null = null;
let samples: SampleDocument | null = null;

async function load() {
  if (model && samples) return;
  const [modelResponse, sampleResponse] = await Promise.all([
    fetch("/model/neuroshield_dnn_weights.json"),
    fetch("/data/lab-samples.json"),
  ]);
  if (!modelResponse.ok || !sampleResponse.ok) throw new Error("Local model assets could not be loaded.");
  model = await modelResponse.json() as Weights;
  samples = await sampleResponse.json() as SampleDocument;
  validateWeights(model);
  if (samples.feature_keys.length !== 78) throw new Error("Sample schema does not match the model.");
  self.postMessage({ type: "ready", modelVersion: model.model_version, dataSource: model.data_source, featureKeys: samples.feature_keys });
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (c === '"') {
      if (quoted && text[i + 1] === '"') { field += '"'; i += 1; } else quoted = !quoted;
    } else if (c === "," && !quoted) { row.push(field); field = ""; }
    else if ((c === "\n" || c === "\r") && !quoted) {
      if (c === "\r" && text[i + 1] === "\n") i += 1;
      row.push(field); field = "";
      if (row.some((value) => value.trim())) rows.push(row);
      row = [];
    } else field += c;
  }
  if (quoted) throw new Error("CSV contains an unclosed quoted field.");
  row.push(field);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

function canonical(value: string): string { return value.trim().toLowerCase().replace(/[^a-z0-9]/g, ""); }

function importRows(text: string, format: "csv" | "json") {
  if (!samples || !model) throw new Error("Model is not ready.");
  let records: Record<string, unknown>[];
  if (format === "json") {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed) || parsed.some((row) => !row || typeof row !== "object" || Array.isArray(row))) throw new Error("JSON must be an array of flow objects.");
    records = parsed as Record<string, unknown>[];
  } else {
    const lines = parseCsv(text.replace(/^#.*\r?\n/gm, ""));
    const headers = lines.shift();
    if (!headers) throw new Error("CSV has no header row.");
    records = lines.map((line) => Object.fromEntries(headers.map((header, index) => [header, line[index] ?? ""])));
  }
  if (!records.length) throw new Error("The file contains no flow records.");
  if (records.length > 10000) throw new Error("Import limit is 10,000 flows per file.");
  const seen = new Set<string>();
  let duplicates = 0;
  const normalized = records.flatMap((record, index) => {
    const lookup = new Map(Object.entries(record).map(([key, value]) => [canonical(key), value]));
    const missing = samples!.feature_keys.filter((key) => !lookup.has(canonical(key)));
    if (missing.length) throw new Error(`Row ${index + 1} is missing ${missing.length} model features, beginning with ${missing[0]}.`);
    const features = samples!.feature_keys.map((key) => {
      const value = lookup.get(canonical(key));
      if (value === null || value === undefined || String(value).trim() === "") throw new Error(`Row ${index + 1} has a missing value for ${key}.`);
      return Number(value);
    });
    if (features.some((value) => !Number.isFinite(value))) throw new Error(`Row ${index + 1} has a missing or nonnumeric model feature.`);
    const fingerprint = JSON.stringify(features);
    if (seen.has(fingerprint)) { duplicates += 1; return []; }
    seen.add(fingerprint);
    const started = performance.now();
    const output = predict(model!, features);
    const inferenceMs = performance.now() - started;
    return [{ features, ...output, inferenceMs, source: String(lookup.get("sourceip") ?? lookup.get("source") ?? "Imported flow"), destination: String(lookup.get("destinationip") ?? lookup.get("destination") ?? "—"), protocol: String(lookup.get("protocol") ?? "Flow"), suppliedLabel: String(lookup.get("label") ?? "") }];
  });
  return { rows: normalized, duplicates };
}

self.onmessage = async (event: MessageEvent) => {
  try {
    const message = event.data as { type: string; scenario?: string; index?: number; text?: string; format?: "csv" | "json"; requestId?: number };
    await load();
    if (message.type === "sample") {
      const rows = samples!.scenarios[message.scenario ?? "BENIGN"];
      if (!rows) throw new Error("Unknown scenario.");
      const features = rows[(message.index ?? 0) % rows.length];
      const started = performance.now();
      const output = predict(model!, features);
      self.postMessage({ type: "sample", requestId: message.requestId, result: { features, ...output, inferenceMs: performance.now() - started } });
    } else if (message.type === "import") {
      const imported = importRows(message.text ?? "", message.format ?? "csv");
      self.postMessage({ type: "imported", requestId: message.requestId, results: imported.rows, duplicates: imported.duplicates });
    }
  } catch (error) {
    self.postMessage({ type: "error", requestId: event.data?.requestId, message: error instanceof Error ? error.message : "Analysis failed." });
  }
};
