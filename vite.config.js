import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (/[/\\](react|react-dom|scheduler)[/\\]/.test(id)) {
            return 'react';
          }
          if (/[/\\](@?firebase)[/\\]/.test(id)) {
            return 'firebase';
          }
          if (/[/\\]leaflet[/\\]/.test(id)) {
            return 'leaflet';
          }
          if (/[/\\](recharts|d3-[^/\\]+|victory-vendor)[/\\]/.test(id)) {
            return 'recharts';
          }
        },
      },
    },
  },
});
