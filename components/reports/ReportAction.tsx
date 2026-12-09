import { useState } from 'react'
import { View } from 'react-native'
import { MGButton, MGIcon } from '../../design-system/components'
import { useMGTheme } from '../../design-system/theme/useMGTheme'
import ReportSheet from './ReportSheet'
import type { ReportContext } from './reportModel'

/**
 * Ação discreta "Denunciar" (067, AC-01) no detalhe do atendimento (tutor e profissional) e no
 * perfil público do profissional. Abre o formulário em uma folha, sem mudar a navegação da tela.
 */
export default function ReportAction({ context }: { context: ReportContext }) {
  const { colors } = useMGTheme()
  const [open, setOpen] = useState(false)
  const accessibilityLabel = context.kind === 'booking'
    ? `Denunciar este atendimento ou ${context.counterpartName}`
    : `Denunciar ${context.providerName}`

  return (
    <View testID="report-action">
      <MGButton
        testID="report-open"
        label="Denunciar"
        accessibilityLabel={accessibilityLabel}
        variant="tertiary"
        iconLeft={<MGIcon name="circle-alert" size={18} color={colors.action.link} />}
        onPress={() => setOpen(true)}
      />
      <ReportSheet visible={open} context={context} onClose={() => setOpen(false)} />
    </View>
  )
}
