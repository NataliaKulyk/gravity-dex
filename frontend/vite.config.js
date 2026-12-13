import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'react-vendor', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/, priority: 3 },
            { name: 'web3-vendor', test: /node_modules[\\/]ethers[\\/]/, priority: 2 },
            { name: 'motion-vendor', test: /node_modules[\\/]framer-motion[\\/]/, priority: 1 },
          ],
        },
      },
    },
  },
})
