export interface PlayerHandle {
  seek: (seconds: number) => void;
  pause: () => void;
}

/** Playhead updates are throttled to this interval to keep dashboard re-renders cheap. */
export const TIME_REPORT_INTERVAL = 1 / 15;
