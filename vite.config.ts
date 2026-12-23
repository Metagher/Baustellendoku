import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Relative Pfade, damit die App auch in einem Unterverzeichnis (GitHub Pages) läuft.
export default defineConfig({ base: './', plugins: [react()], build: { chunkSizeWarningLimit: 2500 } })
