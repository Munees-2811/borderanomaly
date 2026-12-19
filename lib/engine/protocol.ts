import type { MotionBox } from "./motionBoxes";
import type { SegmentScore } from "./pcaEngine";
import type { PcaWeightsJson } from "./weights";

/** Messages from the dashboard to the engine worker. */
export type EngineRequest =
  | { type: "init"; weights: PcaWeightsJson }
  | { type: "frame"; camera: number; frameIndex: number; mediaTime: number; pixels: Float32Array; wantFeatures: boolean }
  | { type: "reset"; camera: number };

/** Messages from the engine worker to the dashboard. */
export type EngineResponse =
  | { type: "ready" }
  | { type: "error"; message: string }
  | { type: "boxes"; camera: number; boxes: MotionBox[] }
  | {
      type: "segment";
      camera: number;
      frameIndex: number;
      mediaTime: number;
      score: SegmentScore;
      motion: number;
      features?: Float64Array;
    };
