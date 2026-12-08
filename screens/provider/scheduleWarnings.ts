import { ScheduleWarning } from '../../types/request.types'

const timezone = 'America/Sao_Paulo'

const clock = (value: string) => new Intl.DateTimeFormat('pt-BR', {
  timeZone: timezone, hour: '2-digit', minute: '2-digit',
}).format(new Date(value))

const joinPt = (items: string[]) => items.length <= 1
  ? items.join('')
  : `${items.slice(0, -1).join(', ')} e ${items[items.length - 1]}`

export const formatHours = (minutes: number) => {
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  // Espaço não separável: "13 h 40" não quebra entre linhas.
  return rest === 0 ? `${hours}\u00a0h` : `${hours}\u00a0h\u00a0${String(rest).padStart(2, '0')}`
}

type TravelWarning = Extract<ScheduleWarning, { kind: 'travel' }>
type CapWarning = Extract<ScheduleWarning, { kind: 'daily_cap' }>

/** Plano 036: frases do aviso de possível conflito, na ordem deslocamento e teto do dia. */
export const scheduleWarningLines = (warnings?: ScheduleWarning[] | null): string[] => {
  if (!warnings?.length) return []
  const lines: string[] = []
  const neighbors = [...new Set(warnings
    .filter((warning): warning is TravelWarning => warning.kind === 'travel')
    .map(warning => warning.other_starts_at))]
    .sort()
    .map(clock)
  if (neighbors.length) {
    const target = neighbors.length > 1 ? 'dos atendimentos' : 'do atendimento'
    lines.push(`O deslocamento pode não dar tempo por causa ${target} das ${joinPt(neighbors)}.`)
  }
  const cap = warnings.find((warning): warning is CapWarning => warning.kind === 'daily_cap')
  if (cap) {
    lines.push(`Com este atendimento, o dia soma ${formatHours(cap.load_minutes)} de agenda com deslocamentos, acima de ${formatHours(cap.cap_minutes)}.`)
  }
  return lines
}
