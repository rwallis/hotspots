"use client";

import { useEffect, useRef, useState } from "react";
import CloudStreetBrief from "@/components/CloudStreetBrief";
import GliderForecastView from "@/components/GliderForecastView";
import StreetWaveForecastView from "@/components/StreetWaveForecastView";
import { cloudPatternLabel } from "@/lib/forecast/cloudPattern";
import {
  reachabilityLabel,
  verdictColor,
} from "@/lib/forecast/streetWave";
import type {
  GliderForecastDto,
  StreetWaveDaysDto,
  WeatherProduct,
} from "@/lib/forecast/types";

type Props = {
  open: boolean;
  product: WeatherProduct;
  onProductChange: (product: WeatherProduct) => void;
  onClose: () => void;
  location: { lat: number; lon: number } | null;
  onPinToMapCenter: () => void;
  gliderLoading: boolean;
  gliderError: string | null;
  gliderForecast: GliderForecastDto | null;
  selectedDate: string;
  onSelectDate: (date: string) => void;
  streetLoading: boolean;
  streetError: string | null;
  streetForecast: StreetWaveDaysDto | null;
  hour: string;
  onSelectStreetDate: (date: string, bestHour: string | null) => void;
  onHourChange: (hour: string) => void;
};

function feet(meters: number | null): string {
  if (meters == null) return "—";
  return `${Math.round(meters * 3.28084).toLocaleString()} ft`;
}

function feetAgl(meters: number | null): string {
  if (meters == null) return "—";
  return `${Math.round(meters * 3.28084).toLocaleString()} ft AGL`;
}

function formatHourLabel(value: string): string {
  const hour = Number(value.slice(11, 13));
  if (!Number.isFinite(hour)) return value;
  const suffix = hour >= 12 ? "PM" : "AM";
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display} ${suffix}`;
}

const DEFAULT_PANEL_WIDTH = 380;
const MIN_PANEL_WIDTH = 280;

function clampPanelWidth(next: number): number {
  const max = Math.max(MIN_PANEL_WIDTH, window.innerWidth - 24);
  return Math.min(max, Math.max(MIN_PANEL_WIDTH, Math.round(next)));
}

export default function WeatherPanel({
  open,
  product,
  onProductChange,
  onClose,
  location,
  onPinToMapCenter,
  gliderLoading,
  gliderError,
  gliderForecast,
  selectedDate,
  onSelectDate,
  streetLoading,
  streetError,
  streetForecast,
  hour,
  onSelectStreetDate,
  onHourChange,
}: Props) {
  const [expanded, setExpanded] = useState(false);
  const [panelWidth, setPanelWidth] = useState(DEFAULT_PANEL_WIDTH);
  const dragRef = useRef<{ startX: number; startWidth: number } | null>(null);

  if (!open && expanded) {
    setExpanded(false);
  }

  useEffect(() => {
    if (!expanded) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  useEffect(() => {
    const onResize = () => setPanelWidth((value) => clampPanelWidth(value));
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  if (!open) return null;

  const selectedDay =
    streetForecast?.days.find((day) => day.date === selectedDate) ??
    streetForecast?.days[0] ??
    null;
  const selectedHour =
    selectedDay?.hours.find((item) => item.time === hour) ??
    selectedDay?.hours.find((item) => item.time === selectedDay.bestHour) ??
    selectedDay?.hours[0] ??
    null;
  const score = selectedHour?.score;
  const color = score ? verdictColor(score.verdict) : "#64748b";

  return (
    <div
      className={[
        "pointer-events-auto absolute flex flex-col overflow-hidden rounded-2xl border border-slate-700/80 bg-slate-950/92 shadow-2xl backdrop-blur-md",
        expanded
          ? "inset-x-2 bottom-2 top-14 z-[1100] sm:inset-x-3 sm:bottom-3 sm:top-16"
          : "bottom-16 left-3 top-14 sm:bottom-3 sm:top-16",
      ].join(" ")}
      style={
        expanded
          ? undefined
          : { width: `min(${panelWidth}px, calc(100% - 1.5rem))` }
      }
    >
      <div className="flex items-start justify-between gap-2 border-b border-slate-800 px-3 py-2.5">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-sky-400">
            Weather forecast
          </p>
          <h2 className="text-sm font-bold text-slate-100">Soaring weather</h2>
          {location && (
            <p className="mt-1 text-[11px] text-slate-400">
              Pin {location.lat.toFixed(3)}, {location.lon.toFixed(3)}
            </p>
          )}
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            aria-pressed={expanded}
          >
            {expanded ? "Collapse" : "Full screen"}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-[11px] font-semibold text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            Hide
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1 border-b border-slate-800 p-2">
        <button
          type="button"
          onClick={() => onProductChange("glider")}
          className={[
            "rounded-lg px-2 py-1.5 text-[11px] font-semibold",
            product === "glider"
              ? "bg-sky-500 text-slate-950"
              : "bg-slate-800 text-slate-300 hover:bg-slate-700",
          ].join(" ")}
        >
          Glider forecast
        </button>
        <button
          type="button"
          onClick={() => onProductChange("street-wave")}
          className={[
            "rounded-lg px-2 py-1.5 text-[11px] font-semibold",
            product === "street-wave"
              ? "bg-violet-500 text-white"
              : "bg-slate-800 text-slate-300 hover:bg-slate-700",
          ].join(" ")}
        >
          Cloud behavior
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-3 py-3">
        <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 px-2.5 py-2">
          <p className="text-[11px] leading-snug text-slate-300">
            The amber pin marks where this forecast applies. Click the map to
            move it.
          </p>
          <button
            type="button"
            onClick={onPinToMapCenter}
            className="shrink-0 rounded-lg bg-slate-800 px-2 py-1 text-[10px] font-semibold text-slate-200 hover:bg-slate-700"
          >
            Map center
          </button>
        </div>
        {product === "glider" ? (
          <GliderForecastView
            loading={gliderLoading}
            error={gliderError}
            forecast={gliderForecast}
            selectedDate={selectedDate}
            onSelectDate={onSelectDate}
            expanded={expanded}
          />
        ) : (
          <>
            <StreetWaveForecastView
              loading={streetLoading}
              error={streetError}
              forecast={streetForecast}
              selectedDate={selectedDate}
              selectedHour={selectedHour?.time ?? hour}
              onSelectDate={onSelectStreetDate}
              onSelectHour={onHourChange}
              expanded={expanded}
            />
            {expanded && score && selectedHour && (
              <CloudStreetBrief
                key={selectedHour.time}
                score={score}
                hourLabel={formatHourLabel(selectedHour.time)}
              />
            )}
            {score && (
              <>
                <div
                  className="rounded-xl border px-3 py-2"
                  style={{ borderColor: `${color}66`, background: `${color}18` }}
                >
                  <div className="text-sm font-bold text-slate-100">
                    {cloudPatternLabel(score.cloudPattern)}
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-slate-300">
                    {score.cloudPatternSummary}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {score.summary} Confidence {score.confidence}%.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <Stat label="Reachability" value={reachabilityLabel(score.reachability)} />
                  <Stat
                    label="Street heading"
                    value={
                      score.streetHeadingDeg != null
                        ? `${score.streetHeadingDeg}°`
                        : "—"
                    }
                  />
                  <Stat label="Street top" value={feetAgl(score.streetTopM)} />
                  <Stat label="Wave start" value={feetAgl(score.waveStartM)} />
                  <Stat label="Gap" value={feet(score.gapM)} />
                  <Stat label="Inversion" value={feetAgl(score.inversionHeightM)} />
                  <Stat
                    label="Shear"
                    value={
                      score.shearPerKm != null
                        ? `${score.shearPerKm.toFixed(1)} m/s/km`
                        : "—"
                    }
                  />
                  <Stat
                    label="Crossing angle"
                    value={
                      score.crossingAngleDeg != null
                        ? `${Math.round(score.crossingAngleDeg)}°`
                        : "—"
                    }
                  />
                </div>

                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-emerald-400">
                    Supports the forecast
                  </p>
                  <ul className="mt-1 space-y-1 text-[11px] leading-snug text-slate-300">
                    {score.reasonsPassed.map((reason) => (
                      <li key={reason}>• {reason}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wide text-amber-400">
                    Against the forecast
                  </p>
                  <ul className="mt-1 space-y-1 text-[11px] leading-snug text-slate-400">
                    {score.reasonsFailed.map((reason) => (
                      <li key={reason}>• {reason}</li>
                    ))}
                  </ul>
                </div>
              </>
            )}
            <p className="text-[10px] leading-snug text-slate-500">
              Planning aid only. The forecast column shows the most likely cloud
              pattern from Open-Meteo profiles. Click a day, then an hour, to
              update the map. Click the map to move the weather pin.
            </p>
          </>
        )}
      </div>
      {!expanded && (
        <button
          type="button"
          aria-label="Slide to resize weather panel"
          title="Drag to resize"
          className="absolute inset-y-0 right-0 z-10 flex w-4 cursor-ew-resize items-center justify-center touch-none"
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            dragRef.current = {
              startX: event.clientX,
              startWidth: panelWidth,
            };
            const onMove = (moveEvent: PointerEvent) => {
              if (!dragRef.current) return;
              const delta = moveEvent.clientX - dragRef.current.startX;
              setPanelWidth(clampPanelWidth(dragRef.current.startWidth + delta));
            };
            const onUp = () => {
              dragRef.current = null;
              window.removeEventListener("pointermove", onMove);
              window.removeEventListener("pointerup", onUp);
              window.removeEventListener("pointercancel", onUp);
            };
            window.addEventListener("pointermove", onMove);
            window.addEventListener("pointerup", onUp);
            window.addEventListener("pointercancel", onUp);
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") {
              event.preventDefault();
              setPanelWidth((value) => clampPanelWidth(value + 24));
            }
            if (event.key === "ArrowLeft") {
              event.preventDefault();
              setPanelWidth((value) => clampPanelWidth(value - 24));
            }
          }}
        >
          <span className="h-12 w-1 rounded-full bg-slate-400" />
        </button>
      )}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-2 py-1.5">
      <div className="text-[9px] font-bold uppercase tracking-wide text-slate-500">
        {label}
      </div>
      <div className="text-xs font-semibold text-slate-100">{value}</div>
    </div>
  );
}
