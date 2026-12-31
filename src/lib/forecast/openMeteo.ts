import { scoreStreetWave } from "@/lib/forecast/streetWave";
import { scoreStreetWaveDay } from "@/lib/forecast/streetWaveDays";
import type {
  ProfileLevel,
  SoundingHour,
  StreetWaveDaysDto,
  StreetWaveForecastDto,
  StreetWaveHourDto,
  StreetWavePointDto,
} from "@/lib/forecast/types";

const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";
const PRESSURE_LEVELS = [1000, 975, 950, 925, 900, 850, 800, 700, 600] as const;

type OpenMeteoHourly = Record<string, Array<number | null> | string[]>;

type OpenMeteoResponse = {
  latitude: number;
  longitude: number;
  elevation: number;
  timezone?: string;
  hourly: OpenMeteoHourly;
};

function hourlyNumber(
  hourly: OpenMeteoHourly,
  key: string,
  index: number,
): number | null {
  const series = hourly[key];
  if (!Array.isArray(series)) return null;
  const value = series[index];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function buildLevels(hourly: OpenMeteoHourly, index: number): ProfileLevel[] {
  const levels: ProfileLevel[] = [];
  for (const pressure of PRESSURE_LEVELS) {
    const heightM = hourlyNumber(hourly, `geopotential_height_${pressure}hPa`, index);
    const tempC = hourlyNumber(hourly, `temperature_${pressure}hPa`, index);
    const windMs = hourlyNumber(hourly, `wind_speed_${pressure}hPa`, index);
    const windDir = hourlyNumber(hourly, `wind_direction_${pressure}hPa`, index);
    if (heightM == null || tempC == null || windMs == null || windDir == null) {
      continue;
    }
    levels.push({
      heightM,
      tempC,
      windMs,
      windDir,
      rh: hourlyNumber(hourly, `relative_humidity_${pressure}hPa`, index),
    });
  }
  return levels.sort((a, b) => a.heightM - b.heightM);
}

function soundingForHour(
  payload: OpenMeteoResponse,
  index: number,
): SoundingHour | null {
  const times = payload.hourly.time;
  if (!Array.isArray(times) || typeof times[index] !== "string") return null;

  const tempC = hourlyNumber(payload.hourly, "temperature_2m", index);
  const dewPointC = hourlyNumber(payload.hourly, "dew_point_2m", index);
  const windMs = hourlyNumber(payload.hourly, "wind_speed_10m", index);
  const windDir = hourlyNumber(payload.hourly, "wind_direction_10m", index);
  if (tempC == null || dewPointC == null || windMs == null || windDir == null) {
    return null;
  }

  return {
    time: times[index] as string,
    elevationM: payload.elevation ?? 0,
    tempC,
    dewPointC,
    windMs,
    windDir,
    boundaryLayerM: hourlyNumber(payload.hourly, "boundary_layer_height", index),
    cloudCoverPct: hourlyNumber(payload.hourly, "cloud_cover", index),
    cape: hourlyNumber(payload.hourly, "cape", index),
    levels: buildLevels(payload.hourly, index),
  };
}

function buildQuery(lats: number[], lons: number[]): string {
  const hourly = [
    "temperature_2m",
    "dew_point_2m",
    "wind_speed_10m",
    "wind_direction_10m",
    "boundary_layer_height",
    "cloud_cover",
    "cape",
    ...PRESSURE_LEVELS.flatMap((pressure) => [
      `temperature_${pressure}hPa`,
      `wind_speed_${pressure}hPa`,
      `wind_direction_${pressure}hPa`,
      `geopotential_height_${pressure}hPa`,
      `relative_humidity_${pressure}hPa`,
    ]),
  ];

  const params = new URLSearchParams({
    latitude: lats.join(","),
    longitude: lons.join(","),
    hourly: hourly.join(","),
    forecast_days: "7",
    wind_speed_unit: "ms",
    timezone: "auto",
  });

  return `${OPEN_METEO_URL}?${params.toString()}`;
}

async function fetchOpenMeteo(
  lats: number[],
  lons: number[],
): Promise<OpenMeteoResponse[]> {
  const response = await fetch(buildQuery(lats, lons), {
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (!response.ok) {
    throw new Error(`Weather forecast returned ${response.status}`);
  }
  const payload = (await response.json()) as OpenMeteoResponse | OpenMeteoResponse[];
  return Array.isArray(payload) ? payload : [payload];
}

function pickHourIndex(times: string[], requestedHour: string | null): number {
  if (requestedHour) {
    const exact = times.findIndex((time) => time === requestedHour);
    if (exact >= 0) return exact;
    const prefix = times.findIndex((time) => time.startsWith(requestedHour));
    if (prefix >= 0) return prefix;
  }

  const now = new Date();
  const localGuess = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}T${String(now.getHours()).padStart(2, "0")}:00`;
  const current = times.findIndex((time) => time === localGuess);
  if (current >= 0) return current;

  const afternoon = times.findIndex((time) => time.endsWith("T15:00"));
  return afternoon >= 0 ? afternoon : 0;
}

function sampleGrid(
  north: number,
  south: number,
  east: number,
  west: number,
  size = 4,
): Array<{ lat: number; lon: number }> {
  const points: Array<{ lat: number; lon: number }> = [];
  for (let row = 0; row < size; row += 1) {
    for (let col = 0; col < size; col += 1) {
      const lat = south + ((north - south) * (row + 0.5)) / size;
      const lon = west + ((east - west) * (col + 0.5)) / size;
      points.push({ lat, lon });
    }
  }
  return points;
}

function toPoint(
  payload: OpenMeteoResponse,
  hourIndex: number,
): StreetWavePointDto | null {
  const sounding = soundingForHour(payload, hourIndex);
  if (!sounding) return null;
  return {
    lat: payload.latitude,
    lon: payload.longitude,
    time: sounding.time,
    score: scoreStreetWave(sounding),
  };
}

function localToday(timezone?: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone || undefined,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }
}

export async function fetchStreetWavePoint(
  lat: number,
  lon: number,
  hour: string | null,
): Promise<StreetWavePointDto> {
  const [payload] = await fetchOpenMeteo([lat], [lon]);
  const times = (payload.hourly.time as string[]) ?? [];
  const hourIndex = pickHourIndex(times, hour);
  const point = toPoint(payload, hourIndex);
  if (!point) {
    throw new Error("Could not score this forecast point");
  }
  return point;
}

export async function fetchStreetWaveDays(
  lat: number,
  lon: number,
): Promise<StreetWaveDaysDto> {
  const [payload] = await fetchOpenMeteo([lat], [lon]);
  const times = (payload.hourly.time as string[]) ?? [];
  const byDate = new Map<string, StreetWaveHourDto[]>();

  times.forEach((time, index) => {
    const point = toPoint(payload, index);
    if (!point) return;
    const date = time.slice(0, 10);
    const list = byDate.get(date) ?? [];
    list.push({ time, score: point.score });
    byDate.set(date, list);
  });

  const today = localToday(payload.timezone);
  const days = [...byDate.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .slice(0, 7)
    .map(([date, hours]) => scoreStreetWaveDay(date, hours, today));

  if (days.length === 0) {
    throw new Error("Could not score the street-wave forecast");
  }

  return {
    lat: payload.latitude,
    lon: payload.longitude,
    source: "Open-Meteo forecast (GFS/HRRR blend where available)",
    attribution: "Weather data © Open-Meteo.com",
    days,
  };
}

export async function fetchStreetWaveGrid(options: {
  north: number;
  south: number;
  east: number;
  west: number;
  hour: string | null;
}): Promise<StreetWaveForecastDto> {
  const samples = sampleGrid(options.north, options.south, options.east, options.west);
  const centerLat = (options.north + options.south) / 2;
  const centerLon = (options.east + options.west) / 2;
  const payloads = await fetchOpenMeteo(
    [...samples.map((point) => point.lat), centerLat],
    [...samples.map((point) => point.lon), centerLon],
  );

  const times = (payloads[0]?.hourly.time as string[]) ?? [];
  const hourIndex = pickHourIndex(times, options.hour);
  const hour = times[hourIndex] ?? "";

  const points = payloads
    .slice(0, samples.length)
    .map((payload) => toPoint(payload, hourIndex))
    .filter((point): point is StreetWavePointDto => point != null);

  const centerPayload = payloads[payloads.length - 1];
  const center = toPoint(centerPayload, hourIndex);
  if (!center) {
    throw new Error("Could not score the map-center forecast");
  }

  return {
    hour,
    hours: times,
    source: "Open-Meteo forecast (GFS/HRRR blend where available)",
    attribution: "Weather data © Open-Meteo.com",
    points,
    center,
  };
}
