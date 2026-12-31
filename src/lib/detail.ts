import "server-only";
import {
  ADD_KEYS,
  DETAIL_ADD_KEYS,
  isObject,
  type ObjectKey,
} from "./constants";
import { coverPath, languageName, validYear } from "./format";
import { fetchJsonApi } from "./json-api";
import { parseAdsHtml, parseFilePageHtml } from "./parse-detail";
import type {
  AddField,
  BookDetail,
  DownloadInfo,
  JsonRecord,
  JsonResponse,
} from "./types";
import { safe, UpstreamError, upstreamText, upstreamUrl } from "./upstream";

export function field(
  record: JsonRecord | undefined,
  key: string,
): string | undefined {
  const value = record?.[key];
  return typeof value === "string" || typeof value === "number"
    ? String(value)
    : undefined;
}

export function addFields(record: JsonRecord | undefined): AddField[] {
  const add = record?.add as Record<string, JsonRecord> | undefined;
  if (!add) return [];
  return Object.values(add)
    .map((a) => ({
      key: field(a, "key") ?? "",
      name: field(a, "name_en") ?? `کلید ${field(a, "key") ?? ""}`,
      value: field(a, "value") ?? "",
    }))
    .filter((a) => a.value && a.value.length < 2000);
}

function addValue(add: AddField[], key: number): string | undefined {
  return add.find((a) => a.key === String(key))?.value;
}

function relatedIds(
  record: JsonRecord | undefined,
  key: "editions" | "files" | "works" | "series",
) {
  const group = record?.[key] as Record<string, JsonRecord> | undefined;
  if (!group) return [];
  return Object.entries(group).map(([keyId, r]) => ({
    id:
      field(r, key === "editions" ? "e_id" : key === "files" ? "f_id" : "") ??
      keyId,
    title: field(r, "title"),
  }));
}

export async function getDownloadInfo(md5: string): Promise<DownloadInfo> {
  if (!/^[a-f0-9]{32}$/i.test(md5))
    throw new UpstreamError("MD5 نامعتبر است", 400);
  const html = await upstreamText(upstreamUrl("ads.php", { md5 }));
  return parseAdsHtml(html, md5);
}

export async function getBookDetail(id: string): Promise<BookDetail> {
  if (!/^\d+$/.test(id)) throw new UpstreamError("شناسه فایل نامعتبر است", 400);
  const response = await fetchJsonApi({
    object: "f",
    ids: id,
    fields: "*",
    addkeys: DETAIL_ADD_KEYS,
  });
  const record =
    !Array.isArray(response) && !("error" in response)
      ? (response[id] as JsonRecord | undefined)
      : undefined;
  if (!record) throw new UpstreamError("فایلی با این شناسه یافت نشد", 404);

  const md5 = field(record, "md5");
  const editionId = relatedIds(record, "editions")[0]?.id;
  const adds = addFields(record);

  const [editionResponse, download, filePage] = await Promise.all([
    editionId
      ? safe(
          fetchJsonApi({
            object: "e",
            ids: editionId,
            fields: "*",
            addkeys: DETAIL_ADD_KEYS,
          }),
          {},
        )
      : Promise.resolve({} as JsonResponse),
    md5 ? safe(getDownloadInfo(md5), undefined) : Promise.resolve(undefined),
    safe(upstreamText(upstreamUrl("file.php", { id })), ""),
  ]);

  const edition =
    !Array.isArray(editionResponse) && editionId
      ? (editionResponse[editionId] as JsonRecord | undefined)
      : undefined;
  const editionAdds = addFields(edition);
  const allAdds = [...editionAdds, ...adds];
  const mirrors = filePage ? parseFilePageHtml(filePage).mirrors : [];
  const libgenId = field(record, "libgen_id");
  const langCode = addValue(allAdds, ADD_KEYS.language);

  return {
    id,
    md5,
    title:
      field(edition, "title") ||
      download?.title ||
      field(record, "locator")?.replace(/\.[a-z0-9]+$/i, "") ||
      `فایل ${id}`,
    series: field(edition, "series_name") || download?.series,
    authors: field(edition, "author") || download?.authors,
    publisher: field(edition, "publisher") || download?.publisher,
    year: validYear(field(edition, "year") || download?.year),
    isbn: download?.isbn,
    language: langCode ? languageName(undefined, langCode) : undefined,
    pages: field(edition, "pages") || field(record, "pages"),
    size: field(record, "filesize"),
    extension: field(record, "extension"),
    description: addValue(allAdds, ADD_KEYS.description),
    tags: addValue(allAdds, ADD_KEYS.tags),
    toc: addValue(allAdds, ADD_KEYS.toc),
    notes: addValue(allAdds, ADD_KEYS.notes),
    cover:
      download?.cover ??
      coverPath(md5, libgenId, {
        title: field(edition, "title") || download?.title,
        author: field(edition, "author") || download?.authors,
        isbn: download?.isbn,
      }),
    editionId,
    libgenId,
    topic: field(record, "libgen_topic"),
    timeAdded: field(record, "time_added"),
    timeModified: field(record, "time_last_modified"),
    fileName: field(record, "locator"),
    download,
    mirrors,
    addFields: allAdds,
    raw: record,
  };
}

export interface EntityDetail {
  type: ObjectKey;
  id: string;
  record: JsonRecord;
  addFields: AddField[];
  related: Record<string, Array<{ id?: string; title?: string }>>;
}

export async function getEntity(
  type: string,
  id: string,
): Promise<EntityDetail> {
  if (!isObject(type) || type === "f")
    throw new UpstreamError("نوع شیء پشتیبانی نمی‌شود", 400);
  if (!/^\d+$/.test(id)) throw new UpstreamError("شناسه نامعتبر است", 400);
  const response = await fetchJsonApi({
    object: type,
    ids: id,
    fields: "*",
    addkeys: "*",
  });
  const record =
    !Array.isArray(response) && !("error" in response)
      ? (response[id] as JsonRecord | undefined)
      : undefined;
  if (!record) throw new UpstreamError("رکوردی با این شناسه یافت نشد", 404);
  return {
    type: type as ObjectKey,
    id,
    record,
    addFields: addFields(record),
    related: {
      editions: relatedIds(record, "editions"),
      files: relatedIds(record, "files"),
      works: relatedIds(record, "works"),
      series: relatedIds(record, "series"),
    },
  };
}
