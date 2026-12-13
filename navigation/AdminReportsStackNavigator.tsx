import { createStackNavigator } from '@react-navigation/stack'
import AdminReportDetailScreen from '../screens/admin/reports/AdminReportDetailScreen'
import AdminReportsScreen from '../screens/admin/reports/AdminReportsScreen'
import { AdminReportsStackParamList } from './types'

const Stack = createStackNavigator<AdminReportsStackParamList>()

/** Seção Denúncias do admin (ticket 067): fila e detalhe da denúncia. */
export default function AdminReportsStackNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="AdminReports" component={AdminReportsScreen} options={{ title: 'Denúncias' }} />
      <Stack.Screen name="AdminReportDetail" component={AdminReportDetailScreen} options={{ title: 'Denúncia' }} />
    </Stack.Navigator>
  )
}
