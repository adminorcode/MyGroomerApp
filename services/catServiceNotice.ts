import AsyncStorage from '@react-native-async-storage/async-storage'

const key = (userId: string) => `cat-service-notice-dismissed-v1:${userId}`

/** Plano 074: a dispensa do aviso de gatos vale por conta, neste aparelho. */
export async function isCatNoticeDismissed(userId: string) {
  return await AsyncStorage.getItem(key(userId)) === 'true'
}

export async function dismissCatNotice(userId: string) {
  await AsyncStorage.setItem(key(userId), 'true')
}
