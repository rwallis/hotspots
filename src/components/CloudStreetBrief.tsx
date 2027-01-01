"use client";

import { useMemo, useState } from "react";
import IndexHint from "@/components/IndexHint";
import {
  alongTrackSpacingKm,
  CLOUD_PATTERN_HINT,
  cloudPatternLabel,
  formatMiles,
  isStreetPattern,
  SPACING_HINT,
  streetCrossingAngleDeg,
} from "@/lib/forecast/cloudPattern";
import type { StreetWaveScore } from "@/lib/forecast/types";

type Props = {
  score: StreetWaveScore;
  hourLabel: string;
};

function feetAgl(meters: number | null): string {
  if (meters == null) return "—";
  return `${Math.round(meters * 3.28084).toLocaleString()} ft AGL`;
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

export default function CloudStreetBrief({ score, hourLabel }: Props) {
  const defaultCourse = score.streetHeadingDeg ?? 0;
  const [courseDeg, setCourseDeg] = useState(defaultCourse);
  const streets = isStreetPattern(score.cloudPattern);
  const acrossKm = streets
    ? (score.streetSpacingKm ?? score.cellSpacingKm)
    : score.cellSpacingKm;
  const rangeMinKm = streets && score.streetSpacingKm != null
    ? Math.round(score.streetSpacingKm * (2 / 3) * 10) / 10
    : score.cellSpacingMinKm;
  const rangeMaxKm = streets && score.streetSpacingKm != null
    ? Math.round(score.streetSpacingKm * (3.5 / 3) * 10) / 10
    : score.cellSpacingMaxKm;
  const crossing =
    score.streetHeadingDeg != null
      ? streetCrossingAngleDeg(courseDeg, score.streetHeadingDeg)
      : null;
  const alongKm =
    streets && acrossKm != null && score.streetHeadingDeg != null
      ? alongTrackSpacingKm(acrossKm, courseDeg, score.streetHeadingDeg)
      : acrossKm;
  const thirtyKm =
    streets && acrossKm != null && score.streetHeadingDeg != null
      ? alongTrackSpacingKm(
          acrossKm,
          (score.streetHeadingDeg + 30) % 360,
          score.streetHeadingDeg,
        )
      : null;

  const headingHint = useMemo(() => {
    if (!streets || score.streetHeadingDeg == null) {
      return "On scattered or blue days, spacing is similar in every direction.";
    }
    if (crossing != null && crossing < 15) {
      return "This course runs along the streets, so lift should stay with the street.";
    }
    return `This course crosses the streets at about ${Math.round(crossing ?? 0)}°.`;
  }, [crossing, score.streetHeadingDeg, streets]);

  return (
    <section className="space-y-3 rounded-2xl border border-violet-500/20 bg-violet-500/5 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-violet-300">
            Cloud pattern and spacing
          </p>
          <h3 className="mt-1 text-sm font-bold text-slate-100">
            {cloudPatternLabel(score.cloudPattern)}
            <span className="ml-2 text-[11px] font-medium text-slate-400">
              · {hourLabel}
            </span>
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            {score.cloudPatternSummary}
          </p>
        </div>
        <IndexHint
          label="Pattern"
          title="Cloud pattern"
          note="Estimated from the pin sounding. Hover or tap for the usual patterns."
          rows={CLOUD_PATTERN_HINT}
        />
      </div>

      {score.overdevelopment && score.cloudPattern !== "overdevelopment" && (
        <p className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-2.5 py-2 text-[11px] leading-snug text-amber-200">
          Overdevelopment is also possible: moisture is deep and the cap looks weak.
        </p>
      )}

      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Stat label="Cloud base" value={feetAgl(score.lclM)} />
        <Stat label="Thermal depth" value={feetAgl(score.thermalDepthM)} />
        <Stat
          label="Street heading"
          value={
            score.streetHeadingDeg != null ? `${score.streetHeadingDeg}°` : "—"
          }
        />
        <Stat
          label="Cap"
          value={feetAgl(score.inversionHeightM)}
        />
        <Stat
          label={streets ? "Across streets" : "Thermal spacing"}
          value={formatMiles(acrossKm)}
        />
        <Stat
          label="Spacing range"
          value={
            rangeMinKm != null && rangeMaxKm != null
              ? `${formatMiles(rangeMinKm)} – ${formatMiles(rangeMaxKm)}`
              : "—"
          }
        />
        <Stat
          label="Along this course"
          value={
            streets && alongKm == null
              ? "Along the street"
              : formatMiles(alongKm)
          }
        />
        <Stat
          label="30° off the street"
          value={thirtyKm != null ? formatMiles(thirtyKm) : "—"}
        />
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <label className="text-[11px] text-slate-300">
          Course heading
          <input
            type="number"
            min={0}
            max={359}
            value={courseDeg}
            onChange={(event) => {
              const next = Number(event.target.value);
              if (!Number.isFinite(next)) return;
              setCourseDeg(((Math.round(next) % 360) + 360) % 360);
            }}
            className="mt-1 block w-24 rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-slate-100"
          />
        </label>
        <div className="min-w-[12rem] flex-1">
          <div className="flex items-center gap-2">
            <p className="text-[11px] leading-snug text-slate-400">{headingHint}</p>
            <IndexHint
              label="Spacing"
              title="Thermal spacing"
              note="These are planning estimates, not exact thermal positions."
              rows={SPACING_HINT}
            />
          </div>
        </div>
      </div>

      {score.windProfile.length > 0 && (
        <div>
          <p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
            Wind through the thermal layer
          </p>
          <div className="mt-1.5 overflow-x-auto rounded-xl border border-slate-800">
            <table className="min-w-full text-left text-[10px] text-slate-300">
              <thead className="bg-slate-900 text-slate-500">
                <tr>
                  <th className="px-2 py-1.5 font-semibold">Altitude AGL</th>
                  <th className="px-2 py-1.5 font-semibold">Wind</th>
                </tr>
              </thead>
              <tbody>
                {score.windProfile.map((level) => (
                  <tr key={level.label} className="border-t border-slate-800">
                    <td className="px-2 py-1 font-medium text-slate-200">
                      {level.label}
                    </td>
                    <td className="px-2 py-1">
                      {level.windDir}° at {level.windKt} kt
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <p className="text-[10px] leading-snug text-slate-500">
        Spacing uses about 2.5 times thermal depth, with a wider range for real
        variation. A single-point forecast cannot place individual thermals or
        confirm convergence lines.
      </p>
    </section>
  );
}
