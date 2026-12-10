import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  createReport,
  CreateReportInput,
  decideAdminReport,
  getAdminReport,
  listAdminReports,
  ReportDecision,
  ReportDecisionResult,
  ReportStatus,
} from '../services/reports.service'
import type { AdminReportsFilters } from '../services/reports.service'

export const adminReportsKey = (status: ReportStatus, page: number, filters: AdminReportsFilters = {}) =>
  ['admin-reports', status, page, filters.q?.trim() ?? '', filters.category ?? null] as const
export const adminReportKey = (reportId: string) => ['admin-report', reportId] as const

/** Denúncia de tutor ou profissional (067, AC-01, AC-02). Não guarda nada em cache: quem denuncia não acompanha. */
export const useCreateReport = () => useMutation({
  mutationFn: (input: CreateReportInput) => createReport(input),
})

/** Fila da equipe (AC-04), por situação. */
export const useAdminReports = (status: ReportStatus, page = 1, filters: AdminReportsFilters = {}) => useQuery({
  queryKey: adminReportsKey(status, page, filters),
  queryFn: () => listAdminReports(status, page, filters),
  placeholderData: keepPreviousData,
  retry: false,
})

export const useAdminReport = (reportId: string) => useQuery({
  queryKey: adminReportKey(reportId),
  queryFn: () => getAdminReport(reportId),
  retry: false,
})

/** Arquivar, concluir ou suspender a conta denunciada (AC-05): atualiza o detalhe e refaz as filas e a seção Usuários. */
export const useReportDecision = (reportId: string, decision: ReportDecision) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (reason: string) => decideAdminReport(reportId, decision, reason),
    onSuccess: (result: ReportDecisionResult) => {
      queryClient.setQueryData(adminReportKey(reportId), result.data)
      void queryClient.invalidateQueries({ queryKey: ['admin-reports'] })
      if (decision === 'suspend') {
        void queryClient.invalidateQueries({ queryKey: ['admin-users'] })
        void queryClient.invalidateQueries({ queryKey: ['admin-user', result.data.reported.id] })
      }
    },
  })
}
