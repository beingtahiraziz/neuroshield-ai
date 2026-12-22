export const CLASSES = ["BENIGN", "PortScan", "SYNFlood", "BruteForce", "PacketInjection"] as const;
export type TrafficClass = (typeof CLASSES)[number];

export type Weights = {
  format: string;
  format_version: number;
  n_features: number;
  classes: string[];
  scaler_mean: number[];
  scaler_scale: number[];
  layers: { weights: number[][]; biases: number[] }[];
  model_version: string;
  data_source: string;
};

export type Prediction = { classification: TrafficClass; confidence: number; probabilities: number[] };

export function validateWeights(model: Weights): void {
  if (model.format !== "neuroshield-light-weights" || model.format_version !== 1 || model.n_features !== 78) throw new Error("Unsupported model export.");
  if (model.classes.join("|") !== CLASSES.join("|")) throw new Error("Model class order differs from the application.");
  if (model.scaler_mean.length !== 78 || model.scaler_scale.length !== 78 || model.scaler_scale.some((value) => !Number.isFinite(value) || value === 0)) throw new Error("Invalid model scaler.");
  let inputs = 78;
  for (const layer of model.layers) {
    if (layer.weights.length !== inputs || !layer.biases.length || layer.weights.some((row) => row.length !== layer.biases.length)) throw new Error("Invalid model layer dimensions.");
    inputs = layer.biases.length;
  }
  if (inputs !== CLASSES.length) throw new Error("Invalid model output dimensions.");
}

export function predict(model: Weights, features: number[]): Prediction {
  if (features.length !== 78 || features.some((value) => !Number.isFinite(value))) throw new Error("A flow must contain 78 finite features.");
  let current = features.map((value, index) => (value - model.scaler_mean[index]) / model.scaler_scale[index]);
  model.layers.forEach((layer, layerIndex) => {
    const output = layer.biases.slice();
    for (let input = 0; input < current.length; input += 1) {
      const weights = layer.weights[input];
      for (let unit = 0; unit < output.length; unit += 1) output[unit] += current[input] * weights[unit];
    }
    current = layerIndex === model.layers.length - 1 ? output : output.map((value) => Math.max(0, value));
  });
  const peak = Math.max(...current);
  const exp = current.map((value) => Math.exp(value - peak));
  const total = exp.reduce((sum, value) => sum + value, 0);
  const probabilities = exp.map((value) => value / total);
  const winning = probabilities.indexOf(Math.max(...probabilities));
  return { classification: CLASSES[winning], confidence: probabilities[winning], probabilities };
}

export type LabFlow = {
  id: string;
  timestamp: string;
  source: string;
  destination: string;
  protocol: string;
  features: number[];
  classification: TrafficClass;
  confidence: number;
  probabilities: number[];
  inferenceMs?: number;
  sourceKind: "synthetic replay" | "imported";
  suppliedLabel?: string;
};

export function severityFor(classification: TrafficClass): "low" | "medium" | "high" | "critical" {
  return classification === "BENIGN" ? "low" : classification === "PortScan" ? "medium" : classification === "BruteForce" ? "high" : "critical";
}
