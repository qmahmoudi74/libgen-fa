# کتابخانهٔ فارسی (libgen-fa)

کلاینت دسکتاپ بومی و راست‌به‌چپ [Library Genesis](https://libgen.la/) که کاملاً با **Rust** و فریم‌ورک بومی **Rune** نوشته شده است. خبری از Next.js، Node.js، WebView یا Tauri نیست؛ رابط کاربری و هستهٔ برنامه یکپارچه و بومی اجرا می‌شوند.

## قابلیت‌ها

- **جست‌وجوی واقعی لایبجن** از `index.php` با تب‌های کتاب/مقاله/مجله/کمیک و فیلترهای کامل (زبان، قالب، سال، حجم، نویسنده، ناشر) و حالت جست‌وجوی گوگل‌مانند
- **تازه‌ترین کتاب‌ها** از `rss.php` و **جزئیات کامل کتاب** از `json.php`، `ads.php` و `file.php`
- **جلدها**: تلاش روی همهٔ آینه‌های لایبجن و سپس Open Library، با جایگزین رنگی تا آماده‌شدن جلد واقعی
- **آینه‌ها**: فهرست پویا از `libgen.help`، سنجش سلامت آینه‌ها (hedged) و چرخش خودکار به آینه‌های بعدی
- **هوش مصنوعی محلی**:
  - embedding معنایی با `Xenova/paraphrase-multilingual-MiniLM-L12-v2` روی **ONNX Runtime**
  - ترجمهٔ انگلیسی → فارسی با `IRIS-Translate 1.0` (۲۵۰ مگابایت) روی **CTranslate2**
  - ترجمهٔ زبان‌های دیگر (فرانسوی، آلمانی، روسی، عربی، چینی، ژاپنی و…) از طریق مدل محوری QuickMT (X→English) که فقط هنگام نیاز دانلود می‌شود
- **ترجمهٔ تدریجی و کامل توضیحات** با حفظ پاراگراف‌ها؛ متن اصلی هرگز تغییر نمی‌کند
- **پیشنهاد هوشمند**، **جست‌وجوی دسته‌ای**، **نشان‌شده‌ها**، وضعیت سامانه و تم تیره/روشن
- **فونت‌های جاسازی‌شده** (Dastkhat در کل رابط) بدون فلش یا درخواست شبکه
- **به‌روزرسانی خودکار**: بررسی `latest.json` در هر اجرا؛ در ویندوز دانلود و نصب یک‌کلیکی و در مک/لینوکس بازکردن صفحهٔ دریافت

## مدل و ران‌تایم هوش مصنوعی

### مدل ترجمه: IRIS-Translate 1.0 (en→fa)

برای انتخاب مدل، چند گزینهٔ کوچک و چندزبانه روی **۸۰ جملهٔ نخستِ FLORES-200 devtest** (انگلیسی → فارسی) با تنظیمات یکسان (greedy، چهار رشته) سنجیده شدند:

| مدل | حجم مدل | BLEU (13a) | chrF | زمان هر جمله |
|---|---:|---:|---:|---:|
| **IRIS-Translate 1.0 en→fa** (CTranslate2 INT8) | **۲۴۹ MB** | **۲۵٫۶۵** | **۵۵٫۶۳** | **~۲۴ms** |
| QuickMT en→fa (CTranslate2 INT8) | ۴۰۲ MB | ۲۵٫۵۴ | ۵۴٫۱۷ | ~۱۵ms |
| NLLB-200 distilled 600M (ONNX INT8) | ۸۹۵ MB | ۲۰٫۳۶ | ۵۰٫۴۶ | ~۳۸۰۰ms |
| SMaLL-100 (ONNX) | ۶۱۰ MB | ۱۴٫۹۵ | ۴۴٫۹۲ | ~۲۱۰ms |

- IRIS-Translate 1.0 (Apache-2.0) در مقایسه با NLLB نه‌تنها **۶۳٪ کوچک‌تر** است، بلکه حدود **۵ واحد chrF دقیق‌تر** و **۱۵۰ برابر سریع‌تر** ترجمه می‌کند.
- مدل‌های بزرگ‌تر مثل Hy-MT3-1.8B در Q4 حدود ۱٫۳۵ گیگابایت هستند (بزرگ‌تر از NLLB) و نسخه‌های ۱٫۲۵ بیتی آن‌ها به کرنل‌های سفارشی llama.cpp وابسته‌اند؛ PLaMo و VoxNexus نیز محدودیت پروانه/دسترسی دارند. بنابراین IRIS بهترین نقطهٔ «کم‌حجم و دقیق» با پروانهٔ آزاد است.
- برای زبان‌های غیرانگلیسی، مدل‌های محوری QuickMT (CC-BY-4.0، حدود ۳۹۰ مگابایت) به‌صورت تنبل (فقط برای همان زبان) دانلود می‌شوند و سپس خروجی انگلیسی با IRIS به فارسی برمی‌گردد. زبان‌های هلندی، لاتین و آذری فعلاً مدل محوری ندارند و پیام روشن نمایش داده می‌شود.

### ران‌تایم

- **ترجمه: CTranslate2 4.9** — ران‌تایم تخصصی ترنسفورمر برای CPU با کوانتیزاسیون INT8، مصرف حافظهٔ کم و سرعت بالا؛ از مدل‌های encoder-decoder بهینه پشتیبانی می‌کند. در این پروژه از طریق کرِیت `ct2rs` استفاده می‌شود. چون `ct2rs-sys` در ویندوز CTranslate2 را با CRT استاتیک می‌ساخت و با کتابخانهٔ استاتیک ONNX Runtime (CRT داینامیک) لینک نمی‌شد، نسخهٔ وصله‌شدهٔ آن در [libgen-fa-ct2rs-sys](https://github.com/qmahmoudi74/libgen-fa-ct2rs-sys) نگهداری می‌شود.
- **Embedding: ONNX Runtime** — برای اجرای مدل BERT چندزبانه با اپراتورهای INT8 بالغ و پایدار.
- توکنایزر SentencePiece مدل‌های IRIS و QuickMT در `src/core/spm.rs` مستقیماً از فایل `.spm.model` به JSON استاندارد `tokenizers` تبدیل می‌شود؛ در نتیجه وابستگی C++ سنگین `sentencepiece` و تداخل protobuf با ONNX Runtime حذف شده است.
- گزینه‌های دیگر بررسی‌شده: llama.cpp (برای مدل‌های ترجمهٔ LLM عالی است اما مدل‌های کم‌حجم و دقیق آن به کرنل‌های STQ/Q2_0C خارج از شاخهٔ اصلی نیاز دارند و embedding را هم باید جداگانه GGUF کرد)، Candle/Burn (کوانتیزاسیون و پشتیبانی encoder-decoder نابالغ)، CTranslate2 به‌تنهایی (پشتیبانی Encoder را در `ct2rs` ندارد).

### دانلود مدل‌ها

- مدل‌های پایه در اولین اجرا: **حدود ۳۶۹ مگابایت** (embedding و IRIS؛ ۳۸۶ MB ده‌دهی) در برابر ~۱٫۰۱ گیگابایت قبلی.
- دانلود قابل ادامه (HTTP Range)، با نمایش سرعت، زمان تقریبی و چهار بار تلاش مجدد.
- مدل‌های محوری QuickMT فقط در صورت بازکردن کتابی با توضیح غیرانگلیسی دانلود می‌شوند.
- مسیر کش با `LIBGEN_MODEL_CACHE` یا `LIBGEN_FA_DATA_DIR` قابل تغییر است و آینهٔ دانلود با `LIBGEN_MODEL_ENDPOINT` / `HF_ENDPOINT` عوض می‌شود.

## اجرا

نیازمندی‌ها: Rust پایدار، CMake (برای ساخت CTranslate2) و کامپایلر C++ (روی ویندوز Visual Studio Build Tools). روی ویندوز اگر Ninja نصب است می‌توانید `CMAKE_GENERATOR=Ninja` را تنظیم کنید؛ در غیر این صورت CMake از Visual Studio استفاده می‌کند.

```bash
cargo run --release
```

برای تست‌های headless رابط Rune:

```bash
cargo run -- --snap target/home.png --size 1320x880
cargo run -- --realtime --at 5 --scene search --snap target/search.png
cargo run -- --list-scenes
```

### متغیرهای محیطی

| متغیر | پیش‌فرض | توضیح |
|---|---|---|
| `LIBGEN_BASE_URL` | `https://libgen.la` | آدرس پایهٔ لایبجن |
| `LIBGEN_MODEL_CACHE` | پوشهٔ دادهٔ برنامه + `models/huggingface` | مسیر کش مدل‌ها |
| `LIBGEN_MODEL_ENDPOINT` یا `HF_ENDPOINT` | `https://huggingface.co` | آینهٔ دانلود مدل‌ها |
| `LIBGEN_FA_DATA_DIR` | `%APPDATA%\libgen-fa` / `~/Library/Application Support/libgen-fa` / `~/.local/share/libgen-fa` | پوشهٔ داده (تنظیمات، نشان‌شده‌ها، مدل‌ها) |

## ساخت بسته و انتشار

با CLI رسمی Rune بسته‌ها ساخته می‌شوند:

```bash
cargo install --git https://github.com/anomalyco/rune --rev 8bbc8790357c542f8281bc91a1e411b0f4bb4432 rune-cli --locked

rune bundle --format win-setup,win-zip --icon assets/icon.ico
rune bundle --format deb,appimage --icon assets/icon.png
rune bundle --format app-zip,dmg --icon assets/icon.icns
```

خروجی در `target/bundle/` ساخته می‌شود. نصب‌کنندهٔ ویندوز از قلاب `rune-update` استفاده می‌کند (نصب در `%LOCALAPPDATA%\Programs\libgen-fa`، ساخت میان‌بر و ثبت در Apps & Features).

با هر push روی `main`، گردش‌کار `.github/workflows/release.yml`:

1. شمارهٔ نسخه را به `1.0.<شمارهٔ اجرا>` تغییر می‌دهد؛
2. **ویندوز x64**، **لینوکس x64**، **مک Apple Silicon** و **مک Intel** را با `rune bundle` می‌سازد؛
3. `latest.json` را با URL، حجم و SHA-256 همهٔ بسته‌ها تولید می‌کند؛
4. GitHub Release را با تگ `app-v<نسخه>` منتشر می‌کند.

⚠️ **مک Intel**: به‌دلیل نبود ONNX Runtime برای `darwin/x64` در نسخهٔ فعلی، هوش مصنوعی محلی روی مک Intel غیرفعال است؛ بقیهٔ برنامه کامل کار می‌کند. روی Apple Silicon همه‌چیز فعال است. بسته‌های مک امضای Apple Developer ندارند و ممکن است Gatekeeper نیاز به بازکردن دستی (Right-click → Open) داشته باشد.

## ساختار پروژه

```
src/
  main.rs              نقطهٔ ورود و قلاب نصب ویندوز
  app.rs               وضعیت برنامه، رخدادها، حلقهٔ poll و صحنه‌های تست
  core/
    http.rs            کلاینت HTTP، آینه‌ها و probe سلامت
    libgen.rs          جست‌وجو، RSS، جزئیات و آینه‌های دانلود
    covers.rs          دریافت جلد از آینه‌ها + Open Library
    models.rs          دانلود قابل ادامهٔ مدل‌های پایه و مدل‌های محوری
    pivots.rs          فهرست اندازه‌ها و مخازن QuickMT برای هر زبان
    lang.rs            تشخیص زبان مبدأ و انتخاب مسیر ترجمه
    spm.rs             تبدیل مدل SentencePiece به tokenizers و آداپتور CTranslate2
    ai.rs / ai_native.rs / ai_stub.rs   موتور embedding و ترجمه
    storage.rs         تنظیمات و نشان‌شده‌ها
    update.rs          بررسی و نصب به‌روزرسانی از GitHub Releases
  ui/
    theme.rs           پالت تیره/روشن، فونت‌ها و سبک‌های متنی
    components.rs      دکمه‌ها، کارت‌ها، فیلدها، جلد و…
    pages.rs           صفحه‌های اصلی، جست‌وجو، جزئیات، پیشنهاد و…
    sidebar.rs         نوار کناری، وضعیت مدل‌ها و به‌روزرسانی
assets/
  fonts/               فونت Dastkhat
  icon.*               آیکون‌ها
scripts/               اسکریپت‌های نسخه و latest.json
```
