import { cloudPatternLabel } from "@/lib/forecast/cloudPattern";
import {
  reachabilityLabel,
  verdictLabel,
} from "@/lib/forecast/streetWave";
import type { CloudPatternId } from "@/lib/forecast/types";
import type {
  StreetWaveDayDto,
  StreetWaveHourDto,
  StreetWaveScore,
  StreetWaveVerdict,
} from "@/lib/forecast/types";

const VERDICT_RANK: Record<StreetWaveVerdict, number> = {
  unlikely: 0,
  possible_streets: 1,
  likely_streets: 2,
  possible_street_wave: 3,
  likely_street_wave: 4,
};

function hourOf(time: string): number {
  return Number(time.slice(11, 13));
}

function formatClock(time: string): string {
  const hour = hourOf(time);
  const suffix = hour >= 12 ? "PM" : "AM";
  const display = hour % 12 === 0 ? 12 : hour % 12;
  return `${display} ${suffix}`;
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

function isWave(verdict: StreetWaveVerdict): boolean {
  return verdict === "possible_street_wave" || verdict === "likely_street_wave";
}

function isStreetOrWave(verdict: StreetWaveVerdict): boolean {
  return verdict !== "unlikely";
}

function mostLikelyPattern(hours: StreetWaveHourDto[]): CloudPatternId {
  if (hours.length === 0) return "little_convection";
  const active = hours.filter(
    (hour) => hour.score.cloudPattern !== "little_convection",
  );
  const pool = active.length > 0 ? active : hours;
  const counts = new Map<CloudPatternId, number>();
  for (const hour of pool) {
    const pattern = hour.score.cloudPattern;
    counts.set(pattern, (counts.get(pattern) ?? 0) + 1);
  }
  return [...counts.entries()].sort((left, right) => right[1] - left[1])[0][0];
}

function bestHourOf(hours: StreetWaveHourDto[]): StreetWaveHourDto | null {
  if (hours.length === 0) return null;
  return hours.reduce((best, hour) => {
    const rank = VERDICT_RANK[hour.score.verdict];
    const bestRank = VERDICT_RANK[best.score.verdict];
    if (rank > bestRank) return hour;
    if (rank < bestRank) return best;
    if (
      hour.score.reachability === "reachable" &&
      best.score.reachability !== "reachable"
    ) {
      return hour;
    }
    return hour.score.confidence > best.score.confidence ? hour : best;
  });
}

function windowHours(
  hours: StreetWaveHourDto[],
  match: (score: StreetWaveScore) => boolean,
): StreetWaveHourDto[] {
  return hours.filter((hour) => {
    const hourOfDay = hourOf(hour.time);
    return hourOfDay >= 10 && hourOfDay <= 18 && match(hour.score);
  });
}

function starsForDay(hours: StreetWaveHourDto[]): number {
  const likelyWave = windowHours(
    hours,
    (score) => score.verdict === "likely_street_wave",
  );
  const wave = windowHours(hours, (score) => isWave(score.verdict));
  const likelyStreets = windowHours(
    hours,
    (score) => score.verdict === "likely_streets",
  );
  const streets = windowHours(hours, (score) => isStreetOrWave(score.verdict));
  const reachable = wave.some((hour) => hour.score.reachability === "reachable");

  if (likelyWave.length >= 3 && reachable) return 5;
  if (likelyWave.length > 0) return 4;
  if (wave.length > 0 || likelyStreets.length >= 3) return 3;
  if (streets.length > 0) return 2;
  return 1;
}

export function scoreStreetWaveDay(
  date: string,
  hours: StreetWaveHourDto[],
  today: string,
): StreetWaveDayDto {
  const daytime = hours.filter((hour) => {
    const hourOfDay = hourOf(hour.time);
    return hourOfDay >= 9 && hourOfDay <= 19;
  });
  const soaringHours = hours.filter((hour) => {
    const hourOfDay = hourOf(hour.time);
    return hourOfDay >= 10 && hourOfDay <= 18;
  });
  const stars = starsForDay(hours);
  const best = bestHourOf(soaringHours.length > 0 ? soaringHours : daytime);
  const waveWindow = windowHours(hours, (score) => isWave(score.verdict));
  const streetWindow = windowHours(hours, (score) => isStreetOrWave(score.verdict));

  const bullets: string[] = [];
  if (waveWindow.length > 0) {
    const start = waveWindow[0].time;
    const end = waveWindow[waveWindow.length - 1].time;
    bullets.push(
      start === end
        ? `Street wave around ${formatClock(start)}`
        : `Street wave ${formatClock(start)} to ${formatClock(end)}`,
    );
  } else if (streetWindow.length > 0) {
    const start = streetWindow[0].time;
    const end = streetWindow[streetWindow.length - 1].time;
    bullets.push(
      start === end
        ? `Streets around ${formatClock(start)}`
        : `Streets ${formatClock(start)} to ${formatClock(end)}`,
    );
  } else {
    bullets.push("No street or wave window");
  }

  const patternHours = soaringHours.length > 0 ? soaringHours : daytime;
  const pattern = mostLikelyPattern(patternHours);
  bullets.unshift(cloudPatternLabel(pattern));

  if (best) {
    if (isWave(best.score.verdict)) {
      bullets.push(verdictLabel(best.score.verdict));
      bullets.push(reachabilityLabel(best.score.reachability));
    }
    if (
      best.score.streetHeadingDeg != null &&
      (pattern === "cloud_streets" || pattern === "blue_streets")
    ) {
      bullets.push(`Street heading ${best.score.streetHeadingDeg}°`);
    }
    if (best.score.shearPerKm != null && isStreetOrWave(best.score.verdict)) {
      bullets.push(`Shear ${best.score.shearPerKm.toFixed(1)} m/s/km`);
    }
  }

  const summary = cloudPatternLabel(pattern);

  return {
    date,
    label: dayLabel(date, today),
    stars,
    summary,
    bullets,
    bestHour: best?.time ?? null,
    hours: daytime,
  };
}
