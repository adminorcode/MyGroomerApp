import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import MGButton from '../../design-system/components/MGButton'
import PetCard from './PetCard'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { fonts, space, typography } from '../../constants/theme'
import { Pet } from '../../types/pet.types'
import { petUseBlock } from '../../utils/petReadiness'

type Props = {
    pets?: Pet[]
    isLoading: boolean
    isError: boolean
    selectedPetId?: string
    error?: string
    onSelect: (petId: string) => void
    onCreate: () => void
    onEdit?: (petId: string) => void
    photoRequired?: boolean
    onRetry: () => void
}

export default function PetPicker({
    pets,
    isLoading,
    isError,
    selectedPetId,
    error,
    onSelect,
    onCreate,
    onEdit,
    onRetry,
    photoRequired = false,
}: Props) {
    const { colors } = useMGTheme()

    return (
        <View style={styles.section}>
            <Text style={[styles.label, { color: colors.text.primary }]}>Pet</Text>
            {isLoading ? (
                <ActivityIndicator accessibilityLabel="Carregando pets" color={colors.action.primary} />
            ) : isError ? (
                <View style={styles.stack}>
                    <Text style={[styles.message, { color: colors.feedback.error }]}>Não foi possível carregar os pets.</Text>
                    <MGButton label="Tentar novamente" onPress={onRetry} />
                </View>
            ) : !pets?.length ? (
                <View style={styles.stack}>
                    <Text style={[styles.message, { color: colors.text.secondary }]}>Você ainda não cadastrou um pet.</Text>
                    <MGButton label="Cadastrar pet" onPress={onCreate} />
                </View>
            ) : (
                <View>
                    {pets.map((pet) => {
                        const block = petUseBlock(pet, photoRequired)
                        return (
                            <View key={pet.id}>
                                <PetCard
                                    pet={pet}
                                    selected={pet.id === selectedPetId && !block}
                                    onPress={() => block ? onEdit?.(pet.id) : onSelect(pet.id)}
                                />
                                {block ? (
                                    <Text style={[styles.error, { color: colors.feedback.error }]}>{block}</Text>
                                ) : null}
                            </View>
                        )
                    })}
                    <MGButton label="Cadastrar outro pet" variant="secondary" onPress={onCreate} />
                </View>
            )}
            {!!error && <Text style={[styles.error, { color: colors.feedback.error }]}>{error}</Text>}
        </View>
    )
}

const styles = StyleSheet.create({
    section: {
        marginBottom: space[5],
    },
    label: {
        fontSize: typography.sizes.md,
        fontFamily: fonts.medium,
        marginBottom: space[2],
    },
    stack: {
        gap: space[3],
    },
    message: {
        fontSize: typography.sizes.md,
        fontFamily: fonts.regular,
    },
    error: {
        fontSize: typography.sizes.sm,
        fontFamily: fonts.regular,
        marginTop: space[2],
    },
})
