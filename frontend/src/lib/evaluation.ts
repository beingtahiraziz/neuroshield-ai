import { CLASSES, type LabFlow, type TrafficClass } from "./browserEngine";

export type ClassMetrics = { label: TrafficClass; support: number; precision: number; recall: number; f1: number };
export type Evaluation = { sampleCount: number; accuracy: number; macroPrecision: number; macroRecall: number; macroF1: number; confusion: number[][]; classes: ClassMetrics[] };

export function evaluateLabeled(flows: LabFlow[]): Evaluation | null {
  const labeled = flows.filter((flow) => flow.suppliedLabel && CLASSES.includes(flow.suppliedLabel as TrafficClass));
  if (!labeled.length) return null;
  const confusion = CLASSES.map(() => CLASSES.map(() => 0));
  for (const flow of labeled) {
    confusion[CLASSES.indexOf(flow.suppliedLabel as TrafficClass)][CLASSES.indexOf(flow.classification)] += 1;
  }
  const classes = CLASSES.map((label, index) => {
    const tp = confusion[index][index];
    const support = confusion[index].reduce((sum, value) => sum + value, 0);
    const predicted = confusion.reduce((sum, row) => sum + row[index], 0);
    const precision = predicted ? tp / predicted : 0;
    const recall = support ? tp / support : 0;
    return { label, support, precision, recall, f1: precision + recall ? 2 * precision * recall / (precision + recall) : 0 };
  });
  const present = classes.filter((item) => item.support > 0);
  const average = (key: "precision" | "recall" | "f1") => present.reduce((sum, item) => sum + item[key], 0) / present.length;
  return { sampleCount: labeled.length, accuracy: classes.reduce((sum, item, index) => sum + confusion[index][index], 0) / labeled.length, macroPrecision: average("precision"), macroRecall: average("recall"), macroF1: average("f1"), confusion, classes };
}
