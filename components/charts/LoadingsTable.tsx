import { formatPercent } from "@/lib/format";
import type { AnalysisResult } from "@/lib/types";

interface LoadingsTableProps {
  loadings: AnalysisResult["pca"]["loadings"];
  families: AnalysisResult["features"]["families"];
  explainedRatio: number[];
}

/** Sequential single-hue heat table: share of each component's squared loading per feature family. */
export function LoadingsTable({ loadings, families, explainedRatio }: LoadingsTableProps) {
  const lookup = loadings.map((row) => new Map(row.families.map((f) => [f.key, f.share])));

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] border-separate border-spacing-[3px] text-sm">
        <caption className="sr-only">Share of squared loadings per feature family for the leading principal components</caption>
        <thead>
          <tr>
            <th scope="col" className="pb-2 text-left text-xs font-medium text-fg-subtle">
              Feature family
            </th>
            {loadings.map((row) => (
              <th key={row.component} scope="col" className="pb-2 text-center font-mono text-xs font-medium text-fg-muted">
                PC{row.component}
                <span className="block text-[0.65rem] text-fg-subtle">
                  {formatPercent(explainedRatio[row.component - 1] ?? 0)}
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {families.map((family) => (
            <tr key={family.key}>
              <th scope="row" className="py-1 pr-3 text-left text-xs font-normal text-fg-muted">
                {family.label}
                <span className="ml-1.5 font-mono text-[0.65rem] text-fg-subtle">{family.dims}d</span>
              </th>
              {lookup.map((map, i) => {
                const share = map.get(family.key) ?? 0;
                const strong = share >= 0.3;
                return (
                  <td
                    key={i}
                    className={`rounded-md px-2 py-1.5 text-center font-mono text-xs ${strong ? "text-ink-950" : "text-fg"}`}
                    style={{ backgroundColor: `rgb(165 148 249 / ${Math.min(0.08 + share * 1.4, 1)})` }}
                  >
                    {formatPercent(share, 0)}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
