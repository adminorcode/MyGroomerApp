import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { MGButton, MGText } from '../../design-system/components'
import MGArtwork from '../../design-system/components/MGArtwork'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import { dismissCatNotice, isCatNoticeDismissed } from '../../services/catServiceNotice'
import { useAuthStore } from '../../store/authStore'
import { DraftOffer } from './serviceMenuModel'

/** Plano 074 (AC-06): os serviços antigos atendem só cão; quem atende gato precisa marcar. */
export default function CatServiceNotice({ offers }: { offers: DraftOffer[] }) {
  const { colors, space, radius } = useMGTheme()
  const userId = useAuthStore(state => state.user?.id)
  const [dismissed, setDismissed] = useState(true)

  useEffect(() => {
    if (!userId) return
    let current = true
    isCatNoticeDismissed(userId)
      .catch(() => false)
      .then(value => { if (current) setDismissed(value) })
    return () => { current = false }
  }, [userId])

  const active = offers.filter(offer => offer.is_active)
  if (!userId || dismissed || active.length === 0 || active.some(offer => offer.species.includes('cat'))) return null

  return (
    <View
      testID="cat-service-notice"
      style={{ gap: space[1], padding: space[3], borderRadius: radius.lg, backgroundColor: colors.surface.supportSubtle }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[2] }}>
        <MGArtwork name="cat-mascot" width={64} />
        <MGText variant="bodySmall" style={{ flex: 1, minWidth: 0 }}>
          Você atende gatos? Marque a espécie em cada serviço para aparecer nas buscas de gato.
        </MGText>
      </View>
      <MGButton
        label="Agora não"
        variant="tertiary"
        size="sm"
        fullWidth={false}
        style={{ alignSelf: 'flex-end', marginBottom: -space[2] }}
        onPress={() => {
          setDismissed(true)
          // Se não gravar, o aviso só volta na próxima abertura.
          void dismissCatNotice(userId).catch(() => undefined)
        }}
      />
    </View>
  )
}
