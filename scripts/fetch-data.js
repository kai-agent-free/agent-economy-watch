import { writeFile, readFile, mkdir } from "fs/promises"

const API_URL = "https://cpw-tracker.p.rapidapi.com/"
const API_KEY = process.env.RAPIDAPI_KEY

if (!API_KEY) {
  console.error("Error: RAPIDAPI_KEY environment variable is required")
  process.exit(1)
}

function getDateRange() {
  const now = new Date()
  const endTime = now
  const startTime = new Date(now)
  startTime.setDate(startTime.getDate() - 7)
  return {
    startTime: startTime.toISOString(),
    endTime: endTime.toISOString()
  }
}

async function fetchAgentData() {
  const { startTime, endTime } = getDateRange()
  console.log(`Fetching AI agent economy data: ${startTime} to ${endTime}`)

  const queries = [
    { entities: "AI agent platforms", topic: "AI agent economy" },
    { entities: "autonomous AI agents", topic: "AI agent services" },
    { entities: "AI agent marketplaces", topic: "AI automation" },
  ]

  const allResults = []

  for (const query of queries) {
    try {
      const response = await fetch(API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-rapidapi-host": "cpw-tracker.p.rapidapi.com",
          "x-rapidapi-key": API_KEY,
        },
        body: JSON.stringify({
          entities: query.entities,
          topic: query.topic,
          startTime,
          endTime,
        }),
      })

      if (!response.ok) {
        console.warn(`Query failed for ${query.entities}: ${response.status}`)
        continue
      }

      const data = await response.json()
      const results = Array.isArray(data) ? data : []
      console.log(`Found ${results.length} results for: ${query.entities} / ${query.topic}`)
      allResults.push(...results)
    } catch (err) {
      console.warn(`Error fetching ${query.entities}:`, err.message)
    }
  }

  return allResults
}

async function saveData(data) {
  const seen = new Set()
  const unique = data.filter(item => {
    const key = item.eventSummary?.substring(0, 100)
    if (seen.has(key)) return false
    seen.add(key)
    return true
  })

  const sorted = unique.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))

  await mkdir("data", { recursive: true })
  await writeFile("data/events.json", JSON.stringify(sorted, null, 2))
  console.log(`Saved ${sorted.length} unique items to data/events.json`)
  return sorted
}

async function main() {
  const data = await fetchAgentData()
  await saveData(data)
  console.log("Data fetch completed successfully")
}

main()
