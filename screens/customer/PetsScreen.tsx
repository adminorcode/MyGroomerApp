import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { ProfileStackParamList } from '../../navigation/types'
import { usePets } from '../../hooks/usePets'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import ScreenContainer from '../../components/shared/ScreenContainer'
import ScreenHeader from '../../components/shared/ScreenHeader'
import { MGButton, MGEmptyState, MGErrorState, MGIcon, MGText } from '../../design-system/components'
import PetCard from '../../components/customer/PetCard'
import { space } from '../../constants/theme'

type Props = {
    navigation: StackNavigationProp<ProfileStackParamList, 'Pets'>
}

export default function PetsScreen({ navigation }: Props) {
    const { colors } = useMGTheme()
    const { data, isLoading, isError, isFetching, refetch } = usePets()

    return (
        <ScreenContainer>
            <ScreenHeader
                title="Meus pets"
                description="Os dados do pet voltam preenchidos no próximo agendamento."
                showBackButton
                onBack={() => navigation.goBack()}
            />
            {/* Com a lista já em cache (a busca a carrega), a nova tentativa também mostra a espera. */}
            {isLoading || (isError && isFetching) ? (
                <View style={styles.centered}>
                    <ActivityIndicator accessibilityLabel="Carregando pets" size="large" color={colors.action.primary} />
                    <MGText>Carregando pets</MGText>
                </View>
            ) : isError ? (
                <View style={styles.centered}>
                    <MGErrorState
                        message="Não foi possível carregar os pets."
                        onRetry={() => { void refetch() }}
                    />
                </View>
            ) : (
                <FlatList
                    data={data}
                    keyExtractor={(item) => item.id}
                    contentContainerStyle={styles.list}
                    renderItem={({ item }) => (
                        <PetCard
                            pet={item}
                            onEdit={() => navigation.navigate('PetForm', { petId: item.id })}
                        />
                    )}
                    ListEmptyComponent={
                        <MGEmptyState
                            title="Nenhum pet cadastrado"
                            description="Você ainda não cadastrou um pet."
                            actionLabel="Cadastrar pet"
                            onAction={() => navigation.navigate('PetForm', {})}
                        />
                    }
                    ListFooterComponent={
                        data && data.length > 0 ? (
                            <View style={styles.footer}>
                                {/* v1.1 (quadro T-Pets): ação secundária em contorno com "+", abaixo da lista. */}
                                <MGButton
                                    label="Cadastrar pet"
                                    variant="secondary"
                                    iconLeft={<MGIcon name="plus" size={18} color={colors.action.link} />}
                                    onPress={() => navigation.navigate('PetForm', {})}
                                />
                            </View>
                        ) : null
                    }
                />
            )}
        </ScreenContainer>
    )
}

const styles = StyleSheet.create({
    centered: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: space[3],
    },
    list: {
        flexGrow: 1,
        paddingBottom: space[6],
    },
    footer: {
        marginTop: space[1],
    },
})
