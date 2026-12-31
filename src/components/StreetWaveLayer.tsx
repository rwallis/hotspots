"use client";

import { Fragment } from "react";
import { CircleMarker, Polyline, Popup, useMapEvents } from "react-leaflet";
import {
  reachabilityLabel,
  verdictColor,
  verdictLabel,
} from "@/lib/forecast/streetWave";
import type { StreetWavePointDto } from "@/lib/forecast/types";

type Props = {
  enabled: boolean;
  points: StreetWavePointDto[];
  onSelectPoint?: (lat: number, lon: number) => void;
};

function offsetPoint(
  lat: number,
  lon: number,
  headingDeg: number,
  distanceKm: number,
): [number, number] {
  const heading = (headingDeg * Math.PI) / 180;
  const dLat = (distanceKm / 110.54) * Math.cos(heading);
  const dLon =
    (distanceKm / (111.32 * Math.cos((lat * Math.PI) / 180))) * Math.sin(heading);
  return [lat + dLat, lon + dLon];
}

function MapClickHandler({
  enabled,
  onSelectPoint,
}: {
  enabled: boolean;
  onSelectPoint?: (lat: number, lon: number) => void;
}) {
  useMapEvents({
    click(event) {
      if (!enabled) return;
      onSelectPoint?.(event.latlng.lat, event.latlng.lng);
    },
  });
  return null;
}

export default function StreetWaveLayer({
  enabled,
  points,
  onSelectPoint,
}: Props) {
  if (!enabled) return null;

  return (
    <>
      <MapClickHandler enabled={enabled} onSelectPoint={onSelectPoint} />
      {points.map((point) => {
        const color = verdictColor(point.score.verdict);
        const heading = point.score.streetHeadingDeg;
        const showStreet =
          heading != null &&
          point.score.verdict !== "unlikely";
        const start = showStreet
          ? offsetPoint(point.lat, point.lon, heading, 8)
          : null;
        const end = showStreet
          ? offsetPoint(point.lat, point.lon, heading + 180, 8)
          : null;

        return (
          <Fragment key={`${point.lat}-${point.lon}`}>
            {start && end && (
              <Polyline
                positions={[start, end]}
                pathOptions={{
                  color,
                  weight: 3,
                  opacity: 0.8,
                }}
              />
            )}
            <CircleMarker
              center={[point.lat, point.lon]}
              radius={11}
              pathOptions={{
                color,
                fillColor: color,
                fillOpacity: 0.45,
                weight: 2,
              }}
              eventHandlers={{
                click: () => onSelectPoint?.(point.lat, point.lon),
              }}
            >
              <Popup>
                <div className="min-w-[200px] space-y-1 text-sm">
                  <div className="font-bold text-slate-900">
                    {verdictLabel(point.score.verdict)}
                  </div>
                  <div className="text-xs text-slate-600">{point.score.summary}</div>
                  <div className="text-xs text-slate-600">
                    Reachability: {reachabilityLabel(point.score.reachability)}
                  </div>
                </div>
              </Popup>
            </CircleMarker>
          </Fragment>
        );
      })}
    </>
  );
}
