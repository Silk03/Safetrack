/**
 * SafeTrack QR Export Utilities
 * Provides client-side vector SVG and high-resolution (300+ DPI equivalent)
 * raster PNG exports suitable for physical wristbands, tags, and printing.
 */

/**
 * Downloads an in-DOM SVG element as a standalone .svg file.
 */
export function downloadSvg(svgElementId: string, filename: string): boolean {
  const svgEl = document.getElementById(svgElementId) as SVGSVGElement | null
  if (!svgEl) {
    console.error(`SVG element #${svgElementId} not found`)
    return false
  }

  try {
    // Clone node so we can ensure proper XML namespace attributes
    const clone = svgEl.cloneNode(true) as SVGSVGElement
    if (!clone.getAttribute('xmlns')) {
      clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
    }

    const serializer = new XMLSerializer()
    const svgString = serializer.serializeToString(clone)
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(blob)

    const link = document.createElement('a')
    link.href = url
    link.download = filename.endsWith('.svg') ? filename : `${filename}.svg`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
    return true
  } catch (error) {
    console.error('Failed to download SVG:', error)
    return false
  }
}

/**
 * Renders an in-DOM SVG to an offscreen high-resolution Canvas and triggers a .png download.
 * Scale factor defaults to 4x (approx 1000px+ resolution) for crisp print shop and engraving quality.
 */
export function downloadPng(
  svgElementId: string,
  filename: string,
  scale: number = 4,
): Promise<boolean> {
  return new Promise((resolve) => {
    const svgEl = document.getElementById(svgElementId) as SVGSVGElement | null
    if (!svgEl) {
      console.error(`SVG element #${svgElementId} not found`)
      resolve(false)
      return
    }

    try {
      const clone = svgEl.cloneNode(true) as SVGSVGElement
      if (!clone.getAttribute('xmlns')) {
        clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
      }

      const serializer = new XMLSerializer()
      const svgString = serializer.serializeToString(clone)
      const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' })
      const url = URL.createObjectURL(svgBlob)

      const img = new Image()
      img.onload = () => {
        try {
          const width = (svgEl.clientWidth || 250) * scale
          const height = (svgEl.clientHeight || 250) * scale

          const canvas = document.createElement('canvas')
          canvas.width = width
          canvas.height = height

          const ctx = canvas.getContext('2d')
          if (!ctx) {
            URL.revokeObjectURL(url)
            resolve(false)
            return
          }

          // Fill white background for scan reliability
          ctx.fillStyle = '#ffffff'
          ctx.fillRect(0, 0, width, height)

          // Enable high-quality image smoothing
          ctx.imageSmoothingEnabled = false // Keep QR edges sharp and pixel-crisp
          ctx.drawImage(img, 0, 0, width, height)

          canvas.toBlob(
            (blob) => {
              URL.revokeObjectURL(url)
              if (!blob) {
                resolve(false)
                return
              }

              const pngUrl = URL.createObjectURL(blob)
              const link = document.createElement('a')
              link.href = pngUrl
              link.download = filename.endsWith('.png') ? filename : `${filename}.png`
              document.body.appendChild(link)
              link.click()
              document.body.removeChild(link)
              URL.revokeObjectURL(pngUrl)
              resolve(true)
            },
            'image/png',
            1.0,
          )
        } catch (canvasErr) {
          console.error('Canvas rendering error:', canvasErr)
          URL.revokeObjectURL(url)
          resolve(false)
        }
      }

      img.onerror = (imgErr) => {
        console.error('Image loading error during PNG export:', imgErr)
        URL.revokeObjectURL(url)
        resolve(false)
      }

      img.src = url
    } catch (err) {
      console.error('Failed to initiate PNG export:', err)
      resolve(false)
    }
  })
}
