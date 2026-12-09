import { useCallback } from 'react'
import { AppAlert } from '../utils/alert'
import { useAuthStore } from '../store/authStore'

/**
 * Sair da área de admin (061, AC-01): confirma e limpa a sessão. Sem token, `navigation/index.tsx`
 * troca a pilha para o login; a sessão nova começa com cache vazio (`App.tsx`).
 */
export function useAdminSignOut() {
    const logout = useAuthStore(store => store.logout)
    return useCallback(() => {
        AppAlert.alert('Sair', 'Tem certeza de que quer sair da área de admin?', [
            { text: 'Cancelar', style: 'cancel' },
            { text: 'Sair', style: 'destructive', onPress: () => logout() },
        ])
    }, [logout])
}
