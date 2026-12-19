export const SITE = {
  title: "PCA-Based Dimensionality Reduction of CCTV Video Features for Border Surveillance Anomaly Clustering",
  shortTitle: "SENTINEL-PCA",
  headline: "PCA-Based Dimensionality Reduction of CCTV Video Features",
  subheadline: "for Border Surveillance Anomaly Clustering",
  description:
    "An unsupervised learning pipeline that extracts high-dimensional visual and motion features from CCTV video, " +
    "reduces them with PCA while preserving anomaly-relevant variance, and clusters the reduced representations to " +
    "separate routine activity from anomalous border-crossing patterns — validated on the real UCSD Ped2 surveillance dataset.",
  university: "Hindusthan Institute of Technology",
  discipline: "Unsupervised Learning",
} as const;

export const OBJECTIVES = [
  {
    step: "01",
    title: "Feature extraction",
    text: "Extract high-dimensional visual and motion features from existing CCTV video streams.",
  },
  {
    step: "02",
    title: "Dimensionality reduction",
    text: "Apply PCA to reduce dimensionality while preserving anomaly-relevant variance.",
  },
  {
    step: "03",
    title: "Anomaly clustering",
    text: "Cluster reduced representations to separate routine activity from anomalous border-crossing patterns.",
  },
] as const;

export const NAV_LINKS = [
  { href: "/", label: "Live dashboard" },
  { href: "/overview", label: "Overview" },
  { href: "/overview#pipeline", label: "Pipeline" },
  { href: "/overview#validation", label: "Validation" },
  { href: "/overview#architecture", label: "Architecture" },
] as const;
