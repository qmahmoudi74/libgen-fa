# کتابخانهٔ فارسی (libgen-fa)

کلاینت بومی، سریع و راست‌به‌چپ [Library Genesis](https://libgen.la/) که با **Rust** و فریم‌ورک رابط کاربری **Rune** از پایه بازنویسی شده است. نه Next.js، نه Node.js و نه WebView؛ همه‌چیز یک برنامهٔ بومی است.

## امکانات

- **جست‌وجوی کامل لایبجن** از `index.php` با حالت گوگل‌مانند و فیلترهای واقعی زبان، نوع فایل، سال نشر (میلادی)، حجم، نویسنده و ناشر
- **تازه‌ترین کتاب‌ها** از `rss.php` و **صفحهٔ کامل کتاب** از `json.php`، `ads.php` و `file.php`
- **جلدها**: تلاش پلکانی هم‌زمان روی همهٔ آینه‌های لایبجن و سپس Open Library؛ جلد آماده‌شده هرگز با جایگزین عوض نمی‌شود
- **آینه‌ها**: فهرست زنده از `libgen.help`، درخواست‌های پلکانی (hedged) و کنارگذاشتن موقت آینه‌های خطادار
- **هوش مصنوعی کاملاً محلی** با ONNX Runtime در Rust:
  - embedding چندزبانه `Xenova/paraphrase-multilingual-MiniLM-L12-v2` برای «پیشنهاد هوشمند»
  - ترجمهٔ کامل توضیحات با `Xenova/nllb-200-distilled-600M` به‌صورت تدریجی و بخش‌به‌بخش؛ متن اصلی همیشه بدون تغییر نمایش داده می‌شود
- **دانلود خودکار مدل‌ها پس از نصب**: مدل‌ها (حدود ۱GB) داخل بسته نیستند و در اولین اجرا با پشتیبانی از ادامهٔ دانلود در پوشهٔ دادهٔ برنامه ذخیره می‌شوند
- **نشان‌شده‌ها**، **جست‌وجوی دسته‌ای**، **وضعیت سامانه** و تم تیره/روشن
- فونت‌های **وزیرمتن** و **دست‌خط** داخل برنامه جاسازی شده‌اند و از اولین فریم بدون فلش فونت نمایش داده می‌شوند
- **به‌روزرسانی خودکار**: برنامه هنگام اجرا `latest.json` آخرین ریلیز گیت‌هاب را بررسی می‌کند؛ در ویندوز نصب‌کنندهٔ جدید را دانلود و نصب می‌کند و در مک/لینوکس صفحهٔ دریافت نسخهٔ جدید را باز می‌کند

## اجرا

نیازمند Rust پایدار (نسخهٔ ۱.۹۹ به بالا؛ تست‌شده با ۱.۱۰۱):

```bash
cargo run --release
```

در حالت توسعه، Rune ابزارهای headless برای تصویرگرفتن و تست دارد:

```bash
cargo run -- --snap target/home.png --size 1320x880
cargo run -- --realtime --at 5 --scene search --snap target/search.png
cargo run -- --list-scenes
```

### متغیرهای محیطی اختیاری

هیچ فایل `.env` یا متغیر اجباری وجود ندارد؛ همهٔ پیش‌فرض‌ها داخل کد هستند:

| متغیر | پیش‌فرض | کاربرد |
|---|---|---|
| `LIBGEN_BASE_URL` | `https://libgen.la` | آدرس پایهٔ لایبجن |
| `LIBGEN_MODEL_CACHE` | پوشهٔ دادهٔ برنامه + `models/huggingface` | محل کش مدل‌ها |
| `LIBGEN_MODEL_ENDPOINT` یا `HF_ENDPOINT` | `https://huggingface.co` | آینهٔ دانلود مدل‌ها |
| `LIBGEN_FA_DATA_DIR` | `%APPDATA%\libgen-fa` / `~/Library/Application Support/libgen-fa` / `~/.local/share/libgen-fa` | پوشهٔ داده (تنظیمات، نشان‌شده‌ها، مدل‌ها) |

## ساخت بسته‌ها

از CLI رسمی Rune استفاده می‌شود:

```bash
cargo install --git https://github.com/anomalyco/rune --rev 8bbc8790357c542f8281bc91a1e411b0f4bb4432 rune-cli --locked

# ویندوز
rune bundle --format win-setup,win-zip --icon assets/icon.ico

# لینوکس (برای AppImage به appimagetool نیاز است)
rune bundle --format deb,appimage --icon assets/icon.png

# مک
rune bundle --format app-zip,dmg --icon assets/icon.icns
```

خروجی در `target/bundle/` ساخته می‌شود. نصب‌کنندهٔ ویندوز از مکانیزم `rune-update` (پوشهٔ کاربری `%LOCALAPPDATA%\Programs\libgen-fa`، منوی استارت و حذف از Apps & Features) استفاده می‌کند.

## انتشار و به‌روزرسانی خودکار

با هر push روی شاخهٔ `main`، ورک‌فلوی `.github/workflows/release.yml`:

1. نسخه را به `1.0.<شمارهٔ اجرا>` تغییر می‌دهد
2. بیلدهای **ویندوز x64**، **لینوکس x64**، **مک Apple Silicon** و **مک Intel** را با `rune bundle` می‌سازد
3. `latest.json` را از فایل‌های واقعی تولید می‌کند
4. همهٔ بسته‌ها را در GitHub Release با تگ `app-v<نسخه>` منتشر می‌کند

نکتهٔ مک Intel: به دلیل نبود باینری ONNX Runtime 1.31 برای `darwin/x64`، هوش مصنوعی محلی روی مک‌های Intel غیرفعال است؛ جست‌وجو، جلدها، دانلود، تازه‌ها، نشان‌شده‌ها و بقیهٔ امکانات کامل کار می‌کنند. مک Apple Silicon همهٔ امکانات از جمله ترجمه و embedding را دارد و بسته‌های مک بدون گواهی Apple Developer به‌صورت ad-hoc امضا می‌شوند (بار اول ممکن است Gatekeeper هشدار بدهد: Right-click → Open).

## ساختار پروژه

```
src/
  main.rs              نقطهٔ ورود؛ در ویندوز hook نصب‌کنندهٔ rune-update
  app.rs               وضعیت برنامه، رویدادها، poll و چرخهٔ داده‌ها
  core/
    http.rs            کلاینت HTTP، آینه‌ها، درخواست پلکانی، probe
    libgen.rs          جست‌وجو، RSS، جزئیات کتاب، آینه‌های دانلود
    covers.rs          دریافت جلد از همهٔ آینه‌ها + Open Library
    models.rs          دانلود قابل‌ادامهٔ مدل‌ها با پیشرفت
    ai.rs / ai_native.rs / ai_stub.rs   embedding و ترجمه با ONNX Runtime
    storage.rs         تنظیمات و نشان‌شده‌ها در پوشهٔ داده
    update.rs          بررسی و نصب به‌روزرسانی از GitHub Releases
  ui/
    theme.rs           پالت تیره/روشن، فونت‌های جاسازی‌شده و توکن‌ها
    components.rs      کارت کتاب، جلد، دکمه‌ها، فیلدها و اجزای مشترک
    pages.rs           خانه، جست‌وجو، تازه‌ها، جزئیات، نشان‌شده‌ها، پیشنهاد، دسته‌ای، وضعیت، درباره
    sidebar.rs         ناوبری، وضعیت مدل/هوش مصنوعی و به‌روزرسانی
assets/fonts/          وزیرمتن و دست‌خط
assets/icon.*          آیکون‌های ویندوز/مک/لینوکس
scripts/               نسخه‌گذاری و ساخت latest.json در CI
```
