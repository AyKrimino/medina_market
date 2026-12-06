import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Proxy /api -> backend FastAPI : les fetch sont en relatif "/api/..."
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': 'http://localhost:8000',
    },
  },
})
