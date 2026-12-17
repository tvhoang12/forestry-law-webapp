import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendTarget = env.VITE_BACKEND_URL || 'http://localhost:3001';

  return {
    plugins: [react()],
    optimizeDeps: { include: ["tesseract.js", "fflate"] },
    server: {
      port: 5173,
      proxy: {
        '/api': {
          target: backendTarget,
          changeOrigin: true,
        },
        '/health': {
          target: backendTarget,
          changeOrigin: true,
        },
        '/backend-root-health': {
          target: backendTarget,
          changeOrigin: true,
          rewrite: () => '/',
        },
      },
    },
  };
});
