# Recursos visuais do plano 022

Originais preservados em `img reference/Assets/` (raiz compartilhada). Este diretório contém somente recursos usados, copiados sem alterar os arquivos de origem. Os SVGs próprios são incorporados por `motifs.ts`/`MGArtwork` para funcionar em web e React Native, mantendo a geometria; preenchimentos usam tokens MG.

| Origem | Uso |
| --- | --- |
| AS-01-cachorrinho-rosto.png | TutorRegister, com o AS-18 |
| AS-02-poodle.png | Home, TutorSearch (cards sem foto), ServiceProviders (cards sem foto), GroomerProfile (sem foto) |
| AS-03-cachorrinho-inteiro.png | ReviewBooking, Conversations profissional |
| AS-04-mascote-cadastro.png | Register, ProfessionalRegistration, ServiceMenu, ServiceLocation, WeeklyAvailability, BecomeAProvider, DesignSystemShowcase |
| AS-05-pegadas-placeholder.svg | MGAvatar pet: Pets, reservas, fichas, solicitações, PetForm |
| AS-06-pegadas-decorativas.svg | PublicProfile, ReviewDetail |
| AS-17-simbolo-tres-lobulos.svg | MGBrand: Login,Welcome,ForgotPassword,ResetPassword,VerifyEmail |
| AS-18-gatinho.png | Conversations profissional; TutorRegister |
| AS-19-gatinho-inteiro.png | MyBookings vazio, com o AS-03; ReviewBooking quando o pet é gato |
| AS-20-gato-peludo.png | Home e GroomerProfile sem foto, com o AS-02 |
| AS-21-mascote-gato.png | Welcome, com o mascote cão; pedido enviado para gato; aviso de gatos no cardápio |

`MGArtworkDuo` mostra cão e gato juntos, para telas em que a espécie não é conhecida. Quando a tela conhece o pet, use só a ilustração da espécie dele.

`MGArtwork` preserva proporção, remove decoração da árvore acessível e oferece fallback vetorial em falha. Fotos reais não são substituídas por estas ilustrações. Os ícones usam a biblioteca Lucide já instalada (geometrias correspondentes AS13–16); licença de origem preservada neste diretório.
