import {
  alongTrackSpacingKm,
  kmToMiles,
} from "../src/lib/forecast/cloudPattern";
import { scoreStreetWave } from "../src/lib/forecast/streetWave";
import { scoreStreetWaveDay } from "../src/lib/forecast/streetWaveDays";
import type { SoundingHour, StreetWaveHourDto } from "../src/lib/forecast/types";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const streetWaveDay: SoundingHour = {
  time: "2026-07-15T15:00",
  elevationM: 300,
  tempC: 32,
  dewPointC: 18,
  windMs: 6,
  windDir: 10,
  boundaryLayerM: 1800,
  cloudCoverPct: 25,
  cape: 400,
  levels: [
    { heightM: 800, tempC: 27, windMs: 8, windDir: 12, rh: 40 },
    { heightM: 1500, tempC: 21, windMs: 11, windDir: 15, rh: 35 },
    { heightM: 2000, tempC: 17.2, windMs: 12, windDir: 18, rh: 22 },
    { heightM: 2150, tempC: 18.4, windMs: 18, windDir: 280, rh: 12 },
    { heightM: 2800, tempC: 15, windMs: 20, windDir: 275, rh: 10 },
  ],
};

const unlikelyDay: SoundingHour = {
  time: "2026-12-31T03:00",
  elevationM: 300,
  tempC: 8,
  dewPointC: 7,
  windMs: 1.5,
  windDir: 180,
  boundaryLayerM: 150,
  cloudCoverPct: 100,
  cape: 0,
  levels: [
    { heightM: 800, tempC: 6, windMs: 3, windDir: 190, rh: 90 },
    { heightM: 1500, tempC: 2, windMs: 4, windDir: 200, rh: 85 },
    { heightM: 2500, tempC: -3, windMs: 6, windDir: 210, rh: 70 },
  ],
};

const lightWindDay: SoundingHour = {
  ...streetWaveDay,
  windMs: 3.2,
  levels: streetWaveDay.levels.map((level) => ({
    ...level,
    windMs: Math.max(level.windMs, 8),
  })),
};

const wave = scoreStreetWave(streetWaveDay);
const night = scoreStreetWave(unlikelyDay);
const lightWind = scoreStreetWave(lightWindDay);

assert(
  wave.verdict === "likely_street_wave" || wave.verdict === "possible_street_wave",
  `Expected street wave, got ${wave.verdict}: ${wave.summary}`,
);
assert(
  wave.reachability === "reachable" || wave.reachability === "marginal",
  `Expected reachable/marginal wave, got ${wave.reachability}`,
);
assert(night.verdict === "unlikely", `Expected unlikely night, got ${night.verdict}`);
assert(
  wave.cloudPattern === "cloud_streets" || wave.cloudPattern === "blue_streets",
  `Expected a street pattern, got ${wave.cloudPattern}`,
);
assert(
  wave.cellSpacingKm != null && wave.cellSpacingKm > 2,
  `Expected Reichmann spacing, got ${wave.cellSpacingKm}`,
);
assert(
  wave.windProfile.length >= 3,
  `Expected a wind profile, got ${wave.windProfile.length} levels`,
);
assert(
  night.cloudPattern === "little_convection",
  `Expected little convection at night, got ${night.cloudPattern}`,
);
assert(
  lightWind.verdict === "unlikely",
  `Expected light surface wind to rule out streets, got ${lightWind.verdict}`,
);
assert(
  lightWind.cloudPattern !== "cloud_streets" &&
    lightWind.cloudPattern !== "blue_streets",
  `Expected a non-street pattern in light wind, got ${lightWind.cloudPattern}`,
);
const doubled = alongTrackSpacingKm(4, 40, 10);
assert(
  doubled != null && Math.abs(doubled - 8) < 0.05,
  `Expected 30° crossing to double spacing, got ${doubled}`,
);
assert(kmToMiles(1.609344) > 0.99 && kmToMiles(1.609344) < 1.01, "Mile conversion failed");

function hoursFrom(
  date: string,
  score: ReturnType<typeof scoreStreetWave>,
  startHour: number,
  endHour: number,
): StreetWaveHourDto[] {
  return Array.from({ length: endHour - startHour + 1 }, (_, index) => ({
    time: `${date}T${String(startHour + index).padStart(2, "0")}:00`,
    score,
  }));
}

const waveDay = scoreStreetWaveDay(
  "2026-07-15",
  hoursFrom("2026-07-15", wave, 12, 16),
  "2026-07-15",
);
const poorDay = scoreStreetWaveDay(
  "2026-12-31",
  hoursFrom("2026-12-31", night, 10, 16),
  "2026-12-31",
);

assert(waveDay.stars >= 4, `Expected a strong street-wave day, got ${waveDay.stars}`);
assert(waveDay.bestHour != null, "Expected a best hour on the wave day");
assert(
  waveDay.summary === "Cloud streets" || waveDay.summary === "Blue streets",
  `Expected a street pattern day summary, got ${waveDay.summary}`,
);
assert(poorDay.stars === 1, `Expected an unlikely day, got ${poorDay.stars}`);
assert(
  poorDay.summary === "Little convection",
  `Expected little convection day summary, got ${poorDay.summary}`,
);

console.log("street-wave fixtures passed");
console.log("wave day:", wave.verdict, wave.reachability, wave.summary);
console.log("night:", night.verdict, night.summary);
console.log("day stars:", waveDay.stars, waveDay.summary, "/", poorDay.stars, poorDay.summary);
