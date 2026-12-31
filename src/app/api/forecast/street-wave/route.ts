import { NextResponse } from "next/server";
import { fetchStreetWaveGrid } from "@/lib/forecast/openMeteo";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const north = Number(searchParams.get("north"));
  const south = Number(searchParams.get("south"));
  const east = Number(searchParams.get("east"));
  const west = Number(searchParams.get("west"));
  const hour = searchParams.get("hour");

  if (
    !Number.isFinite(north) ||
    !Number.isFinite(south) ||
    !Number.isFinite(east) ||
    !Number.isFinite(west) ||
    north <= south ||
    east <= west
  ) {
    return NextResponse.json(
      { error: "Invalid bounds. Provide north, south, east, and west." },
      { status: 400 },
    );
  }

  try {
    const forecast = await fetchStreetWaveGrid({
      north,
      south,
      east,
      west,
      hour,
    });
    return NextResponse.json(forecast);
  } catch (error) {
    console.error("street-wave forecast error:", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Failed to load street-wave forecast",
      },
      { status: 502 },
    );
  }
}
