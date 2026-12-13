import React from "react";
import { Download } from "lucide-react";
import { exportUrl } from "../../api/client";

interface ExportMenuProps {
  dataset: string;
  params?: Record<string, string>;
  label?: string;
}

const FORMATS: { fmt: "csv" | "xlsx" | "pdf"; name: string }[] = [
  { fmt: "csv", name: "CSV" },
  { fmt: "xlsx", name: "Excel" },
  { fmt: "pdf", name: "PDF" },
];

export const ExportMenu: React.FC<ExportMenuProps> = ({ dataset, params = {}, label = "Export" }) => (
  <div className="inline-flex items-center gap-1.5 text-xs" role="group" aria-label={`${label} ${dataset}`}>
    <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden />
    <span className="text-slate-500">{label}:</span>
    {FORMATS.map(({ fmt, name }) => (
      <a
        key={fmt}
        href={exportUrl(dataset, fmt, params)}
        download
        className="rounded-md border border-slate-300 px-2 py-0.5 font-medium text-slate-700 hover:bg-slate-50"
      >
        {name}
      </a>
    ))}
  </div>
);
