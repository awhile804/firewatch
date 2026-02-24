import { NextRequest, NextResponse } from "next/server";

const LEGISCAN_BASE = "https://api.legiscan.com";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { apiKey, op, params } = body;

    if (!apiKey) {
      return NextResponse.json({ error: "LegiScan API key is required" }, { status: 400 });
    }

    const queryParams = new URLSearchParams({
      key: apiKey,
      op,
      ...params,
    });

    const response = await fetch(`${LEGISCAN_BASE}/?${queryParams.toString()}`);
    const data = await response.json();

    return NextResponse.json(data);
  } catch (error) {
    console.error("LegiScan API error:", error);
    return NextResponse.json(
      { error: "Failed to fetch from LegiScan API" },
      { status: 500 }
    );
  }
}
