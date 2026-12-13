import api from './api'

/** Ticket 068: métricas do beta, calculadas pela API (`GET /admin/metrics`). O app só exibe. */
export type AdminWeekMetrics = {
  requests_created: number
  acceptance: { rate_percent: number | null; accepted: number; answered: number }
  time_to_first_request: { median_days: number | null; providers: number; without_submission: number }
  searches: { tracked: boolean; partially_tracked: boolean; total: number; without_result: number }
}

export type AdminSearchArea = {
  area_kind: 'neighborhood' | 'city' | 'unknown'
  area: string | null
  city: string | null
  searches: number
}

export type AdminMetrics = {
  timezone: string
  week: { start: string; end: string; is_current: boolean }
  previous_week: { start: string; end: string }
  next_week_start: string | null
  current_week_start: string
  current: AdminWeekMetrics
  previous: AdminWeekMetrics
  active_providers: { count: number; as_of: string }
  searches_tracking_started_on: string | null
  without_result_by_area: AdminSearchArea[]
}

/** `week`: segunda-feira (AAAA-MM-DD) devolvida pela própria API; sem ela, a semana atual. */
export const getAdminMetrics = async (week?: string): Promise<AdminMetrics> => {
  const response = await api.get('/admin/metrics', { params: week ? { week } : undefined })
  return response.data.data as AdminMetrics
}
