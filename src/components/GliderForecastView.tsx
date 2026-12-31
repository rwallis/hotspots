"use client";

import { starText } from "@/lib/forecast/gliderForecast";
import type { GliderForecastDto } from "@/lib/forecast/types";

type Props = {
  loading: boolean;
  error: string | null;
  forecast: GliderForecastDto | null;
  selectedDate: string;
  onSelectDate: (date: string) => void;
};

function formatHour(value: string): string {
  const hour = Number(value.slice(11, 13));
  if (!Number.isFinite(hour)) return value;
  const suffix = hour >= 12 ? "PM" : "AM";
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display} ${suffix}`;
}

export default function GliderForecastView({
  loading,
  error,
  forecast,
  selectedDate,
  onSelectDate,
}: Props) {
  const selected =
    forecast?.days.find((day) => day.date === selectedDate) ??
    forecast?.days[0] ??
    null;

  return (
    <div className="space-y-3">
      {loading && <p className="text-xs text-slate-400">Loading glider forecast…</p>}
      {error && <p className="text-xs text-amber-400">{error}</p>}
      {forecast && (
        <>
          <div className="grid grid-cols-2 gap-2">
            {forecast.days.map((day) => {
              const active = selected?.date === day.date;
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => onSelectDate(day.date)}
                  className={[
                    "rounded-xl border px-2.5 py-2 text-left transition",
                    active
                      ? "border-sky-500/60 bg-sky-500/10"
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
                    {day.bullets.slice(0, 4).map((bullet) => (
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
                      <th className="px-2 py-1.5 font-semibold">Climb</th>
                      <th className="px-2 py-1.5 font-semibold">Top</th>
                      <th className="px-2 py-1.5 font-semibold">XC</th>
                      <th className="px-2 py-1.5 font-semibold">Wind</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selected.hours.map((hour) => (
                      <tr
                        key={hour.time}
                        className={
                          hour.soarable
                            ? "border-t border-slate-800 bg-sky-500/5"
                            : "border-t border-slate-800"
                        }
                      >
                        <td className="px-2 py-1 font-medium text-slate-200">
                          {formatHour(hour.time)}
                        </td>
                        <td className="px-2 py-1">
                          {hour.climbFpm > 0 ? `${hour.climbFpm} fpm` : "—"}
                        </td>
                        <td className="px-2 py-1">
                          {hour.thermalTopFt > 0
                            ? `${hour.thermalTopFt.toLocaleString()} ft`
                            : "—"}
                        </td>
                        <td className="px-2 py-1">
                          {hour.xcKt > 0 ? `${hour.xcKt} kt` : "—"}
                        </td>
                        <td className="px-2 py-1">
                          {hour.windKt} kt / {hour.windDir}°
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
      <p className="text-[10px] leading-snug text-slate-500">
        Planning aid only. Stars rate the soaring day from Open-Meteo thermals,
        wind, cloud, and rain. Not an official briefing.
      </p>
    </div>
  );
}
