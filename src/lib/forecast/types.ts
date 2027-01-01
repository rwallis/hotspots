export type StreetWaveVerdict =
  | "unlikely"
  | "possible_streets"
  | "likely_streets"
  | "possible_street_wave"
  | "likely_street_wave";

export type CloudPatternId =
  | "little_convection"
  | "blue_thermals"
  | "scattered_cumulus"
  | "cloud_streets"
  | "blue_streets"
  | "disorganized"
  | "overdevelopment";

export type WindProfileLevel = {
  aglFt: number;
  label: string;
  windDir: number;
  windKt: number;
};

export type ReachabilityGrade = "not_reachable" | "marginal" | "reachable";

export type ProfileLevel = {
  heightM: number;
  tempC: number;
  windMs: number;
  windDir: number;
  rh: number | null;
};

export type SoundingHour = {
  time: string;
  elevationM: number;
  tempC: number;
  dewPointC: number;
  windMs: number;
  windDir: number;
  boundaryLayerM: number | null;
  cloudCoverPct: number | null;
  cape: number | null;
  levels: ProfileLevel[];
};

export type StreetWaveScore = {
  verdict: StreetWaveVerdict;
  reachability: ReachabilityGrade;
  confidence: number;
  streetHeadingDeg: number | null;
  streetSpacingKm: number | null;
  inversionHeightM: number | null;
  inversionStrengthC: number | null;
  shearPerKm: number | null;
  crossingAngleDeg: number | null;
  lclM: number | null;
  streetTopM: number | null;
  waveStartM: number | null;
  gapM: number | null;
  thermalLikely: boolean;
  cumulusStreets: boolean;
  cloudPattern: CloudPatternId;
  cloudPatternSummary: string;
  overdevelopment: boolean;
  thermalDepthM: number | null;
  cellSpacingKm: number | null;
  cellSpacingMinKm: number | null;
  cellSpacingMaxKm: number | null;
  windProfile: WindProfileLevel[];
  reasonsPassed: string[];
  reasonsFailed: string[];
  summary: string;
};

export type StreetWavePointDto = {
  lat: number;
  lon: number;
  time: string;
  score: StreetWaveScore;
};

export type StreetWaveForecastDto = {
  hour: string;
  hours: string[];
  source: string;
  attribution: string;
  points: StreetWavePointDto[];
  center: StreetWavePointDto;
};

export type StreetWaveHourDto = {
  time: string;
  score: StreetWaveScore;
};

export type StreetWaveDayDto = {
  date: string;
  label: string;
  stars: number;
  summary: string;
  bullets: string[];
  bestHour: string | null;
  hours: StreetWaveHourDto[];
};

export type StreetWaveDaysDto = {
  lat: number;
  lon: number;
  source: string;
  attribution: string;
  days: StreetWaveDayDto[];
};

export type GliderHourDto = {
  time: string;
  climbFpm: number;
  thermalTopFt: number;
  xcKt: number;
  windKt: number;
  windGustKt: number | null;
  windDir: number;
  cloudPct: number;
  precipMm: number;
  soarable: boolean;
  tempC: number;
  triggerTempC: number | null;
  thermalIndex: number | null;
  thermalIndexLevelHpa: 850 | 700 | null;
  kIndex: number | null;
};

export type GliderDayDto = {
  date: string;
  label: string;
  stars: number;
  summary: string;
  bullets: string[];
  windowStart: string | null;
  windowEnd: string | null;
  hours: GliderHourDto[];
};

export type GliderForecastDto = {
  lat: number;
  lon: number;
  elevationM: number;
  source: string;
  attribution: string;
  days: GliderDayDto[];
};

export type WeatherProduct = "glider" | "street-wave";
