import L from 'leaflet'

export const OSM_TILE_URL = 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png'

export const SHARED_LEAFLET_MAP_OPTIONS: Omit<L.MapOptions, 'center' | 'zoom'> = {
  minZoom: 3,
  maxZoom: 19,
  worldCopyJump: true,
  zoomControl: true,
  attributionControl: true,
  wheelPxPerZoomLevel: 120,
  wheelDebounceTime: 60,
  zoomSnap: 1,
  zoomDelta: 1,
  bounceAtZoomLimits: false,
}

export const OSM_TILE_OPTIONS: L.TileLayerOptions = {
  minZoom: 3,
  maxZoom: 19,
  keepBuffer: 4,
  updateWhenZooming: true,
}

/**
 * Observe container dimension changes and invalidate Leaflet size cleanly
 * without interrupting active zoom animations.
 */
export function observeMapResize(container: HTMLElement, map: L.Map): () => void {
  let lastWidth = container.clientWidth
  let lastHeight = container.clientHeight
  let rafId: number | null = null

  const resizeObserver = new ResizeObserver(() => {
    const nextWidth = container.clientWidth
    const nextHeight = container.clientHeight
    if (nextWidth === lastWidth && nextHeight === lastHeight) return
    lastWidth = nextWidth
    lastHeight = nextHeight
    if (rafId !== null) cancelAnimationFrame(rafId)
    rafId = requestAnimationFrame(() => {
      map.invalidateSize({ pan: false })
    })
  })

  resizeObserver.observe(container)

  return () => {
    if (rafId !== null) cancelAnimationFrame(rafId)
    resizeObserver.disconnect()
  }
}
