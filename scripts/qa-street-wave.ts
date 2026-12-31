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

const wave = scoreStreetWave(streetWaveDay);
const night = scoreStreetWave(unlikelyDay);

assert(
  wave.verdict === "likely_street_wave" || wave.verdict === "possible_street_wave",
  `Expected street wave, got ${wave.verdict}: ${wave.summary}`,
);
assert(
  wave.reachability === "reachable" || wave.reachability === "marginal",
  `Expected reachable/marginal wave, got ${wave.reachability}`,
);
assert(night.verdict === "unlikely", `Expected unlikely night, got ${night.verdict}`);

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
assert(poorDay.stars === 1, `Expected an unlikely day, got ${poorDay.stars}`);

console.log("street-wave fixtures passed");
console.log("wave day:", wave.verdict, wave.reachability, wave.summary);
console.log("night:", night.verdict, night.summary);
console.log("day stars:", waveDay.stars, waveDay.summary, "/", poorDay.stars, poorDay.summary);
