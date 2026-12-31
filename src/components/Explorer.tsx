"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import HotspotFilterOptions from "@/components/HotspotFilterOptions";
import HotspotMapClient from "@/components/HotspotMapClient";
import MapHelpCard, { readMapHelpDismissed } from "@/components/MapHelpCard";
import { themeForSourceIndex } from "@/lib/explorer/pill-themes";
import type { HotspotDto, SourceWithPilotsDto } from "@/types";

const btnSecondary =
  "items-center justify-center rounded-full border border-slate-700 bg-slate-900/70 px-3 py-1.5 text-xs font-medium text-slate-200 transition hover:border-sky-600/50 hover:bg-slate-800 sm:px-3.5";

const btnPrimary =
  "inline-flex items-center justify-center rounded-full bg-gradient-to-br from-sky-400 to-sky-600 px-3 py-1.5 text-xs font-semibold text-slate-950 shadow-md shadow-sky-500/20 transition hover:from-sky-300 hover:to-sky-500 sm:px-3.5";

function climbKtsToFpm(kts: number): number {
  return (kts / 1.94384) * 3.28084 * 60;
}

export default function Explorer() {
  const [showList, setShowList] = useState(false);
  const [selectedSourceKeys, setSelectedSourceKeys] = useState<string[]>([]);
  const [selectedPilots, setSelectedPilots] = useState<string[]>([]);
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [minOccurrences, setMinOccurrences] = useState(1);
  const [minClimbFpm, setMinClimbFpm] = useState(0);
  const [minTopAltFt, setMinTopAltFt] = useState(0);
  const [minGainFt, setMinGainFt] = useState(0);
  const [hotspots, setHotspots] = useState<HotspotDto[]>([]);
  const [sources, setSources] = useState<SourceWithPilotsDto[]>([]);
  const [years, setYears] = useState<number[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mapHelpMounted, setMapHelpMounted] = useState(false);
  const [showMapHelp, setShowMapHelp] = useState(false);

  useEffect(() => {
    setMapHelpMounted(true);
    if (!readMapHelpDismissed()) {
      setShowMapHelp(true);
    }
  }, []);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const yearQuery =
        selectedYear === "all" ? "" : `?year=${encodeURIComponent(selectedYear)}`;

      const [hotspotRes, sourceRes, yearRes] = await Promise.all([
        fetch(`/api/hotspots${yearQuery}`),
        fetch(`/api/sources${yearQuery}`),
        fetch("/api/years"),
      ]);

      const failures: string[] = [];
      if (!hotspotRes.ok) failures.push("hotspots");
      if (!sourceRes.ok) failures.push("sources");
      if (!yearRes.ok) failures.push("years");
      if (failures.length > 0) {
        const hotspotBody = hotspotRes.ok
          ? null
          : ((await hotspotRes.json().catch(() => null)) as {
              error?: string;
            } | null);
        const detail = hotspotBody?.error;
        throw new Error(
          detail
            ? `Failed to load ${failures.join(", ")}: ${detail}`
            : `Failed to load ${failures.join(", ")}`,
        );
      }

      const hotspotJson = (await hotspotRes.json()) as { hotspots: HotspotDto[] };
      const sourceJson = (await sourceRes.json()) as {
        sources: SourceWithPilotsDto[];
      };
      const yearJson = (await yearRes.json()) as { years: number[] };

      setHotspots(hotspotJson.hotspots);
      setSources(sourceJson.sources);
      setYears(yearJson.years);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load data");
    } finally {
      setLoading(false);
    }
  }, [selectedYear]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const sourceThemeMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof themeForSourceIndex>>();
    sources.forEach((source, index) => {
      map.set(source.sourceKey, themeForSourceIndex(index));
    });
    return map;
  }, [sources]);

  const expandedSourceGroups = useMemo(() => {
    if (selectedSourceKeys.length === 0) return [];
    const selected = new Set(selectedSourceKeys);
    return sources.filter((source) => selected.has(source.sourceKey));
  }, [sources, selectedSourceKeys]);

  const allowedPilotSet = useMemo(() => {
    if (selectedPilots.length > 0) {
      return new Set(selectedPilots);
    }
    if (selectedSourceKeys.length > 0) {
      return new Set(
        expandedSourceGroups.flatMap((source) => source.pilots),
      );
    }
    return null;
  }, [selectedPilots, selectedSourceKeys, expandedSourceGroups]);

  const filteredHotspots = useMemo(() => {
    return hotspots.filter((hotspot) => {
      if (hotspot.count < minOccurrences) return false;
      if (minClimbFpm > 0 && climbKtsToFpm(hotspot.avgClimbKts) < minClimbFpm) return false;
      if (minTopAltFt > 0) {
        if (hotspot.topAltFt == null || hotspot.topAltFt < minTopAltFt) return false;
      }
      if (minGainFt > 0) {
        if (hotspot.maxGainFt == null || hotspot.maxGainFt < minGainFt) return false;
      }
      if (
        allowedPilotSet &&
        !hotspot.pilots.some((pilot) => allowedPilotSet.has(pilot))
      ) {
        return false;
      }
      return true;
    });
  }, [
    hotspots,
    allowedPilotSet,
    minOccurrences,
    minClimbFpm,
    minTopAltFt,
    minGainFt,
  ]);

  useEffect(() => {
    const validKeys = new Set(sources.map((source) => source.sourceKey));
    setSelectedSourceKeys((current) =>
      current.filter((key) => validKeys.has(key)),
    );

    const validPilots = new Set(sources.flatMap((source) => source.pilots));
    setSelectedPilots((current) =>
      current.filter((pilot) => validPilots.has(pilot)),
    );
  }, [sources]);

  function toggleSource(sourceKey: string) {
    setSelectedSourceKeys((current) => {
      const next = current.includes(sourceKey)
        ? current.filter((key) => key !== sourceKey)
        : [...current, sourceKey];

      const visiblePilots = new Set(
        sources
          .filter((source) => next.includes(source.sourceKey))
          .flatMap((source) => source.pilots),
      );

      setSelectedPilots((pilots) =>
        pilots.filter((pilot) => visiblePilots.has(pilot)),
      );
      return next;
    });
    setSelectedHotspotId(null);
  }

  function togglePilot(pilot: string) {
    setSelectedPilots((current) =>
      current.includes(pilot)
        ? current.filter((value) => value !== pilot)
        : [...current, pilot],
    );
    setSelectedHotspotId(null);
  }

  function clearFilters() {
    setSelectedSourceKeys([]);
    setSelectedPilots([]);
    setMinOccurrences(1);
    setMinClimbFpm(0);
    setMinTopAltFt(0);
    setMinGainFt(0);
    setSelectedHotspotId(null);
  }

  const hasActiveFilters =
    selectedSourceKeys.length > 0 ||
    selectedPilots.length > 0 ||
    minOccurrences > 1 ||
    minClimbFpm > 0 ||
    minTopAltFt > 0 ||
    minGainFt > 0;

  const statusText = loading
    ? "Loading…"
    : error
      ? error
      : `${filteredHotspots.length} hotspot${filteredHotspots.length === 1 ? "" : "s"}`;

  const hotspotOptions = (
    <HotspotFilterOptions
      years={years}
      selectedYear={selectedYear}
      onYearChange={(year) => {
        setSelectedYear(year);
        setSelectedHotspotId(null);
      }}
      minOccurrences={minOccurrences}
      onMinOccurrencesChange={(value) => {
        setMinOccurrences(value);
        setSelectedHotspotId(null);
      }}
      minClimbFpm={minClimbFpm}
      onMinClimbFpmChange={(value) => {
        setMinClimbFpm(value);
        setSelectedHotspotId(null);
      }}
      minTopAltFt={minTopAltFt}
      onMinTopAltFtChange={(value) => {
        setMinTopAltFt(value);
        setSelectedHotspotId(null);
      }}
      minGainFt={minGainFt}
      onMinGainFtChange={(value) => {
        setMinGainFt(value);
        setSelectedHotspotId(null);
      }}
      sources={sources}
      selectedSourceKeys={selectedSourceKeys}
      selectedPilots={selectedPilots}
      onToggleSource={toggleSource}
      onTogglePilot={togglePilot}
      expandedSourceGroups={expandedSourceGroups}
      hasActiveFilters={hasActiveFilters}
      onClear={clearFilters}
    />
  );

  const map = (
    <HotspotMapClient
      hotspots={filteredHotspots}
      fullHeight
      darkChrome
      selectedHotspotId={selectedHotspotId}
      onSelectHotspot={setSelectedHotspotId}
      filterYear={selectedYear}
      hotspotOptions={hotspotOptions}
    />
  );

  return (
    <div className="relative h-[100dvh] overflow-hidden bg-slate-950 text-slate-100">
      <div className="absolute inset-0">{map}</div>

      {showList && (
        <aside className="absolute bottom-3 left-3 top-16 z-[1050] flex w-[min(100%-1.5rem,340px)] flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-950/92 shadow-2xl backdrop-blur-md">
          <div className="flex items-center justify-between border-b border-slate-800 px-3 py-2">
            <h2 className="text-xs font-bold text-slate-100 sm:text-sm">
              Hotspot list
            </h2>
            <button
              type="button"
              onClick={() => setShowList(false)}
              className="rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            >
              Hide
            </button>
          </div>
          <div className="flex-1 space-y-1.5 overflow-y-auto p-2">
            {filteredHotspots.map((hotspot) => {
              const isSelected = hotspot.id === selectedHotspotId;
              const theme = sourceThemeMap.get(
                sources.find((source) =>
                  source.pilots.some((pilot) =>
                    hotspot.pilots.includes(pilot),
                  ),
                )?.sourceKey ?? "",
              );
              return (
                <button
                  key={hotspot.id}
                  type="button"
                  onClick={() => setSelectedHotspotId(hotspot.id)}
                  className={[
                    "w-full rounded-xl border p-2.5 text-left transition",
                    isSelected
                      ? "border-sky-500/50 bg-sky-500/10 ring-1 ring-sky-500/30"
                      : "border-slate-800 bg-slate-950/40 hover:border-slate-700 hover:bg-slate-900/60",
                  ].join(" ")}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="truncate text-sm font-semibold text-slate-100">
                        {hotspot.name}
                      </h3>
                      <p className="mt-0.5 truncate text-[10px] text-slate-500">
                        {hotspot.count} occur{hotspot.count === 1 ? "" : "s"}
                        {" · "}
                        {hotspot.pilots.join(", ")}
                        {hotspot.topAltFt != null
                          ? ` · top ${Math.round(hotspot.topAltFt).toLocaleString()} ft`
                          : ""}
                      </p>
                    </div>
                    <span
                      className={[
                        "shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold",
                        theme
                          ? theme.pilotActive
                          : "bg-sky-500/20 text-sky-300",
                      ].join(" ")}
                    >
                      {hotspot.avgClimbKts.toFixed(1)} kt
                    </span>
                  </div>
                </button>
              );
            })}
            {!loading && filteredHotspots.length === 0 && (
              <div className="rounded-xl border border-dashed border-slate-700 bg-slate-900/40 p-6 text-center text-xs text-slate-500">
                No hotspots match the current filters.
              </div>
            )}
          </div>
        </aside>
      )}

      <header className="pointer-events-none absolute inset-x-0 top-0 z-[1200] p-2 sm:p-3">
        <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border border-slate-800/80 bg-slate-950/85 px-2.5 py-2 shadow-xl backdrop-blur-xl sm:px-3">
          <div className="flex min-w-0 items-center gap-2">
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-sky-400 to-sky-600 text-[10px] font-bold text-slate-950 shadow-md shadow-sky-500/20">
              FL
            </span>
            <div className="min-w-0 leading-tight">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <h1 className="text-sm font-bold tracking-tight sm:text-base">
                  Hotspots
                </h1>
                <span
                  className={[
                    "text-[11px] font-medium",
                    error ? "text-red-400" : "text-slate-500",
                  ].join(" ")}
                >
                  {loading && (
                    <span className="mr-1 inline-block h-1.5 w-1.5 rounded-full bg-sky-400 pulse-soft align-middle" />
                  )}
                  {statusText}
                </span>
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              onClick={() => setShowMapHelp(true)}
              className={`hidden sm:inline-flex ${btnSecondary}`}
            >
              Guide
            </button>
            <button
              type="button"
              onClick={() => setShowMapHelp(true)}
              className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-slate-700 bg-slate-900/60 text-xs font-bold text-sky-300 sm:hidden"
              aria-label="Open guide"
            >
              ?
            </button>
            <a href="/help" className={`hidden sm:inline-flex ${btnSecondary}`}>
              Help
            </a>
            <a href="/upload" className={`hidden sm:inline-flex ${btnSecondary}`}>
              Upload
            </a>
            <button
              type="button"
              onClick={() => setShowList((value) => !value)}
              className={btnPrimary}
            >
              {showList ? "Hide list" : "List"}
            </button>
          </div>
        </div>
      </header>

      {mapHelpMounted && showMapHelp && (
        <div className="absolute inset-0 z-[1300]">
          <MapHelpCard onDismiss={() => setShowMapHelp(false)} />
        </div>
      )}
    </div>
  );
}
