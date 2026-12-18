import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: 'export', // 开启纯静态导出，构建时会生成 out 目录
  images: {
    unoptimized: true, // 静态导出模式下必须关闭图片优化
  },
  remotePatterns: [
    {
      protocol: "https",
      hostname: "picsum.photos",
    },
  ],
};

export default nextConfig;
