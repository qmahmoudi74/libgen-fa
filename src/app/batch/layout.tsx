import type { Metadata } from "next";

export const metadata: Metadata = { title: "جست‌وجوی دسته‌ای" };

export default function BatchLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
