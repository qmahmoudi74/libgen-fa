# API / منابع داده‌ی Libgen (libgen.la)

> بررسی زنده و آزمایش‌شده در ۲۰۲۶-۱۲-۳۰. سایت پشت Cloudflare است و `robots.txt` آن `Disallow: /` دارد؛ پس برای ساخت نسخه‌ی فارسی حتماً یک **پروکسی سمت سرور** لازم است (هدر `Access-Control-Allow-Origin` ارسال نمی‌شود و تماس مستقیم از مرورگر با CORS شکست می‌خورد).

## ۱. API رسمی JSON: `GET https://libgen.la/json.php`

منوی سایت: **OTHERS → API** → همان `https://libgen.la/json.php` (بدون پارامتر، صفحه‌ی مستندات انگلیسی برمی‌گردد؛ با پارامتر `object` خروجی `application/json` می‌دهد).

- حداکثر **۱۰٬۰۰۰ رکورد** در هر پاسخ.
- پاسخ یک **شیء با کلید = شناسه‌ی رکورد** است (نه آرایه). اگر نتیجه‌ای نباشد: `[]`.
- پارامتر نامعتبر/ناقص → `{"error":"No Request keys"}` (مثلاً `?object=x`).
- فیلدها عمدتاً **رشته** هستند (حتی اعداد)، و مقادیر خصوصی/تاریخ‌ها گاهی `null`.
- زیرآرایه‌های وابسته (مخصوص حالت `ids`): `add` (فیلدهای توضیحی اضافه)، `files`، `editions`، `works`، `series`.

### پارامترها

| پارامتر | ضروری | توضیح |
|---|---|---|
| `object` | ✅ | `a` نویسندگان، `s` مجموعه‌ها/سری‌ها، `p` ناشران، `e` نسخه‌ها (Editions)، `f` فایل‌ها، `w` آثار |
| `ids` | – | لیست شناسه‌ها با کاما؛ اطلاعات رکوردهای مشخص + زیرآرایه‌های وابسته |
| `id_start`, `id_end` | – | بازه‌ی شناسه |
| `mode` | – | `last` (آخرین اضافه‌شده‌ها) یا `modified` (آخرین تغییرکرده‌ها) |
| `timefirst`, `timelast` | – | بازه‌ی زمان اضافه/تغییر، فرمت `YYYY-MM-DD` (همراه `mode`) |
| `fields` | – | لیست ستون‌های جدول اصلی با کاما، پیش‌فرض `*` |
| `addkeys` | – | کلیدهای فیلدهای توضیحی اضافه (زیرآرایه‌ی `add`)، مثل `101,308,996` یا `*` |
| `topic` | – | مخزن، مخصوص `object=f`: `l` لیبجن، `c` کمیک، `m` مجلات، `a` مقالات علمی، `s` استانداردها، `f` داستانی، `r` داستانی روسی |
| `limit1`, `limit2` | – | فقط `limit1` → اولین N رکورد؛ `limit1` و `limit2` هردو → `limit2` رکورد از آفست `limit1`. **نکته:** `limit1=0` به معنی «تنظیم نشده» است و نادیده گرفته می‌شود (آزمایش شد) |

### کلیدهای جستجو بر اساس `object`

| object | کلیدهای قابل جستجو |
|---|---|
| `f` | `id_start, id_end, ids, timelast, timefirst, md5, tth, sha1, sha256, crc32, edonkey, aich, btih` |
| `e` | `id_start, id_end, ids, timelast, timefirst, doi, isbn, dois` |
| `s`, `a`, `p`, `w` | `id_start, id_end, ids, timelast, timefirst` |

نکتهٔ مهم: **این API جستجوی متن آزاد (full-text) ندارد**؛ فقط بازیابی با شناسه/هش/بازه است. جستجوی متنی از `index.php` می‌آید (بخش ۲).

### نمونه‌های تأییدشده

```text
# اطلاعات ۳ نسخه + زبان (101) و ناشر (308)
GET /json.php?object=e&ids=1,6,800&fields=*&addkeys=101,308

# نسخه با DOI + همه فیلدهای اضافه
GET /json.php?object=e&doi=10.2307/3762753&fields=title&addkeys=*

# فایل با md5 در مخزن لیبجن (کامل‌ترین نمونه، شامل editions)
GET /json.php?object=f&md5=fe529424012900c50c97060820e1237a&topic=l

# آخرین تغییرات دیروز/امروز
GET /json.php?object=e&mode=modified&timefirst=2026-12-29&timelast=2026-12-30&fields=e_id,title,time_last_modified

# صفحه‌بندی: ۵ رکورد از آفست ۳
GET /json.php?object=e&id_start=1&id_end=100&fields=title&limit1=3&limit2=5
```

نمونه خروجی (`object=f&ids=116748491&topic=l`):

```json
{
  "116748491": {
    "md5": "fe529424012900c50c97060820e1237a",
    "pages": "401",
    "time_added": "2026-12-30 12:23:03",
    "cover_exists": "1",
    "filesize": "10414540",
    "extension": "pdf",
    "locator": "Paul Ekman - Ne Düşündüğünü Biliyorum.pdf",
    "libgen_id": "8454544",
    "libgen_topic": "l",
    "editions": { "118473155": { "e_id": "209113213", "time_added": "2026-12-30 12:23:04", "time_last_modified": "2026-12-30 12:23:04" } }
  }
}
```

### فیلدهای اصلی (برای `fields`)

| object | فیلدها |
|---|---|
| `f` | `f_id, md5, pages, dpi, visible, time_added, time_last_modified, cover_exists, commentary, color, cleaned, orientation, paginated, scanned, vector, bookmarked, ocr, filesize, extension, locator, broken, editable, generic, cover_info, file_create_date, archive_files_count, archive_dop_files_flag, archive_files_pic_count, scan_type, scan_content, c2c, nfo, diz, sfv, fbd, scan_quality, releaser, libgen_id, fiction_id, fiction_rus_id, comics_id, scimag_id, standarts_id, magz_id, libgen_topic, scan_size, scimag_archive_path` |
| `e` | `e_id, title, libgen_topic, type, series_name, title_add, author, publisher, city, edition, year, month, day, pages, editions_add_info, cover_url, issue_s_id, issue_number_in_year, issue_year_number, issue_number, issue_volume, issue_split, issue_total_number, issue_first_page, issue_last_page, issue_year_end, issue_month_end, issue_day_end, issue_closed, doi, time_added, time_last_modified, visible, editable, commentary, cover_exists` |
| `s` | `s_id, libgen_topic, title, add_info, type, volume, volume_type, volume_name, publisher, commentary, date_start, date_end, time_last_modified, time_added, visible, editable` |
| `a` | `a_id, family, name, surname, canonical_name, add_info, type, birth_date, death_date, birth_place, debut_date, time_added, time_last_modified, commentary, editable, visible` |
| `p` | `p_id, title, org_type, add_info, time_added, time_last_modified, date_start, date_end, visible, editable, commentary` |
| `w` | `w_id, title, add_info, work_type, date, language, parent_w_id, title_storylen, time_added, time_last_modified, visible, editable, commentary` |

### مهم‌ترین `addkeys` (فیلدهای توضیحی)

`101` زبان (مقدار ۳حرفی مثل `eng`, `ind`), `102` زبان اصلی, `308` شناسه ناشر, `401` نویسنده, `402` شناسه نویسنده, `990` تگ‌ها, `995` فهرست مطالب, `996` توضیحات, `999` یادداشت‌ها, `946` JSTOR ID, `905` ArXiv, `915` Goodreads, `920` Open Library, `945` Google Books, `877` IPFS CID. فهرست کامل (کلیدهای ۱۰ تا ۹۹۹) در جدول صفحه‌ی `json.php` است. خود رکورد `add` شامل `key, value, value_add1..3, name_en` و…

---

## ۲. جستجوی متنی: `GET /index.php` (HTML، نه JSON)

فرم اصلی سایت `GET index.php` با پارامترها:

| پارامتر | توضیح |
|---|---|
| `req` | عبارت جستجو (الزامی) |
| `curtab` | تب نتیجه: `f, e, s, a, p, w` |
| `columns[]` | فیلدهای جستجو: `t` عنوان، `a` نویسنده، `s` سری، `y` سال، `p` ناشر، `i` ISBN |
| `objects[]` | اشیای جستجو: `f, e, s, a, p, w` |
| `topics[]` | مخازن: `l, c, f, a, m, r, s` |
| `page` | شماره صفحه (پیش‌فرض ۱، **۲۵ رکورد در صفحه**، حداکثر ۲۰۰۰ نتیجه = ۸۰ صفحه) |
| `res` | تعداد رکورد در صفحه (در فرم کامنت شده؛ عملاً ۲۵ ثابت است) |
| `order`, `ordermode` | مرتب‌سازی: `order=e_id\|time_added\|title\|series\|author\|publisher\|year` و `ordermode=asc\|desc` |
| `covers`, `showch`, `gmode`, `filesuns` | گزینه‌های نمایش (کاور، فصل‌ها، Google mode، `all\|sort\|unsort`) |

حالت‌های ویژه‌ی `req`: `mode:last` (آخرین رکوردهای هر شیء)، `fmode:last` (آخرین فایل‌ها)، `mode:req` (درخواست‌ها/Wanted)، و در `gmode` نحو `field:value` (مثلاً `lang:fas`, `ext:pdf`, `fsize>10`).

**پل مهم بین جستجو و API:** در صفحه‌ی نتایج، لینک **JSON** وجود دارد که دقیقاً همان API را با شناسه‌های نتایج صدا میزند:

```text
/index.php?req=python&curtab=e
  → لینک: /json.php?object=e&ids=149352601,149428393,...
```

یعنی معماری پیشنهادی نسخه فارسی:

1. بک‌اند (`/api/search?q=...`) صفحه‌ی `index.php` را scrape میکند → شناسه‌ها + تعداد نتایج هر تب؛
2. همان شناسه‌ها را به `json.php?object=<tab>&ids=...` میدهد → JSON تمیز برای UI راست-to-چپ؛
3. جزئیات/دانلود از مسیرهای بخش ۳.

---

## ۳. صفحات جزئیات، کاور و دانلود

| مسیر | کاربرد |
|---|---|
| `/file.php?id=<f_id>` | جزئیات فایل (همچنین `?md5=`) |
| `/edition.php?id=<e_id>` | جزئیات نسخه، شامل لینک فایل‌ها |
| `/ads.php?md5=<md5>` | صفحه‌ی دانلود + BibTeX + کاور؛ لینک نهایی `get.php?md5=<md5>&key=<TOKEN>` (توکن موقتی، باید پارس شود) |
| `/get.php?md5=...&key=...` | دانلود واقعی |
| `/covers/<floor(libgen_id/1000)*1000>/<md5>.jpg` | تصویر کاور (مثلاً `/covers/8454000/fe529...jpg`) |

**نکتهٔ مهم دربارهٔ کاورها (آزمایش‌شده):** برای بسیاری از رکوردها این مسیر با وضعیت `200` و
`Content-Type: image/jpeg` اما بدنهٔ **صفر بایت** (`Content-Length: 0`) پاسخ می‌دهد — یعنی کاور واقعاً موجود نیست.
کاور معتبر معمولاً دست‌کم چند کیلوبایت است (نمونهٔ موفق: `9ee13d47d3da626e2463ee51b590a1e3` ≈ ۳۲KB).
بنابراین باید بدنه را بررسی کرد و در صورت خالی بودن به جایگزین‌ها (Open Library با ISBN/عنوان، سپس جلد SVG با عنوان کتاب) رجوع کرد.
مسیر `/covers/.../<md5>_small.jpg` هم در آزمایش همان رفتار صفر بایت را داشت.

---

## ۴. سایر اندپوینت‌های مفید

| مسیر | توضیح |
|---|---|
| `/rss.php?page=N` | فید RSS آخرین کتاب‌ها (XML، شامل عنوان، نویسنده، زبان، ناشر، ISBN، سایز، ID، تاریخ) |
| `/batchsearchindex.php` | جستجوی دسته‌ای: `POST` با `strings` (تا ۵۰۰۰ خط), `objects`, `searchin=auto\|isbn\|md5\|edonkey\|doi`, `gmode`, `remext`, `rembrackets`, `transl`, `remwords`, `wordlen` |
| `/topics.php`, `/stat.php`, `/top.php` | موضوعات، آمار، ۱۰۰ کاربر برتر |
| `/dirlist.php?dir=dbdumps` | دامپ‌های SQL دیتابیس (برای ایمپورت محلی به جای API) |
| `/mirrors.php` | لیست آینه‌ها |
| `/setlang.php?lang=ru` | فقط RU/EN دارد؛ زبان فارسی باید در لایه‌ی UI خودمان پیاده شود |
| `/code/`, `/code/old/` | سورس قدیمی PHP سایت (آرشیو rar مربوط به ۲۰۱۶) |

### فهرست دامنههای سالم (مانیتور وضعیت)

`GET https://libgen.help/api/mirror-status` → JSON شامل `checked_at`, `results[]` با
`mirror`, `status` (`live|down|protected`), `response_time` (ms), `is_fallback`, `live_at`.
همچنین `GET https://libgen.help/api/services-status` ساختار کاملتر `groups[].domains[]`
با `host, status, response_time, history` (رشتهای از `u`/`d`/`p`) ارائه میدهد.
صفحهٔ اصلی همان سایت (HTML) لینک «All mirrors» را با `aria-label="… — Reachable"` دارد.
پروژه از `/api/mirror-status` برای ساخت لیست failover استفاده میکند.

### آینه‌ها

همان API روی دامنه‌های دیگر هم کار میکند (آزمایش شد: `https://libgen.li/json.php?object=e&ids=149352601&fields=title`). آینه‌های لینک‌شده در صفحه: `libgen.li`, `libgen.la`, `libgen.bz`, `libgen.gl`, `libgen.vg`, `libgen.lc`, `libgen.gs`.

---

## ۵. محدودیت‌های عملی برای پیاده‌سازی

- ❌ بدون CORS → حتماً پروکسی/بک‌اند (Node, PHP, …) بین فرانت فارسی و libgen.la.
- ❌ `robots.txt` همه مسیرها را `Disallow` کرده → رعایت نرخ درخواست، کش و User-Agent معقول.
- ⚠️ پاسخ‌ها فشرده‌ی `zstd` و گاهی بسیار بزرگ (تا چند مگابایت) → حتماً `fields` و `limit1/limit2` محدود کنید.
- ⚠️ حداکثر ۲۰۰۰ نتیجه در جستجوی HTML و ۱۰٬۰۰۰ رکورد در `json.php`.
- ⚠️ مقادیر `md5` و شناسه‌ها کلید اصلی هستند؛ `libgen_id` قدیمی (مخزن `l`) با `f_id` جدید فرق دارد.
