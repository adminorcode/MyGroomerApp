import { OnboardingStep } from '../../design-system/patterns'

export type ProviderOnboardingStepId = 'registration' | 'services' | 'location' | 'availability' | 'review'

/** Plano 057 (AC-01): cinco passos; o `StepProgress` mostra "Passo X de 5 · Nome". */
export const providerOnboardingSteps: (OnboardingStep & { id: ProviderOnboardingStepId })[] = [
  { id: 'registration', label: 'Cadastro' },
  { id: 'services', label: 'Serviços' },
  { id: 'location', label: 'Local' },
  { id: 'availability', label: 'Horários' },
  { id: 'review', label: 'Revisão' },
]
