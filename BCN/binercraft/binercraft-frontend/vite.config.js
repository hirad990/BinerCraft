import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    host: '0.0.0.0',
    port: Number(process.env.PORT) || 5173,
    proxy: {
      '/bapi': {
        target: process.env.BINERCRAFT_API_ORIGIN || 'https://binercraft.ir',
        changeOrigin: true,
        secure: true,
      },
    },
  },
})
