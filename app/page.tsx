import type { Metadata } from "next";

import { SentinelDashboard } from "@/components/dashboard/SentinelDashboard";

export const metadata: Metadata = {
  title: { absolute: "SENTINEL-PCA // Border Analytics — Live Dashboard" },
  description:
    "Live PCA + HDBSCAN anomaly clustering on real CCTV footage: four camera feeds analysed in the browser, a 3-D PCA subspace, explained variance, live outlier scores, alerts and a sector radar.",
};

export default function DashboardPage() {
  return <SentinelDashboard />;
}
