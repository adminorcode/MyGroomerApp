export const APP_NAME_DEFAULT = 'Tio de Pet'
export const APP_SCHEME_DEFAULT = 'tiodepet'

export const APP_NAME = process.env.EXPO_PUBLIC_APP_NAME?.trim() || APP_NAME_DEFAULT
export const APP_SCHEME = process.env.EXPO_PUBLIC_APP_SCHEME?.trim() || APP_SCHEME_DEFAULT

/** Host da web cujos links do e-mail abrem o app (Android App Links). Vazio: só o esquema. */
export const APP_LINK_HOST = process.env.EXPO_PUBLIC_APP_LINK_HOST?.trim() || ''
/** Caminhos dos links enviados por e-mail que o app trata. Espelhado em brand.js (lido pelo app.config). */
export const APP_LINK_PATHS = ['/verify-email', '/reset-password', '/convite']

export const appDeepLink = (path: string): string => `${APP_SCHEME}://${path.replace(/^\//, '')}`
