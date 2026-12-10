// vite.config.ts
import { fileURLToPath, URL } from "node:url";
import react from "file:///C:/Users/20969/Desktop/2026study/trea%E5%88%9B%E9%80%A0%E5%8A%9B%E5%A4%A7%E8%B5%9B2/node_modules/@vitejs/plugin-react/dist/index.js";
import { defineConfig } from "file:///C:/Users/20969/Desktop/2026study/trea%E5%88%9B%E9%80%A0%E5%8A%9B%E5%A4%A7%E8%B5%9B2/node_modules/vite/dist/node/index.js";
import { viteSingleFile } from "file:///C:/Users/20969/Desktop/2026study/trea%E5%88%9B%E9%80%A0%E5%8A%9B%E5%A4%A7%E8%B5%9B2/node_modules/vite-plugin-singlefile/dist/esm/index.js";
var __vite_injected_original_import_meta_url = "file:///C:/Users/20969/Desktop/2026study/trea%E5%88%9B%E9%80%A0%E5%8A%9B%E5%A4%A7%E8%B5%9B2/vite.config.ts";
var vite_config_default = defineConfig({
  // 相对路径 + 单文件内联：构建产物可直接双击 dist/index.html 打开
  base: "./",
  plugins: [react(), viteSingleFile()],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", __vite_injected_original_import_meta_url))
    }
  },
  build: {
    // 微信内置浏览器白屏容错：构建目标降至 ES2018
    target: "es2018",
    sourcemap: false,
    assetsInlineLimit: 1024 * 1024,
    cssCodeSplit: false,
    // 输出单文件 IIFE：file:// 下双击打开也能执行（module 脚本在 file:// 有加载限制）
    rollupOptions: {
      output: {
        format: "iife",
        inlineDynamicImports: true
      }
    }
  }
});
export {
  vite_config_default as default
};
//# sourceMappingURL=data:application/json;base64,ewogICJ2ZXJzaW9uIjogMywKICAic291cmNlcyI6IFsidml0ZS5jb25maWcudHMiXSwKICAic291cmNlc0NvbnRlbnQiOiBbImNvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9kaXJuYW1lID0gXCJDOlxcXFxVc2Vyc1xcXFwyMDk2OVxcXFxEZXNrdG9wXFxcXDIwMjZzdHVkeVxcXFx0cmVhXHU1MjFCXHU5MDIwXHU1MjlCXHU1OTI3XHU4RDVCMlwiO2NvbnN0IF9fdml0ZV9pbmplY3RlZF9vcmlnaW5hbF9maWxlbmFtZSA9IFwiQzpcXFxcVXNlcnNcXFxcMjA5NjlcXFxcRGVza3RvcFxcXFwyMDI2c3R1ZHlcXFxcdHJlYVx1NTIxQlx1OTAyMFx1NTI5Qlx1NTkyN1x1OEQ1QjJcXFxcdml0ZS5jb25maWcudHNcIjtjb25zdCBfX3ZpdGVfaW5qZWN0ZWRfb3JpZ2luYWxfaW1wb3J0X21ldGFfdXJsID0gXCJmaWxlOi8vL0M6L1VzZXJzLzIwOTY5L0Rlc2t0b3AvMjAyNnN0dWR5L3RyZWElRTUlODglOUIlRTklODAlQTAlRTUlOEElOUIlRTUlQTQlQTclRTglQjUlOUIyL3ZpdGUuY29uZmlnLnRzXCI7aW1wb3J0IHsgZmlsZVVSTFRvUGF0aCwgVVJMIH0gZnJvbSAnbm9kZTp1cmwnXG5pbXBvcnQgcmVhY3QgZnJvbSAnQHZpdGVqcy9wbHVnaW4tcmVhY3QnXG5pbXBvcnQgeyBkZWZpbmVDb25maWcgfSBmcm9tICd2aXRlJ1xuaW1wb3J0IHsgdml0ZVNpbmdsZUZpbGUgfSBmcm9tICd2aXRlLXBsdWdpbi1zaW5nbGVmaWxlJ1xuXG5leHBvcnQgZGVmYXVsdCBkZWZpbmVDb25maWcoe1xuICAvLyBcdTc2RjhcdTVCRjlcdThERUZcdTVGODQgKyBcdTUzNTVcdTY1ODdcdTRFRjZcdTUxODVcdTgwNTRcdUZGMUFcdTY3ODRcdTVFRkFcdTRFQTdcdTcyNjlcdTUzRUZcdTc2RjRcdTYzQTVcdTUzQ0NcdTUxRkIgZGlzdC9pbmRleC5odG1sIFx1NjI1M1x1NUYwMFxuICBiYXNlOiAnLi8nLFxuICBwbHVnaW5zOiBbcmVhY3QoKSwgdml0ZVNpbmdsZUZpbGUoKV0sXG4gIHJlc29sdmU6IHtcbiAgICBhbGlhczoge1xuICAgICAgJ0AnOiBmaWxlVVJMVG9QYXRoKG5ldyBVUkwoJy4vc3JjJywgaW1wb3J0Lm1ldGEudXJsKSksXG4gICAgfSxcbiAgfSxcbiAgYnVpbGQ6IHtcbiAgICAvLyBcdTVGQUVcdTRGRTFcdTUxODVcdTdGNkVcdTZENEZcdTg5QzhcdTU2NjhcdTc2N0RcdTVDNEZcdTVCQjlcdTk1MTlcdUZGMUFcdTY3ODRcdTVFRkFcdTc2RUVcdTY4MDdcdTk2NERcdTgxRjMgRVMyMDE4XG4gICAgdGFyZ2V0OiAnZXMyMDE4JyxcbiAgICBzb3VyY2VtYXA6IGZhbHNlLFxuICAgIGFzc2V0c0lubGluZUxpbWl0OiAxMDI0ICogMTAyNCxcbiAgICBjc3NDb2RlU3BsaXQ6IGZhbHNlLFxuICAgIC8vIFx1OEY5M1x1NTFGQVx1NTM1NVx1NjU4N1x1NEVGNiBJSUZFXHVGRjFBZmlsZTovLyBcdTRFMEJcdTUzQ0NcdTUxRkJcdTYyNTNcdTVGMDBcdTRFNUZcdTgwRkRcdTYyNjdcdTg4NENcdUZGMDhtb2R1bGUgXHU4MTFBXHU2NzJDXHU1NzI4IGZpbGU6Ly8gXHU2NzA5XHU1MkEwXHU4RjdEXHU5NjUwXHU1MjM2XHVGRjA5XG4gICAgcm9sbHVwT3B0aW9uczoge1xuICAgICAgb3V0cHV0OiB7XG4gICAgICAgIGZvcm1hdDogJ2lpZmUnLFxuICAgICAgICBpbmxpbmVEeW5hbWljSW1wb3J0czogdHJ1ZSxcbiAgICAgIH0sXG4gICAgfSxcbiAgfSxcbn0pXG4iXSwKICAibWFwcGluZ3MiOiAiO0FBQXVXLFNBQVMsZUFBZSxXQUFXO0FBQzFZLE9BQU8sV0FBVztBQUNsQixTQUFTLG9CQUFvQjtBQUM3QixTQUFTLHNCQUFzQjtBQUgwSyxJQUFNLDJDQUEyQztBQUsxUCxJQUFPLHNCQUFRLGFBQWE7QUFBQTtBQUFBLEVBRTFCLE1BQU07QUFBQSxFQUNOLFNBQVMsQ0FBQyxNQUFNLEdBQUcsZUFBZSxDQUFDO0FBQUEsRUFDbkMsU0FBUztBQUFBLElBQ1AsT0FBTztBQUFBLE1BQ0wsS0FBSyxjQUFjLElBQUksSUFBSSxTQUFTLHdDQUFlLENBQUM7QUFBQSxJQUN0RDtBQUFBLEVBQ0Y7QUFBQSxFQUNBLE9BQU87QUFBQTtBQUFBLElBRUwsUUFBUTtBQUFBLElBQ1IsV0FBVztBQUFBLElBQ1gsbUJBQW1CLE9BQU87QUFBQSxJQUMxQixjQUFjO0FBQUE7QUFBQSxJQUVkLGVBQWU7QUFBQSxNQUNiLFFBQVE7QUFBQSxRQUNOLFFBQVE7QUFBQSxRQUNSLHNCQUFzQjtBQUFBLE1BQ3hCO0FBQUEsSUFDRjtBQUFBLEVBQ0Y7QUFDRixDQUFDOyIsCiAgIm5hbWVzIjogW10KfQo=
