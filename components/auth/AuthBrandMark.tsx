import { View } from 'react-native'
import { SvgXml } from 'react-native-svg'
import { motif17 } from '../../assets/reference/motifs'
import { APP_NAME } from '../../constants/brand'
import { MGText } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'

type Props = {
  /** `row`: marca compacta no topo da faixa (Login, Verificação). `stacked`: boas-vindas. */
  layout?: 'row' | 'stacked'
}

/**
 * Plano 055: logotipo branco sobre a faixa rosa. Símbolo rosa em quadro branco e o nome
 * em Nunito 800 branco (5,31:1 sobre `action.primary`).
 */
export default function AuthBrandMark({ layout = 'row' }: Props) {
  const { colors, space, radius } = useMGTheme()
  const stacked = layout === 'stacked'
  const tile = stacked ? space[12] + space[2] : space[6] + space[1]
  const symbol = motif17.replaceAll('#FFFFFF', colors.action.primary).replace('stroke-width="6"', 'stroke-width="14"')
  return (
    <View
      testID="auth-brand"
      style={{ flexDirection: stacked ? 'column' : 'row', alignItems: 'center', gap: space[2] }}
    >
      <View
        aria-hidden
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: tile, height: tile, borderRadius: stacked ? radius.lg : radius.sm * 2, backgroundColor: colors.surface.default, alignItems: 'center', justifyContent: 'center' }}
      >
        <SvgXml testID="auth-brand-symbol" xml={symbol} width={tile * 0.72} height={tile * 0.72} />
      </View>
      <MGText variant="subheading" color="inverse" numberOfLines={1}>
        {APP_NAME}
      </MGText>
    </View>
  )
}
