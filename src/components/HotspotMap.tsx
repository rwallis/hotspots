"use client";

import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import "leaflet/dist/leaflet.css";
import { Circle, CircleMarker, MapContainer, Popup, TileLayer, useMap, useMapEvents } from "react-leaflet";
import HotspotThermalsList from "@/components/HotspotThermalsList";
import OgnLiveLayer from "@/components/OgnLiveLayer";
import StreetWaveLayer from "@/components/StreetWaveLayer";
import WeatherLocationLayer from "@/components/WeatherLocationLayer";
import WeatherPanel from "@/components/WeatherPanel";
import { boundsFromLeaflet } from "@/lib/ogn/bounds";
import type {
  GliderForecastDto,
  StreetWaveDaysDto,
  StreetWaveForecastDto,
  WeatherProduct,
} from "@/lib/forecast/types";
import type { HotspotDto } from "@/types";

type Props = {
  hotspots: HotspotDto[];
  initialView?: [number, number, number];
  fullHeight?: boolean;
  darkChrome?: boolean;
  selectedHotspotId?: string | null;
  onSelectHotspot?: (id: string | null) => void;
  filterYear?: string;
  hotspotOptions?: ReactNode;
};

type BaseLayer = "street" | "satellite" | "topo" | "dark" | "sectional";

const LAYER_LABELS: Record<BaseLayer, string> = {
  street: "Street",
  satellite: "Sat",
  topo: "Topo",
  dark: "Dark",
  sectional: "Sect",
};

function MapResize() {
  const map = useMap();
  useEffect(() => {
    const resize = () => map.invalidateSize();
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [map]);
  return null;
}

function MapCenterBinder({
  onCenter,
}: {
  onCenter: (lat: number, lon: number) => void;
}) {
  const map = useMap();
  const report = useCallback(() => {
    const center = map.getCenter();
    onCenter(center.lat, center.lng);
  }, [map, onCenter]);

  useMapEvents({
    moveend: report,
  });

  useEffect(() => {
    report();
  }, [report]);

  return null;
}

function MapLocate({
  requestId,
  onLocated,
  onError,
}: {
  requestId: number;
  onLocated: (lat: number, lon: number) => void;
  onError: (message: string) => void;
}) {
  const map = useMap();

  useEffect(() => {
    if (!requestId) return;
    if (!navigator.geolocation) {
      onError("Location is not available in this browser.");
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lon = position.coords.longitude;
        map.flyTo([lat, lon], Math.max(map.getZoom(), 12), { duration: 0.8 });
        onLocated(lat, lon);
      },
      (error) => {
        if (error.code === error.PERMISSION_DENIED) {
          onError("Location permission was denied.");
          return;
        }
        if (error.code === error.TIMEOUT) {
          onError("Location request timed out.");
          return;
        }
        onError("Could not read your location.");
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 15000 },
    );
  }, [map, onError, onLocated, requestId]);

  return null;
}

function ForecastBinder({
  enabled,
  hour,
  onForecast,
  onError,
  onLoading,
}: {
  enabled: boolean;
  hour: string;
  onForecast: (forecast: StreetWaveForecastDto) => void;
  onError: (message: string | null) => void;
  onLoading: (loading: boolean) => void;
}) {
  const map = useMap();

  const load = useCallback(async () => {
    if (!enabled) return;
    const bounds = boundsFromLeaflet(map);
    if (!bounds) return;
    onLoading(true);
    onError(null);
    try {
      const params = new URLSearchParams({
        north: String(bounds.north),
        south: String(bounds.south),
        east: String(bounds.east),
        west: String(bounds.west),
      });
      if (hour) params.set("hour", hour);
      const response = await fetch(`/api/forecast/street-wave?${params.toString()}`, {
        cache: "no-store",
      });
      const payload = (await response.json()) as StreetWaveForecastDto & {
        error?: string;
      };
      if (!response.ok) {
        throw new Error(payload.error ?? "Failed to load forecast");
      }
      onForecast(payload);
    } catch (error) {
      onError(error instanceof Error ? error.message : "Failed to load forecast");
    } finally {
      onLoading(false);
    }
  }, [enabled, hour, map, onError, onForecast, onLoading]);

  useMapEvents({
    moveend: () => {
      void load();
    },
  });

  useEffect(() => {
    void load();
  }, [load]);

  return null;
}

function pilotColor(pilot: string): string {
  const hue = [...pilot].reduce((acc, char) => (acc + char.charCodeAt(0)) % 360, 0);
  return `hsl(${hue} 78% 44%)`;
}

export default function HotspotMap({
  hotspots,
  initialView,
  fullHeight,
  darkChrome = false,
  selectedHotspotId,
  onSelectHotspot,
  filterYear = "all",
  hotspotOptions,
}: Props) {
  const [base, setBase] = useState<BaseLayer>("topo");
  const [showHotspots, setShowHotspots] = useState(true);
  const [hotspotOptionsOpen, setHotspotOptionsOpen] = useState(true);
  const [showLive, setShowLive] = useState(false);
  const [showWeather, setShowWeather] = useState(false);
  const [weatherProduct, setWeatherProduct] = useState<WeatherProduct>("glider");
  const [forecastHour, setForecastHour] = useState("");
  const [forecast, setForecast] = useState<StreetWaveForecastDto | null>(null);
  const [streetForecast, setStreetForecast] = useState<StreetWaveDaysDto | null>(null);
  const [forecastLoading, setForecastLoading] = useState(false);
  const [forecastError, setForecastError] = useState<string | null>(null);
  const [gliderForecast, setGliderForecast] = useState<GliderForecastDto | null>(null);
  const [gliderLoading, setGliderLoading] = useState(false);
  const [gliderError, setGliderError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState("");
  const [mapCenter, setMapCenter] = useState<{ lat: number; lon: number } | null>(null);
  const [weatherLocation, setWeatherLocation] = useState<{
    lat: number;
    lon: number;
  } | null>(null);
  const [controlsOpen, setControlsOpen] = useState(false);
  const [locateRequestId, setLocateRequestId] = useState(0);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const [userLocation, setUserLocation] = useState<{ lat: number; lon: number } | null>(
    null,
  );
  const [liveStatus, setLiveStatus] = useState({
    count: 0,
    loading: false,
    error: null as string | null,
    fetchedAt: null as string | null,
  });

  useEffect(() => {
    setControlsOpen(window.matchMedia("(min-width: 640px)").matches);
  }, []);

  const selected = useMemo(
    () => hotspots.find((hotspot) => hotspot.id === selectedHotspotId) ?? null,
    [hotspots, selectedHotspotId],
  );

  const center = useMemo<[number, number, number]>(() => {
    if (initialView) return initialView;
    if (hotspots.length) {
      const lat =
        hotspots.reduce((sum, hotspot) => sum + hotspot.lat, 0) / hotspots.length;
      const lon =
        hotspots.reduce((sum, hotspot) => sum + hotspot.lon, 0) / hotspots.length;
      return [lat, lon, 9];
    }
    return [30.495, -97.996, 8];
  }, [hotspots, initialView]);

  useEffect(() => {
    if (selectedHotspotId && !selected) {
      onSelectHotspot?.(null);
    }
  }, [selected, selectedHotspotId, onSelectHotspot]);

  const tile = (() => {
    switch (base) {
      case "satellite":
        return {
          url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
          attribution:
            "Tiles © Esri — Sources: Esri, i-cubed, USDA, USGS, AEX, GeoEye, Getmapping, Aerogrid, IGN, IGP, UPR-EGP, and the GIS User Community",
          maxZoom: 19,
        };
      case "topo":
        return {
          url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
          attribution:
            "Map data: © OSM contributors, SRTM | Style: © OpenTopoMap (CC-BY-SA)",
          maxZoom: 17,
        };
      case "dark":
        return {
          url: "https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png",
          attribution: "© OSM contributors © CARTO",
          maxZoom: 19,
        };
      case "sectional":
        return {
          url: "https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png",
          attribution:
            "Map data: © OSM contributors, SRTM | Style: © OpenTopoMap (CC-BY-SA)",
          maxZoom: 17,
        };
      case "street":
      default:
        return {
          url: "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
          attribution: "© OpenStreetMap contributors",
          maxZoom: 19,
        };
    }
  })();

  const handleForecast = useCallback((payload: StreetWaveForecastDto) => {
    setForecast(payload);
    setForecastHour((current) => current || payload.hour);
  }, []);

  const handleCenter = useCallback(
    (lat: number, lon: number) => {
      const next = { lat, lon };
      setMapCenter(next);
      if (showWeather) {
        setWeatherLocation((current) => current ?? next);
      }
    },
    [showWeather],
  );

  const streetWaveActive = showWeather && weatherProduct === "street-wave";
  const forecastLocation = weatherLocation ?? mapCenter;

  const moveWeatherLocation = useCallback((lat: number, lon: number) => {
    setWeatherLocation({ lat, lon });
  }, []);

  useEffect(() => {
    if (!showWeather || !forecastLocation) return;

    let cancelled = false;
    void (async () => {
      setGliderLoading(true);
      setGliderError(null);
      try {
        const params = new URLSearchParams({
          lat: String(forecastLocation.lat),
          lon: String(forecastLocation.lon),
        });
        const response = await fetch(`/api/forecast/glider?${params.toString()}`, {
          cache: "no-store",
        });
        const payload = (await response.json()) as GliderForecastDto & {
          error?: string;
        };
        if (!response.ok) {
          throw new Error(payload.error ?? "Failed to load glider forecast");
        }
        if (cancelled) return;
        setGliderForecast(payload);
        setSelectedDate((current) => current || payload.days[0]?.date || "");
      } catch (error) {
        if (cancelled) return;
        setGliderError(
          error instanceof Error ? error.message : "Failed to load glider forecast",
        );
      } finally {
        if (!cancelled) setGliderLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [forecastLocation, showWeather]);

  useEffect(() => {
    if (!streetWaveActive || !forecastLocation) return;

    let cancelled = false;
    void (async () => {
      setForecastLoading(true);
      setForecastError(null);
      try {
        const params = new URLSearchParams({
          lat: String(forecastLocation.lat),
          lon: String(forecastLocation.lon),
        });
        const response = await fetch(
          `/api/forecast/street-wave/point?${params.toString()}`,
          { cache: "no-store" },
        );
        const payload = (await response.json()) as StreetWaveDaysDto & {
          error?: string;
        };
        if (!response.ok) {
          throw new Error(payload.error ?? "Failed to load street-wave forecast");
        }
        if (cancelled) return;
        setStreetForecast(payload);
        setSelectedDate((current) => current || payload.days[0]?.date || "");
        setForecastHour((current) => {
          if (current) return current;
          const today = payload.days[0];
          return today?.bestHour || today?.hours[0]?.time || "";
        });
      } catch (error) {
        if (cancelled) return;
        setForecastError(
          error instanceof Error
            ? error.message
            : "Failed to load street-wave forecast",
        );
      } finally {
        if (!cancelled) setForecastLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [forecastLocation, streetWaveActive]);

  function selectWeatherProduct(product: WeatherProduct) {
    setWeatherProduct(product);
  }

  function selectStreetDate(date: string, bestHour: string | null) {
    setSelectedDate(date);
    if (bestHour) setForecastHour(bestHour);
  }

  const handleLocated = useCallback((lat: number, lon: number) => {
    setUserLocation({ lat, lon });
    setLocateError(null);
    setLocating(false);
  }, []);

  const handleLocateError = useCallback((message: string) => {
    setLocateError(message);
    setLocating(false);
  }, []);

  function requestUserLocation() {
    setLocating(true);
    setLocateError(null);
    setLocateRequestId((current) => current + 1);
  }

  return (
    <div
      className={
        fullHeight
          ? "relative h-full w-full"
          : "relative h-[70vh] w-full overflow-hidden rounded-2xl border"
      }
    >
      <MapContainer
        center={[center[0], center[1]]}
        zoom={center[2]}
        className="h-full w-full z-0"
        scrollWheelZoom
      >
        <MapResize />
        <MapCenterBinder onCenter={handleCenter} />
        <MapLocate
          requestId={locateRequestId}
          onLocated={handleLocated}
          onError={handleLocateError}
        />
        <TileLayer url={tile.url} attribution={tile.attribution} maxZoom={tile.maxZoom} />
        {base === "sectional" && (
          <TileLayer
            url="https://tiles.arcgis.com/tiles/ssFJjBXIUyZDrSYZ/arcgis/rest/services/VFR_Sectional/MapServer/tile/{z}/{y}/{x}"
            attribution="FAA VFR Sectional"
            minNativeZoom={8}
            maxNativeZoom={12}
            maxZoom={19}
          />
        )}

        <ForecastBinder
          enabled={streetWaveActive}
          hour={forecastHour}
          onForecast={handleForecast}
          onError={setForecastError}
          onLoading={setForecastLoading}
        />
        <StreetWaveLayer
          enabled={streetWaveActive}
          points={forecast?.points ?? []}
          onSelectPoint={moveWeatherLocation}
        />
        <WeatherLocationLayer
          enabled={showWeather}
          lat={forecastLocation?.lat ?? null}
          lon={forecastLocation?.lon ?? null}
          onMove={moveWeatherLocation}
        />

        {userLocation && (
          <CircleMarker
            center={[userLocation.lat, userLocation.lon]}
            radius={8}
            pathOptions={{
              color: "#e0f2fe",
              fillColor: "#0284c7",
              fillOpacity: 0.95,
              weight: 2,
            }}
          >
            <Popup>
              <div className="text-sm font-medium text-slate-900">Your location</div>
            </Popup>
          </CircleMarker>
        )}

        <OgnLiveLayer enabled={showLive} onStatusChange={setLiveStatus} />

        {showHotspots &&
          hotspots.map((hotspot) => {
            const radiusMeters = Math.max(180, 160 * hotspot.avgClimbKts);
            const color = pilotColor(hotspot.pilot);
            const isSelected = hotspot.id === selectedHotspotId;
            return (
              <Circle
                key={hotspot.id}
                center={[hotspot.lat, hotspot.lon]}
                radius={radiusMeters}
                pathOptions={{
                  color,
                  fillColor: color,
                  fillOpacity: isSelected ? 0.55 : 0.32,
                  weight: isSelected ? 3 : 2,
                }}
                eventHandlers={{
                  click: () => onSelectHotspot?.(hotspot.id),
                }}
              />
            );
          })}

        {selected && (
          <Popup
            position={[selected.lat, selected.lon]}
            eventHandlers={{ remove: () => onSelectHotspot?.(null) }}
          >
            <div className="min-w-[220px] max-w-[280px] space-y-1.5 text-sm">
              <div className="text-base font-bold text-slate-900">{selected.name}</div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-bold text-sky-800">
                  {selected.avgClimbKts.toFixed(1)} kt
                </span>
                <span className="text-xs text-slate-500">
                  {selected.count} occurrence{selected.count === 1 ? "" : "s"}
                </span>
              </div>
              {selected.topAltFt != null && (
                <div className="text-xs text-slate-600">
                  <span className="font-medium text-slate-700">Top of lift:</span>{" "}
                  {Math.round(selected.topAltFt).toLocaleString()} ft MSL
                </div>
              )}
              <div className="text-xs text-slate-600">
                <span className="font-medium text-slate-700">Pilots:</span>{" "}
                {selected.pilots.join(", ")}
              </div>
              <div className="text-xs text-slate-600">
                <span className="font-medium text-slate-700">Years:</span>{" "}
                {selected.years.join(", ")}
              </div>
              <HotspotThermalsList
                hotspotId={selected.id}
                year={filterYear}
              />
            </div>
          </Popup>
        )}
      </MapContainer>

      <div className="pointer-events-none absolute inset-x-0 bottom-0 top-0 z-[1000]">
        <WeatherPanel
          open={showWeather}
          product={weatherProduct}
          onProductChange={selectWeatherProduct}
          onClose={() => setShowWeather(false)}
          location={forecastLocation}
          onPinToMapCenter={() => {
            if (mapCenter) setWeatherLocation(mapCenter);
          }}
          gliderLoading={gliderLoading}
          gliderError={gliderError}
          gliderForecast={gliderForecast}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          streetLoading={forecastLoading}
          streetError={forecastError}
          streetForecast={streetForecast}
          hour={forecastHour || forecast?.hour || ""}
          onSelectStreetDate={selectStreetDate}
          onHourChange={setForecastHour}
        />
        <button
          type="button"
          onClick={requestUserLocation}
          disabled={locating}
          className={[
            "pointer-events-auto absolute inline-flex h-10 w-10 items-center justify-center rounded-full border shadow-xl backdrop-blur-md transition",
            darkChrome
              ? "border-slate-700/80 bg-slate-900/95 text-sky-300 hover:bg-slate-800"
              : "border-white/80 bg-white/95 text-sky-700 hover:bg-white",
            locating ? "opacity-70" : "",
            showWeather
              ? "bottom-16 right-3 sm:bottom-auto sm:left-[25.5rem] sm:right-auto sm:top-16"
              : "bottom-10 left-3",
          ].join(" ")}
          aria-label="Center map on my location"
          title="Center map on my location"
        >
          <svg
            viewBox="0 0 24 24"
            className="h-5 w-5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="3" />
            <path d="M12 3v3M12 18v3M3 12h3M18 12h3" />
            <circle cx="12" cy="12" r="8" />
          </svg>
        </button>
        {locateError && (
          <p
            className={[
              "pointer-events-none absolute max-w-[220px] rounded-lg border border-amber-500/30 bg-slate-950/90 px-2 py-1 text-[11px] text-amber-200 shadow-lg",
              showWeather
                ? "bottom-[6.5rem] right-3 sm:bottom-auto sm:left-[25.5rem] sm:right-auto sm:top-[6.75rem]"
                : "bottom-[4.75rem] left-3",
            ].join(" ")}
          >
            {locateError}
          </p>
        )}
        {!controlsOpen && (
          <button
            type="button"
            onClick={() => setControlsOpen(true)}
            className="pointer-events-auto absolute bottom-3 right-3 inline-flex items-center gap-1.5 rounded-full border border-slate-700/80 bg-slate-900/95 px-3.5 py-2 text-xs font-semibold text-slate-100 shadow-xl backdrop-blur-md sm:bottom-auto sm:top-16"
            aria-expanded={false}
            aria-label="Show layers"
          >
            Layers
          </button>
        )}

        <div
          className={[
            "pointer-events-auto absolute bottom-3 right-3 flex max-h-[min(70dvh,560px)] flex-col gap-2 overflow-y-auto sm:top-16 sm:bottom-auto sm:max-h-[calc(100%-5.5rem)]",
            showWeather ? "sm:max-w-[240px]" : "sm:max-w-[260px]",
            controlsOpen ? "flex" : "hidden",
            hotspotOptionsOpen && showHotspots ? "w-[min(100%-1.5rem,280px)]" : "w-[min(100%-1.5rem,220px)]",
          ].join(" ")}
        >
          <div
            className={[
              "rounded-2xl border p-2.5 shadow-xl backdrop-blur-md",
              darkChrome
                ? "border-slate-700/80 bg-slate-900/90 shadow-black/30"
                : "border-white/80 bg-white/95 shadow-slate-900/10",
            ].join(" ")}
          >
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <p
                className={[
                  "text-[10px] font-bold uppercase tracking-wider",
                  darkChrome ? "text-slate-500" : "text-slate-400",
                ].join(" ")}
              >
                Layers
              </p>
              <button
                type="button"
                onClick={() => setControlsOpen(false)}
                className={[
                  "rounded-lg px-2 py-0.5 text-[10px] font-semibold transition",
                  darkChrome
                    ? "text-slate-400 hover:bg-slate-800 hover:text-slate-200"
                    : "text-slate-500 hover:bg-slate-100",
                ].join(" ")}
                aria-expanded={true}
                aria-label="Collapse layers"
              >
                Hide
              </button>
            </div>
            <div className="grid grid-cols-5 gap-1">
              {(["street", "satellite", "topo", "dark", "sectional"] as BaseLayer[]).map((layer) => (
                <button
                  key={layer}
                  type="button"
                  onClick={() => setBase(layer)}
                  className={[
                    "rounded-lg px-1.5 py-1.5 text-[11px] font-semibold transition",
                    base === layer
                      ? darkChrome
                        ? "bg-sky-500 text-slate-950 shadow-sm"
                        : "bg-slate-900 text-white shadow-sm"
                      : darkChrome
                        ? "bg-slate-800 text-slate-300 hover:bg-slate-700"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200",
                  ].join(" ")}
                >
                  {LAYER_LABELS[layer]}
                </button>
              ))}
            </div>

            <div className="mt-2 space-y-1">
              <div className="flex items-center justify-between gap-2 rounded-lg px-1 py-1">
                <label
                  className={[
                    "flex cursor-pointer items-center gap-2 text-xs font-medium",
                    darkChrome ? "text-slate-300" : "text-slate-700",
                  ].join(" ")}
                >
                  <input
                    type="checkbox"
                    checked={showHotspots}
                    onChange={(event) => setShowHotspots(event.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-800 text-sky-500 focus:ring-sky-500/40"
                  />
                  Hotspots
                </label>
                {showHotspots && (
                  <button
                    type="button"
                    onClick={() => setHotspotOptionsOpen((open) => !open)}
                    className="text-[10px] font-semibold text-sky-400 hover:text-sky-300"
                  >
                    {hotspotOptionsOpen ? "Hide options" : "Options"}
                  </button>
                )}
              </div>
              {showHotspots && hotspotOptionsOpen && hotspotOptions}

              <label
                className={[
                  "flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1 text-xs font-medium",
                  darkChrome ? "text-slate-300" : "text-slate-700",
                ].join(" ")}
              >
                <input
                  type="checkbox"
                  checked={showLive}
                  onChange={(event) => setShowLive(event.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-800 text-emerald-500 focus:ring-emerald-500/40"
                />
                Live OGN traffic
              </label>
              <label
                className={[
                  "flex cursor-pointer items-center gap-2 rounded-lg px-1 py-1 text-xs font-medium",
                  darkChrome ? "text-slate-300" : "text-slate-700",
                ].join(" ")}
              >
                <input
                  type="checkbox"
                  checked={showWeather}
                  onChange={(event) => {
                    const enabled = event.target.checked;
                    setShowWeather(enabled);
                    if (enabled && mapCenter) {
                      setWeatherLocation((current) => current ?? mapCenter);
                    }
                  }}
                  className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-800 text-amber-500 focus:ring-amber-500/40"
                />
                Weather forecast
              </label>
            </div>

            {showLive && (
              <>
                <p
                  className={[
                    "px-1 text-[10px] leading-snug",
                    liveStatus.error
                      ? "text-amber-400"
                      : darkChrome
                        ? "text-slate-500"
                        : "text-slate-500",
                  ].join(" ")}
                >
                  {liveStatus.error
                    ? liveStatus.error
                    : liveStatus.loading && liveStatus.count === 0
                      ? "Loading live traffic…"
                      : `${liveStatus.count} glider${liveStatus.count === 1 ? "" : "s"} in view`}
                </p>
                <div
                  className={[
                    "mt-1 flex flex-wrap gap-x-2 gap-y-1 px-1 text-[9px] font-semibold uppercase tracking-wide",
                    darkChrome ? "text-slate-500" : "text-slate-500",
                  ].join(" ")}
                >
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-emerald-700" />
                    Climbing
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-sky-700" />
                    Cruise
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="h-2 w-2 rounded-full bg-orange-700" />
                    Sink
                  </span>
                </div>
              </>
            )}
          </div>

          {(showHotspots && hotspots.length > 0) || showLive ? (
            <div
              className={[
                "rounded-xl border px-3 py-2 text-center text-xs font-medium shadow-lg backdrop-blur-md sm:text-left",
                darkChrome
                  ? "border-slate-700/80 bg-slate-900/85 text-slate-400"
                  : "border-white/80 bg-white/90 text-slate-600",
              ].join(" ")}
            >
              {showHotspots && hotspots.length > 0 && (
                <div>
                  {hotspots.length} hotspot{hotspots.length === 1 ? "" : "s"} on map
                </div>
              )}
              {showLive && (
                <div className={showHotspots && hotspots.length > 0 ? "mt-0.5" : ""}>
                  Live data ©{" "}
                  <a
                    href="https://www.glidernet.org/"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-sky-500 hover:underline"
                  >
                    Open Glider Network
                  </a>
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
