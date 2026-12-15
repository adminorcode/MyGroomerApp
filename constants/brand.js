/** Resolves Expo CLI loading app.config without TypeScript extension support. */
const APP_NAME_DEFAULT = 'Tio de Pet'
const APP_SCHEME_DEFAULT = 'tiodepet'

const APP_NAME = process.env.EXPO_PUBLIC_APP_NAME?.trim() || APP_NAME_DEFAULT
const APP_SCHEME = process.env.EXPO_PUBLIC_APP_SCHEME?.trim() || APP_SCHEME_DEFAULT
const APP_LINK_HOST = process.env.EXPO_PUBLIC_APP_LINK_HOST?.trim() || ''
const APP_LINK_PATHS = ['/verify-email', '/reset-password', '/convite']

module.exports = {
  APP_NAME_DEFAULT,
  APP_SCHEME_DEFAULT,
  APP_NAME,
  APP_SCHEME,
  APP_LINK_HOST,
  APP_LINK_PATHS,
  appDeepLink: (path) => `${APP_SCHEME}://${path.replace(/^\//, '')}`,
}
