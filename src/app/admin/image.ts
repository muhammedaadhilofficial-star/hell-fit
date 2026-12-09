/**
 * Screenshots are shrunk in the browser before they are sent: the assistant
 * only needs a readable layout, not full-resolution pixels, and a smaller
 * image costs fewer vision tokens.
 */
export async function screenshotToDataUrl(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose a PNG, JPEG or WebP screenshot.')
  if (file.size > 15 * 1024 * 1024) throw new Error('That file is larger than 15 MB. Try a smaller screenshot.')

  let bitmap: ImageBitmap
  try {
    bitmap = await createImageBitmap(file)
  } catch {
    throw new Error('That image could not be read. Try a PNG or JPEG screenshot.')
  }

  const max = 1600
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(bitmap.width * scale))
  canvas.height = Math.max(1, Math.round(bitmap.height * scale))
  const context = canvas.getContext('2d')
  if (!context) throw new Error('This browser cannot prepare that image.')
  context.fillStyle = '#ffffff'
  context.fillRect(0, 0, canvas.width, canvas.height)
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()

  const encoded = canvas.toDataURL('image/jpeg', 0.82)
  if (encoded.length > 3_800_000) throw new Error('That screenshot is too detailed. Try a smaller one.')
  return encoded
}
