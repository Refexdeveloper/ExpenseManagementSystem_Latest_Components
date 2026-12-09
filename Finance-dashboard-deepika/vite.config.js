import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'node:path'
import { existsSync, writeFileSync } from 'fs'
import { resolve } from 'path'

const certFile = path.resolve('./cert/localhost.crt')
const keyFile = path.resolve('./cert/localhost.key')
const https = existsSync(certFile) && existsSync(keyFile) ? { cert: certFile, key: keyFile } : undefined

// https://vitejs.dev/config/
export default defineConfig({
    plugins: [
        react(),

        {
            name: 'emit-manifest-vite-plugin',
            writeBundle() {
                const manifestContent = {
                    Category: 'Page',
                    Framework: 'React',
                }
                const outputPath = resolve(__dirname, 'dist/manifest.json')
                writeFileSync(
                    outputPath,
                    JSON.stringify(manifestContent, null, 2)
                )
            },
        },
    ],
    base: '',
    build: {
        target: 'es2022',
    },
    server: {
        ...(https ? { https } : {}),
        host: '0.0.0.0',
        port: 5173,
        // typeStyles imports expense icons from the folder next to this app.
        fs: {
            allow: [path.resolve(__dirname), path.resolve(__dirname, '..')],
        },
    },
})
