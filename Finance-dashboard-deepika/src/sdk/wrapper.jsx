import KFSDK from '@kissflow/lowcode-client-sdk'
import React, { useState, useEffect } from 'react'

let kf
export function SDKWrapper(props) {
    const [kfInstance, setKfInstance] = useState(null)

    useEffect(function onLoad() {
        if (!window.kf) {
            KFSDK.initialize()
                .then((sdk) => {
                    window.kf = kf = sdk
                    setKfInstance(sdk)
                    console.info('SDK initialized successfully')
                })
                .catch(async (err) => {
                    if (import.meta.env.DEV) {
                        const { createMockKf } = await import('./mockKf.js')
                        window.kf = kf = createMockKf()
                        setKfInstance(window.kf)
                        console.info('Kissflow SDK unavailable — showing local mock data')
                        return
                    }
                    setKfInstance({ isError: true })
                    console.error('Error initializing SDK:', err)
                })
        } else {
            kf = window.kf
            setKfInstance(window.kf)
        }
    }, [])

    return (
        <React.Fragment>
            {kfInstance && !kfInstance.isError && props.children}
            {kfInstance && kfInstance.isError && (
                <h3>Please use this component inside Kissflow</h3>
            )}
        </React.Fragment>
    )
}

export { kf }
