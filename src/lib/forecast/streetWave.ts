import {
  buildWindProfile,
  classifyCloudPattern,
  spacingFromDepthKm,
  thermalDepthM,
} from "@/lib/forecast/cloudPattern";
import type {
  ProfileLevel,
  ReachabilityGrade,
  SoundingHour,
  StreetWaveScore,
  StreetWaveVerdict,
} from "@/lib/forecast/types";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function metersToFeet(meters: number): number {
  return Math.round(meters * 3.28084);
}

function angleDiff(a: number, b: number): number {
  const diff = Math.abs(a - b) % 360;
  return diff > 180 ? 360 - diff : diff;
}

function windUV(speedMs: number, dirFromDeg: number): { u: number; v: number } {
  const rad = (dirFromDeg * Math.PI) / 180;
  return {
    u: -speedMs * Math.sin(rad),
    v: -speedMs * Math.cos(rad),
  };
}

function interpolateLevel(
  levels: ProfileLevel[],
  heightM: number,
): ProfileLevel | null {
  if (levels.length === 0) return null;
  if (heightM <= levels[0].heightM) return levels[0];
  const last = levels[levels.length - 1];
  if (heightM >= last.heightM) return last;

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
    return {
      heightM,
      tempC: lower.tempC + (upper.tempC - lower.tempC) * t,
      windMs: speed,
      windDir: (dir + 360) % 360,
      rh:
        lower.rh != null && upper.rh != null
          ? lower.rh + (upper.rh - lower.rh) * t
          : (lower.rh ?? upper.rh),
    };
  }

  return last;
}

function detectInversion(
  levels: ProfileLevel[],
  fallbackHeightM: number | null,
): { heightM: number; strengthC: number } | null {
  let best: { heightM: number; strengthC: number; score: number } | null = null;

  for (let i = 1; i < levels.length; i += 1) {
    const lower = levels[i - 1];
    const upper = levels[i];
    const dzKm = (upper.heightM - lower.heightM) / 1000;
    if (dzKm <= 0.05) continue;
    if (upper.heightM < 400) continue;

    const lapse = (upper.tempC - lower.tempC) / dzKm;
    const strengthC = upper.tempC - lower.tempC;
    const stable = lapse > -3;
    if (!stable && strengthC < 0.4) continue;

    const heightScore = upper.heightM >= 800 && upper.heightM <= 2800 ? 2 : 1;
    const strengthScore = strengthC >= 0 ? 2 : lapse > -1.5 ? 1 : 0;
    const score = heightScore + strengthScore;
    if (!best || score > best.score) {
      best = { heightM: upper.heightM, strengthC: Math.max(0, strengthC), score };
    }
  }

  if (best) {
    return { heightM: best.heightM, strengthC: best.strengthC };
  }

  if (fallbackHeightM != null && fallbackHeightM > 400) {
    return { heightM: fallbackHeightM, strengthC: 0 };
  }

  return null;
}

function meanWind(levels: ProfileLevel[]): { speed: number; dir: number } | null {
  if (levels.length === 0) return null;
  let u = 0;
  let v = 0;
  for (const level of levels) {
    const wind = windUV(level.windMs, level.windDir);
    u += wind.u;
    v += wind.v;
  }
  u /= levels.length;
  v /= levels.length;
  const speed = Math.hypot(u, v);
  const dir = (Math.atan2(-u, -v) * 180) / Math.PI;
  return { speed, dir: (dir + 360) % 360 };
}

export function scoreStreetWave(hour: SoundingHour): StreetWaveScore {
  const reasonsPassed: string[] = [];
  const reasonsFailed: string[] = [];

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

  const lclM = Math.max(0, (hour.tempC - hour.dewPointC) * 125);
  const inversion = detectInversion(profile, hour.boundaryLayerM);
  const inversionAgl = inversion
    ? Math.max(0, inversion.heightM - surfaceHeight)
    : null;

  const hourOfDay = Number(hour.time.slice(11, 13));
  const daytime = hourOfDay >= 10 && hourOfDay <= 18;
  const heating =
    daytime &&
    (hour.cloudCoverPct == null || hour.cloudCoverPct < 85) &&
    ((hour.boundaryLayerM != null && hour.boundaryLayerM > 500) ||
      (hour.cape != null && hour.cape > 50) ||
      hour.tempC - hour.dewPointC > 2);

  if (heating) reasonsPassed.push("Daytime heating supports convection");
  else reasonsFailed.push("Weak heating, night, or heavy cloud cover");

  const blTop = inversion?.heightM ?? surfaceHeight + (hour.boundaryLayerM ?? 1200);
  const blLevels = profile.filter(
    (level) => level.heightM >= surfaceHeight && level.heightM <= blTop + 50,
  );
  const meanBl = meanWind(blLevels) ?? {
    speed: hour.windMs,
    dir: hour.windDir,
  };
  const maxBlWind = Math.max(hour.windMs, ...blLevels.map((level) => level.windMs));
  const dirSpread = blLevels.reduce(
    (max, level) => Math.max(max, angleDiff(level.windDir, hour.windDir)),
    0,
  );

  const briskSurface = hour.windMs >= 5.1;
  const windIncreaseMs = maxBlWind - hour.windMs;
  const windIncreases = windIncreaseMs >= 5.1;

  if (briskSurface) {
    reasonsPassed.push("Surface wind is brisk enough for streets");
  } else {
    reasonsFailed.push("Surface wind is light for organized streets");
  }

  if (dirSpread <= 45) {
    reasonsPassed.push("Wind direction stays fairly constant with height");
  } else {
    reasonsFailed.push("Wind direction changes too much through the convective layer");
  }

  if (inversion) {
    reasonsPassed.push(
      `Capping inversion / stable layer near ${metersToFeet(inversionAgl ?? 0).toLocaleString()} ft AGL`,
    );
  } else {
    reasonsFailed.push("No clear inversion or stable cap found");
  }

  if (windIncreases) {
    reasonsPassed.push("Wind increases by about 10 kt or more through the thermal layer");
  } else {
    reasonsFailed.push("Wind does not increase enough from the surface to the thermal top");
  }

  let streetPoints = 0;
  if (heating) streetPoints += 2;
  if (briskSurface) streetPoints += 2;
  if (dirSpread <= 45) streetPoints += 1;
  if (inversion) streetPoints += 2;
  if (windIncreases) streetPoints += 1;

  const below = inversion
    ? interpolateLevel(profile, Math.max(surfaceHeight + 50, inversion.heightM - 250))
    : null;
  const above = inversion
    ? interpolateLevel(profile, inversion.heightM + 400)
    : interpolateLevel(profile, surfaceHeight + 1800);

  let shearPerKm: number | null = null;
  let crossingAngleDeg: number | null = null;
  if (below && above) {
    const belowWind = windUV(below.windMs, below.windDir);
    const aboveWind = windUV(above.windMs, above.windDir);
    const dzKm = Math.max(0.2, (above.heightM - below.heightM) / 1000);
    shearPerKm = Math.hypot(aboveWind.u - belowWind.u, aboveWind.v - belowWind.v) / dzKm;
    crossingAngleDeg = angleDiff(above.windDir, meanBl.dir);
  }

  if (shearPerKm != null && shearPerKm >= 3) {
    reasonsPassed.push(`Shear across the cap is ${shearPerKm.toFixed(1)} m/s per km`);
  } else {
    reasonsFailed.push("Shear across the cap is below ~3 m/s per km");
  }

  if (crossingAngleDeg != null && crossingAngleDeg >= 35 && crossingAngleDeg <= 145) {
    reasonsPassed.push(
      `Upper wind crosses the street axis by about ${Math.round(crossingAngleDeg)}°`,
    );
  } else {
    reasonsFailed.push("Upper wind is nearly parallel to the streets");
  }

  const crossingOk =
    crossingAngleDeg != null && crossingAngleDeg >= 35 && crossingAngleDeg <= 145;
  const shearOk = shearPerKm != null && shearPerKm >= 3;
  const strongShear = shearPerKm != null && shearPerKm >= 6;

  let wavePoints = 0;
  if (streetPoints >= 4) wavePoints += 1;
  if (inversion) wavePoints += 1;
  if (shearOk) wavePoints += 1;
  if (strongShear) wavePoints += 1;
  if (crossingOk) wavePoints += 2;

  let verdict: StreetWaveVerdict = "unlikely";
  if (
    heating &&
    briskSurface &&
    inversion &&
    dirSpread <= 45 &&
    streetPoints >= 7
  ) {
    verdict = "likely_streets";
  } else if (heating && briskSurface && inversion && streetPoints >= 5) {
    verdict = "possible_streets";
  }

  if (verdict !== "unlikely" && inversion && shearOk && crossingOk && wavePoints >= 5) {
    verdict = "likely_street_wave";
  } else if (verdict !== "unlikely" && inversion && shearOk && crossingOk) {
    verdict = "possible_street_wave";
  }

  const streetTopM =
    inversionAgl != null
      ? Math.min(inversionAgl, hour.boundaryLayerM ?? inversionAgl)
      : (hour.boundaryLayerM ?? null);
  const waveStartM =
    inversionAgl != null ? inversionAgl + 300 : streetTopM != null ? streetTopM + 600 : null;
  const gapM =
    streetTopM != null && waveStartM != null ? Math.max(0, waveStartM - streetTopM) : null;
  const inversionStrengthC = inversion?.strengthC ?? null;
  const thermalLikely = Boolean(heating && (streetTopM ?? 0) > 400);
  const cumulusStreets = inversionAgl != null && lclM < inversionAgl;

  let reachability: ReachabilityGrade = "not_reachable";
  if (verdict === "possible_street_wave" || verdict === "likely_street_wave") {
    const nearCap = streetTopM != null && inversionAgl != null && streetTopM >= inversionAgl - 250;
    const smallGap = gapM != null && gapM <= 450;
    const lidOk = inversionStrengthC == null || inversionStrengthC <= 4;
    if (thermalLikely && nearCap && smallGap && lidOk) {
      reachability = "reachable";
      reasonsPassed.push("Street tops sit close enough to the cap for a glider to reach the wave");
    } else if (thermalLikely && (nearCap || smallGap)) {
      reachability = "marginal";
      reasonsFailed.push("Wave may exist, but the transition from the street looks marginal");
    } else {
      reasonsFailed.push("Street tops stay too far below the wave for a typical climb from the street");
    }
  }

  const streetSpacingKm =
    inversionAgl != null ? Math.round(((inversionAgl * 3) / 1000) * 10) / 10 : null;
  const depthM = thermalDepthM({
    streetTopM,
    inversionHeightM: inversionAgl,
    boundaryLayerM: hour.boundaryLayerM,
  });
  const cellSpacingKm = depthM != null ? spacingFromDepthKm(depthM, 2.5) : null;
  const cellSpacingMinKm = depthM != null ? spacingFromDepthKm(depthM, 2) : null;
  const cellSpacingMaxKm = depthM != null ? spacingFromDepthKm(depthM, 3.5) : null;
  const cloud = classifyCloudPattern({
    hour,
    heating,
    dirSpread,
    lclM,
    thermalDepthM: depthM,
    inversionStrengthC,
    verdict,
    cumulusStreets,
  });
  const windProfile = buildWindProfile(hour, inversionAgl);

  const confidence = clamp(
    Math.round(((streetPoints + wavePoints) / 12) * 100),
    15,
    92,
  );

  const summary = (() => {
    if (verdict === "unlikely") {
      return "Cloud streets and street wave look unlikely for this hour.";
    }
    if (verdict === "possible_streets" || verdict === "likely_streets") {
      return `${verdict === "likely_streets" ? "Cloud streets likely" : "Cloud streets possible"}; street wave is not well supported.`;
    }
    const waveLabel =
      verdict === "likely_street_wave" ? "Street wave likely" : "Street wave possible";
    const reachLabel =
      reachability === "reachable"
        ? "reachable from the street"
        : reachability === "marginal"
          ? "marginal to reach from the street"
          : "not reachable from the street";
    return `${waveLabel}, ${reachLabel}.`;
  })();

  return {
    verdict,
    reachability,
    confidence,
    streetHeadingDeg: Math.round(meanBl.dir),
    streetSpacingKm,
    inversionHeightM: inversionAgl,
    inversionStrengthC,
    shearPerKm,
    crossingAngleDeg,
    lclM,
    streetTopM,
    waveStartM,
    gapM,
    thermalLikely,
    cumulusStreets,
    cloudPattern: cloud.pattern,
    cloudPatternSummary: cloud.summary,
    overdevelopment: cloud.overdevelopment,
    thermalDepthM: depthM,
    cellSpacingKm,
    cellSpacingMinKm,
    cellSpacingMaxKm,
    windProfile,
    reasonsPassed,
    reasonsFailed,
    summary,
  };
}

export function verdictLabel(verdict: StreetWaveVerdict): string {
  switch (verdict) {
    case "likely_street_wave":
      return "Likely street wave";
    case "possible_street_wave":
      return "Possible street wave";
    case "likely_streets":
      return "Likely streets";
    case "possible_streets":
      return "Possible streets";
    default:
      return "Unlikely";
  }
}

export function verdictColor(verdict: StreetWaveVerdict): string {
  switch (verdict) {
    case "likely_street_wave":
      return "#7c3aed";
    case "possible_street_wave":
      return "#a855f7";
    case "likely_streets":
      return "#0284c7";
    case "possible_streets":
      return "#38bdf8";
    default:
      return "#64748b";
  }
}

export function reachabilityLabel(grade: ReachabilityGrade): string {
  switch (grade) {
    case "reachable":
      return "Reachable";
    case "marginal":
      return "Marginal";
    default:
      return "Not reachable";
  }
}
