import Link from "next/link";
import { Icon } from "@/components/Icon";

export default function NotFound() {
  return (
    <div className="container-page py-28 text-center">
      <span className="icon-tile icon-tile-brand mx-auto mb-5 size-16 rounded-3xl">
        <Icon name="compass" size={30} />
      </span>
      <p className="num mb-1 font-display text-5xl font-bold text-brand">404</p>
      <h1 className="mb-2 text-2xl font-bold">این صفحه پیدا نشد</h1>
      <p className="mb-8 text-sm muted">
        آدرس وارد‌شده وجود ندارد یا جابه‌جا شده است.
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Link href="/" className="btn btn-primary btn-sm">
          <Icon name="house" size={14} /> صفحهٔ اصلی
        </Link>
        <Link href="/search" className="btn btn-soft btn-sm">
          <Icon name="search" size={14} /> جست‌وجوی کتاب
        </Link>
      </div>
    </div>
  );
}
