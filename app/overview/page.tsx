import type { Metadata } from "next";

import { Architecture } from "@/components/home/Architecture";
import { CtaBand } from "@/components/home/CtaBand";
import { FeatureFamilies } from "@/components/home/FeatureFamilies";
import { Hero } from "@/components/home/Hero";
import { Objectives } from "@/components/home/Objectives";
import { PipelineSection } from "@/components/home/PipelineSection";
import { ValidationSection } from "@/components/home/ValidationSection";

export const metadata: Metadata = {
  title: "Project overview",
  description:
    "PCA-based dimensionality reduction of CCTV video features with HDBSCAN anomaly clustering: objectives, methodology, feature space, real-world validation on UCSD Ped2 and architecture.",
};

export default function OverviewPage() {
  return (
    <>
      <Hero />
      <Objectives />
      <PipelineSection />
      <ValidationSection />
      <FeatureFamilies />
      <Architecture />
      <CtaBand />
    </>
  );
}
