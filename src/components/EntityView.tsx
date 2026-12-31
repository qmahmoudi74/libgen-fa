import Link from "next/link";
import { CopyButton } from "@/components/CopyButton";
import {
  Breadcrumbs,
  MetadataGrid,
  type MetaEntry,
  SectionTitle,
} from "@/components/ui";
import { baseUrl } from "@/lib/config";
import { OBJECT_SINGULAR } from "@/lib/constants";
import { type EntityDetail, field } from "@/lib/detail";
import { formatNumber } from "@/lib/format";
import { fieldLabel } from "@/lib/labels";
import { Icon, type IconName } from "./Icon";

const SKIP = new Set([
  "add",
  "editions",
  "files",
  "works",
  "series",
  "commentary",
  "visible",
  "editable",
  "time_added",
  "time_last_modified",
]);

const ENTITY_ICON: Partial<Record<string, IconName>> = {
  a: "user",
  s: "bookBookmark",
  p: "buildings",
  e: "bookBookmark",
  w: "penNib",
};

function relatedHref(type: string, id?: string) {
  if (!id) return "#";
  if (type === "editions") return `/edition/${id}`;
  if (type === "files") return `/book/${id}`;
  return `/entity/${type === "works" ? "w" : "s"}/${id}`;
}

const RELATED_LABELS: Record<string, string> = {
  editions: "نسخه‌ها",
  files: "فایل‌ها",
  works: "آثار",
  series: "مجموعه‌ها",
};

const LTR_FIELD =
  /^(md5|doi|isbn|sha|tth|btih|crc32|e_id|f_id|a_id|p_id|s_id|w_id|libgen_id|time_added|time_last_modified|cover_url|locator|extension|doi)/;

export function EntityView({ detail }: { detail: EntityDetail }) {
  const { record, type, id } = detail;
  const entityIcon = ENTITY_ICON[type] ?? "bookBookmark";
  const title =
    field(record, "title") ||
    field(record, "canonical_name") ||
    [field(record, "name"), field(record, "family")]
      .filter(Boolean)
      .join(" ") ||
    `${OBJECT_SINGULAR[type]} ${id}`;

  const entries: MetaEntry[] = Object.entries(record)
    .filter(
      ([key, value]) =>
        !SKIP.has(key) &&
        (typeof value === "string" || typeof value === "number") &&
        String(value).trim() !== "" &&
        String(value) !== "0",
    )
    .map(([key, value]) => ({
      label: fieldLabel(key),
      value: String(value),
      dir: LTR_FIELD.test(key) ? "ltr" : "auto",
      format: /^time_/.test(key)
        ? "date"
        : /^(pages|filesize|libgen_id)$/.test(key) || /_id$/.test(key)
          ? "number"
          : "text",
    }));

  const related = Object.entries(detail.related).filter(
    ([, items]) => items.length > 0,
  );

  return (
    <div className="container-page max-w-5xl space-y-6 py-8">
      <Breadcrumbs
        items={[
          { label: "خانه", href: "/" },
          { label: "جست‌وجو", href: "/search" },
          { label: OBJECT_SINGULAR[type] },
        ]}
      />

      <div className="card p-6 md:p-7">
        <div className="mb-4 flex items-start gap-4">
          <span className="icon-tile icon-tile-brand size-12 rounded-2xl">
            <Icon name={entityIcon} size={22} />
          </span>
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap gap-1.5">
              <span className="badge badge-brand">{OBJECT_SINGULAR[type]}</span>
              <span className="badge badge-outline font-mono" dir="ltr">
                #{formatNumber(id)}
              </span>
            </div>
            <h1 className="text-bidi text-xl font-bold leading-9 md:text-2xl">
              {title}
            </h1>
          </div>
        </div>
        <MetadataGrid entries={entries} />
      </div>

      {related.length > 0 && (
        <section className="card p-6">
          <SectionTitle
            icon={<Icon name="stack" size={18} />}
            title="رکوردهای مرتبط"
            subtitle="زیرآرایه‌های برگردانده‌شده از API رسمی"
          />
          <div className="grid gap-4 md:grid-cols-2">
            {related.map(([group, items]) => (
              <div key={group} className="soft p-4">
                <h3 className="mb-3 flex items-center gap-2 text-sm font-bold">
                  <Icon name="hash" size={14} className="text-brand" />{" "}
                  {RELATED_LABELS[group]}
                  <span className="badge num">
                    {formatNumber(items.length)}
                  </span>
                </h3>
                <ul className="scroll-thin max-h-72 space-y-1.5 overflow-y-auto text-xs">
                  {items.slice(0, 100).map((item) => (
                    <li key={item.id ?? item.title} className="flex gap-2">
                      <Link
                        href={relatedHref(group, item.id)}
                        className="link text-bidi truncate"
                        dir="auto"
                      >
                        {item.title || `شناسهٔ ${item.id}`}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      )}

      {detail.addFields.length > 0 && (
        <details className="card p-6">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-bold">
            <span className="icon-tile icon-tile-violet size-7 rounded-lg">
              <Icon name="hash" size={14} />
            </span>
            فیلدهای توضیحی
            <span className="num badge">
              {formatNumber(detail.addFields.length)}
            </span>
          </summary>
          <div className="table-wrap mt-4">
            <table className="data">
              <thead>
                <tr>
                  <th>کلید</th>
                  <th>نام</th>
                  <th>مقدار</th>
                </tr>
              </thead>
              <tbody>
                {detail.addFields.map((a) => (
                  <tr key={`${a.key}-${a.value}`}>
                    <td className="text-right font-mono text-xs" dir="ltr">
                      {a.key}
                    </td>
                    <td className="text-xs">{a.name}</td>
                    <td className="break-words text-xs">{a.value}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <a
          href={`${baseUrl()}/json.php?object=${type}&ids=${id}&addkeys=*`}
          target="_blank"
          rel="noreferrer"
          className="btn btn-sm"
        >
          <Icon name="arrowSquareOut" size={14} /> JSON اصلی
        </a>
        <CopyButton
          text={JSON.stringify(record, null, 2)}
          label="کپی دادهٔ خام"
          className="btn-soft"
        />
        <Link href="/search" className="btn btn-sm btn-outline">
          جست‌وجوی جدید <Icon name="arrowRight" size={14} />
        </Link>
      </div>
    </div>
  );
}
