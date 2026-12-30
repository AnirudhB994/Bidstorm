import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    strictPort: true,
    // The browser sees one origin, so the refresh cookie works without CORS
    proxy: { '/api': 'http://localhost:4001' },
  },
})
