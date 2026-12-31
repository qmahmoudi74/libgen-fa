//! مدل‌های محوری QuickMT (X → English) که فقط هنگام نیاز دانلود می‌شوند.
//! پروانهٔ این مدل‌ها CC-BY-4.0 است (QuickMT).

#[derive(Clone, Copy, Debug)]
pub struct PivotFile {
    pub path: &'static str,
    pub size: u64,
}

#[derive(Clone, Copy, Debug)]
pub struct PivotSpec {
    pub code: &'static str,
    pub repo: &'static str,
    pub name_fa: &'static str,
    pub total_bytes: u64,
    pub files: &'static [PivotFile],
}

const FILES_AR: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 407101843,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 901383,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 806180,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 1205230,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 546670,
    },
];

const FILES_BN: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 401699775,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 768694,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 587529,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 810921,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 336911,
    },
];

const FILES_CS: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 409915789,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 828185,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 800183,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 672184,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 541629,
    },
];

const FILES_DA: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 409915789,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 814697,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 800426,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 569481,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 541341,
    },
];

const FILES_DE: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 360843109,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 595491,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 586141,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 349437,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 336680,
    },
];

const FILES_EL: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 401699775,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 704100,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 587829,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 907336,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 336207,
    },
];

const FILES_ES: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 401699775,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 603700,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 593820,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 362373,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 341401,
    },
];

const FILES_FR: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 407101843,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 816271,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 799063,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 583802,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 538710,
    },
];

const FILES_HE: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 409915789,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 882724,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 802664,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 1157365,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 545941,
    },
];

const FILES_HI: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 401699775,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 725360,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 586288,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 717733,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 335045,
    },
];

const FILES_HU: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 401699775,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 608138,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 586378,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 414891,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 335014,
    },
];

const FILES_ID: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 401699775,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 587418,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 588071,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 335426,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 337170,
    },
];

const FILES_IS: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 399605364,
    },
    PivotFile {
        path: "config.json",
        size: 221,
    },
    PivotFile {
        path: "src.spm.model",
        size: 817694,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 801740,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 628853,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 543124,
    },
];

const FILES_IT: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 401699775,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 598389,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 586485,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 347173,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 334527,
    },
];

const FILES_JA: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 407101843,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 816774,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 797948,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 749282,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 538306,
    },
];

const FILES_KO: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 360796810,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 570981,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 583195,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 410879,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 332886,
    },
];

const FILES_LV: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 409915789,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 845062,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 802099,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 678612,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 541986,
    },
];

const FILES_PL: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 401699775,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 605240,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 585058,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 381704,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 332684,
    },
];

const FILES_PT: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 401699775,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 600641,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 587171,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 367379,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 335280,
    },
];

const FILES_RO: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 409915789,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 829294,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 804879,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 617135,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 546757,
    },
];

const FILES_RU: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 409915789,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 1037835,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 805620,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 1627059,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 545846,
    },
];

const FILES_SV: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 409915789,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 814642,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 800835,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 582646,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 542164,
    },
];

const FILES_TH: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 401699775,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 797411,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 584368,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 861552,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 333429,
    },
];

const FILES_TR: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 401699775,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 604393,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 586127,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 407444,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 335254,
    },
];

const FILES_UK: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 202004997,
    },
    PivotFile {
        path: "config.json",
        size: 221,
    },
    PivotFile {
        path: "src.spm.model",
        size: 1014232,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 804561,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 1548875,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 544492,
    },
];

const FILES_UR: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 401699775,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 624096,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 587475,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 664428,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 336461,
    },
];

const FILES_VI: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 401699775,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 553521,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 586058,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 322073,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 335066,
    },
];

const FILES_ZH: &[PivotFile] = &[
    PivotFile {
        path: "model.bin",
        size: 407101843,
    },
    PivotFile {
        path: "config.json",
        size: 223,
    },
    PivotFile {
        path: "src.spm.model",
        size: 720056,
    },
    PivotFile {
        path: "tgt.spm.model",
        size: 792100,
    },
    PivotFile {
        path: "source_vocabulary.json",
        size: 554957,
    },
    PivotFile {
        path: "target_vocabulary.json",
        size: 532214,
    },
];

pub const PIVOTS: &[PivotSpec] = &[
    PivotSpec {
        code: "ar",
        repo: "quickmt/quickmt-ar-en",
        name_fa: "عربی",
        total_bytes: 410561529,
        files: FILES_AR,
    },
    PivotSpec {
        code: "bn",
        repo: "quickmt/quickmt-bn-en",
        name_fa: "بنگالی",
        total_bytes: 404204053,
        files: FILES_BN,
    },
    PivotSpec {
        code: "cs",
        repo: "quickmt/quickmt-cs-en",
        name_fa: "چکی",
        total_bytes: 412758193,
        files: FILES_CS,
    },
    PivotSpec {
        code: "da",
        repo: "quickmt/quickmt-da-en",
        name_fa: "دانمارکی",
        total_bytes: 412641957,
        files: FILES_DA,
    },
    PivotSpec {
        code: "de",
        repo: "quickmt/quickmt-de-en",
        name_fa: "آلمانی",
        total_bytes: 362711081,
        files: FILES_DE,
    },
    PivotSpec {
        code: "el",
        repo: "quickmt/quickmt-el-en",
        name_fa: "یونانی",
        total_bytes: 404235470,
        files: FILES_EL,
    },
    PivotSpec {
        code: "es",
        repo: "quickmt/quickmt-es-en",
        name_fa: "اسپانیایی",
        total_bytes: 403601292,
        files: FILES_ES,
    },
    PivotSpec {
        code: "fr",
        repo: "quickmt/quickmt-fr-en",
        name_fa: "فرانسوی",
        total_bytes: 409839912,
        files: FILES_FR,
    },
    PivotSpec {
        code: "he",
        repo: "quickmt/quickmt-he-en",
        name_fa: "عبری",
        total_bytes: 413304706,
        files: FILES_HE,
    },
    PivotSpec {
        code: "hi",
        repo: "quickmt/quickmt-hi-en",
        name_fa: "هندی",
        total_bytes: 404064424,
        files: FILES_HI,
    },
    PivotSpec {
        code: "hu",
        repo: "quickmt/quickmt-hu-en",
        name_fa: "مجاری",
        total_bytes: 403644419,
        files: FILES_HU,
    },
    PivotSpec {
        code: "id",
        repo: "quickmt/quickmt-id-en",
        name_fa: "اندونزیایی",
        total_bytes: 403548083,
        files: FILES_ID,
    },
    PivotSpec {
        code: "is",
        repo: "quickmt/quickmt-is-en",
        name_fa: "ایسلندی",
        total_bytes: 402396996,
        files: FILES_IS,
    },
    PivotSpec {
        code: "it",
        repo: "quickmt/quickmt-it-en",
        name_fa: "ایتالیایی",
        total_bytes: 403566572,
        files: FILES_IT,
    },
    PivotSpec {
        code: "ja",
        repo: "quickmt/quickmt-ja-en",
        name_fa: "ژاپنی",
        total_bytes: 410004376,
        files: FILES_JA,
    },
    PivotSpec {
        code: "ko",
        repo: "quickmt/quickmt-ko-en",
        name_fa: "کره‌ای",
        total_bytes: 362694974,
        files: FILES_KO,
    },
    PivotSpec {
        code: "lv",
        repo: "quickmt/quickmt-lv-en",
        name_fa: "لتونیایی",
        total_bytes: 412783771,
        files: FILES_LV,
    },
    PivotSpec {
        code: "pl",
        repo: "quickmt/quickmt-pl-en",
        name_fa: "لهستانی",
        total_bytes: 403604684,
        files: FILES_PL,
    },
    PivotSpec {
        code: "pt",
        repo: "quickmt/quickmt-pt-en",
        name_fa: "پرتغالی",
        total_bytes: 403590469,
        files: FILES_PT,
    },
    PivotSpec {
        code: "ro",
        repo: "quickmt/quickmt-ro-en",
        name_fa: "رومانیایی",
        total_bytes: 412714077,
        files: FILES_RO,
    },
    PivotSpec {
        code: "ru",
        repo: "quickmt/quickmt-ru-en",
        name_fa: "روسی",
        total_bytes: 413932372,
        files: FILES_RU,
    },
    PivotSpec {
        code: "sv",
        repo: "quickmt/quickmt-sv-en",
        name_fa: "سوئدی",
        total_bytes: 412656299,
        files: FILES_SV,
    },
    PivotSpec {
        code: "th",
        repo: "quickmt/quickmt-th-en",
        name_fa: "تایلندی",
        total_bytes: 404276758,
        files: FILES_TH,
    },
    PivotSpec {
        code: "tr",
        repo: "quickmt/quickmt-tr-en",
        name_fa: "ترکی",
        total_bytes: 403633216,
        files: FILES_TR,
    },
    PivotSpec {
        code: "uk",
        repo: "quickmt/quickmt-uk-en",
        name_fa: "اوکراینی",
        total_bytes: 205917378,
        files: FILES_UK,
    },
    PivotSpec {
        code: "ur",
        repo: "quickmt/quickmt-ur-en",
        name_fa: "اردو",
        total_bytes: 403912458,
        files: FILES_UR,
    },
    PivotSpec {
        code: "vi",
        repo: "quickmt/quickmt-vi-en",
        name_fa: "ویتنامی",
        total_bytes: 403496716,
        files: FILES_VI,
    },
    PivotSpec {
        code: "zh",
        repo: "quickmt/quickmt-zh-en",
        name_fa: "چینی",
        total_bytes: 409701393,
        files: FILES_ZH,
    },
];

pub fn pivot(code: &str) -> Option<&'static PivotSpec> {
    PIVOTS.iter().find(|p| p.code == code)
}
