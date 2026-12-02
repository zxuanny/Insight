/**
 * Every piece of user-facing text in the app, in one place.
 *
 * - `en` is the source of truth; `ms` (Bahasa Melayu) must have exactly the
 *   same keys (the compiler checks this).
 * - `{name}` marks a value filled in at run time: t("key", { name: "x" }).
 * - Singular/plural pairs use two keys: `thing.one` and `thing.other`.
 *
 * Add new text here, never inline in a component.
 */
const en = {
  // ---- Shell / navigation -------------------------------------------------
  "app.name": "LakuLaba",
  "app.tagline": "Costs & profit for your shop",
  "app.skip": "Skip to content",
  "app.homeLabel": "LakuLaba home",
  "nav.label": "Main",
  "nav.products": "Products",
  "nav.market": "Market Prices",
  "nav.reports": "Reports",
  "nav.settings": "Settings",
  "lang.label": "Language",
  "lang.en": "English",
  "lang.ms": "Bahasa Melayu",
  "lang.switchLabel": "Language: English or Bahasa Melayu",
  "user.signedInAs": "Signed in as {email}",
  "user.signOut": "Sign out",

  // ---- Login --------------------------------------------------------------
  "login.title": "Sign in to LakuLaba",
  "login.subtitle": "See what each product costs and earns.",
  "login.email": "Email",
  "login.emailPlaceholder": "you@example.com",
  "login.password": "Password",
  "login.signIn": "Sign in",
  "login.demo": "Continue with demo",
  "login.or": "or",
  "login.note": "Demo sign-in. Any email and password works; nothing is checked or stored.",
  "login.noteDetail": "Only your email is kept in this browser, to show it at the top of the page.",
  "login.errEmail": "Enter an email address like name@example.com.",
  "login.errPassword": "Enter a password. Any password works.",
  "login.demoEmail": "demo@lakulaba.my",
} as const;

export type MessageKey = keyof typeof en;

const ms: Record<MessageKey, string> = {
  "app.name": "LakuLaba",
  "app.tagline": "Kos & untung kedai anda",
  "app.skip": "Langkau ke kandungan",
  "app.homeLabel": "Laman utama LakuLaba",
  "nav.label": "Utama",
  "nav.products": "Produk",
  "nav.market": "Harga Pasaran",
  "nav.reports": "Laporan",
  "nav.settings": "Tetapan",
  "lang.label": "Bahasa",
  "lang.en": "English",
  "lang.ms": "Bahasa Melayu",
  "lang.switchLabel": "Bahasa: English atau Bahasa Melayu",
  "user.signedInAs": "Log masuk sebagai {email}",
  "user.signOut": "Log keluar",

  "login.title": "Log masuk ke LakuLaba",
  "login.subtitle": "Lihat kos dan untung setiap produk anda.",
  "login.email": "E-mel",
  "login.emailPlaceholder": "anda@contoh.com",
  "login.password": "Kata laluan",
  "login.signIn": "Log masuk",
  "login.demo": "Teruskan dengan demo",
  "login.or": "atau",
  "login.note": "Log masuk demo. Mana-mana e-mel dan kata laluan boleh digunakan; tiada apa disemak atau disimpan.",
  "login.noteDetail": "Hanya e-mel anda disimpan dalam pelayar ini, untuk dipaparkan di bahagian atas halaman.",
  "login.errEmail": "Masukkan alamat e-mel seperti nama@contoh.com.",
  "login.errPassword": "Masukkan kata laluan. Mana-mana kata laluan boleh digunakan.",
  "login.demoEmail": "demo@lakulaba.my",
};

export const dictionary = { en, ms } as const;

export type Lang = keyof typeof dictionary;
export const LANGS: readonly Lang[] = ["en", "ms"];
export const DEFAULT_LANG: Lang = "en";

export function isLang(x: unknown): x is Lang {
  return x === "en" || x === "ms";
}

export type Vars = Record<string, string | number>;

/** Look up `key` in `lang` and fill in `{name}` placeholders. */
export function translate(lang: Lang, key: MessageKey, vars?: Vars): string {
  const text: string = dictionary[lang][key] ?? dictionary.en[key] ?? key;
  if (!vars) return text;
  return text.replace(/\{(\w+)\}/g, (m, name: string) => (name in vars ? String(vars[name]) : m));
}
