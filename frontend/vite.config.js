import { fileURLToPath } from 'node:url'
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig(({ mode }) => {
  const root = fileURLToPath(new URL('..', import.meta.url))
  const { NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY } = loadEnv(mode, root, 'NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY')
  return {
    define: {
      __REALKYC_CLERK_KEY__: JSON.stringify(NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY || ''),
    },
    plugins: [react()],
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: 'http://127.0.0.1:8000',
          changeOrigin: false,
        }
      }
    },
    build: {
      outDir: 'build',
    },
  }
})
