// Nomes Lucide usados pelo canvas v1.1 (plano 053, escopo 8). Um nome por ícone.
import { View } from 'react-native'
import {
  ArrowLeft,
  Dog,
  Cat,
  MessageCircle,
  Wallet,
  User,
  Mail,
  Lock,
  Eye,
  EyeOff,
  Phone,
  Pencil,
  X,
  Info,
  TrendingUp,
  Repeat,
  Trash2,
  LogOut,
  Ban,
  Camera,
  ShieldCheck,
  Send,
  Minus,
  Plug,
  ArrowRight,
  Navigation,
  Clock,
  CircleAlert,
  IdCard,
  ArrowUpDown,
  BadgeCheck,
  Bath,
  Bell,
  Building2,
  CalendarDays,
  Image as ImageIcon,
  Check,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Coffee,
  Droplets,
  Ellipsis,
  FileText,
  Heart,
  House,
  ShowerHead,
  Zap,
  Package,
  LayoutGrid,
  Star,
  LocateFixed,
  LucideIcon,
  MapPin,
  PawPrint,
  Plus,
  Scissors,
  Search,
  Sparkles,
  SlidersHorizontal,
} from 'lucide-react-native'
import { useMGTheme } from '../theme/useMGTheme'

export type MGIconName =
  | 'paw-print'
  | 'scissors'
  | 'droplets'
  | 'map-pin'
  | 'calendar-days'
  | 'image'
  | 'clock-3'
  | 'badge-check'
  | 'bell'
  | 'search'
  | 'sliders-horizontal'
  | 'plus'
  | 'arrow-left'
  | 'arrow-up-down'
  | 'check'
  | 'chevron-down'
  | 'chevron-up'
  | 'chevron-left'
  | 'chevron-right'
  | 'coffee'
  | 'ellipsis'
  | 'file-text'
  | 'building-2'
  | 'locate-fixed'
  | 'dog'
  | 'cat'
  | 'message-circle'
  | 'wallet'
  | 'user'
  | 'mail'
  | 'lock'
  | 'eye'
  | 'eye-off'
  | 'phone'
  | 'pencil'
  | 'x'
  | 'info'
  | 'trending-up'
  | 'repeat'
  | 'trash-2'
  | 'log-out'
  | 'ban'
  | 'camera'
  | 'shield-check'
  | 'send'
  | 'minus'
  | 'plug'
  | 'arrow-right'
  | 'navigation'
  | 'clock'
  | 'circle-alert'
  | 'id-card'
  | 'bath'
  | 'sparkles'
  | 'heart'
  | 'star'
  | 'grid'
  | 'house'
  | 'shower-head'
  | 'zap'
  | 'package'

const ICONS: Record<MGIconName, LucideIcon> = {
  'paw-print': PawPrint,
  scissors: Scissors,
  droplets: Droplets,
  'map-pin': MapPin,
  'calendar-days': CalendarDays,
  image: ImageIcon,
  'clock-3': Clock3,
  'badge-check': BadgeCheck,
  bell: Bell,
  search: Search,
  'sliders-horizontal': SlidersHorizontal,
  plus: Plus,
  'arrow-left': ArrowLeft,
  'arrow-up-down': ArrowUpDown,
  check: Check,
  'chevron-down': ChevronDown,
  'chevron-up': ChevronUp,
  'chevron-left': ChevronLeft,
  'chevron-right': ChevronRight,
  coffee: Coffee,
  ellipsis: Ellipsis,
  'file-text': FileText,
  'building-2': Building2,
  'locate-fixed': LocateFixed,
  dog: Dog,
  cat: Cat,
  'message-circle': MessageCircle,
  wallet: Wallet,
  user: User,
  mail: Mail,
  lock: Lock,
  eye: Eye,
  'eye-off': EyeOff,
  phone: Phone,
  pencil: Pencil,
  x: X,
  info: Info,
  'trending-up': TrendingUp,
  repeat: Repeat,
  'trash-2': Trash2,
  'log-out': LogOut,
  ban: Ban,
  camera: Camera,
  'shield-check': ShieldCheck,
  send: Send,
  minus: Minus,
  plug: Plug,
  'arrow-right': ArrowRight,
  navigation: Navigation,
  clock: Clock,
  'circle-alert': CircleAlert,
  'id-card': IdCard,
  bath: Bath,
  sparkles: Sparkles,
  heart: Heart,
  star: Star,
  grid: LayoutGrid,
  house: House,
  'shower-head': ShowerHead,
  zap: Zap,
  package: Package,
}

type Props = {
  name: MGIconName
  size?: number
  color?: string
  decorative?: boolean
  accessibilityLabel?: string
  strokeWidth?: number
  fill?: string
}

export default function MGIcon({
  name,
  size = 22,
  color,
  decorative = true,
  accessibilityLabel,
  strokeWidth,
  fill = 'none',
}: Props) {
  const { colors } = useMGTheme()
  const Icon = ICONS[name]

  // A11y props belong on a View wrapper — Lucide SVG rejects them on web.
  return (
    <View
      accessible={!decorative}
      accessibilityElementsHidden={decorative}
      aria-hidden={decorative}
      importantForAccessibility={decorative ? 'no' : 'yes'}
      accessibilityLabel={decorative ? undefined : accessibilityLabel ?? name}
      accessibilityRole={decorative ? undefined : 'image'}
    >
      <Icon size={size} color={color ?? colors.text.primary} strokeWidth={strokeWidth} fill={fill} />
    </View>
  )
}

export function resolveMGIcon(name: MGIconName): LucideIcon {
  return ICONS[name]
}
