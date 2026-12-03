// Plano 056: pets criados pela API nos specs do tutor precisam dos campos do plano 054
// (peso, vacinação) e da foto quando o runtime exige (`petPhotoRequired`).
const PNG_1X1 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='

export const petPhoto = {
  name: 'pet.png',
  mime_type: 'image/png',
  size: Buffer.from(PNG_1X1, 'base64').length,
  base64: PNG_1X1,
}

/** Corpo de POST /pets válido para a API atual. */
export function petBody(overrides = {}) {
  return { species: 'dog', breed: 'SRD', size: 'small', age_years: 3, weight_kg: 8, vaccination_status: 'up_to_date', photo: petPhoto, ...overrides }
}
