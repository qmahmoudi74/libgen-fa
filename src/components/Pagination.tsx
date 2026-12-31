import Link from "next/link";
import { formatNumber } from "@/lib/format";
import { Icon } from "./Icon";

function hrefFor(page: number, preserve: string, basePath: string) {
  const params = new URLSearchParams(preserve);
  if (page > 1) params.set("page", String(page));
  else params.delete("page");
  const query = params.toString();
  return query ? `${basePath}?${query}` : basePath;
}

/** فهرست صفحات با سه‌نقطه: 1 … 4 5 [6] 7 8 … 80 */
function pageWindow(page: number, pages: number): Array<number | "dots"> {
  const set = new Set<number>([1, pages, page - 1, page, page + 1]);
  const list = [...set]
    .filter((n) => n >= 1 && n <= pages)
    .sort((a, b) => a - b);
  const result: Array<number | "dots"> = [];
  let prev = 0;
  for (const n of list) {
    if (n - prev > 1) result.push("dots");
    result.push(n);
    prev = n;
  }
  return result;
}

export function Pagination({
  page,
  pages,
  preserve,
  basePath = "/search",
}: {
  page: number;
  pages: number;
  preserve: string;
  basePath?: string;
}) {
  if (pages <= 1) return null;
  return (
    <nav
      className="mt-6 flex flex-wrap items-center justify-center gap-1.5"
      aria-label="صفحه‌بندی"
    >
      {page > 1 ? (
        <>
          <Link
            href={hrefFor(1, preserve, basePath)}
            className="btn btn-sm btn-ghost btn-icon"
            title="صفحهٔ اول"
            aria-label="صفحهٔ اول"
          >
            <Icon name="caretDoubleRight" size={16} />
          </Link>
          <Link
            href={hrefFor(page - 1, preserve, basePath)}
            className="btn btn-sm"
            rel="prev"
          >
            <Icon name="caretRight" size={15} /> قبلی
          </Link>
        </>
      ) : (
        <>
          <span
            className="btn btn-sm btn-ghost btn-icon pointer-events-none opacity-40"
            aria-hidden="true"
          >
            <Icon name="caretDoubleRight" size={16} />
          </span>
          <span
            className="btn btn-sm pointer-events-none opacity-40"
            aria-disabled="true"
          >
            <Icon name="caretRight" size={15} /> قبلی
          </span>
        </>
      )}

      {pageWindow(page, pages).map((n, i, items) =>
        n === "dots" ? (
          <span
            key={`dots-before-${items[i + 1] ?? pages}`}
            className="px-1 muted"
            aria-hidden="true"
          >
            …
          </span>
        ) : (
          <Link
            key={n}
            href={hrefFor(n, preserve, basePath)}
            aria-current={n === page ? "page" : undefined}
            aria-label={`صفحهٔ ${formatNumber(n)}`}
            className={`btn btn-sm !w-9 !px-0 num ${
              n === page ? "btn-primary" : "btn-outline"
            }`}
          >
            {formatNumber(n)}
          </Link>
        ),
      )}

      {page < pages ? (
        <>
          <Link
            href={hrefFor(page + 1, preserve, basePath)}
            className="btn btn-sm"
            rel="next"
          >
            بعدی <Icon name="caretLeft" size={15} />
          </Link>
          <Link
            href={hrefFor(pages, preserve, basePath)}
            className="btn btn-sm btn-ghost btn-icon"
            title="صفحهٔ آخر"
            aria-label="صفحهٔ آخر"
          >
            <Icon name="caretDoubleLeft" size={16} />
          </Link>
        </>
      ) : (
        <>
          <span
            className="btn btn-sm pointer-events-none opacity-40"
            aria-disabled="true"
          >
            بعدی <Icon name="caretLeft" size={15} />
          </span>
          <span
            className="btn btn-sm btn-ghost btn-icon pointer-events-none opacity-40"
            aria-hidden="true"
          >
            <Icon name="caretDoubleLeft" size={16} />
          </span>
        </>
      )}

      <span className="num mx-2 text-xs muted">
        صفحهٔ {formatNumber(page)} از {formatNumber(pages)}
      </span>
    </nav>
  );
}
