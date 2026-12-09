import KFSDK from '@kissflow/lowcode-client-sdk'
import React, { useState, useEffect } from 'react'
import { createDevKissflow, isLocalPreviewHost } from './devKissflow.js'

let kf
export function SDKWrapper(props) {
    const [kfInstance, setKfInstance] = useState(null)

    useEffect(function onLoad() {
        if (isLocalPreviewHost() && !window.__KF_PREVIEW_MOCK) {
            const sdk = createDevKissflow()
            window.kf = kf = sdk
            setKfInstance(sdk)
            console.info('Local preview: Kissflow dev tenant')
            return
        }
        if (!window.kf) {
            KFSDK.initialize()
                .then((sdk) => {
                    window.kf = kf = sdk
                    setKfInstance(sdk)
                    console.info('SDK initialized successfully')
                })
                .catch((err) => {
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
