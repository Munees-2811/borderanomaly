import type { Metadata } from "next";

import { LabWorkspace } from "@/components/lab/LabWorkspace";

export const metadata: Metadata = {
  title: "Analysis Lab",
  description:
    "Run feature extraction, PCA and clustering on real UCSD Ped2 CCTV footage or your own clips, and evaluate alerts against official ground truth.",
};

export default function LabPage() {
  return (
    <div className="relative isolate">
      <div className="absolute inset-x-0 top-0 -z-10 h-[28rem] bg-[radial-gradient(ellipse_60%_100%_at_50%_0%,rgb(34_200_229/0.1),transparent)]" />
      <div className="mx-auto max-w-[96rem] px-5 pb-20 pt-10 sm:px-8 sm:pt-14">
        <header className="mb-10 max-w-3xl">
          <p className="eyebrow">Analysis Lab</p>
          <h1 className="mt-3 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">
            Feature extraction → PCA → clustering, end to end
          </h1>
          <p className="mt-4 text-pretty text-fg-muted sm:text-lg">
            Analyse real UCSD Ped2 surveillance videos or your own footage. Inspect every stage — the reduced representation,
            the variance it preserves, the routine clusters — and check each alert against official ground truth.
          </p>
        </header>
        <LabWorkspace />
      </div>
    </div>
  );
}
