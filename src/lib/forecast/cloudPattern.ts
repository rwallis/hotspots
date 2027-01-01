import type {
  CloudPatternId,
  ProfileLevel,
  SoundingHour,
  StreetWaveVerdict,
  WindProfileLevel,
} from "@/lib/forecast/types";

const MS_TO_KT = 1.94384;
const KM_TO_MI = 0.621371;
const PROFILE_AGL_FT = [0, 2000, 4000, 6000, 7500] as const;

export const CLOUD_PATTERN_HINT = [
  {
    value: "Scattered cumulus",
    meaning: "Light wind and even heating. Expect isolated cumulus over thermals.",
  },
  {
    value: "Cloud streets",
    meaning: "Wind stays nearly the same direction and increases with height under a cap.",
  },
  {
    value: "Blue thermals / blue streets",
    meaning: "Dry air or a high condensation level. Lift may work with few cloud markers.",
  },
  {
    value: "Disorganized",
    meaning: "Wind direction changes through the thermal layer, so lift is more broken.",
  },
  {
    value: "Overdevelopment",
    meaning: "Deep moisture and a weak cap. Cumulus may spread or shower.",
  },
] as const;

export const SPACING_HINT = [
  {
    value: "2.5 × depth",
    meaning: "Reichmann’s rule of thumb: over uniform terrain, thermals sit about 2.5 times as far apart as the convection is deep.",
  },
  {
    value: "Range",
    meaning: "Real spacing varies. A 2.0–3.5 × depth band is shown because roll spacing is often 2–10 km.",
  },
  {
    value: "30° off the street",
    meaning: "Crossing streets 30° off their heading doubles the distance between streets.",
  },
] as const;

function metersToFeet(meters: number): number {
  return Math.round(meters * 3.28084);
}

function feetToMeters(feet: number): number {
  return feet / 3.28084;
}

function windUV(speedMs: number, dirFromDeg: number): { u: number; v: number } {
  const rad = (dirFromDeg * Math.PI) / 180;
  return {
    u: -speedMs * Math.sin(rad),
    v: -speedMs * Math.cos(rad),
  };
}

function interpolateWind(
  levels: ProfileLevel[],
  heightM: number,
): { windMs: number; windDir: number } | null {
  if (levels.length === 0) return null;
  if (heightM <= levels[0].heightM) {
    return { windMs: levels[0].windMs, windDir: levels[0].windDir };
  }
  const last = levels[levels.length - 1];
  if (heightM >= last.heightM) {
    return { windMs: last.windMs, windDir: last.windDir };
  }

  for (let i = 1; i < levels.length; i += 1) {
    const lower = levels[i - 1];
    const upper = levels[i];
    if (heightM > upper.heightM) continue;
    const span = upper.heightM - lower.heightM || 1;
    const t = (heightM - lower.heightM) / span;
    const lowerWind = windUV(lower.windMs, lower.windDir);
    const upperWind = windUV(upper.windMs, upper.windDir);
    const u = lowerWind.u + (upperWind.u - lowerWind.u) * t;
    const v = lowerWind.v + (upperWind.v - lowerWind.v) * t;
    const speed = Math.hypot(u, v);
    const dir = (Math.atan2(-u, -v) * 180) / Math.PI;
    return { windMs: speed, windDir: (dir + 360) % 360 };
  }

  return { windMs: last.windMs, windDir: last.windDir };
}

export function kmToMiles(km: number): number {
  return km * KM_TO_MI;
}

export function formatMiles(km: number | null): string {
  if (km == null || !Number.isFinite(km)) return "—";
  const miles = kmToMiles(km);
  return `${miles < 10 ? miles.toFixed(1) : Math.round(miles).toString()} mi`;
}

export function streetCrossingAngleDeg(
  courseDeg: number,
  streetHeadingDeg: number,
): number {
  let diff = Math.abs(courseDeg - streetHeadingDeg) % 180;
  if (diff > 90) diff = 180 - diff;
  return diff;
}

export function alongTrackSpacingKm(
  spacingKm: number,
  courseDeg: number,
  streetHeadingDeg: number,
): number | null {
  const crossing = streetCrossingAngleDeg(courseDeg, streetHeadingDeg);
  const sine = Math.sin((crossing * Math.PI) / 180);
  if (sine < 0.12) return null;
  return spacingKm / sine;
}

export function cloudPatternLabel(pattern: CloudPatternId): string {
  switch (pattern) {
    case "blue_thermals":
      return "Blue thermals";
    case "scattered_cumulus":
      return "Scattered cumulus";
    case "cloud_streets":
      return "Cloud streets";
    case "blue_streets":
      return "Blue streets";
    case "disorganized":
      return "Disorganized thermals";
    case "overdevelopment":
      return "Overdevelopment";
    default:
      return "Little convection";
  }
}

export function isStreetPattern(pattern: CloudPatternId): boolean {
  return pattern === "cloud_streets" || pattern === "blue_streets";
}

export function thermalDepthM(input: {
  streetTopM: number | null;
  inversionHeightM: number | null;
  boundaryLayerM: number | null;
}): number | null {
  const depth = input.streetTopM ?? input.inversionHeightM ?? input.boundaryLayerM;
  if (depth == null || depth < 300) return null;
  return depth;
}

export function spacingFromDepthKm(depthM: number, factor: number): number {
  return Math.round(((depthM * factor) / 1000) * 10) / 10;
}

export function buildWindProfile(
  hour: SoundingHour,
  inversionAglM: number | null,
): WindProfileLevel[] {
  const surfaceHeight = hour.elevationM;
  const profile: ProfileLevel[] = [
    {
      heightM: surfaceHeight + 10,
      tempC: hour.tempC,
      windMs: hour.windMs,
      windDir: hour.windDir,
      rh: null,
    },
    ...hour.levels.filter((level) => level.heightM > surfaceHeight + 40),
  ].sort((a, b) => a.heightM - b.heightM);

  const rows: WindProfileLevel[] = PROFILE_AGL_FT.map((aglFt) => {
    const heightM = surfaceHeight + Math.max(10, feetToMeters(aglFt));
    const wind = interpolateWind(profile, heightM);
    return {
      aglFt,
      label: aglFt === 0 ? "Surface" : `${aglFt.toLocaleString()} ft`,
      windDir: Math.round(wind?.windDir ?? hour.windDir),
      windKt: Math.round((wind?.windMs ?? hour.windMs) * MS_TO_KT),
    };
  }).filter((row, index, list) => {
    if (row.aglFt === 0) return true;
    const heightM = feetToMeters(row.aglFt);
    const top = profile[profile.length - 1]?.heightM ?? surfaceHeight;
    if (heightM > top - surfaceHeight + 80) return false;
    return list.findIndex((item) => item.aglFt === row.aglFt) === index;
  });

  if (inversionAglM != null && inversionAglM > 400) {
    const capFt = metersToFeet(inversionAglM);
    if (!rows.some((row) => Math.abs(row.aglFt - capFt) < 400)) {
      const wind = interpolateWind(profile, surfaceHeight + inversionAglM);
      rows.push({
        aglFt: capFt,
        label: `Cap ${capFt.toLocaleString()} ft`,
        windDir: Math.round(wind?.windDir ?? hour.windDir),
        windKt: Math.round((wind?.windMs ?? hour.windMs) * MS_TO_KT),
      });
    }
  }

  return rows.sort((a, b) => a.aglFt - b.aglFt);
}

export function classifyCloudPattern(input: {
  hour: SoundingHour;
  heating: boolean;
  dirSpread: number;
  lclM: number;
  thermalDepthM: number | null;
  inversionStrengthC: number | null;
  verdict: StreetWaveVerdict;
  cumulusStreets: boolean;
}): {
  pattern: CloudPatternId;
  summary: string;
  overdevelopment: boolean;
} {
  const spread = input.hour.tempC - input.hour.dewPointC;
  const cloud = input.hour.cloudCoverPct ?? 0;
  const cape = input.hour.cape ?? 0;
  const weakCap =
    input.inversionStrengthC == null || input.inversionStrengthC < 1.2;
  const overdevelopment =
    input.heating &&
    spread < 6 &&
    (cloud >= 65 || cape >= 800) &&
    (weakCap || cloud >= 75);

  const streets =
    input.verdict === "likely_streets" ||
    input.verdict === "possible_street_wave" ||
    input.verdict === "likely_street_wave";

  if (!input.heating && !streets) {
    return {
      pattern: "little_convection",
      summary: "Heating is weak, so organized cloud or thermal patterns are unlikely.",
      overdevelopment: false,
    };
  }

  if (overdevelopment && cloud >= 80) {
    return {
      pattern: "overdevelopment",
      summary:
        "Deep moisture and widespread cloud favor overdevelopment more than clean streets.",
      overdevelopment: true,
    };
  }

  if (streets) {
    return {
      pattern: input.cumulusStreets ? "cloud_streets" : "blue_streets",
      summary: input.cumulusStreets
        ? "Streets are favored, with cumulus marking the lift lines."
        : "Streets are favored, but the condensation level sits near or above the cap, so markers may be scarce.",
      overdevelopment,
    };
  }

  if (input.dirSpread > 45) {
    return {
      pattern: "disorganized",
      summary:
        "Wind direction changes through the thermal layer, so thermals should be more broken than lined up.",
      overdevelopment,
    };
  }

  const blue =
    (input.thermalDepthM != null && input.lclM >= input.thermalDepthM - 80) ||
    (spread >= 10 && cloud < 30);

  if (blue) {
    return {
      pattern: "blue_thermals",
      summary:
        "The air is dry enough that thermals may work with little or no cumulus.",
      overdevelopment,
    };
  }

  return {
    pattern: "scattered_cumulus",
    summary:
      "Light or less organized wind with usable heating favors scattered cumulus over individual thermals.",
    overdevelopment,
  };
}
