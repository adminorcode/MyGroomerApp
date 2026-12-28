import { StyleSheet, Text, TextStyle, useWindowDimensions, View } from 'react-native'
import MGBadge from '../components/MGBadge'
import MGButton from '../components/MGButton'
import MGIcon from '../components/MGIcon'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'

export type ServicePriceBySize = {
  small?: string
  medium?: string
  large?: string
  /** Plano 074: gato tem um valor só, fora dos portes. */
  cat?: string
}

type SizeKey = 'small' | 'medium' | 'large'

const SIZES: { key: SizeKey; label: string; icon: number }[] = [
  { key: 'small', label: 'Pequeno', icon: 14 },
  { key: 'medium', label: 'Médio', icon: 18 },
  { key: 'large', label: 'Grande', icon: 22 },
]

type Props = {
  name: string
  active?: boolean
  /** Resumo antigo da duração; com `durations` a duração vai para cada porte. */
  durationLabel?: string
  durations?: ServicePriceBySize
  typeLabel?: string
  prices?: ServicePriceBySize
  editLabel?: string
  /** Texto visível do botão de edição (o nome acessível segue `editLabel`). */
  editText?: string
  toggleLabel?: string
  onEdit?: () => void
  onToggleActive?: () => void
}

/**
 * Plano 057 (AC-05, canvas G-ServiceMenu): card branco com nome, situação, uma célula
 * por porte (ícone `dog` em três tamanhos, preço em `support.strong` e duração) e as
 * ações pequenas à direita.
 * Plano 074: gato ocupa a própria linha; em tela estreita ou com preço de milhar, os portes também.
 */
export default function ServiceEditorCard({
  name,
  active = true,
  durationLabel,
  durations,
  typeLabel,
  prices,
  editLabel,
  editText = 'Editar',
  toggleLabel,
  onEdit,
  onToggleActive,
}: Props) {
  const { colors, space, radius, fonts, textStyles } = useMGTheme()
  const { width } = useWindowDimensions()
  const showSizes = SIZES.some(size => prices?.[size.key] || durations?.[size.key])
  const showCat = Boolean(prices?.cat || durations?.cat)
  // Três células não cabem em telas estreitas nem com valores de milhar: aí cada porte vira uma linha.
  const stacked = width < 360 || SIZES.some(size => (prices?.[size.key]?.length ?? 0) > 'R$ 100,00'.length)
  const cell = { backgroundColor: colors.surface.canvas, borderRadius: radius.md, paddingVertical: space[2] }
  const priceStyle: TextStyle = {
    color: colors.support.strong,
    fontFamily: fonts.display,
    fontWeight: 'normal',
    fontSize: textStyles.title.fontSize,
    lineHeight: 22,
    fontVariant: ['tabular-nums'],
  }

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: colors.surface.default,
          borderColor: colors.border.subtle,
          borderRadius: radius.lg,
          padding: space[4],
          gap: space[3],
        },
      ]}
    >
      <View style={[styles.header, { gap: space[2] }]}>
        <View style={[styles.titleBlock, { gap: space[0.5] }]}>
          <Text style={{ color: colors.text.primary, fontFamily: fonts.bold, fontWeight: 'normal', fontSize: 18, lineHeight: 24 }}>{name}</Text>
          {typeLabel ? <MGText variant="caption" color="secondary">{typeLabel}</MGText> : null}
        </View>
        <MGBadge label={active ? 'Ativo' : 'Inativo'} tone={active ? 'success' : 'neutral'} />
      </View>
      {showSizes && stacked ? (
        <View style={{ gap: space[2] }}>
          {SIZES.map(size => (
            <ValueRow key={size.key} icon="dog" iconSize={size.icon} label={size.label} price={prices?.[size.key]} duration={durations?.[size.key]} priceStyle={priceStyle} />
          ))}
        </View>
      ) : showSizes ? (
        <View style={[styles.sizes, { gap: space[2] }]}>
          {SIZES.map(size => (
            <View
              key={size.key}
              accessible
              accessibilityLabel={valueLabel(size.label, prices?.[size.key], durations?.[size.key])}
              style={[styles.size, cell, { paddingHorizontal: space[1] }]}
            >
              <View style={[styles.sizeIcon, { height: 24 }]}>
                <MGIcon name="dog" size={size.icon} color={colors.text.secondary} />
              </View>
              <MGText variant="caption" color="secondary">{size.label}</MGText>
              <Text style={priceStyle}>{prices?.[size.key] ?? '—'}</Text>
              {durations?.[size.key] ? <MGText variant="caption" color="secondary">{durations[size.key]}</MGText> : null}
            </View>
          ))}
        </View>
      ) : null}
      {showCat ? (
        <ValueRow icon="cat" iconSize={18} label="Gato" price={prices?.cat} duration={durations?.cat} priceStyle={priceStyle} />
      ) : null}
      {!durations && durationLabel ? (
        <MGText variant="bodySmall" color="secondary">Duração: {durationLabel}</MGText>
      ) : null}
      {onEdit || onToggleActive ? (
        <View style={[styles.actions, { gap: space[2] }]}>
          {onToggleActive ? (
            <MGButton
              label={active ? 'Desativar' : 'Ativar'}
              accessibilityLabel={toggleLabel ?? (active ? 'Desativar' : 'Ativar')}
              variant="tertiary"
              size="sm"
              fullWidth={false}
              onPress={onToggleActive}
            />
          ) : null}
          {onEdit ? (
            <MGButton
              label={editText}
              accessibilityLabel={editLabel ?? editText}
              variant="secondary"
              size="sm"
              fullWidth={false}
              iconLeft={<MGIcon name={editText === 'Editar' ? 'pencil' : 'plus'} size={16} color={colors.action.link} />}
              onPress={onEdit}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  )
}

const valueLabel = (label: string, price?: string, duration?: string) => `${label}: ${price ?? 'sem preço'}${duration ? `, ${duration}` : ''}`

function ValueRow({ icon, iconSize, label, price, duration, priceStyle }: {
  icon: 'dog' | 'cat'
  iconSize: number
  label: string
  price?: string
  duration?: string
  priceStyle: TextStyle
}) {
  const { colors, radius, space } = useMGTheme()
  return (
    <View
      accessible
      accessibilityLabel={valueLabel(label, price, duration)}
      style={[styles.row, { gap: space[2], paddingVertical: space[2], paddingHorizontal: space[3], backgroundColor: colors.surface.canvas, borderRadius: radius.md }]}
    >
      <View style={styles.rowIcon}>
        <MGIcon name={icon} size={iconSize} color={colors.text.secondary} />
      </View>
      <MGText variant="caption" color="secondary" style={styles.titleBlock}>{label}</MGText>
      <Text style={priceStyle}>{price ?? '—'}</Text>
      {duration ? <MGText variant="caption" color="secondary">{duration}</MGText> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    borderWidth: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleBlock: {
    flex: 1,
    minWidth: 0,
  },
  sizes: {
    flexDirection: 'row',
  },
  size: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  rowIcon: {
    width: 22,
    alignItems: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  sizeIcon: {
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    flexWrap: 'wrap',
  },
})
