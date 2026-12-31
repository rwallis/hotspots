import {
  reachabilityLabel,
  verdictLabel,
} from "@/lib/forecast/streetWave";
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
  const window = waveWindow.length > 0 ? waveWindow : streetWindow;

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

  if (best) {
    bullets.push(verdictLabel(best.score.verdict));
    if (isWave(best.score.verdict)) {
      bullets.push(reachabilityLabel(best.score.reachability));
    }
    if (best.score.streetHeadingDeg != null && isStreetOrWave(best.score.verdict)) {
      bullets.push(`Street heading ${best.score.streetHeadingDeg}°`);
    }
    if (best.score.shearPerKm != null) {
      bullets.push(`Shear ${best.score.shearPerKm.toFixed(1)} m/s/km`);
    }
  }

  const summary =
    stars >= 5
      ? "Strong street-wave day"
      : stars === 4
        ? "Street wave likely"
        : stars === 3
          ? window === waveWindow && waveWindow.length > 0
            ? "Street wave possible"
            : "Cloud streets likely"
          : stars === 2
            ? "Limited streets"
            : "Unlikely";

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
