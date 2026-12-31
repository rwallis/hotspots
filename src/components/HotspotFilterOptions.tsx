"use client";

import {
  sourceTypeBadge,
  themeForSourceIndex,
} from "@/lib/explorer/pill-themes";
import type { SourceWithPilotsDto } from "@/types";

type Props = {
  years: number[];
  selectedYear: string;
  onYearChange: (year: string) => void;
  minOccurrences: number;
  onMinOccurrencesChange: (value: number) => void;
  minClimbFpm: number;
  onMinClimbFpmChange: (value: number) => void;
  minTopAltFt: number;
  onMinTopAltFtChange: (value: number) => void;
  minGainFt: number;
  onMinGainFtChange: (value: number) => void;
  sources: SourceWithPilotsDto[];
  selectedSourceKeys: string[];
  selectedPilots: string[];
  onToggleSource: (sourceKey: string) => void;
  onTogglePilot: (pilot: string) => void;
  expandedSourceGroups: SourceWithPilotsDto[];
  hasActiveFilters: boolean;
  onClear: () => void;
};

const inputClass =
  "w-full rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs font-medium text-slate-100 outline-none transition focus:border-sky-500";

export default function HotspotFilterOptions({
  years,
  selectedYear,
  onYearChange,
  minOccurrences,
  onMinOccurrencesChange,
  minClimbFpm,
  onMinClimbFpmChange,
  minTopAltFt,
  onMinTopAltFtChange,
  minGainFt,
  onMinGainFtChange,
  sources,
  selectedSourceKeys,
  selectedPilots,
  onToggleSource,
  onTogglePilot,
  expandedSourceGroups,
  hasActiveFilters,
  onClear,
}: Props) {
  return (
    <div className="mt-1.5 space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 p-2">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
          Options
        </p>
        {hasActiveFilters && (
          <button
            type="button"
            onClick={onClear}
            className="text-[10px] font-semibold text-sky-400 hover:text-sky-300"
          >
            Clear
          </button>
        )}
      </div>

      <label className="block text-[11px] text-slate-400">
        <span className="mb-1 block font-medium">Year</span>
        <select
          aria-label="Year"
          value={selectedYear}
          onChange={(event) => onYearChange(event.target.value)}
          className={inputClass}
        >
          <option value="all">All years</option>
          {years.map((year) => (
            <option key={year} value={String(year)}>
              {year}
            </option>
          ))}
        </select>
      </label>

      <div className="grid grid-cols-2 gap-1.5">
        <label className="block text-[11px] text-slate-400">
          <span className="mb-1 block font-medium">Min occurs</span>
          <input
            type="number"
            min={1}
            max={999}
            step={1}
            value={minOccurrences}
            onChange={(event) =>
              onMinOccurrencesChange(Math.max(1, Number(event.target.value) || 1))
            }
            aria-label="Minimum occurrences"
            className={inputClass}
          />
        </label>
        <label className="block text-[11px] text-slate-400">
          <span className="mb-1 block font-medium">Min fpm</span>
          <input
            type="number"
            min={0}
            max={3000}
            step={50}
            value={minClimbFpm || ""}
            placeholder="0"
            onChange={(event) =>
              onMinClimbFpmChange(Math.max(0, Number(event.target.value) || 0))
            }
            aria-label="Minimum climb rate in feet per minute"
            className={inputClass}
          />
        </label>
        <label className="block text-[11px] text-slate-400">
          <span className="mb-1 block font-medium">Min ToL ft</span>
          <input
            type="number"
            min={0}
            max={50000}
            step={100}
            value={minTopAltFt || ""}
            placeholder="0"
            onChange={(event) =>
              onMinTopAltFtChange(Math.max(0, Number(event.target.value) || 0))
            }
            aria-label="Minimum top of lift altitude in feet"
            className={inputClass}
          />
        </label>
        <label className="block text-[11px] text-slate-400">
          <span className="mb-1 block font-medium">Min gain ft</span>
          <input
            type="number"
            min={0}
            max={20000}
            step={100}
            value={minGainFt || ""}
            placeholder="0"
            onChange={(event) =>
              onMinGainFtChange(Math.max(0, Number(event.target.value) || 0))
            }
            aria-label="Minimum altitude gain in feet"
            className={inputClass}
          />
        </label>
      </div>

      {sources.length === 0 ? (
        <p className="text-[11px] text-slate-500">No sources loaded</p>
      ) : (
        <div className="flex flex-wrap gap-1">
          {sources.map((source, index) => {
            const active = selectedSourceKeys.includes(source.sourceKey);
            const theme = themeForSourceIndex(index);
            return (
              <button
                key={source.sourceKey}
                type="button"
                onClick={() => onToggleSource(source.sourceKey)}
                className={[
                  "rounded-full border px-2 py-0.5 text-[11px] font-semibold transition",
                  active ? theme.sourceActive : theme.sourceInactive,
                ].join(" ")}
              >
                <span className="flex items-center gap-1">
                  {source.label}
                  <span
                    className={[
                      "rounded px-1 py-px text-[8px] font-bold uppercase tracking-wide",
                      active ? "bg-black/15" : "bg-slate-900/80 text-slate-500",
                    ].join(" ")}
                  >
                    {sourceTypeBadge(source.type)}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}

      {expandedSourceGroups.map((source) => {
        const sourceIndex = sources.findIndex(
          (item) => item.sourceKey === source.sourceKey,
        );
        const theme = themeForSourceIndex(sourceIndex >= 0 ? sourceIndex : 0);
        return (
          <div
            key={source.sourceKey}
            className="rounded-lg border border-slate-800 bg-slate-900/50 px-2 py-1.5"
          >
            <p className={["mb-1 text-[11px] font-bold", theme.sectionLabel].join(" ")}>
              {source.label}
            </p>
            <div className="flex flex-wrap gap-1">
              {source.pilots.map((pilot) => {
                const active = selectedPilots.includes(pilot);
                return (
                  <button
                    key={`${source.sourceKey}-${pilot}`}
                    type="button"
                    onClick={() => onTogglePilot(pilot)}
                    className={[
                      "rounded-full border px-1.5 py-0.5 text-[10px] font-medium transition",
                      active ? theme.pilotActive : theme.pilotInactive,
                    ].join(" ")}
                  >
                    {pilot}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}
