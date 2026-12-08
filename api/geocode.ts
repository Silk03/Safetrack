import type { IncomingMessage, ServerResponse } from 'node:http'

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'GET') {
    res.statusCode = 405
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'Method not allowed' }))
    return
  }

  const url = new URL(req.url || '/api/geocode', 'https://safe-track-taupe.vercel.app')
  const query = (url.searchParams.get('q') || '').trim()

  if (query.length < 2 || query.length > 120) {
    res.statusCode = 400
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'Query must be between 2 and 120 characters' }))
    return
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 5000)

  try {
    const upstream = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(query)}`,
      {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'SafeTrack/1.0 (https://safe-track-taupe.vercel.app)',
        },
        signal: controller.signal,
      },
    )

    if (!upstream.ok) {
      res.statusCode = upstream.status === 429 ? 429 : 502
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ error: `Geocoding upstream error (${upstream.status})` }))
      return
    }

    const data = await upstream.json()
    res.statusCode = 200
    res.setHeader('Content-Type', 'application/json')
    res.setHeader('Cache-Control', 'public, max-age=300')
    res.end(JSON.stringify(data))
  } catch {
    res.statusCode = 504
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ error: 'Place search timed out' }))
  } finally {
    clearTimeout(timer)
  }
}
