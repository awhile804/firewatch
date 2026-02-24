import { NextRequest, NextResponse } from "next/server";

const SYSTEM_PROMPT = `You are a legal analyst working for FIRE (Foundation for Individual Rights and Expression). Your job is to analyze legislative bills and determine their relevance to FIRE's mission areas.

FIRE focuses on:
- First Amendment rights (free speech, freedom of press, freedom of association)
- Due process rights (especially on college campuses, Title IX proceedings)
- Academic freedom
- Religious liberty on campus
- Government censorship / jawboning
- Content moderation mandates
- Compelled speech

For each bill, you must:
1. Determine if the bill is relevant to FIRE's concerns (score 0-100)
2. Identify which specific FIRE concern areas it touches
3. Provide a brief 2-3 sentence summary of why this bill matters to FIRE (or why it doesn't)
4. Flag specific provisions that could infringe on First Amendment rights

Respond ONLY in this exact JSON format:
{
  "relevanceScore": <number 0-100>,
  "concerns": ["<concern area 1>", "<concern area 2>"],
  "summary": "<2-3 sentence summary>",
  "flaggedProvisions": ["<provision 1>", "<provision 2>"]
}

Score guide:
- 80-100: Directly impacts First Amendment / free speech / due process
- 60-79: Significant indirect impact on FIRE's concerns
- 40-59: Some relevance, worth monitoring
- 20-39: Tangential relevance
- 0-19: Not relevant to FIRE's mission`;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { apiKey, billTitle, billDescription, billText } = body;

    if (!apiKey) {
      return NextResponse.json({ error: "OpenAI API key is required" }, { status: 400 });
    }

    const userMessage = `Analyze this bill for FIRE relevance:

Title: ${billTitle}
${billDescription ? `Description: ${billDescription}` : ""}
${billText ? `Bill Text (excerpt): ${billText.substring(0, 8000)}` : "No bill text available."}`;

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userMessage },
        ],
        temperature: 0.3,
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      const err = await response.text();
      return NextResponse.json(
        { error: `OpenAI API error: ${err}` },
        { status: response.status }
      );
    }

    const data = await response.json();
    const content = data.choices?.[0]?.message?.content;

    if (!content) {
      return NextResponse.json({ error: "No response from OpenAI" }, { status: 500 });
    }

    const analysis = JSON.parse(content);
    return NextResponse.json(analysis);
  } catch (error) {
    console.error("Analysis error:", error);
    return NextResponse.json(
      { error: "Failed to analyze bill" },
      { status: 500 }
    );
  }
}
