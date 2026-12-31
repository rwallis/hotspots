import { NextResponse } from "next/server";
import { fetchStreetWaveDays } from "@/lib/forecast/openMeteo";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const lat = Number(searchParams.get("lat"));
  const lon = Number(searchParams.get("lon"));

  if (!Number.isFinite(lat) || !Number.isFinite(lon) || lat < -90 || lat > 90) {
    return NextResponse.json(
      { error: "Invalid lat/lon." },
      { status: 400 },
    );
  }

  try {
    const forecast = await fetchStreetWaveDays(lat, lon);
    return NextResponse.json(forecast);
  } catch (error) {
    console.error("street-wave point forecast error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to load point forecast",
      },
      { status: 502 },
    );
  }
}
