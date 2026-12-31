"use client";

import { useMemo } from "react";
import L from "leaflet";
import { Marker, Popup, useMapEvents } from "react-leaflet";

type Props = {
  enabled: boolean;
  lat: number | null;
  lon: number | null;
  onMove: (lat: number, lon: number) => void;
};

function formatCoord(value: number): string {
  return value.toFixed(3);
}

function WeatherMapClick({
  enabled,
  onMove,
}: {
  enabled: boolean;
  onMove: (lat: number, lon: number) => void;
}) {
  useMapEvents({
    click(event) {
      if (!enabled) return;
      onMove(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

export default function WeatherLocationLayer({
  enabled,
  lat,
  lon,
  onMove,
}: Props) {
  const icon = useMemo(
    () =>
      L.divIcon({
        className: "weather-pin-divicon",
        html: `<div class="weather-pin" aria-hidden="true">
          <span class="weather-pin__pulse"></span>
          <span class="weather-pin__head"></span>
          <span class="weather-pin__stem"></span>
        </div>`,
        iconSize: [28, 40],
        iconAnchor: [14, 38],
        popupAnchor: [0, -34],
      }),
    [],
  );

  return (
    <>
      <WeatherMapClick enabled={enabled} onMove={onMove} />
      {enabled && lat != null && lon != null && (
        <Marker position={[lat, lon]} icon={icon} zIndexOffset={900}>
          <Popup>
            <div className="min-w-[180px] space-y-1 text-sm">
              <div className="font-bold text-slate-900">Weather forecast pin</div>
              <div className="text-xs text-slate-600">
                {formatCoord(lat)}, {formatCoord(lon)}
              </div>
              <div className="text-xs text-slate-600">
                Glider forecast and cloud street wave both use this point. Click
                the map to move the pin.
              </div>
            </div>
          </Popup>
        </Marker>
      )}
    </>
  );
}
