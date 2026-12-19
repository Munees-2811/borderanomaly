/**
 * Browser-side routine model: StandardScaler → PCA projection → reconstruction error →
 * HDBSCAN outlier status, using weights exported from Python (public/pca_weights.json).
 *
 * Mirrors api/_lib/routine.py `score()`: the outlier score is the distance to the k-th
 * nearest routine point inside an HDBSCAN cluster, turned into a robust z-score with the
 * held-out calibration. z above the threshold ⇒ label -1 (anomalous); otherwise the label of
 * the nearest routine cluster.
 */

import type { PcaWeightsJson } from "./weights";

export interface SegmentScore {
  /** First three principal-component scores (for the 3-D subspace view). */
  pc: [number, number, number];
  /** Robust z-score of the k-NN distance to routine clusters. */
  z: number;
  /** HDBSCAN-style label: routine cluster id, or -1 for an anomalous outlier. */
  label: number;
  nearestCluster: number;
  /** Mean squared PCA reconstruction error ‖z − ẑ‖² / d in standardised feature space. */
  reconstructionError: number;
}

export class PcaEngine {
  readonly dimension: number;
  readonly components: number;
  readonly threshold: number;
  private readonly mean: Float64Array;
  private readonly scale: Float64Array;
  private readonly basis: Float64Array; // components × dimension, row-major
  private readonly points: Float64Array; // routine points × components
  private readonly pointLabels: Int32Array;
  private readonly pointCount: number;
  private readonly neighbors: number;
  private readonly median: number;
  private readonly spread: number;

  constructor(weights: PcaWeightsJson, threshold = weights.calibration.zThreshold) {
    this.dimension = weights.features.dimension;
    this.components = weights.pca.components;
    this.threshold = threshold;
    this.mean = Float64Array.from(weights.scaler.mean);
    this.scale = Float64Array.from(weights.scaler.scale, (v) => (Math.abs(v) < 1e-8 ? 1 : v));
    this.basis = new Float64Array(this.components * this.dimension);
    weights.pca.basis.forEach((row, j) => this.basis.set(row, j * this.dimension));
    this.pointCount = weights.hdbscan.points.length;
    this.points = new Float64Array(this.pointCount * this.components);
    weights.hdbscan.points.forEach((row, i) => this.points.set(row, i * this.components));
    this.pointLabels = Int32Array.from(weights.hdbscan.labels);
    this.neighbors = weights.hdbscan.neighbors;
    this.median = weights.calibration.median;
    this.spread = weights.calibration.scale;
  }

  score(features: ArrayLike<number>): SegmentScore {
    const d = this.dimension;
    const k = this.components;
    const standardised = new Float64Array(d);
    for (let i = 0; i < d; i += 1) standardised[i] = (features[i]! - this.mean[i]!) / this.scale[i]!;

    const projected = new Float64Array(k);
    for (let j = 0; j < k; j += 1) {
      let sum = 0;
      const offset = j * d;
      for (let i = 0; i < d; i += 1) sum += standardised[i]! * this.basis[offset + i]!;
      projected[j] = sum;
    }

    let residual = 0;
    for (let i = 0; i < d; i += 1) {
      let reconstructed = 0;
      for (let j = 0; j < k; j += 1) reconstructed += projected[j]! * this.basis[j * d + i]!;
      residual += (standardised[i]! - reconstructed) ** 2;
    }

    // k-th nearest routine point (squared distances), tracking the nearest one's label.
    const best = new Float64Array(this.neighbors).fill(Infinity);
    let nearest = 0;
    let nearestDistance = Infinity;
    for (let p = 0; p < this.pointCount; p += 1) {
      let d2 = 0;
      const offset = p * k;
      for (let j = 0; j < k; j += 1) {
        const diff = projected[j]! - this.points[offset + j]!;
        d2 += diff * diff;
      }
      if (d2 < nearestDistance) {
        nearestDistance = d2;
        nearest = p;
      }
      if (d2 < best[this.neighbors - 1]!) {
        let slot = this.neighbors - 1;
        while (slot > 0 && best[slot - 1]! > d2) {
          best[slot] = best[slot - 1]!;
          slot -= 1;
        }
        best[slot] = d2;
      }
    }

    const distance = Math.sqrt(best[this.neighbors - 1]!);
    const z = (distance - this.median) / this.spread;
    const nearestCluster = this.pointLabels[nearest]!;
    return {
      pc: [projected[0] ?? 0, projected[1] ?? 0, projected[2] ?? 0],
      z,
      label: z > this.threshold ? -1 : nearestCluster,
      nearestCluster,
      reconstructionError: residual / d,
    };
  }
}

export type Severity = "routine" | "elevated" | "high" | "critical";

/** Severity tiers relative to the alert threshold. */
export function severityOf(z: number, threshold: number): Severity {
  if (z <= threshold) return "routine";
  if (z <= threshold * 1.5) return "elevated";
  if (z <= threshold * 2.5) return "high";
  return "critical";
}
