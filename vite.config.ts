import { fileURLToPath, URL } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

const CSP_PROD =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'";
// 開発時のみ Vite の React Refresh と HMR WebSocket に必要な最小限を許可する。
const CSP_DEV =
  "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' ws: wss:; worker-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'self'";

function devCspPlugin(): Plugin {
  return {
    name: 'clouddrill-dev-csp',
    apply: 'serve',
    transformIndexHtml(html) {
      return html.replace(CSP_PROD, CSP_DEV);
    },
  };
}

export default defineConfig({
  // 相対パスで出力し、サブパス配下の静的ホスティングでも動くようにする。
  base: './',
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  plugins: [
    devCspPlugin(),
    react(),
    tailwindcss(),
    VitePWA({
      // 演習中に勝手に再読み込みしないよう、更新は利用者の操作で反映する。
      registerType: 'prompt',
      includeAssets: ['favicon.svg', 'icons/apple-touch-icon.png', 'theme-init.js'],
      manifest: {
        name: 'CloudDrill',
        short_name: 'CloudDrill',
        description: 'AWS認定資格（CLF-C02 / SAA-C03）の学習ワークベンチ',
        lang: 'ja',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#F6F8FC',
        theme_color: '#2563EB',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          {
            src: 'icons/icon-maskable-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
          { src: 'favicon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,woff2,json}'],
        // 画面で使うのは欧文と数字だけなので、他言語の字形は事前取得しない。
        globIgnores: ['**/*-{cyrillic,greek,vietnamese}*.woff2', '**/*-extra-*.woff2'],
        cleanupOutdatedCaches: true,
        navigateFallback: 'index.html',
      },
    }),
  ],
  build: {
    target: 'es2022',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react',
              test: /node_modules[\\/](react|react-dom|react-router|react-router-dom|scheduler)[\\/]/,
              priority: 30,
            },
            {
              name: 'charts',
              test: /node_modules[\\/](recharts|d3-[a-z-]+|victory-vendor)[\\/]/,
              priority: 20,
            },
            { name: 'dnd', test: /node_modules[\\/]@dnd-kit[\\/]/, priority: 20 },
            { name: 'data', test: /node_modules[\\/](dexie|zod|date-fns)[\\/]/, priority: 10 },
          ],
        },
      },
    },
  },
});
