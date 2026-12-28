import { control } from '../tokens'
import { Pressable, StyleSheet, View } from 'react-native'
import { useAuthorizedImage } from '../../hooks/useAuthorizedImage'
import { Pet, petSizeLabel, petSpeciesLabel } from '../../types/pet.types'
import { formatWeightLabel } from '../../utils/weight'
import MGAvatar from '../components/MGAvatar'
import MGIcon from '../components/MGIcon'
import MGText from '../components/MGText'
import { useMGTheme } from '../theme/useMGTheme'

type Props = {
  pet: Pet
  selected?: boolean
  onPress?: () => void
  onEdit?: () => void
  /** Plano 074: o pet não pode ser escolhido aqui; o motivo aparece no cartão. */
  disabledReason?: string | null
}

export default function PetCard({ pet, selected = false, onPress, onEdit, disabledReason }: Props) {
  const { colors, space, radius, elevation, fonts } = useMGTheme()
  const storedPhoto = useAuthorizedImage(pet.photo_id ? `/pets/${pet.id}/photo?v=${pet.photo_id}` : null)
  const species = petSpeciesLabel(pet.species)
  const photoLabel = pet.has_photo || pet.photo_url ? 'Com foto' : 'Sem foto'
  const details = [species, pet.size ? petSizeLabel(pet.size) : null, formatWeightLabel(pet.weight_kg), photoLabel].filter(Boolean).join(' · ')

  const body = (
    <>
      <MGAvatar name={pet.name} kind="pet" uri={storedPhoto ?? pet.photo_url} size={56} />
      <View style={styles.content}>
        {/* v1.1 (D-04): nome em 800; selecionado também ganha borda 2 px text.primary. */}
        <MGText variant="title" style={{ fontFamily: fonts.extrabold, fontWeight: 'normal' }}>{pet.name}</MGText>
        <MGText variant="bodySmall" color="secondary" style={{ marginTop: space[1] }}>
          {details}
        </MGText>
        {disabledReason ? (
          <MGText variant="bodySmall" style={{ marginTop: space[1] }}>{disabledReason}</MGText>
        ) : null}
        {selected ? (
          <MGText variant="label" style={{ marginTop: space[1] }}>
            Selecionado
          </MGText>
        ) : null}
      </View>
      {onEdit ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Editar ${pet.name}`}
          style={({ pressed }) => ({ minHeight: control.touch, minWidth: control.touch, flexDirection: 'row', gap: space[1.5], paddingHorizontal: space[2], justifyContent: 'center', alignItems: 'center', borderRadius: radius.md, backgroundColor: pressed ? colors.surface.canvas : 'transparent' })}
          onPress={onEdit}
        >
          <MGIcon name="pencil" size={16} color={colors.action.link} />
          <MGText variant="label" color="link">
            Editar
          </MGText>
        </Pressable>
      ) : null}
    </>
  )

  const cardStyle = [
    styles.card,
    elevation.low,
    {
      gap: space[3],
      borderRadius: radius.lg,
      padding: space[3] + space[0.5] - (selected ? 1 : 0),
      marginBottom: space[3],
      backgroundColor: disabledReason ? colors.state.disabledSurface : colors.surface.default,
      borderColor: selected ? colors.text.primary : colors.border.subtle,
      borderWidth: selected ? 2 : 1,
    },
  ]

  if (!onPress) {
    return <View style={cardStyle}>{body}</View>
  }

  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected, disabled: Boolean(disabledReason) }}
      disabled={Boolean(disabledReason)}
      aria-checked={selected}
      accessibilityLabel={`${pet.name}. ${details}${disabledReason ? `. ${disabledReason}` : ''}${selected ? '. Selecionado' : ''}`}
      onPress={onPress}
      style={cardStyle}
    >
      {body}
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  content: {
    flex: 1,
  },
})
