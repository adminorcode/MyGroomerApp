import type { ConfigContext, ExpoConfig } from 'expo/config'
import { APP_LINK_HOST, APP_LINK_PATHS, APP_NAME, APP_SCHEME } from './constants/brand'

const locationPermission = `O ${APP_NAME} usa sua localização para definir o local do atendimento.`

// Variante do build, definida pelo perfil do eas.json. A homolog ganha pacote
// e nome próprios para conviver com a versão de produção no mesmo aparelho.
const isHomolog = process.env.APP_VARIANT === 'homolog'
const ANDROID_PACKAGE = 'br.com.tiodepet.app'

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: isHomolog ? `${APP_NAME} (homolog)` : APP_NAME,
  slug: config.slug ?? 'tiodepet',
  scheme: APP_SCHEME,
  android: {
    ...config.android,
    package: isHomolog ? `${ANDROID_PACKAGE}.homolog` : ANDROID_PACKAGE,
    // Links do e-mail (confirmar e-mail, nova senha, convite) abrem o app quando ele está instalado.
    // O Android confere o /.well-known/assetlinks.json do host antes de abrir direto.
    ...(APP_LINK_HOST ? {
      intentFilters: [{
        action: 'VIEW',
        autoVerify: true,
        data: APP_LINK_PATHS.map((pathPrefix) => ({ scheme: 'https', host: APP_LINK_HOST, pathPrefix })),
        category: ['BROWSABLE', 'DEFAULT'],
      }],
    } : {}),
  },
  plugins: (config.plugins ?? []).map((plugin) => {
    if (Array.isArray(plugin) && plugin[0] === 'expo-location') {
      const options = plugin[1] && typeof plugin[1] === 'object' ? plugin[1] : {}
      return ['expo-location', { ...options, locationWhenInUsePermission: locationPermission }]
    }
    return plugin
  }),
})
