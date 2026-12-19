/**
 * Client-side description of the feature families produced by api/_lib/features.py.
 * Keys must match the Python FAMILIES tuple; dims are used for the landing page only —
 * analysis results always carry the authoritative family list from the API.
 */
export interface FeatureFamilyInfo {
  key: string;
  label: string;
  group: "Appearance" | "Gradient" | "Motion";
  dims: number;
  description: string;
}

export const FEATURE_FAMILIES: readonly FeatureFamilyInfo[] = [
  {
    key: "appearance.mean",
    label: "Cell intensity",
    group: "Appearance",
    dims: 48,
    description: "Mean brightness of each cell in an 8 × 6 spatial grid of the window's middle frame.",
  },
  {
    key: "appearance.texture",
    label: "Cell texture",
    group: "Appearance",
    dims: 48,
    description: "Intensity standard deviation per grid cell, capturing local structure and clutter.",
  },
  {
    key: "gradient.hog",
    label: "Gradient orientation",
    group: "Gradient",
    dims: 36,
    description: "Magnitude-weighted 9-bin orientation histograms (HOG-style) for each image quadrant.",
  },
  {
    key: "motion.energy",
    label: "Mean motion energy",
    group: "Motion",
    dims: 48,
    description: "Average absolute frame difference per grid cell across the temporal window.",
  },
  {
    key: "motion.peak",
    label: "Peak motion energy",
    group: "Motion",
    dims: 48,
    description: "Strongest frame-to-frame change per grid cell, sensitive to brief events.",
  },
  {
    key: "motion.global",
    label: "Global motion statistics",
    group: "Motion",
    dims: 4,
    description: "Mean, spread and peak of scene-wide motion plus the share of active pixels.",
  },
  {
    key: "motion.flow",
    label: "Optical flow (u, v)",
    group: "Motion",
    dims: 96,
    description: "Lucas–Kanade flow vector for every grid cell, encoding where and which way things move.",
  },
  {
    key: "motion.direction",
    label: "Direction histogram",
    group: "Motion",
    dims: 8,
    description: "Magnitude-weighted 8-bin histogram of flow directions across the whole frame.",
  },
] as const;

export const FEATURE_DIMENSION = FEATURE_FAMILIES.reduce((sum, family) => sum + family.dims, 0);

export const FAMILY_LABELS: Readonly<Record<string, string>> = Object.fromEntries(
  FEATURE_FAMILIES.map((family) => [family.key, family.label]),
);
