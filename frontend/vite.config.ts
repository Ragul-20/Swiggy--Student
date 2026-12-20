import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';

const projectRoot = import.meta.dirname;

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, projectRoot, '');
  const disableHmr = process.env.DISABLE_HMR === 'true';
  const apiTarget = env.VITE_API_URL?.trim() || 'http://localhost:5000';

  return {
    root: projectRoot,
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." still resolve in production builds.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(projectRoot, 'dist');
          const srcAssets = path.resolve(projectRoot, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': projectRoot,
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      proxy: {
        '/api': {
          target: apiTarget,
          changeOrigin: true,
        },
      },
      fs: {
        strict: true,
        allow: [projectRoot],
      },
      hmr: !disableHmr,
      watch: disableHmr
        ? null
        : {
            ignored: [
              '**/node_modules/**',
              '**/.git/**',
              '**/dist/**',
              '**/build/**',
              '**/coverage/**',
              '**/.vercel/**',
              '**/AppData/**',
              '**/NTUSER.DAT*',
              '**/*.log',
            ],
            awaitWriteFinish: {
              stabilityThreshold: 150,
              pollInterval: 50,
            },
          },
    },
    preview: {
      port: 3000,
      host: '0.0.0.0',
    },
  };
});
