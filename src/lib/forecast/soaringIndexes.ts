const DRY_ADIABATIC_C_PER_M = 0.0098;
const MIN_LEVEL_AGL_M = 200;
const TRIGGER_AGL_M = 914.4; // 3,000 ft, a common soaring trigger depth
const FPM_PER_KT = 101.268591426;

export type TempLevel = {
  heightM: number;
  tempC: number;
};

export type ThermalIndexLevel = 850 | 700;

export type ThermalIndexResult = {
  value: number;
  levelHpa: ThermalIndexLevel;
};

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function parcelTempC(
  surfaceTempC: number,
  elevationM: number,
  heightM: number,
): number {
  return surfaceTempC - DRY_ADIABATIC_C_PER_M * (heightM - elevationM);
}

function usableLevel(
  heightM: number | null,
  tempC: number | null,
  elevationM: number,
): heightM is number {
  return (
    heightM != null &&
    tempC != null &&
    Number.isFinite(heightM) &&
    Number.isFinite(tempC) &&
    heightM >= elevationM + MIN_LEVEL_AGL_M
  );
}

function thermalIndexAtLevel(
  tempC: number | null,
  heightM: number | null,
  surfaceTempC: number,
  elevationM: number,
  levelHpa: ThermalIndexLevel,
): ThermalIndexResult | null {
  if (tempC == null || !usableLevel(heightM, tempC, elevationM)) return null;
  return {
    value: round1(tempC - parcelTempC(surfaceTempC, elevationM, heightM)),
    levelHpa,
  };
}

export function thermalIndex(input: {
  surfaceTempC: number;
  elevationM: number;
  temp850C: number | null;
  height850M: number | null;
  temp700C: number | null;
  height700M: number | null;
}): ThermalIndexResult | null {
  const { surfaceTempC, elevationM } = input;
  if (!Number.isFinite(surfaceTempC) || !Number.isFinite(elevationM)) {
    return null;
  }

  return (
    thermalIndexAtLevel(
      input.temp850C,
      input.height850M,
      surfaceTempC,
      elevationM,
      850,
    ) ??
    thermalIndexAtLevel(
      input.temp700C,
      input.height700M,
      surfaceTempC,
      elevationM,
      700,
    )
  );
}

export function kIndex(input: {
  temp850C: number | null;
  dew850C: number | null;
  temp700C: number | null;
  dew700C: number | null;
  temp500C: number | null;
}): number | null {
  const { temp850C, dew850C, temp700C, dew700C, temp500C } = input;
  if (
    temp850C == null ||
    dew850C == null ||
    temp700C == null ||
    dew700C == null ||
    temp500C == null
  ) {
    return null;
  }
  return Math.round(temp850C - temp500C + dew850C - (temp700C - dew700C));
}

export function cToF(tempC: number): number {
  return Math.round((tempC * 9) / 5 + 32);
}

export function formatTempF(tempC: number | null): string {
  if (tempC == null || !Number.isFinite(tempC)) return "—";
  return `${cToF(tempC)}°F`;
}

export function climbKt(climbFpm: number): number {
  return Math.round((climbFpm / FPM_PER_KT) * 10) / 10;
}

export function formatClimbKt(climbFpm: number): string {
  if (climbFpm <= 0) return "—";
  return `${climbKt(climbFpm).toFixed(1)} kt`;
}

function interpolateTempC(profile: TempLevel[], heightM: number): number | null {
  if (profile.length === 0) return null;
  if (heightM <= profile[0].heightM) return profile[0].tempC;
  const last = profile[profile.length - 1];
  if (heightM >= last.heightM) return last.tempC;
  for (let index = 1; index < profile.length; index += 1) {
    const lower = profile[index - 1];
    const upper = profile[index];
    if (heightM > upper.heightM) continue;
    const span = upper.heightM - lower.heightM;
    if (span <= 0) return upper.tempC;
    const t = (heightM - lower.heightM) / span;
    return lower.tempC + (upper.tempC - lower.tempC) * t;
  }
  return last.tempC;
}

function inversionTopM(profile: TempLevel[], elevationM: number): number {
  let top = elevationM;
  for (let index = 1; index < profile.length; index += 1) {
    const lower = profile[index - 1];
    const upper = profile[index];
    if (upper.heightM < elevationM) continue;
    if (upper.tempC >= lower.tempC - 0.2) {
      top = upper.heightM;
      continue;
    }
    break;
  }
  return top;
}

export function triggerTempC(input: {
  elevationM: number;
  surfaceTempC: number;
  levels: TempLevel[];
}): number | null {
  const { elevationM, surfaceTempC, levels } = input;
  if (!Number.isFinite(elevationM) || !Number.isFinite(surfaceTempC)) {
    return null;
  }

  const profile = [
    { heightM: elevationM, tempC: surfaceTempC },
    ...levels
      .filter(
        (level) =>
          Number.isFinite(level.heightM) &&
          Number.isFinite(level.tempC) &&
          level.heightM > elevationM + 30,
      )
      .sort((left, right) => left.heightM - right.heightM),
  ];
  if (profile.length < 2) return null;

  const triggerHeightM = Math.max(
    elevationM + TRIGGER_AGL_M,
    inversionTopM(profile, elevationM),
  );
  const envTempC = interpolateTempC(profile, triggerHeightM);
  if (envTempC == null) return null;
  return round1(
    envTempC + DRY_ADIABATIC_C_PER_M * (triggerHeightM - elevationM),
  );
}

export function formatIndex(value: number | null): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return value > 0 ? `+${rounded}` : rounded.replace("-", "−");
}

export const THERMAL_INDEX_HINT = [
  { value: "+2", meaning: "Stable" },
  { value: "0", meaning: "Theoretical top of dry thermals" },
  { value: "−1", meaning: "Weak lift" },
  { value: "−2", meaning: "Usable lift" },
  { value: "−3", meaning: "Good cross-country soaring" },
  { value: "−4", meaning: "Strong lift potential" },
  { value: "−5 or lower", meaning: "Very strong lift potential" },
] as const;

export const TRIGGER_TEMP_HINT = [
  {
    value: "Trigger",
    meaning: "Surface temperature needed for thermals to reach about 3,000 ft AGL, or to punch through a morning inversion if that is higher.",
  },
  {
    value: "Temp ≥ trigger",
    meaning: "Usable thermals are likely once the hourly temperature reaches the trigger.",
  },
] as const;

export const K_INDEX_HINT = [
  { value: "Below −10", meaning: "Weak thermal potential" },
  { value: "−10 to 5", meaning: "Mostly blue thermals" },
  { value: "5–15", meaning: "Good soaring" },
  { value: "15–20", meaning: "Good soaring, possible showers" },
  { value: "20–30", meaning: "Excellent potential, increasing thunderstorm risk" },
  { value: "Above 30", meaning: "Significant thunderstorm potential" },
] as const;
