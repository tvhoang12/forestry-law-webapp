import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const backendTarget = env.VITE_BACKEND_URL || 'http://localhost:3001';

  return {
    plugins: [react()],
    server: {
      port: 5173,
      // Trình duyệt chỉ nói chuyện với origin của Vite (localhost:5173); /api được proxy sang backend
      // nên cookie phiên HttpOnly fl_jwt (SameSite=Strict, không đặt Domain) vẫn là cookie cùng origin.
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
