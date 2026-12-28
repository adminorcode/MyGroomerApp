import { NavigatorScreenParams } from '@react-navigation/native'

export type AuthStackParamList = {
    Welcome: undefined
    Login: undefined
    Register: undefined
    TutorRegister: undefined
    VerifyEmail: {email: string}
    ForgotPassword: undefined
    ResetPassword: {token: string}
    /** 070: link público do convite de admin (`/convite/:token`). */
    AcceptInvite: {token: string}
}

export type ChatParams = {
    conversationId: string
    otherName?: string
    /** Contexto do atendimento no cabeçalho do chat (ex.: "Banho · sáb., 7/11"). */
    context?: string
}

export type CustomerTabParamList = {
    HomeTab: undefined
    BookingsTab: undefined
    MessagesTab: undefined
    ProfileTab: NavigatorScreenParams<ProfileStackParamList> | undefined
}

export type ChosenServiceAddress = {
    customerLocation?: string
    customerLatitude?: number
    customerLongitude?: number
}

export type HomeStackParamList = {
    Home: undefined
    TutorSearch: { serviceId?: string, categoryId?: string } | undefined
    GroomerProfile: { providerServiceId: string } & ChosenServiceAddress
    BookService: { providerServiceId: string, petId?: string, petStamp?: number } & ChosenServiceAddress
    BookingRequest: { providerServiceId: string, petId: string, scheduledAt: string } & ChosenServiceAddress
    PetForm: { petId?: string, providerServiceId?: string } & ChosenServiceAddress
}

export type BookingsStackParamList = {
    MyBookings: undefined
    BookingDetail: { bookingId: string }
    ReviewBooking: {bookingId: string, serviceName?: string, providerName?: string, petSpecies?: string | null}
    ReviewDetail: { reviewId: string, providerName?: string }
}

export type ProfileEditOrigin = { origin?: 'profile' } | undefined

export type ProviderEditionStackParamList = {
    ServiceMenu: ProfileEditOrigin
    ServiceLocation: ProfileEditOrigin
    WeeklyAvailability: ProfileEditOrigin
    ServiceOfferEditor: { draftKey: string }
}

export type ProfileStackParamList = ProviderEditionStackParamList & {
    Profile: undefined
    PublicProfile: undefined
    PublicProfilePreview: undefined
    Pets: undefined
    PetForm: { petId?: string, providerServiceId?: string } & ChosenServiceAddress
    Addresses: undefined
    AddressForm: { addressId?: string }
    DesignSystemShowcase: undefined
    /** D-NAV-02: Rendimentos do profissional, aberto pela linha no topo da Conta. */
    Earnings: undefined
}

export type MessagesStackParamList = {
    Conversations: undefined
}

export type RootParamList = {
    Auth: undefined
    Provider: NavigatorScreenParams<ProviderTabParamList> | undefined
    Customer: NavigatorScreenParams<CustomerTabParamList> | undefined
    Chat: ChatParams
    /** Épico 060 (061): área de admin. Só existe na pilha quando o papel é `admin` (D02, AC-03). */
    Admin: NavigatorScreenParams<AdminTabParamList> | undefined
}

export type ProviderTabParamList = {
    BookingsTab: undefined
    RequestsTab: undefined
    ServicesTab: undefined
    MessagesTab: undefined
    ProfileTab: NavigatorScreenParams<ProfileStackParamList> | undefined
}

export type ProviderBookingsStackParamList = {
    ProviderBookings: undefined
    ProviderBookingDetail: { bookingId: string }
}

export type ProviderRequestsStackParamList = {
    ProviderRequests: undefined
    ProviderRequestProfile: { bookingId: string }
    ProviderBookingDetail: { bookingId: string }
}

export type ProviderServicesStackParamList = ProviderEditionStackParamList & {
    ProfessionalRegistration: undefined
    SetupReview: undefined
}
/**
 * Épico 060: seções da área de admin. Cada ticket acrescenta UMA chave (a da sua seção) e a
 * entrada correspondente em `navigation/adminSections.ts`. Seção com telas próprias usa
 * `NavigatorScreenParams<SeuStackParamList>`, declarado logo abaixo, também de forma aditiva.
 */
export type AdminTabParamList = {
    /** 061: Início do admin (atalhos; o 068 acrescenta as métricas). */
    AdminHomeTab: undefined
    /** 062: Cadastros (fila de validação). */
    AdminVerificationsTab: NavigatorScreenParams<AdminVerificationsStackParamList> | undefined
    /** 064: consulta de atendimentos (só leitura). */
    AdminBookingsTab: NavigatorScreenParams<AdminBookingsStackParamList> | undefined
    /** 063: catálogo (tipos de profissional, categorias e serviços). */
    AdminCatalogTab: undefined
    /** 065: Usuários (busca, detalhe, suspender e reativar). */
    AdminUsersTab: NavigatorScreenParams<AdminUsersStackParamList> | undefined
    /** 067: Denúncias (fila, detalhe, arquivar, concluir e suspensão cautelar). */
    AdminReportsTab: NavigatorScreenParams<AdminReportsStackParamList> | undefined
    /** 070: Equipe (admins ativos e convites). */
    AdminTeamTab: undefined
    /** 066: Avaliações (lista, ocultar e restaurar com motivo). */
    AdminReviewsTab: undefined
}

/** 062: fila de validação de cadastros e detalhe do pedido. */
export type AdminVerificationsStackParamList = {
    /** 071: `pedido` abre o pedido no painel ao lado da fila (computador). */
    AdminVerifications: { pedido?: string } | undefined
    AdminVerificationDetail: { requestId: string }
}

/** 064: lista com filtros na URL (`/admin/atendimentos?status=&de=&ate=&busca=&pagina=`) e detalhe. */
export type AdminBookingsStackParamList = {
    AdminBookings: { status?: string; de?: string; ate?: string; busca?: string; pagina?: string } | undefined
    AdminBookingDetail: { bookingId: string }
}

/** 065: pilha da seção Usuários. */
export type AdminUsersStackParamList = {
    AdminUsers: undefined
    AdminUserDetail: { userId: string }
}

/** 067: pilha da seção Denúncias. */
export type AdminReportsStackParamList = {
    /** 071: `denuncia` abre a denúncia no painel ao lado da lista (computador). */
    AdminReports: { denuncia?: string } | undefined
    AdminReportDetail: { reportId: string }
}
