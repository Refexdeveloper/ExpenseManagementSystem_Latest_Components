/** Localhost stand-in that calls the Kissflow dev tenant through the Vite proxy. Not used inside Kissflow. */

export const DEV_ACCOUNT_ID = 'AcCMptp3yqcn'
const DEV_ORIGIN = 'https://development-refexgroup.kissflow.com'

export function isLocalPreviewHost() {
    if (typeof window === 'undefined') return false
    const host = window.location.hostname
    return host === 'localhost' || host === '127.0.0.1'
}

async function readBody(res) {
    const text = await res.text()
    if (!text) return null
    try {
        return JSON.parse(text)
    } catch {
        return { message: text.slice(0, 200) }
    }
}

export function createDevKissflow() {
    const user = {
        _id: '',
        Name: 'Dev user',
        Email: '',
        Company: 'development-refexgroup',
        AppRoles: [{ Name: 'Finance Manager' }],
    }
    const account = { _id: DEV_ACCOUNT_ID, Name: 'development-refexgroup' }

    const sdk = {
        user,
        account,
        context: { user, account },
        async api(path, options = {}) {
            const url = String(path || '')
            const res = await fetch(url, {
                method: options.method || 'GET',
                headers: { Accept: 'application/json', ...(options.headers || {}) },
                body: options.body,
                credentials: 'include',
            })
            const data = await readBody(res)
            if (!res.ok || data?.type === 'error' || data?.status === 'error') {
                const message = data?.message || data?.en_message || data?.Message || `Kissflow dev returned ${res.status}`
                const error = new Error(message)
                error.status = res.status
                throw error
            }
            return data
        },
        app: {
            async setVariable() {},
            async getVariable() {
                return ''
            },
            getProcess() {
                return {
                    async createItem() {
                        return { _id: '', _activity_instance_id: '' }
                    },
                    openForm() {
                        window.open(`${DEV_ORIGIN}/view/home`, '_blank', 'noopener')
                    },
                }
            },
            page: { openPopup() {} },
        },
        client: {
            showInfo(message) {
                console.info(message)
            },
        },
    }
    return sdk
}
