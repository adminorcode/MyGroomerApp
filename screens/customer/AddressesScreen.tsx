import { ActivityIndicator, View } from 'react-native'
import { StackNavigationProp } from '@react-navigation/stack'
import { MGButton, MGEmptyState, MGErrorState, MGIcon, MGText } from '../../design-system/components'
import { AddressListCard } from '../../design-system/patterns'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import TaskSheet from '../../components/customer/TaskSheet'
import { useCustomerAddresses } from '../../hooks/useCustomerAddresses'
import { ProfileStackParamList } from '../../navigation/types'
import { AddressLabel, addressLabelName } from '../../services/customerAddress.service'

type Props = {
    navigation: StackNavigationProp<ProfileStackParamList, 'Addresses'>
}

const LABEL_ICON: Record<AddressLabel, 'house' | 'building-2' | 'map-pin'> = {
    home: 'house',
    work: 'building-2',
    other: 'map-pin',
}

export default function AddressesScreen({ navigation }: Props) {
    const { colors, space } = useMGTheme()
    const addresses = useCustomerAddresses()
    const openForm = (addressId?: string) => navigation.navigate('AddressForm', { addressId })
    const hasAddresses = !!addresses.data && addresses.data.length > 0

    // AC-04: o botão principal fica no rodapé fixo quando já há endereços; no vazio, ele é a ação do estado.
    const footer = hasAddresses && !addresses.isLoading && !addresses.isError ? (
        <View style={{ paddingHorizontal: space[4], paddingTop: space[2], paddingBottom: space[5], backgroundColor: colors.surface.default }}>
            <MGButton
                label="Cadastrar endereço"
                size="lg"
                iconLeft={<MGIcon name="plus" size={20} color={colors.text.inverse} />}
                onPress={() => openForm()}
            />
        </View>
    ) : undefined

    return (
        <TaskSheet
            title="Endereços"
            subtitle="Casa, trabalho e outros locais de atendimento."
            onBack={() => navigation.goBack()}
            scrollable
            footer={footer}
            testID="addresses"
        >
            {addresses.isLoading ? (
                <View style={{ alignItems: 'center', justifyContent: 'center', gap: space[2], paddingVertical: space[8] }}>
                    <ActivityIndicator accessibilityLabel="Carregando endereços" size="large" color={colors.action.primary} />
                    <MGText>Carregando endereços</MGText>
                </View>
            ) : addresses.isError ? (
                <MGErrorState
                    message="Não foi possível carregar os endereços."
                    onRetry={() => { void addresses.refetch() }}
                />
            ) : hasAddresses ? (
                <View style={{ gap: space[3] }}>
                    {addresses.data!.map(item => (
                        <AddressListCard
                            key={item.id}
                            testID={`address-${item.id}`}
                            title={addressLabelName(item.label)}
                            icon={LABEL_ICON[item.label] ?? 'map-pin'}
                            address={item.address}
                            complement={item.complement}
                            isDefault={item.is_default}
                            onPress={() => openForm(item.id)}
                        />
                    ))}
                </View>
            ) : (
                <MGEmptyState
                    title="Nenhum endereço salvo"
                    description="Você ainda não tem um local salvo."
                    actionLabel="Cadastrar endereço"
                    onAction={() => openForm()}
                />
            )}
        </TaskSheet>
    )
}
