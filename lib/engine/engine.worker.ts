/**
 * Real-time analysis worker: keeps a sliding window of grayscale frames per camera and, every
 * `stride` consecutive frames, extracts the 336-D descriptor, projects it with PCA and scores
 * it against the HDBSCAN routine model. Runs off the main thread so video playback stays smooth.
 */

import { windowDescriptor, type FeatureConfig } from "./features";
import { motionBoxes } from "./motionBoxes";
import { PcaEngine } from "./pcaEngine";
import type { EngineRequest, EngineResponse } from "./protocol";

interface WorkerScope {
  postMessage(message: EngineResponse, transfer: Transferable[]): void;
  onmessage: ((event: MessageEvent<EngineRequest>) => void) | null;
}

const scope = self as unknown as WorkerScope;

interface CameraState {
  frames: Float32Array[];
  lastIndex: number;
  sinceSegment: number;
}

let engine: PcaEngine | null = null;
let config: FeatureConfig | null = null;
let windowSize = 8;
let stride = 2;
const cameras = new Map<number, CameraState>();

function post(message: EngineResponse, transfer: Transferable[] = []) {
  scope.postMessage(message, transfer);
}

function cameraState(camera: number): CameraState {
  let state = cameras.get(camera);
  if (!state) {
    state = { frames: [], lastIndex: -2, sinceSegment: 0 };
    cameras.set(camera, state);
  }
  return state;
}

scope.onmessage = (event: MessageEvent<EngineRequest>) => {
  const message = event.data;
  try {
    if (message.type === "init") {
      const { weights } = message;
      engine = new PcaEngine(weights);
      config = {
        width: weights.frame.width,
        height: weights.frame.height,
        gridCols: weights.features.gridCols,
        gridRows: weights.features.gridRows,
        hogBins: weights.features.hogBins,
        flowBins: weights.features.flowBins,
        motionThreshold: weights.features.motionThreshold,
        lkRegularisation: weights.features.lkRegularisation,
      };
      windowSize = weights.frame.window;
      stride = weights.frame.stride;
      post({ type: "ready" });
      return;
    }

    if (message.type === "reset") {
      cameras.delete(message.camera);
      return;
    }

    if (!engine || !config) return;
    const state = cameraState(message.camera);

    if (message.frameIndex === state.lastIndex) return; // same frame presented twice
    if (message.frameIndex !== state.lastIndex + 1) {
      // Loop restart, seek or dropped frame: motion across a gap would be meaningless.
      state.frames = [];
      state.sinceSegment = 0;
    }
    state.lastIndex = message.frameIndex;

    const previous = state.frames[state.frames.length - 1];
    state.frames.push(message.pixels);
    if (state.frames.length > windowSize) state.frames.shift();
    state.sinceSegment += 1;

    if (previous) {
      post({ type: "boxes", camera: message.camera, boxes: motionBoxes(previous, message.pixels, config.width, config.height) });
    }

    const firstFull = state.frames.length === windowSize && state.sinceSegment === windowSize;
    if (state.frames.length === windowSize && (firstFull || state.sinceSegment >= stride)) {
      state.sinceSegment = 0;
      const { descriptor, motion } = windowDescriptor(state.frames, config);
      const score = engine.score(descriptor);
      post(
        {
          type: "segment",
          camera: message.camera,
          frameIndex: message.frameIndex,
          mediaTime: message.mediaTime,
          score,
          motion,
          features: message.wantFeatures ? descriptor : undefined,
        },
        message.wantFeatures ? [descriptor.buffer] : [],
      );
    }
  } catch (error) {
    post({ type: "error", message: error instanceof Error ? error.message : "Engine failure" });
  }
};
