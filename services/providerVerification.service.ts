import api from './api'

/** Plano 058: situação do cadastro profissional na validação feita pela equipe. */
export type ProviderVerificationStatus = 'not_submitted' | 'pending' | 'approved' | 'changes_requested'

export type ProviderVerification = {
  status: ProviderVerificationStatus
  submitted_at: string | null
  decided_at: string | null
  reason: string | null
}

export const getProviderVerification = async (): Promise<ProviderVerification> => {
  const response = await api.get('/providers/me/verification')
  return response.data.data as ProviderVerification
}

/** 201 cria o pedido; 200 devolve o pedido aberto ou a aprovação, sem duplicar; 409 sem cadastro concluído. */
export const requestProviderVerification = async (): Promise<ProviderVerification> => {
  const response = await api.post('/providers/me/verification-request')
  return response.data.data as ProviderVerification
}
