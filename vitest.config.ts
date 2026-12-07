import { getViteConfig } from 'astro/config';

// Astro 的容器 API 要在测试里渲染 .astro 组件（文章页的标签一节），
// 组件依赖 import.meta.env.BASE_URL 与 Astro 的 Vite 插件，所以配置走 getViteConfig。
export default getViteConfig({
  test: {
    include: ['tests/**/*.test.ts'],
    environment: 'node',
  },
});
