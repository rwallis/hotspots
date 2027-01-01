"use client";

import { starText } from "@/lib/forecast/gliderForecast";
import {
  cloudPatternLabel,
  formatMiles,
  isStreetPattern,
} from "@/lib/forecast/cloudPattern";
import { reachabilityLabel } from "@/lib/forecast/streetWave";
import type { StreetWaveDaysDto } from "@/lib/forecast/types";

type Props = {
  loading: boolean;
  error: string | null;
  forecast: StreetWaveDaysDto | null;
  selectedDate: string;
  selectedHour: string;
  onSelectDate: (date: string, bestHour: string | null) => void;
  onSelectHour: (hour: string) => void;
  expanded?: boolean;
};

function formatHour(value: string): string {
  const hour = Number(value.slice(11, 13));
  if (!Number.isFinite(hour)) return value;
  const suffix = hour >= 12 ? "PM" : "AM";
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display} ${suffix}`;
}

export default function StreetWaveForecastView({
  loading,
  error,
  forecast,
  selectedDate,
  selectedHour,
  onSelectDate,
  onSelectHour,
  expanded = false,
}: Props) {
  const selected =
    forecast?.days.find((day) => day.date === selectedDate) ??
    forecast?.days[0] ??
    null;

  return (
    <div className="space-y-3">
      {loading && (
        <p className="text-xs text-slate-400">Loading cloud behavior forecast…</p>
      )}
      {error && <p className="text-xs text-amber-400">{error}</p>}
      {forecast && (
        <>
          <div
            className={
              expanded
                ? "grid grid-cols-2 gap-2 md:grid-cols-4 xl:grid-cols-7"
                : "grid grid-cols-2 gap-2"
            }
          >
            {forecast.days.map((day) => {
              const active = selected?.date === day.date;
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => onSelectDate(day.date, day.bestHour)}
                  className={[
                    "rounded-xl border px-2.5 py-2 text-left transition",
                    active
                      ? "border-violet-500/60 bg-violet-500/10"
                      : "border-slate-800 bg-slate-900/70 hover:border-slate-700",
                  ].join(" ")}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-bold text-slate-100">{day.label}</span>
                    <span className="text-[11px] tracking-tight text-amber-300">
                      {starText(day.stars)}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] font-medium text-slate-300">
                    {day.summary}
                  </p>
                  <ul className="mt-1 space-y-0.5 text-[10px] leading-snug text-slate-400">
                    {day.bullets.slice(0, expanded ? 6 : 4).map((bullet) => (
                      <li key={bullet}>• {bullet}</li>
                    ))}
                  </ul>
                </button>
              );
            })}
          </div>

          {selected && (
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                Hour by hour, {selected.label}
              </p>
              <div className="mt-1.5 overflow-x-auto rounded-xl border border-slate-800">
                <table className="min-w-full text-left text-[10px] text-slate-300">
                  <thead className="bg-slate-900 text-slate-500">
                    <tr>
                      <th className="px-2 py-1.5 font-semibold">Time</th>
                      <th className="px-2 py-1.5 font-semibold">Forecast</th>
                      <th className="px-2 py-1.5 font-semibold">Reach</th>
                      <th className="px-2 py-1.5 font-semibold">Heading</th>
                      <th className="px-2 py-1.5 font-semibold">Shear</th>
                      {expanded && (
                        <th className="px-2 py-1.5 font-semibold">Spacing</th>
                      )}
                    </tr>
                  </thead>
                  <tbody>
                    {selected.hours.map((hour) => {
                      const active = hour.time === selectedHour;
                      const wave =
                        hour.score.verdict === "possible_street_wave" ||
                        hour.score.verdict === "likely_street_wave";
                      return (
                        <tr
                          key={hour.time}
                          onClick={() => onSelectHour(hour.time)}
                          className={[
                            "cursor-pointer border-t border-slate-800",
                            active
                              ? "bg-violet-500/15"
                              : wave
                                ? "bg-violet-500/5"
                                : hour.score.verdict !== "unlikely"
                                  ? "bg-sky-500/5"
                                  : "",
                          ].join(" ")}
                        >
                          <td className="px-2 py-1 font-medium text-slate-200">
                            {formatHour(hour.time)}
                          </td>
                          <td className="px-2 py-1">
                            {cloudPatternLabel(hour.score.cloudPattern)}
                          </td>
                          <td className="px-2 py-1">
                            {wave ? reachabilityLabel(hour.score.reachability) : "—"}
                          </td>
                          <td className="px-2 py-1">
                            {hour.score.streetHeadingDeg != null
                              ? `${hour.score.streetHeadingDeg}°`
                              : "—"}
                          </td>
                          <td className="px-2 py-1">
                            {hour.score.shearPerKm != null
                              ? hour.score.shearPerKm.toFixed(1)
                              : "—"}
                          </td>
                          {expanded && (
                            <td className="px-2 py-1">
                              {hour.score.cloudPattern === "little_convection"
                                ? "—"
                                : formatMiles(
                                    isStreetPattern(hour.score.cloudPattern)
                                      ? (hour.score.streetSpacingKm ??
                                        hour.score.cellSpacingKm)
                                      : hour.score.cellSpacingKm,
                                  )}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
