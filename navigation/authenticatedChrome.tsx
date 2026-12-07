import { createContext, useContext } from 'react'

/**
 * A área autenticada consome o inset superior uma vez, no contêiner de `navigation/index.tsx`.
 * Telas dentro dela (MGScreen, Chat) não repetem a borda `top` do safe area.
 */
export const AuthenticatedChromeContext = createContext(false)

export function useAuthenticatedChrome() {
    return useContext(AuthenticatedChromeContext)
}
