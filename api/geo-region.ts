import type { IncomingMessage, ServerResponse } from 'node:http'

function readHeader(req: IncomingMessage, name: string): string {
  const raw = req.headers[name]
  if (Array.isArray(raw)) return raw[0] ?? ''
  return typeof raw === 'string' ? raw : ''
}

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  if (req.method !== 'GET') {
    res.statusCode = 405
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ success: false, error: 'Method not allowed' }))
    return
  }

  const lat = Number(readHeader(req, 'x-vercel-ip-latitude'))
  const lng = Number(readHeader(req, 'x-vercel-ip-longitude'))
  const rawCity = readHeader(req, 'x-vercel-ip-city')
  const rawRegion = readHeader(req, 'x-vercel-ip-country-region')

  const decodeLabel = (val: string): string => {
    try {
      return val ? decodeURIComponent(val) : ''
    } catch {
      return val
    }
  }

  res.setHeader('Content-Type', 'application/json')
  res.setHeader('Cache-Control', 'no-store')

  if (Number.isFinite(lat) && Number.isFinite(lng) && (lat !== 0 || lng !== 0)) {
    res.statusCode = 200
    res.end(
      JSON.stringify({
        success: true,
        latitude: lat,
        longitude: lng,
        city: decodeLabel(rawCity) || decodeLabel(rawRegion),
      }),
    )
    return
  }

  res.statusCode = 200
  res.end(JSON.stringify({ success: false }))
}
