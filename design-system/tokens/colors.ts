// My Groomer Design System v1.1 — um nome por valor, sem sinônimos (plano 053, AC-01).
// Ação #C42D6F (branco 5,31:1). Link #B01256. Foco #6E193E. Texto #492F35.
// O rosa fica no botão principal, no progresso, em links e na bolha do próprio usuário (D-05).
// `surface.band` nunca é fundo de seleção (D-04).

export const palette = {
  action: {
    primary: '#C42D6F',
    primaryPressed: '#A3225A',
    link: '#B01256',
  },
  focus: {
    ring: '#6E193E',
  },
  surface: {
    canvas: '#F7F3F1',
    default: '#FFFFFF',
    band: '#FBF1EC',
    supportSubtle: '#CFEAE8',
  },
  text: {
    primary: '#492F35',
    secondary: '#60595B',
    // Texto e ícone sobre rosa, teal ou feedback cheio.
    inverse: '#FFFFFF',
  },
  support: {
    // Teal de apoio: dinheiro, ganhos. 5,2:1 no branco.
    default: '#007A77',
    // Texto teal sobre `surface.supportSubtle` (6,18:1).
    strong: '#00625F',
  },
  border: {
    subtle: '#E6DEDA',
    // Contorno de campo e caixa de seleção: 3,59:1 no branco.
    control: '#8F8582',
  },
  state: {
    disabledSurface: '#EFE8E4',
    disabledText: '#776F71',
  },
  feedback: {
    success: '#2A5817',
    successSurface: '#D4E1CF',
    warning: '#6E3D00',
    warningSurface: '#EBD9C9',
    error: '#8C3A22',
    errorSurface: '#F4E8E4',
    info: '#004F7C',
    infoSurface: '#CDDFEF',
  },
  // viewer: fundo da galeria de fotos em tela cheia (072), quase opaco para a foto ganhar contraste.
  overlay: { scrim: 'rgba(16,12,13,0.48)', viewer: 'rgba(16,12,13,0.94)' },
} as const
