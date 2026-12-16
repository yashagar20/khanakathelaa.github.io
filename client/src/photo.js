/** Shrinks a photo in the browser before upload. Redrawing it also drops hidden data such as where it was taken. */
export async function uploadPhoto(file) {
  let pic
  try { pic = await createImageBitmap(file) } catch { throw new Error('This file is not a photo we can read. Try a JPEG or PNG.') }
  const k = Math.min(1, 1400 / Math.max(pic.width, pic.height)), c = document.createElement('canvas')
  c.width = Math.round(pic.width * k); c.height = Math.round(pic.height * k)
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(pic, 0, 0, c.width, c.height)
  const make = (type) => new Promise(r => c.toBlob(r, type, .84))
  let blob = await make('image/webp')
  if (blob?.type !== 'image/webp') blob = await make('image/jpeg') // Safari cannot write WebP
  const res = await fetch('/api/partner/photos', { method: 'POST', headers: { 'Content-Type': blob.type }, body: blob }).catch(() => { throw new Error('You seem to be offline. Try again.') })
  const out = await res.json().catch(() => null)
  if (!res.ok) throw new Error(out?.error ?? 'The photo did not upload. Try again.')
  return out.name
}
