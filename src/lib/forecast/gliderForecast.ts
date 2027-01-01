import {
  climbKt,
  kIndex,
  thermalIndex,
  triggerTempC,
  type TempLevel,
} from "@/lib/forecast/soaringIndexes";
import type { GliderDayDto, GliderHourDto } from "@/lib/forecast/types";

export type GliderHourSample = {
  time: string;
  tempC: number;
  dewPointC: number;
  windKt: number;
  windGustKt: number | null;
  windDir: number;
  precipMm: number;
  cloudPct: number;
  boundaryLayerM: number | null;
  cape: number | null;
  windAloftKt: number | null;
  windAloftDir: number | null;
  elevationM: number;
  temp850C: number | null;
  dew850C: number | null;
  height850M: number | null;
  temp700C: number | null;
  dew700C: number | null;
  height700M: number | null;
  temp500C: number | null;
  levels: TempLevel[];
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function metersToFeet(meters: number): number {
  return Math.round(meters * 3.28084);
}

function hourOf(time: string): number {
  return Number(time.slice(11, 13));
}

function formatClock(time: string): string {
  const hour = hourOf(time);
  const suffix = hour >= 12 ? "PM" : "AM";
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display} ${suffix}`;
}

export function estimateClimbFpm(sample: GliderHourSample): number {
  const blh = sample.boundaryLayerM ?? 0;
  const spread = sample.tempC - sample.dewPointC;
  let fpm = blh > 220 ? (blh - 180) * 0.32 : 0;
  if (sample.cape != null && sample.cape > 0) {
    fpm += Math.min(220, sample.cape / 7);
  }
  if (spread < 2.5) fpm *= 0.45;
  else if (spread < 4) fpm *= 0.75;
  if (sample.cloudPct > 85) fpm *= 0.55;
  if (sample.precipMm >= 0.3) fpm *= 0.2;
  return Math.round(clamp(fpm, 0, 1200));
}

export function estimateThermalTopFt(sample: GliderHourSample): number {
  const blh = sample.boundaryLayerM ?? 0;
  return metersToFeet(Math.max(0, blh));
}

export function estimateXcKt(climbFpm: number, windKt: number): number {
  if (climbFpm < 150) return 0;
  return Math.round(clamp(32 + climbFpm / 18 - Math.max(0, windKt - 16) * 0.6, 28, 85));
}

export function isSoarableHour(sample: GliderHourSample, climbFpm: number): boolean {
  const hour = hourOf(sample.time);
  if (hour < 10 || hour > 18) return false;
  if (sample.precipMm >= 0.4) return false;
  if (sample.cloudPct >= 92) return false;
  if (sample.windKt > 24 || sample.windKt < 2.5) return false;
  return climbFpm >= 140;
}

export function toGliderHour(sample: GliderHourSample): GliderHourDto {
  const climbFpm = estimateClimbFpm(sample);
  const ti = thermalIndex({
    surfaceTempC: sample.tempC,
    elevationM: sample.elevationM,
    temp850C: sample.temp850C,
    height850M: sample.height850M,
    temp700C: sample.temp700C,
    height700M: sample.height700M,
  });
  return {
    time: sample.time,
    climbFpm,
    thermalTopFt: estimateThermalTopFt(sample),
    xcKt: estimateXcKt(climbFpm, sample.windKt),
    windKt: Math.round(sample.windKt),
    windGustKt:
      sample.windGustKt != null ? Math.round(sample.windGustKt) : null,
    windDir: Math.round(sample.windDir),
    cloudPct: Math.round(sample.cloudPct),
    precipMm: sample.precipMm,
    soarable: isSoarableHour(sample, climbFpm),
    tempC: sample.tempC,
    triggerTempC: null,
    thermalIndex: ti?.value ?? null,
    thermalIndexLevelHpa: ti?.levelHpa ?? null,
    kIndex: kIndex({
      temp850C: sample.temp850C,
      dew850C: sample.dew850C,
      temp700C: sample.temp700C,
      dew700C: sample.dew700C,
      temp500C: sample.temp500C,
    }),
  };
}

function starsForDay(hours: GliderHourDto[], samples: GliderHourSample[]): number {
  const soarable = hours.filter((hour) => hour.soarable);
  const bestClimb = hours.reduce((max, hour) => Math.max(max, hour.climbFpm), 0);
  const bestTop = hours.reduce((max, hour) => Math.max(max, hour.thermalTopFt), 0);
  const dayHours = samples.filter((sample) => {
    const hour = hourOf(sample.time);
    return hour >= 10 && hour <= 18;
  });
  const rain = dayHours.some((sample) => sample.precipMm >= 1);
  const meanWind =
    soarable.length > 0
      ? soarable.reduce((sum, hour) => sum + hour.windKt, 0) / soarable.length
      : dayHours.reduce((sum, sample) => sum + sample.windKt, 0) /
        Math.max(1, dayHours.length);

  let stars = 1;
  if (soarable.length >= 2) stars = 2;
  if (soarable.length >= 4 && bestClimb >= 250) stars = 3;
  if (soarable.length >= 5 && bestClimb >= 400 && bestTop >= 2800) stars = 4;
  if (
    soarable.length >= 6 &&
    bestClimb >= 550 &&
    bestTop >= 4200 &&
    meanWind <= 18
  ) {
    stars = 5;
  }
  if (rain) stars = Math.min(stars, 2);
  if (meanWind > 22) stars = Math.min(stars, 2);
  if (bestClimb < 140) stars = 1;
  return stars;
}

function cloudLabel(meanCloud: number): string {
  if (meanCloud < 20) return "Mostly blue";
  if (meanCloud < 50) return "Scattered cumulus";
  if (meanCloud < 75) return "Broken cloud";
  return "Mostly overcast";
}

function dayLabel(date: string, today: string): string {
  if (date === today) return "Today";
  const value = new Date(`${date}T12:00:00`);
  if (Number.isNaN(value.getTime())) return date;
  return value.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

export function scoreGliderDay(
  date: string,
  samples: GliderHourSample[],
  today: string,
): GliderDayDto {
  const morning =
    samples.find((sample) => hourOf(sample.time) === 9) ?? samples[0] ?? null;
  const dayTriggerTempC = morning
    ? triggerTempC({
        elevationM: morning.elevationM,
        surfaceTempC: morning.tempC,
        levels: morning.levels,
      })
    : null;
  const hours = samples.map((sample) => ({
    ...toGliderHour(sample),
    triggerTempC: dayTriggerTempC,
  }));
  const soarable = hours.filter((hour) => hour.soarable);
  const stars = starsForDay(hours, samples);
  const best = hours.reduce(
    (current, hour) => (hour.climbFpm > current.climbFpm ? hour : current),
    hours[0] ?? {
      time: `${date}T15:00`,
      climbFpm: 0,
      thermalTopFt: 0,
      xcKt: 0,
      windKt: 0,
      windGustKt: null,
      windDir: 0,
      cloudPct: 0,
      precipMm: 0,
      soarable: false,
      tempC: 0,
      triggerTempC: null,
      thermalIndex: null,
      thermalIndexLevelHpa: null,
      kIndex: null,
    },
  );
  const windowStart = soarable[0]?.time ?? null;
  const windowEnd = soarable[soarable.length - 1]?.time ?? null;
  const winds = (soarable.length > 0 ? soarable : hours).map((hour) => hour.windKt);
  const minWind = winds.length ? Math.min(...winds) : 0;
  const maxWind = winds.length ? Math.max(...winds) : 0;
  const meanCloud =
    hours.reduce((sum, hour) => sum + hour.cloudPct, 0) / Math.max(1, hours.length);
  const rain = samples.some((sample) => sample.precipMm >= 0.4);
  const aloft = samples.find(
    (sample) => hourOf(sample.time) === 15 && sample.windAloftKt != null,
  );

  const bullets: string[] = [];
  if (windowStart && windowEnd) {
    bullets.push(
      windowStart === windowEnd
        ? `Soaring around ${formatClock(windowStart)}`
        : `Soaring ${formatClock(windowStart)} to ${formatClock(windowEnd)}`,
    );
  } else {
    bullets.push("No good soaring window");
  }
  bullets.push(
    minWind === maxWind
      ? `Wind about ${minWind} kt`
      : `Wind ${minWind}–${maxWind} kt`,
  );
  if (best.xcKt > 0) {
    bullets.push(`XC speed about ${best.xcKt} kt`);
  } else {
    bullets.push("XC not likely");
  }
  if (best.climbFpm >= 140) {
    bullets.push(
      `${climbKt(best.climbFpm).toFixed(1)} kt thermals up to ${best.thermalTopFt.toLocaleString()} ft AGL`,
    );
  } else {
    bullets.push("Weak or no usable thermals");
  }
  bullets.push(rain ? "Rain possible" : cloudLabel(meanCloud));
  if (aloft?.windAloftKt != null && aloft.windAloftDir != null) {
    bullets.push(
      `Wind aloft about ${Math.round(aloft.windAloftDir)}° / ${Math.round(aloft.windAloftKt)} kt`,
    );
  }

  const summary =
    stars >= 4
      ? "Good soaring day"
      : stars === 3
        ? "Mixed soaring"
        : stars === 2
          ? "Limited soaring"
          : "Poor soaring";

  return {
    date,
    label: dayLabel(date, today),
    stars,
    summary,
    bullets,
    windowStart,
    windowEnd,
    hours: hours.filter((hour) => {
      const hourOfDay = hourOf(hour.time);
      return hourOfDay >= 9 && hourOfDay <= 19;
    }),
  };
}

export function starText(stars: number): string {
  const filled = clamp(Math.round(stars), 0, 5);
  return `${"★".repeat(filled)}${"☆".repeat(5 - filled)}`;
}
