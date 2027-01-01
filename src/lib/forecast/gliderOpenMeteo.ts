import { scoreGliderDay, type GliderHourSample } from "@/lib/forecast/gliderForecast";
import type { TempLevel } from "@/lib/forecast/soaringIndexes";
import type { GliderForecastDto } from "@/lib/forecast/types";

const OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast";
const PROFILE_LEVELS = [1000, 975, 950, 925, 900, 850, 800, 700] as const;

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

export async function fetchGliderForecast(
  lat: number,
  lon: number,
): Promise<GliderForecastDto> {
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    hourly: [
      "temperature_2m",
      "dew_point_2m",
      "precipitation",
      "cloud_cover",
      "wind_speed_10m",
      "wind_direction_10m",
      "wind_gusts_10m",
      "boundary_layer_height",
      "cape",
      "wind_speed_850hPa",
      "wind_direction_850hPa",
      "temperature_850hPa",
      "dew_point_850hPa",
      "geopotential_height_850hPa",
      "temperature_700hPa",
      "dew_point_700hPa",
      "geopotential_height_700hPa",
      "temperature_500hPa",
      ...PROFILE_LEVELS.flatMap((pressure) => [
        `temperature_${pressure}hPa`,
        `geopotential_height_${pressure}hPa`,
      ]),
    ].join(","),
    forecast_days: "7",
    wind_speed_unit: "kn",
    timezone: "auto",
  });

  const response = await fetch(`${OPEN_METEO_URL}?${params.toString()}`, {
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) {
    throw new Error(`Weather forecast returned ${response.status}`);
  }

  const payload = (await response.json()) as OpenMeteoResponse;
  const times = (payload.hourly.time as string[]) ?? [];
  const byDate = new Map<string, GliderHourSample[]>();

  times.forEach((time, index) => {
    const tempC = hourlyNumber(payload.hourly, "temperature_2m", index);
    const dewPointC = hourlyNumber(payload.hourly, "dew_point_2m", index);
    const windKt = hourlyNumber(payload.hourly, "wind_speed_10m", index);
    const windDir = hourlyNumber(payload.hourly, "wind_direction_10m", index);
    if (tempC == null || dewPointC == null || windKt == null || windDir == null) {
      return;
    }
    const sample: GliderHourSample = {
      time,
      tempC,
      dewPointC,
      windKt,
      windGustKt: hourlyNumber(payload.hourly, "wind_gusts_10m", index),
      windDir,
      precipMm: hourlyNumber(payload.hourly, "precipitation", index) ?? 0,
      cloudPct: hourlyNumber(payload.hourly, "cloud_cover", index) ?? 0,
      boundaryLayerM: hourlyNumber(payload.hourly, "boundary_layer_height", index),
      cape: hourlyNumber(payload.hourly, "cape", index),
      windAloftKt: hourlyNumber(payload.hourly, "wind_speed_850hPa", index),
      windAloftDir: hourlyNumber(payload.hourly, "wind_direction_850hPa", index),
      elevationM: payload.elevation ?? 0,
      temp850C: hourlyNumber(payload.hourly, "temperature_850hPa", index),
      dew850C: hourlyNumber(payload.hourly, "dew_point_850hPa", index),
      height850M: hourlyNumber(payload.hourly, "geopotential_height_850hPa", index),
      temp700C: hourlyNumber(payload.hourly, "temperature_700hPa", index),
      dew700C: hourlyNumber(payload.hourly, "dew_point_700hPa", index),
      height700M: hourlyNumber(payload.hourly, "geopotential_height_700hPa", index),
      temp500C: hourlyNumber(payload.hourly, "temperature_500hPa", index),
      levels: PROFILE_LEVELS.flatMap((pressure) => {
        const heightM = hourlyNumber(
          payload.hourly,
          `geopotential_height_${pressure}hPa`,
          index,
        );
        const levelTempC = hourlyNumber(
          payload.hourly,
          `temperature_${pressure}hPa`,
          index,
        );
        if (heightM == null || levelTempC == null) return [];
        return [{ heightM, tempC: levelTempC } satisfies TempLevel];
      }),
    };
    const date = time.slice(0, 10);
    const list = byDate.get(date) ?? [];
    list.push(sample);
    byDate.set(date, list);
  });

  const today = localToday(payload.timezone);
  const days = [...byDate.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .slice(0, 7)
    .map(([date, samples]) => scoreGliderDay(date, samples, today));

  if (days.length === 0) {
    throw new Error("Could not score the glider forecast");
  }

  return {
    lat: payload.latitude,
    lon: payload.longitude,
    elevationM: payload.elevation ?? 0,
    source: "Open-Meteo forecast",
    attribution: "Weather data © Open-Meteo.com",
    days,
  };
}
