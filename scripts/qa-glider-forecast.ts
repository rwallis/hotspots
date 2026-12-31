import { scoreGliderDay, type GliderHourSample } from "../src/lib/forecast/gliderForecast";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

function hoursFor(
  date: string,
  sample: Omit<GliderHourSample, "time">,
): GliderHourSample[] {
  return Array.from({ length: 24 }, (_, hour) => ({
    ...sample,
    time: `${date}T${String(hour).padStart(2, "0")}:00`,
  }));
}

const goodDay = scoreGliderDay(
  "2026-07-15",
  hoursFor("2026-07-15", {
    tempC: 32,
    dewPointC: 16,
    windKt: 10,
    windDir: 180,
    precipMm: 0,
    cloudPct: 30,
    boundaryLayerM: 1800,
    cape: 500,
    windAloftKt: 18,
    windAloftDir: 220,
  }),
  "2026-07-15",
);

const rainDay = scoreGliderDay(
  "2026-12-31",
  hoursFor("2026-12-31", {
    tempC: 8,
    dewPointC: 7.5,
    windKt: 4,
    windDir: 20,
    precipMm: 2,
    cloudPct: 100,
    boundaryLayerM: 180,
    cape: 0,
    windAloftKt: 12,
    windAloftDir: 10,
  }),
  "2026-12-31",
);

assert(goodDay.stars >= 4, `Expected a good soaring day, got ${goodDay.stars} stars`);
assert(goodDay.windowStart != null, "Expected a soaring window on the good day");
assert(rainDay.stars <= 2, `Expected poor rain day, got ${rainDay.stars} stars`);
assert(rainDay.windowStart == null, "Rain day should not have a soaring window");

console.log("glider forecast fixtures passed");
console.log("good day:", goodDay.stars, goodDay.summary, goodDay.bullets[0]);
console.log("rain day:", rainDay.stars, rainDay.summary, rainDay.bullets[0]);
