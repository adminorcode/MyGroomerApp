import { StyleSheet, Text, View } from 'react-native'
import MGBadge from '../components/MGBadge'
import MGButton from '../components/MGButton'
import MGIcon from '../components/MGIcon'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'

export type ServicePriceBySize = {
  small?: string
  medium?: string
  large?: string
}

type SizeKey = keyof ServicePriceBySize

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
  const showSizes = SIZES.some(size => prices?.[size.key] || durations?.[size.key])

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
      {showSizes ? (
        <View style={[styles.sizes, { gap: space[2] }]}>
          {SIZES.map(size => (
            <View
              key={size.key}
              accessible
              accessibilityLabel={`${size.label}: ${prices?.[size.key] ?? 'sem preço'}${durations?.[size.key] ? `, ${durations[size.key]}` : ''}`}
              style={[styles.size, { backgroundColor: colors.surface.canvas, borderRadius: radius.md, paddingVertical: space[2], paddingHorizontal: space[1] }]}
            >
              <View style={[styles.sizeIcon, { height: 24 }]}>
                <MGIcon name="dog" size={size.icon} color={colors.text.secondary} />
              </View>
              <MGText variant="caption" color="secondary">{size.label}</MGText>
              <Text
                style={{
                  color: colors.support.strong,
                  fontFamily: fonts.display,
                  fontWeight: 'normal',
                  fontSize: textStyles.title.fontSize,
                  lineHeight: 22,
                  fontVariant: ['tabular-nums'],
                }}
              >
                {prices?.[size.key] ?? '—'}
              </Text>
              {durations?.[size.key] ? <MGText variant="caption" color="secondary">{durations[size.key]}</MGText> : null}
            </View>
          ))}
        </View>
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
