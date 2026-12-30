/** Only call with an authenticated Real venue, never a Game stadium label. */
export type VerifiedStadiumLocation = {
  verified: boolean; name: string; city?: string | null; country?: string | null
  placeId?: string | null; coordinates?: { latitude: number; longitude: number } | null
}

export function stadiumMapsUrl(venue: VerifiedStadiumLocation | null | undefined): string | null {
  if (!venue?.verified || !venue.name.trim() || venue.name.length > 160) return null
  const url = new URL('https://www.google.com/maps/search/')
  url.searchParams.set('api', '1')
  if (venue.placeId && /^[A-Za-z0-9_-]{10,256}$/.test(venue.placeId)) {
    url.searchParams.set('query', venue.name.trim())
    url.searchParams.set('query_place_id', venue.placeId)
  } else if (venue.coordinates && Number.isFinite(venue.coordinates.latitude) && Number.isFinite(venue.coordinates.longitude) &&
    Math.abs(venue.coordinates.latitude) <= 90 && Math.abs(venue.coordinates.longitude) <= 180) {
    url.searchParams.set('query', `${venue.coordinates.latitude},${venue.coordinates.longitude}`)
  } else if (venue.city?.trim() && venue.country?.trim() && venue.city.length <= 160 && venue.country.length <= 100) {
    url.searchParams.set('query', [venue.name, venue.city, venue.country].map(s => s.trim()).join(', '))
  } else return null
  return url.href
}
