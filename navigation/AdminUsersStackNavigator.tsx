import { createStackNavigator } from '@react-navigation/stack'
import AdminUserDetailScreen from '../screens/admin/users/AdminUserDetailScreen'
import AdminUsersScreen from '../screens/admin/users/AdminUsersScreen'
import { AdminUsersStackParamList } from './types'

const Stack = createStackNavigator<AdminUsersStackParamList>()

/** Seção Usuários do admin (ticket 065): busca e detalhe da conta. */
export default function AdminUsersStackNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="AdminUsers" component={AdminUsersScreen} options={{ title: 'Usuários' }} />
      <Stack.Screen name="AdminUserDetail" component={AdminUserDetailScreen} options={{ title: 'Conta' }} />
    </Stack.Navigator>
  )
}
