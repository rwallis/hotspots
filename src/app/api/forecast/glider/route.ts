import { NextResponse } from "next/server";
import { fetchGliderForecast } from "@/lib/forecast/gliderOpenMeteo";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get("lat"));
  const lon = Number(searchParams.get("lon"));

  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    lat < -90 ||
    lat > 90 ||
    lon < -180 ||
    lon > 180
  ) {
    return NextResponse.json({ error: "Invalid lat/lon." }, { status: 400 });
  }

  try {
    const forecast = await fetchGliderForecast(lat, lon);
    return NextResponse.json(forecast);
  } catch (error) {
    console.error("glider forecast error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to load glider forecast",
      },
      { status: 502 },
    );
  }
}
