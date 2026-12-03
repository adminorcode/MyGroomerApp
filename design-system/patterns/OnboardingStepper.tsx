import StepProgress from './StepProgress'

export type OnboardingStep = {
  id: string
  label: string
}

type Props = {
  steps: OnboardingStep[]
  currentStepId: string
  testID?: string
}

/** Cadastro do profissional: adapta a lista de passos ao `StepProgress` (plano 053). */
export default function OnboardingStepper({ steps, currentStepId, testID }: Props) {
  const currentIndex = Math.max(
    0,
    steps.findIndex((step) => step.id === currentStepId),
  )
  const next = steps[currentIndex + 1]

  return (
    <StepProgress
      testID={testID}
      current={currentIndex + 1}
      total={steps.length}
      label={steps[currentIndex]?.label ?? ''}
      nextLabel={next ? `${next.label} a seguir` : 'Último passo'}
    />
  )
}
