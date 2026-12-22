import { View } from 'react-native'
import { MGText } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { PublicProfileArea } from '../../types/provider.types'
import { areaRadiusLabel } from '../../utils/publicProfile'
import { areaKey, areaLabel, cityLabel } from '../../utils/serviceArea'

type Props = {
  area: PublicProfileArea
  backgroundColor: string
  titleColor?: string
}

/** Plano 038: área que o tutor vê. Raio (se ligado), bairro e cidade da base e inclusões; nunca rua nem exclusões. */
export default function PublicAreaSummary({ area, backgroundColor, titleColor }: Props) {
  const { radius, space } = useMGTheme()
  const city = area.city && area.state ? cityLabel(area.city, area.state) : area.city
  const base = [area.district, city].filter(Boolean).join(', ')
  const heading = titleColor ? { color: titleColor } : undefined
  return (
    <View testID="public-area" style={{ gap: space[2], padding: space[3], borderRadius: radius.md, backgroundColor }}>
      {area.radius_km != null || base ? (
        <View style={{ gap: space[0.5] }}>
          {area.radius_km != null ? <MGText variant="title" style={heading}>{areaRadiusLabel(area.radius_km)}</MGText> : null}
          {base ? <MGText variant="body">{area.radius_km != null ? base : `Base em ${base}`}</MGText> : null}
        </View>
      ) : null}
      {area.included.length ? (
        <View style={{ gap: space[0.5] }}>
          <MGText variant="label">{area.radius_km != null ? 'Também atende' : 'Atende em'}</MGText>
          {area.included.map(place => <MGText key={areaKey(place)} variant="body">{areaLabel(place)}</MGText>)}
        </View>
      ) : null}
    </View>
  )
}
