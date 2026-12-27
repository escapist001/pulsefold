import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    rolldownOptions: {
      output: {
        // Геометрия и WebGL обновляются независимо от модели инструмента.
        codeSplitting: {
          groups: [
            { name: 'geometry', test: /[\\/]three[\\/]build[\\/]three\.core\.js/ },
            { name: 'webgl', test: /[\\/]three[\\/]build[\\/]three\.module\.js/ },
          ],
        },
      },
    },
  },
})
