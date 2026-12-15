import { useMemo } from 'react'
import { View } from 'react-native'
import Svg, { Circle as SvgCircle, Path } from 'react-native-svg'
import { Camera, GeoJSONSource, Layer, Map, Marker, type StyleSpecification } from '@maplibre/maplibre-react-native'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { ServiceLocationMapProps, zoomForRadius } from './locationMapFrame'
import { radiusPolygon, retinaTiles } from './nativeMapGeometry'

// Mapa nativo com MapLibre e os mesmos tiles da Geoapify usados na web
// (ServiceLocationMap.web.tsx, Leaflet). Sem Google Maps: nenhum SDK ou chave do Google.

const MAP_HEIGHT = 240
const ATTRIBUTION = '© Geoapify © OpenMapTiles © OpenStreetMap'

export default function ServiceLocationMap({ latitude, longitude, radiusKm, label, tileUrl, onPick }: ServiceLocationMapProps) {
  const { colors, radius } = useMGTheme()
  // CMP-16 / DS §12: pino em action.primary, cobertura em teal; sem HEX literal (CMP-21).
  const pin = colors.action.primary
  const area = colors.action.link
  const halo = colors.surface.default
  const ground = colors.surface.band

  const mapStyle = useMemo<StyleSpecification>(() => ({
    version: 8,
    sources: {
      geoapify: {
        type: 'raster',
        tiles: [retinaTiles(tileUrl)],
        tileSize: 256,
        maxzoom: 20,
        attribution: ATTRIBUTION,
      },
    },
    layers: [
      { id: 'ground', type: 'background', paint: { 'background-color': ground } },
      { id: 'tiles', type: 'raster', source: 'geoapify' },
    ],
  }), [tileUrl, ground])

  const zoom = zoomForRadius(latitude, radiusKm)
  const coverage = useMemo(
    () => (radiusKm != null && radiusKm > 0 ? radiusPolygon(latitude, longitude, radiusKm) : null),
    [latitude, longitude, radiusKm],
  )

  return (
    <View
      style={{ height: MAP_HEIGHT, width: '100%', borderRadius: radius.lg, overflow: 'hidden' }}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label}
    >
      <Map
        style={{ flex: 1 }}
        mapStyle={mapStyle}
        attribution
        logo={false}
        compass={false}
        touchRotate={false}
        touchPitch={false}
        onPress={onPick ? event => {
          const [lng, lat] = event.nativeEvent.lngLat
          onPick(lat, lng)
        } : undefined}
      >
        <Camera
          initialViewState={{ center: [longitude, latitude], zoom }}
          center={[longitude, latitude]}
          zoom={zoom}
          duration={0}
        />
        {coverage ? (
          <GeoJSONSource id="coverage" data={coverage}>
            <Layer id="coverage-fill" type="fill" paint={{ 'fill-color': area, 'fill-opacity': 0.16 }} />
            <Layer id="coverage-line" type="line" paint={{ 'line-color': area, 'line-width': 2, 'line-dasharray': [3, 2.5] }} />
          </GeoJSONSource>
        ) : null}
        <Marker id="pin" lngLat={[longitude, latitude]} anchor="bottom">
          <Svg width={28} height={36} viewBox="0 0 28 36">
            <Path fill={pin} d="M14 1C7 1 1.5 6.4 1.5 13.2 1.5 22.2 14 35 14 35s12.5-12.8 12.5-21.8C26.5 6.4 21 1 14 1z" />
            <SvgCircle cx={14} cy={13} r={4.5} fill={halo} />
          </Svg>
        </Marker>
      </Map>
    </View>
  )
}
