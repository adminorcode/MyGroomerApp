import { createStackNavigator } from '@react-navigation/stack'
import AdminBookingDetailScreen from '../screens/admin/bookings/AdminBookingDetailScreen'
import AdminBookingsScreen from '../screens/admin/bookings/AdminBookingsScreen'
import { AdminBookingsStackParamList } from './types'

const Stack = createStackNavigator<AdminBookingsStackParamList>()

/** 064: Atendimentos da área de admin — lista e detalhe, só leitura (D10). */
export default function AdminBookingsStackNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="AdminBookings" component={AdminBookingsScreen} options={{ title: 'Atendimentos' }} />
      <Stack.Screen name="AdminBookingDetail" component={AdminBookingDetailScreen} options={{ title: 'Atendimento' }} />
    </Stack.Navigator>
  )
}
