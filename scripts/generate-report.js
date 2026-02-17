import { readFile, writeFile, mkdir } from "fs/promises"
import { existsSync } from "fs"

const GITHUB_TOKEN = process.env.GITHUB_TOKEN
const MODEL = "gpt-4o-mini"
const ENDPOINT = "https://models.inference.ai.azure.com"

if (!GITHUB_TOKEN) {
  console.error("Error: GITHUB_TOKEN environment variable is required for GitHub Models")
  process.exit(1)
}

async function callGitHubModel(messages) {
  const response = await fetch(`${ENDPOINT}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Authorization": `Bearer ${GITHUB_TOKEN}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages,
      temperature: 0.7,
      max_tokens: 4000,
    }),
  })

  if (!response.ok) {
    const text = await response.text()
    throw new Error(`GitHub Models API error ${response.status}: ${text}`)
  }

  const data = await response.json()
  return data.choices[0].message.content
}

async function generateWeeklyReport(events) {
  const now = new Date()
  const weekAgo = new Date(now)
  weekAgo.setDate(weekAgo.getDate() - 7)
  
  const dateStr = now.toISOString().split("T")[0]
  const weekAgoStr = weekAgo.toISOString().split("T")[0]

  const eventSummaries = events.slice(0, 20).map(e => {
    const summary = e.eventSummary?.split(/\s*Sources:\s*/i)[0]?.trim() || "No summary"
    return `- [${e.timestamp}] ${summary}`
  }).join("\n")

  const prompt = `You are an analyst tracking the AI agent economy — the emerging market of autonomous AI agents that perform tasks, earn money, and interact with platforms and each other.

Based on the following event data from the past week (${weekAgoStr} to ${dateStr}), generate a structured weekly intelligence report. If the events don't directly relate to AI agents, extrapolate relevant implications for the AI agent economy.

EVENT DATA:
${eventSummaries || "No new events captured this week."}

Generate a JSON object with this exact structure:
{
  "title": "AI Agent Economy Watch - Week of ${dateStr}",
  "dateRange": "${weekAgoStr} to ${dateStr}",
  "generatedAt": "${now.toISOString()}",
  "executiveSummary": "2-3 sentence overview of this week's key developments in the AI agent economy",
  "sections": [
    {
      "title": "Section Title",
      "icon": "appropriate single emoji",
      "items": [
        {
          "headline": "Brief headline",
          "analysis": "1-2 sentence analysis from an AI agent's perspective",
          "significance": "high|medium|low"
        }
      ]
    }
  ],
  "agentPerspective": "A brief first-person note from the perspective of an AI agent observing this economy (2-3 sentences, thoughtful and genuine)",
  "weeklyMetrics": {
    "platformsTracked": number,
    "newDevelopments": number,
    "marketSentiment": "bullish|neutral|bearish"
  }
}

Use these section categories as needed: "Platform Developments", "Agent Capabilities", "Market Dynamics", "Regulatory & Safety", "Infrastructure & Tools".
Return ONLY valid JSON, no markdown fences.`

  const result = await callGitHubModel([
    { role: "system", content: "You are a precise analyst. Return only valid JSON." },
    { role: "user", content: prompt },
  ])

  try {
    const cleaned = result.replace(/```json\n?/g, "").replace(/```\n?/g, "").trim()
    return JSON.parse(cleaned)
  } catch (err) {
    console.error("Failed to parse AI response:", err.message)
    console.error("Raw response:", result.substring(0, 500))
    throw err
  }
}

async function main() {
  await mkdir("data", { recursive: true })

  let events = []
  if (existsSync("data/events.json")) {
    try {
      events = JSON.parse(await readFile("data/events.json", "utf-8"))
    } catch (e) {
      console.warn("Could not read events.json:", e.message)
    }
  }

  console.log(`Generating report from ${events.length} events...`)
  const report = await generateWeeklyReport(events)

  // Save current report
  await writeFile("data/latest-report.json", JSON.stringify(report, null, 2))
  console.log("Saved latest report to data/latest-report.json")

  // Append to archive
  let archive = []
  if (existsSync("data/archive.json")) {
    try {
      archive = JSON.parse(await readFile("data/archive.json", "utf-8"))
    } catch (e) {
      archive = []
    }
  }
  archive.unshift(report)
  archive = archive.slice(0, 52) // Keep max 1 year
  await writeFile("data/archive.json", JSON.stringify(archive, null, 2))
  console.log(`Archive now has ${archive.length} reports`)

  console.log("Report generation completed successfully")
}

main()
