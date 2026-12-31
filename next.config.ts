import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // هنگام ساخت اپ دسکتاپ Tauri (اسکریپت prepare-tauri) فعال می‌شود
  ...(process.env.NEXT_OUTPUT === "standalone"
    ? { output: "standalone" as const }
    : {}),
  reactStrictMode: true,
  poweredByHeader: false,
  // نشانگر شناور حالت توسعه مزاحم رابط کاربری است؛ خطاهای واقعی همچنان نمایش داده می‌شوند
  devIndicators: false,
  // ماژول‌های بومی ONNX Runtime نباید توسط باندلر Next پردازش شوند
  serverExternalPackages: ["@huggingface/transformers", "onnxruntime-node"],
  images: {
    // کاورها از طریق پروکسی /api/covers لود می‌شوند، نیازی به remotePatterns نیست.
    unoptimized: true,
  },
  async redirects() {
    return [
      {
        source: "/last",
        has: [{ type: "query", key: "mode", value: "modified" }],
        destination: "/latest?view=modified",
        permanent: false,
      },
      {
        source: "/last",
        has: [{ type: "query", key: "mode", value: "objects" }],
        destination: "/latest?view=library&curtab=e",
        permanent: false,
      },
      {
        source: "/last",
        destination: "/latest?view=library",
        permanent: false,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/api/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "no-referrer" },
        ],
      },
    ];
  },
};

export default nextConfig;
