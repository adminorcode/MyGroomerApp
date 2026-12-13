import { createStackNavigator } from '@react-navigation/stack'
import AdminVerificationDetailScreen from '../screens/admin/verifications/AdminVerificationDetailScreen'
import AdminVerificationsScreen from '../screens/admin/verifications/AdminVerificationsScreen'
import { AdminVerificationsStackParamList } from './types'

const Stack = createStackNavigator<AdminVerificationsStackParamList>()

/** Ticket 062: seção "Cadastros" do admin (fila e detalhe do pedido de validação). */
export default function AdminVerificationsStackNavigator() {
    return (
        <Stack.Navigator screenOptions={{ headerShown: false }}>
            <Stack.Screen name="AdminVerifications" component={AdminVerificationsScreen} />
            <Stack.Screen name="AdminVerificationDetail" component={AdminVerificationDetailScreen} />
        </Stack.Navigator>
    )
}
