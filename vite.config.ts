import { defineConfig, type Plugin } from 'vite';

export type BuildPlatform = 'local' | 'crazygames' | 'playgama' | 'ytplayables';

const SDK_SCRIPTS: Record<Exclude<BuildPlatform, 'local'>, string> = {
  crazygames: 'https://sdk.crazygames.com/crazygames-sdk-v3.js',
  playgama: 'https://bridge.playgama.com/v2/stable/playgama-bridge.js',
  ytplayables: 'https://www.youtube.com/game_api/v1',
};

function resolvePlatform(): BuildPlatform {
  const raw = (process.env.VITE_PLATFORM || 'local').toLowerCase();
  if (raw === 'crazygames' || raw === 'playgama' || raw === 'ytplayables') return raw;
  return 'local';
}

function platformSdkPlugin(platform: BuildPlatform): Plugin {
  return {
    name: 'flipper-pop-platform-sdk',
    transformIndexHtml(html) {
      if (platform === 'local') return html;
      return {
        html,
        tags: [{ tag: 'script', attrs: { src: SDK_SCRIPTS[platform] }, injectTo: 'head-prepend' }],
      };
    },
    renderChunk(code) {
      if (!code.includes('https://threejs.org/') && !code.includes('https://github.com/mrdoob/three.js')) {
        return null;
      }
      return {
        code: code
          .replaceAll('https://threejs.org/', 'threejs.org/')
          .replaceAll('https://github.com/mrdoob/three.js', 'github.com/mrdoob/three.js'),
        map: null,
      };
    },
  };
}

export default defineConfig(() => {
  const platform = resolvePlatform();
  return {
    base: './',
    define: { 'import.meta.env.VITE_PLATFORM': JSON.stringify(platform) },
    plugins: [platformSdkPlugin(platform)],
    build: {
      outDir: 'dist',
      emptyOutDir: true,
      target: 'es2022',
      rollupOptions: {
        output: {
          entryFileNames: 'assets/app-[hash].js',
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash][extname]',
        },
      },
    },
  };
});
