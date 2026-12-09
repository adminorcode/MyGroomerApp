import { useEffect, useState } from 'react'
import { Platform } from 'react-native'
import { API_BASE_URL } from '../../../constants/api'
import api from '../../../services/api'
import { useAuthStore } from '../../../store/authStore'
import { getErrorMessage } from '../../../utils/error'

type Loaded = { uri: string; objectUrl: string | null }

async function download(path: string, token: string, mimeType: string): Promise<Loaded> {
    if (Platform.OS === 'web') {
        const response = await api.get(path, { responseType: 'blob' })
        const objectUrl = URL.createObjectURL(response.data as Blob)
        return { uri: objectUrl, objectUrl }
    }
    const { File, Paths } = await import('expo-file-system')
    const extension = mimeType === 'application/pdf' ? 'pdf' : mimeType === 'image/png' ? 'png' : 'jpg'
    const target = new File(Paths.cache, `mg-admin-${Date.now()}-${Math.random().toString(36).slice(2)}.${extension}`)
    const result = await File.downloadFileAsync(`${API_BASE_URL}${path}`, target, { headers: { Authorization: `Bearer ${token}` } })
    return { uri: result.uri, objectUrl: null }
}

function release(file: Loaded | null) {
    if (file?.objectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') URL.revokeObjectURL(file.objectUrl)
}

/**
 * Ticket 062: baixa um arquivo protegido da área de admin (anexo do cadastro ou foto da galeria)
 * com o token da conta e devolve uma URI local, com carregando e erro. Cada `attempt` novo baixa
 * de novo: no anexo do cadastro, cada abertura grava uma leitura no rastro (D04).
 */
export function useProtectedFile(path: string | null, mimeType = 'image/jpeg', attempt = 0) {
    const token = useAuthStore(state => state.token)
    const [state, setState] = useState<{ uri: string | null; error: string | null; loading: boolean }>({ uri: null, error: null, loading: false })

    useEffect(() => {
        if (!path || !token) {
            setState({ uri: null, error: null, loading: false })
            return
        }
        let active = true
        let loaded: Loaded | null = null
        setState({ uri: null, error: null, loading: true })
        download(path, token, mimeType)
            .then(file => {
                if (!active) { release(file); return }
                loaded = file
                setState({ uri: file.uri, error: null, loading: false })
            })
            .catch(error => {
                if (active) setState({ uri: null, error: getErrorMessage(error), loading: false })
            })
        return () => {
            active = false
            release(loaded)
        }
    }, [path, token, mimeType, attempt])

    return state
}
