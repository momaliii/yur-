import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  // Use '/' for web deployment (Netlify, Vercel, etc.)
  // For Electron builds, this can be overridden via --base flag if needed
  base: '/',
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
  },
})
