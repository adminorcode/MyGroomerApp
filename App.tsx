import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useFonts } from 'expo-font'
import { useEffect, useMemo } from 'react'
import { ActivityIndicator, StatusBar, View } from 'react-native'
import * as SplashScreen from 'expo-splash-screen'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import RootNavigator from './navigation'
import { fonts, palette } from './constants/theme'
import { RuntimeProvider } from './context/RuntimeContext'
import { SocketProvider } from './context/SocketContext'
import { useAuthStore } from './store/authStore'
import { MGToastHost } from './design-system/components'

SplashScreen.preventAutoHideAsync()

function SessionApp() {
  const { token, user, hasHydrated } = useAuthStore()
  // Each session owns its cache. Old requests cannot populate the next account.
  const queryClient = useMemo(() => new QueryClient({ defaultOptions: { queries: { retry: 1 } } }), [token, user?.id, user?.role])
  useEffect(() => () => { void queryClient.cancelQueries(); queryClient.clear() }, [queryClient])
  if (!hasHydrated) return <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator /></View>
  return (
    <View style={{ flex: 1, backgroundColor: palette.surface.canvas }}>
      <StatusBar barStyle="dark-content" />
      <QueryClientProvider client={queryClient}>
        <RuntimeProvider>
          <SocketProvider><RootNavigator /></SocketProvider>
        </RuntimeProvider>
      </QueryClientProvider>
    </View>
  )
}

export default function App() {
  const [fontsLoaded, fontError] = useFonts({
    [fonts.regular]: require('./assets/fonts/NunitoSans-Regular.ttf'),
    [fonts.medium]: require('./assets/fonts/NunitoSans-Medium.ttf'),
    [fonts.semibold]: require('./assets/fonts/NunitoSans-SemiBold.ttf'),
    [fonts.bold]: require('./assets/fonts/NunitoSans-Bold.ttf'),
    [fonts.italic]: require('./assets/fonts/NunitoSans-Italic.ttf'),
    [fonts.extrabold]: require('./assets/fonts/NunitoSans-ExtraBold.ttf'),
    [fonts.display]: require('./assets/fonts/Nunito-ExtraBold.ttf'),
  })
  useEffect(() => { if (fontsLoaded || fontError) void SplashScreen.hideAsync() }, [fontsLoaded, fontError])
  if (!fontsLoaded && !fontError) return null
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <SessionApp />
        <MGToastHost />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
