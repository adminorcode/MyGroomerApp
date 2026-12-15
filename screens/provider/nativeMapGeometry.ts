// Geometria do mapa nativo (MapLibre), separada do componente para poder ser testada sem React Native.

const EARTH_RADIUS_M = 6371008.8

// Telas de celular têm densidade alta: usa os tiles @2x, como a web faz quando devicePixelRatio > 1.
export function retinaTiles(tileUrl: string) {
  return tileUrl.replace('.png?', '@2x.png?')
}

// Polígono que aproxima o círculo do raio de atendimento: o MapLibre não desenha círculo em metros.
export function radiusPolygon(
  latitude: number,
  longitude: number,
  radiusKm: number,
  steps = 64,
): GeoJSON.Feature<GeoJSON.Polygon> {
  const distance = (radiusKm * 1000) / EARTH_RADIUS_M
  const lat1 = (latitude * Math.PI) / 180
  const lng1 = (longitude * Math.PI) / 180
  const ring: GeoJSON.Position[] = []
  for (let i = 0; i < steps; i++) {
    const bearing = (i / steps) * 2 * Math.PI
    const lat2 = Math.asin(
      Math.sin(lat1) * Math.cos(distance) + Math.cos(lat1) * Math.sin(distance) * Math.cos(bearing),
    )
    const lng2 = lng1 + Math.atan2(
      Math.sin(bearing) * Math.sin(distance) * Math.cos(lat1),
      Math.cos(distance) - Math.sin(lat1) * Math.sin(lat2),
    )
    ring.push([(lng2 * 180) / Math.PI, (lat2 * 180) / Math.PI])
  }
  // GeoJSON exige o primeiro e o último ponto idênticos.
  ring.push(ring[0])
  return { type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [ring] } }
}
