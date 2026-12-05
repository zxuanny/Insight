"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { safeNext } from "@/lib/auth/demo";
import type { MessageKey } from "@/lib/i18n/dictionary";
import { useI18n } from "@/lib/i18n/I18nProvider";
import Preferences from "../ui/Preferences";
import Logo from "../ui/Logo";
import { useReducedMotion } from "../ui/useReducedMotion";
import { useStartDemo } from "../ui/useStartDemo";

/*
 * Public landing page: the first screen a visitor sees (signed-out visits to
 * "/" are sent here by proxy.ts). Header with section links, a food-photo
 * hero with the headline, a search box, a feature carousel and three feature
 * cards; then Features, For You and About Us sections.
 */

const HERO_IMG = "/brand/hero-food.webp";
const TEAL = "#174a5e";

type Section = "home" | "features" | "for-you" | "about";
const SECTIONS: { id: Section; label: MessageKey }[] = [
  { id: "home", label: "land.nav.home" },
  { id: "features", label: "land.nav.features" },
  { id: "for-you", label: "land.nav.forYou" },
  { id: "about", label: "land.nav.about" },
];

/* ---------------------------------------------------------------- icons -- */

function Svg({ children, size = 22, className = "" }: { children: ReactNode; size?: number; className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      {children}
    </svg>
  );
}

const ChevronCircle = ({ dir = "right", size = 22 }: { dir?: "left" | "right"; size?: number }) => (
  <Svg size={size}>
    <circle cx="12" cy="12" r="9.2" />
    <path d={dir === "right" ? "M10.5 8l4 4-4 4" : "M13.5 8l-4 4 4 4"} />
  </Svg>
);

/* --------------------------------------------------------------- header -- */

function Header({ active, signedIn }: { active: Section; signedIn: boolean }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const start = signedIn ? "/" : "/signup";
  const startLabel = signedIn ? t("land.goDashboard") : t("land.getStarted");

  return (
    <header className="sticky top-0 z-40 border-b border-line bg-surface/95 backdrop-blur supports-[backdrop-filter]:bg-surface/85">
      <div className="mx-auto flex h-[76px] max-w-[1280px] items-center gap-4 px-4 sm:px-8 lg:h-[92px] lg:px-11">
        <a href="#home" className="flex min-h-11 shrink-0 items-center gap-2.5 rounded-md" aria-label={t("app.homeLabel")}>
          <Logo size={44} />
          <span className="font-brand text-[26px] font-bold leading-none tracking-[-0.01em] text-crust max-[380px]:hidden">LakuLaba</span>
        </a>

        <nav aria-label={t("land.nav.label")} className="mx-auto hidden lg:block">
          <ul className="flex items-center gap-2 xl:gap-5">
            {SECTIONS.map((s) => {
              const on = active === s.id;
              return (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    aria-current={on ? "location" : undefined}
                    className={`relative inline-flex min-h-10 items-center rounded-full px-5 text-[15px] transition-colors ${
                      on ? "bg-crust-soft font-semibold text-ink" : "text-muted hover:bg-hover hover:text-ink"
                    }`}
                  >
                    {t(s.label)}
                    {on && <span aria-hidden="true" className="absolute -bottom-0.5 left-1/2 h-[3px] w-8 -translate-x-1/2 rounded-full bg-crust" />}
                  </a>
                </li>
              );
            })}
            <li>
              <Link href={start} className="ml-2 inline-flex min-h-10 items-center rounded-full bg-crust px-5 text-[15px] font-semibold text-on-crust hover:bg-crust-dark">
                {startLabel}
              </Link>
            </li>
          </ul>
        </nav>

        <div className="ml-auto flex items-center gap-1 lg:ml-0">
          <Link
            href="/products?tab=ai"
            aria-label={t("land.askAdvisor")}
            title={t("land.askAdvisor")}
            className="flex h-11 w-11 items-center justify-center rounded-full text-flat hover:bg-hover hover:text-ink"
          >
            <Svg size={24}>
              <path d="M12 3.8c-4.8 0-8.5 3.3-8.5 7.4 0 2.2 1.1 4.2 2.9 5.5L5.6 20.2l4-1.9c.8.2 1.6.3 2.4.3 4.8 0 8.5-3.3 8.5-7.4S16.8 3.8 12 3.8z" />
              <path d="M8.4 11.3h.01M12 11.3h.01M15.6 11.3h.01" strokeWidth="2.6" />
            </Svg>
          </Link>
          <button
            ref={btn}
            type="button"
            aria-label={t("land.menu")}
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((o) => !o)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-flat hover:bg-hover hover:text-ink"
          >
            <Svg size={24}>{open ? <path d="M6 6l12 12M18 6L6 18" /> : <path d="M5 7h14M5 12h14M5 17h14" />}</Svg>
          </button>
        </div>
      </div>

      {open && (
        <div id={panelId} className="border-t border-line bg-surface shadow-[0_12px_30px_rgb(46_29_18/0.12)]">
          <div className="mx-auto flex max-w-[1280px] flex-col gap-4 px-4 py-4 sm:px-8 lg:flex-row lg:items-center lg:justify-end lg:px-11">
            <ul className="flex flex-col gap-1 lg:hidden">
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <a
                    href={`#${s.id}`}
                    onClick={() => setOpen(false)}
                    aria-current={active === s.id ? "location" : undefined}
                    className={`flex min-h-11 items-center rounded-lg px-3 text-[15px] ${active === s.id ? "bg-crust-soft font-semibold" : "hover:bg-hover"}`}
                  >
                    {t(s.label)}
                  </a>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-3">
              {!signedIn && (
                <Link href="/login" className="btn">
                  {t("land.signIn")}
                </Link>
              )}
              <Link href={start} className="btn btn-primary lg:hidden">
                {startLabel}
              </Link>
              <Preferences />
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

/* --------------------------------------------------------------- search -- */

type Dest = { href: string; title: MessageKey; words: string };

const DESTS: Dest[] = [
  { href: "/products", title: "land.f.costing", words: "menu costing cost kos resipi recipe ingredient bahan dish" },
  { href: "/products?tab=ai", title: "land.f.advisor", words: "ai profit advisor nasihat margin untung recommendation" },
  { href: "/products?tab=whatif", title: "land.f.whatif", words: "what-if simulator simulasi harga price change" },
  { href: "/market-prices", title: "land.f.market", words: "market prices harga pasaran kpdn chicken ayam telur egg" },
  { href: "/reports", title: "nav.reports", words: "reports laporan print cetak pdf" },
  { href: "/signup", title: "land.getStarted", words: "sign up daftar register start mula account" },
  { href: "/login", title: "land.signIn", words: "sign in log in login masuk" },
  { href: "#about", title: "land.nav.about", words: "about us tentang kami insight team" },
];

function Search() {
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [hi, setHi] = useState(0);
  const listId = useId();
  const results = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return [];
    return DESTS.filter((d) => (t(d.title) + " " + d.words).toLowerCase().includes(n)).slice(0, 6);
  }, [q, t]);
  const open = q.trim() !== "";

  function go(d: Dest | undefined) {
    if (!d) return;
    window.location.assign(d.href);
  }

  return (
    <div className="relative">
      <form
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go(results[hi]);
        }}
        className="flex h-[52px] items-center rounded-full bg-white pl-6 pr-3 shadow-[0_6px_24px_rgb(46_29_18/0.18)] focus-within:ring-2 focus-within:ring-butter"
      >
        <label htmlFor={`${listId}-q`} className="sr-only">
          {t("land.searchLabel")}
        </label>
        <input
          id={`${listId}-q`}
          type="search"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && results[hi] ? `${listId}-${hi}` : undefined}
          autoComplete="off"
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setHi(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setHi((h) => Math.min(h + 1, Math.max(0, results.length - 1)));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setHi((h) => Math.max(0, h - 1));
            } else if (e.key === "Escape") setQ("");
          }}
          placeholder={t("land.search")}
          className="h-full min-w-0 flex-1 bg-transparent text-[17px] italic text-[#4a2c1a] outline-none placeholder:text-[#a8a29e]"
        />
        <button type="submit" aria-label={t("land.searchGo")} className="flex h-11 w-11 items-center justify-center rounded-full text-[#b5b0ab] hover:text-[#4a2c1a]">
          <Svg size={28} className="[stroke-width:1.5]">
            <circle cx="10.5" cy="10.5" r="6.5" />
            <path d="M15.5 15.5L20 20" />
          </Svg>
        </button>
      </form>
      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t("land.searchLabel")}
          className="absolute inset-x-3 top-[calc(100%+8px)] z-30 overflow-hidden rounded-2xl border border-line bg-surface py-1.5 shadow-[0_14px_36px_rgb(46_29_18/0.22)]"
        >
          {results.length === 0 ? (
            <li className="px-5 py-3 text-[14.5px] text-muted">{t("land.searchNone")}</li>
          ) : (
            results.map((d, i) => (
              <li
                key={d.href}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === hi}
                onMouseEnter={() => setHi(i)}
                onMouseDown={(e) => {
                  e.preventDefault();
                  go(d);
                }}
                className={`flex cursor-pointer items-center justify-between gap-3 px-5 py-2.5 text-[15px] ${i === hi ? "bg-hover" : ""}`}
              >
                <span className="font-semibold">{t(d.title)}</span>
                <span aria-hidden="true" className="text-muted">
                  ↵
                </span>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

/* ------------------------------------------------------------- carousel -- */

/** Small example screens, one per slide. The figures are made up for the
 *  illustration and labelled "Example". */
function SlideCosting() {
  const { t } = useI18n();
  const rows: [string, number, string][] = [
    ["Ayam goreng", 2.1, "#b87a45"],
    ["Beras + santan", 0.85, "#d4a367"],
    ["Sambal", 0.6, "#d9532b"],
    ["Telur, timun, ikan bilis", 0.65, "#8b6b4a"],
  ];
  const cost = rows.reduce((a, r) => a + r[1], 0);
  return (
    <div className="flex h-full flex-col justify-between gap-2">
      <div className="flex items-baseline justify-between gap-3">
        <p className="font-brand text-[20px] font-bold text-[#4a2c1a]">Nasi Lemak Ayam</p>
        <p className="text-[13px] text-[#6b5646]">{t("land.s.sell")} RM 9.00</p>
      </div>
      <div className="flex h-3.5 shrink-0 overflow-hidden rounded-full bg-[#f0e3d4]" aria-hidden="true">
        {rows.map(([n, v, c]) => (
          <span key={n} style={{ width: `${(v / 9) * 100}%`, background: c }} />
        ))}
      </div>
      <ul className="grid gap-x-5 gap-y-0.5 text-[13px] text-[#4a2c1a] sm:grid-cols-2 sm:gap-y-1">
        {rows.map(([n, v, c]) => (
          <li key={n} className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: c }} />
              <span className="truncate">{n}</span>
            </span>
            <span className="tabular-nums">RM {v.toFixed(2)}</span>
          </li>
        ))}
      </ul>
      <div className="flex items-center justify-between rounded-xl bg-[#f6ecdf] px-4 py-2.5 text-[14px] text-[#4a2c1a]">
        <span>
          {t("land.s.cost")} <b className="tabular-nums">RM {cost.toFixed(2)}</b>
        </span>
        <span className="rounded-full bg-[#dcefe3] px-3 py-1 text-[13px] font-bold text-[#1f6b3f]">{t("land.s.margin", { n: Math.round(((9 - cost) / 9) * 100) })}</span>
      </div>
    </div>
  );
}

function SlideAdvisor() {
  const { t } = useI18n();
  return (
    <div className="flex h-full flex-col justify-center gap-3">
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#174a5e] text-white">
          <Svg size={19}>
            <path d="M9 18h6M10 21h4M12 3.5a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V17h5.2v-.7c0-.8.4-1.5 1-2A6 6 0 0 0 12 3.5z" />
          </Svg>
        </span>
        <div className="rounded-2xl rounded-tl-sm bg-[#f6ecdf] px-4 py-3 text-[14px] leading-snug text-[#4a2c1a]">
          <p className="font-bold">{t("land.s.advTitle")}</p>
          <p className="mt-1">{t("land.s.advBody")}</p>
        </div>
      </div>
      <div className="ml-12 flex flex-wrap gap-2 text-[12.5px] font-semibold">
        <span className="rounded-full bg-[#fbe3db] px-3 py-1 text-[#b03a1a]">{t("land.s.advNow")}</span>
        <span className="rounded-full bg-[#dcefe3] px-3 py-1 text-[#1f6b3f]">{t("land.s.advAfter")}</span>
      </div>
    </div>
  );
}

function SlideWhatIf() {
  const { t } = useI18n();
  return (
    <div className="flex h-full flex-col justify-center gap-4 text-[#4a2c1a]">
      <div>
        <div className="flex items-baseline justify-between text-[14px]">
          <span className="font-semibold">{t("land.s.wiChicken")}</span>
          <span className="font-bold text-[#d9532b]">+15%</span>
        </div>
        <div className="relative mt-2 h-2 rounded-full bg-[#f0e3d4]" aria-hidden="true">
          <span className="absolute inset-y-0 left-0 w-[65%] rounded-full bg-[#d4a367]" />
          <span className="absolute top-1/2 left-[65%] h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-white bg-[#6e3a1c] shadow" />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-3 text-center">
        <div className="rounded-xl bg-[#f6ecdf] px-3 py-3">
          <p className="text-[12px] text-[#6b5646]">{t("land.s.wiBefore")}</p>
          <p className="font-brand text-[22px] font-bold">RM 6,840</p>
        </div>
        <div className="rounded-xl bg-[#fbe3db] px-3 py-3">
          <p className="text-[12px] text-[#6b5646]">{t("land.s.wiAfter")}</p>
          <p className="font-brand text-[22px] font-bold text-[#b03a1a]">RM 6,410</p>
        </div>
      </div>
    </div>
  );
}

function SlideMarket() {
  const { t } = useI18n();
  const lines: [string, string, string, string][] = [
    ["Ayam (1 kg)", "RM 10.40", "+4.0%", "M2 22 L20 20 L38 21 L56 15 L74 14 L92 9 L110 6"],
    ["Telur gred A (30)", "RM 13.20", "−1.5%", "M2 8 L20 9 L38 8 L56 12 L74 11 L92 14 L110 15"],
    ["Cili merah (1 kg)", "RM 16.80", "+9.1%", "M2 24 L20 22 L38 17 L56 19 L74 10 L92 8 L110 4"],
  ];
  return (
    <div className="flex h-full flex-col justify-center gap-2.5 text-[#4a2c1a]">
      <p className="text-[13px] font-semibold uppercase tracking-[0.08em] text-[#6b5646]">{t("land.s.mkTitle")}</p>
      {lines.map(([n, p, c, d]) => {
        const up = c.startsWith("+");
        return (
          <div key={n} className="flex items-center gap-3 rounded-xl bg-[#faf5ec] px-3.5 py-2">
            <span className="min-w-0 flex-1 truncate text-[14px] font-semibold">{n}</span>
            <svg viewBox="0 0 112 28" width="96" height="24" aria-hidden="true" className="shrink-0 max-[420px]:hidden">
              <path d={d} fill="none" stroke={up ? "#d9532b" : "#2e7d4f"} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            <span className="w-[74px] text-right text-[13.5px] tabular-nums">{p}</span>
            <span className={`w-[52px] text-right text-[13px] font-bold tabular-nums ${up ? "text-[#b03a1a]" : "text-[#1f6b3f]"}`}>{c}</span>
          </div>
        );
      })}
    </div>
  );
}

const SLIDES: { title: MessageKey; body: () => ReactNode }[] = [
  { title: "land.f.costing", body: () => <SlideCosting /> },
  { title: "land.f.advisor", body: () => <SlideAdvisor /> },
  { title: "land.f.whatif", body: () => <SlideWhatIf /> },
  { title: "land.f.market", body: () => <SlideMarket /> },
];

function useCarousel(count: number, paused: boolean) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (paused) return;
    const id = window.setTimeout(() => setI((x) => (x + 1) % count), 6000);
    return () => window.clearTimeout(id);
  }, [i, paused, count]);
  return [i, setI] as const;
}

function Carousel({ index, setIndex }: { index: number; setIndex: (n: number) => void }) {
  const { t } = useI18n();
  const n = SLIDES.length;
  const s = SLIDES[index];
  return (
    <div className="relative px-0 sm:px-9">
      <button
        type="button"
        onClick={() => setIndex((index - 1 + n) % n)}
        aria-label={t("land.prev")}
        className="absolute top-1/2 left-0 z-10 hidden h-11 w-9 -translate-y-1/2 items-center justify-center text-white drop-shadow sm:flex"
      >
        <ChevronCircle dir="left" size={20} />
      </button>
      <div
        role="group"
        aria-roledescription={t("land.slide")}
        aria-label={t("land.slideOf", { n: index + 1, total: n })}
        className="overflow-hidden rounded-[20px] border-[3px] border-white bg-white shadow-[0_10px_30px_rgb(46_29_18/0.22)]"
      >
        <div className="flex items-center justify-between gap-3 bg-gradient-to-r from-[#eaf4f7] to-[#f6ecdf] px-5 py-2.5">
          <p className="text-[13px] font-bold tracking-[0.02em] text-[#174a5e]">{t(s.title)}</p>
          <span className="rounded-full bg-white/80 px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#6b5646]">{t("land.example")}</span>
        </div>
        <div key={index} className="h-[214px] px-5 py-3.5 motion-safe:animate-[fade-in_.35s_ease-out] sm:h-[188px]">
          {s.body()}
        </div>
      </div>
      <button
        type="button"
        onClick={() => setIndex((index + 1) % n)}
        aria-label={t("land.next")}
        className="absolute top-1/2 right-0 z-10 hidden h-11 w-9 -translate-y-1/2 items-center justify-center text-white drop-shadow sm:flex"
      >
        <ChevronCircle size={20} />
      </button>
    </div>
  );
}

function Dots({ index, setIndex }: { index: number; setIndex: (n: number) => void }) {
  const { t } = useI18n();
  return (
    <div className="flex items-center justify-center gap-1">
      {SLIDES.map((s, i) => (
        <button
          key={s.title}
          type="button"
          onClick={() => setIndex(i)}
          aria-label={t("land.goSlide", { n: i + 1, name: t(s.title) })}
          aria-current={i === index ? "true" : undefined}
          className="flex h-8 w-8 items-center justify-center"
        >
          <span className={`block rounded-full ${i === index ? "h-3.5 w-3.5 border-2 border-white bg-white/40 shadow" : "h-2 w-2 bg-white/85"}`} />
        </button>
      ))}
    </div>
  );
}

/* -------------------------------------------------------- feature cards -- */

const CARDS: { id: string; title: MessageKey; sub: MessageKey; crop: string }[] = [
  { id: "feature-costing", title: "land.f.costing", sub: "land.f.costingShort", crop: "36% 22%" },
  { id: "feature-advisor", title: "land.f.advisor", sub: "land.f.advisorShort", crop: "18% 74%" },
  { id: "feature-whatif", title: "land.f.whatif", sub: "land.f.whatifShort", crop: "96% 34%" },
];

function FeatureCard({ title, sub, crop, href }: { title: string; sub: string; crop: string; href: string }) {
  const { t } = useI18n();
  return (
    <article className="flex flex-col rounded-[20px] bg-white p-2.5 pb-3.5 shadow-[0_10px_26px_rgb(46_29_18/0.2)]">
      <div
        aria-hidden="true"
        className="h-[92px] rounded-[14px] bg-cover"
        style={{ backgroundImage: `url(${HERO_IMG})`, backgroundPosition: crop, backgroundSize: "340%" } as CSSProperties}
      />
      <h3 className="mt-2.5 px-1 text-[14px] font-bold leading-tight text-[#6e3a1c]">{title}</h3>
      <p className="mt-1 flex-1 px-1 text-[12.5px] leading-snug text-[#6b5646]">{sub}</p>
      <a
        href={href}
        className="mx-auto mt-3 inline-flex min-h-10 items-center gap-2 rounded-full px-4 text-[15px] text-white hover:brightness-125"
        style={{ background: TEAL }}
        aria-label={`${t("land.learnMore")}: ${title}`}
      >
        {t("land.learnMore")}
        <ChevronCircle />
      </a>
    </article>
  );
}

/* ----------------------------------------------------------------- hero -- */

function Hero({ signedIn }: { signedIn: boolean }) {
  const { t } = useI18n();
  const router = useRouter();
  const startDemo = useStartDemo();
  const reduced = useReducedMotion();
  const [hold, setHold] = useState(false);
  const [index, setIndex] = useCarousel(SLIDES.length, hold || reduced);

  async function tryDemo() {
    await startDemo();
    router.push(safeNext(null));
  }

  return (
    <section id="home" aria-labelledby="hero-title" className="relative isolate scroll-mt-24 overflow-hidden">
      {/* Food photo, washed slightly so the white type and cards read on it. */}
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-cover bg-center" style={{ backgroundImage: `url(${HERO_IMG})` }} />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-[rgb(255_255_255/0.22)]" />
      <div aria-hidden="true" className="absolute inset-x-0 bottom-0 -z-10 h-24 bg-gradient-to-b from-transparent to-page" />

      <div className="mx-auto grid max-w-[1280px] gap-8 pt-8 pb-6 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)] lg:gap-10 lg:pt-14 lg:pr-11">
        {/* Headline panel, flush with the left edge like the mock-up. */}
        <div className="mx-4 self-start rounded-[24px] bg-[rgb(40_24_14/0.32)] px-6 py-9 shadow-[0_10px_40px_rgb(0_0_0/0.18)] backdrop-blur-[3px] sm:mx-8 sm:px-10 lg:mx-0 lg:rounded-l-none lg:py-14 lg:pr-8 lg:pl-11">
          <h1 id="hero-title" className="font-brand text-[40px] font-bold uppercase leading-[1.04] tracking-[0.02em] text-white [text-shadow:0_2px_14px_rgb(0_0_0/0.35)] sm:text-[52px] xl:text-[58px]">
            {t("land.h1a")}
            <br />
            <span className="font-semibold">{t("land.h1b")}</span>
          </h1>
          <p className="mt-5 max-w-[430px] text-[17px] italic leading-snug text-white [text-shadow:0_1px_8px_rgb(0_0_0/0.4)] sm:text-[19px]">{t("land.sub")}</p>
          <div className="mt-7 flex flex-wrap gap-3">
            <Link href={signedIn ? "/" : "/signup"} className="inline-flex min-h-11 items-center rounded-full bg-crust px-6 font-semibold text-white hover:bg-crust-dark">
              {signedIn ? t("land.goDashboard") : t("land.getStartedFree")}
            </Link>
            {!signedIn && (
              <>
                <Link href="/login" className="inline-flex min-h-11 items-center rounded-full border-2 border-white/85 px-6 font-semibold text-white hover:bg-white/15">
                  {t("land.signIn")}
                </Link>
                <button type="button" onClick={tryDemo} className="inline-flex min-h-11 items-center rounded-full border-2 border-white/85 px-6 font-semibold text-white hover:bg-white/15">
                  {t("welcome.tryDemo")}
                </button>
              </>
            )}
          </div>
        </div>

        <div
          className="flex flex-col gap-4 px-4 sm:px-8 lg:px-0"
          onMouseEnter={() => setHold(true)}
          onMouseLeave={() => setHold(false)}
          onFocusCapture={() => setHold(true)}
          onBlurCapture={() => setHold(false)}
        >
          <div className="sm:px-9">
            <Search />
          </div>
          <Carousel index={index} setIndex={setIndex} />
          <div className="grid gap-4 sm:grid-cols-3 sm:px-9 lg:gap-[18px]">
            {CARDS.map((c) => (
              <FeatureCard key={c.id} title={t(c.title)} sub={t(c.sub)} crop={c.crop} href={`#${c.id}`} />
            ))}
          </div>
          <Dots index={index} setIndex={setIndex} />
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- sections -- */

function SectionHead({ id, kicker, title, sub }: { id: string; kicker: string; title: string; sub: string }) {
  return (
    <div className="mx-auto max-w-[680px] text-center">
      <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-link">{kicker}</p>
      <h2 id={id} className="mt-2 font-brand text-[32px] font-bold leading-tight sm:text-[38px]">
        {title}
      </h2>
      <p className="mt-3 text-[16px] text-muted">{sub}</p>
    </div>
  );
}

const FEATURES: { id: string; title: MessageKey; body: MessageKey; points: MessageKey[]; href: string; icon: ReactNode }[] = [
  {
    id: "feature-costing",
    title: "land.f.costing",
    body: "land.f.costingBody",
    points: ["land.f.costingP1", "land.f.costingP2"],
    href: "/products",
    icon: (
      <>
        <path d="M6 3.5h12v17l-3-2-3 2-3-2-3 2z" />
        <path d="M9 8.5h6M9 12h6" />
      </>
    ),
  },
  {
    id: "feature-advisor",
    title: "land.f.advisor",
    body: "land.f.advisorBody",
    points: ["land.f.advisorP1", "land.f.advisorP2"],
    href: "/products?tab=ai",
    icon: <path d="M9 18h6M10 21h4M12 3.5a6 6 0 0 0-3.6 10.8c.6.5 1 1.2 1 2V17h5.2v-.7c0-.8.4-1.5 1-2A6 6 0 0 0 12 3.5z" />,
  },
  {
    id: "feature-whatif",
    title: "land.f.whatif",
    body: "land.f.whatifBody",
    points: ["land.f.whatifP1", "land.f.whatifP2"],
    href: "/products?tab=whatif",
    icon: (
      <>
        <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
        <circle cx="16" cy="7" r="2" />
        <circle cx="8" cy="17" r="2" />
      </>
    ),
  },
  {
    id: "feature-market",
    title: "land.f.market",
    body: "land.f.marketBody",
    points: ["land.f.marketP1", "land.f.marketP2"],
    href: "/market-prices",
    icon: (
      <>
        <path d="M4 4v16h16" />
        <path d="M7.5 15l3.5-4 3 2.5 4.5-6" />
        <path d="M15.5 7.5H18.5v3" />
      </>
    ),
  },
];

function Features() {
  const { t } = useI18n();
  return (
    <section id="features" aria-labelledby="features-title" className="scroll-mt-24 px-4 py-16 sm:px-8 lg:py-20">
      <SectionHead id="features-title" kicker={t("land.nav.features")} title={t("land.feat.title")} sub={t("land.feat.sub")} />
      <ul className="mx-auto mt-10 grid max-w-[1120px] gap-5 md:grid-cols-2">
        {FEATURES.map((f) => (
          <li key={f.id} id={f.id} className="card flex scroll-mt-28 flex-col gap-3 p-6 target:ring-2 target:ring-butter">
            <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-crust-soft text-accent">
              <Svg size={24}>{f.icon}</Svg>
            </span>
            <h3 className="font-brand text-[22px] font-bold">{t(f.title)}</h3>
            <p className="text-muted">{t(f.body)}</p>
            <ul className="flex flex-col gap-1.5 text-[14.5px]">
              {f.points.map((p) => (
                <li key={p} className="flex gap-2">
                  <span aria-hidden="true" className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full bg-gain" />
                  {t(p)}
                </li>
              ))}
            </ul>
            <Link href={f.href} className="text-action mt-auto self-start pt-1 font-semibold">
              {t("land.try", { name: t(f.title) })} →
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

const AUDIENCE: { title: MessageKey; body: MessageKey; crop: string }[] = [
  { title: "land.you.hawker", body: "land.you.hawkerBody", crop: "40% 18%" },
  { title: "land.you.cafe", body: "land.you.cafeBody", crop: "8% 20%" },
  { title: "land.you.franchise", body: "land.you.franchiseBody", crop: "60% 95%" },
];

function ForYou() {
  const { t } = useI18n();
  return (
    <section id="for-you" aria-labelledby="for-you-title" className="scroll-mt-24 bg-cream/60 px-4 py-16 sm:px-8 lg:py-20">
      <SectionHead id="for-you-title" kicker={t("land.nav.forYou")} title={t("land.you.title")} sub={t("land.you.sub")} />
      <ul className="mx-auto mt-10 grid max-w-[1120px] gap-5 md:grid-cols-3">
        {AUDIENCE.map((a) => (
          <li key={a.title} className="card overflow-hidden">
            <div aria-hidden="true" className="h-36 bg-cover" style={{ backgroundImage: `url(${HERO_IMG})`, backgroundPosition: a.crop, backgroundSize: "260%" }} />
            <div className="p-5">
              <h3 className="font-brand text-[20px] font-bold">{t(a.title)}</h3>
              <p className="mt-1.5 text-[14.5px] text-muted">{t(a.body)}</p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function About({ signedIn }: { signedIn: boolean }) {
  const { t } = useI18n();
  return (
    <section id="about" aria-labelledby="about-title" className="scroll-mt-24 px-4 py-16 sm:px-8 lg:py-20">
      <div className="mx-auto grid max-w-[1120px] items-center gap-8 lg:grid-cols-[1.1fr_1fr]">
        <div>
          <p className="text-[13px] font-bold uppercase tracking-[0.14em] text-link">{t("land.nav.about")}</p>
          <h2 id="about-title" className="mt-2 font-brand text-[32px] font-bold leading-tight sm:text-[38px]">
            {t("land.about.title")}
          </h2>
          <p className="mt-4 text-[16px] text-muted">{t("land.about.p1")}</p>
          <p className="mt-3 text-[16px] text-muted">{t("land.about.p2")}</p>
        </div>
        <div className="rounded-[24px] bg-espresso p-7 text-ivory sm:p-9">
          <Logo size={56} />
          <p className="mt-4 font-brand text-[26px] font-bold leading-tight">{t("land.cta.title")}</p>
          <p className="mt-2 text-espresso-muted">{t("land.cta.sub")}</p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={signedIn ? "/" : "/signup"} className="inline-flex min-h-11 items-center rounded-full bg-butter px-6 font-semibold text-espresso hover:brightness-105">
              {signedIn ? t("land.goDashboard") : t("land.getStartedFree")}
            </Link>
            {!signedIn && (
              <Link href="/login" className="inline-flex min-h-11 items-center rounded-full border-2 border-ivory/70 px-6 font-semibold text-ivory hover:bg-ivory/10">
                {t("land.signIn")}
              </Link>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ page -- */

/** Which section is in view, for the header's highlighted link. */
function useActiveSection(): Section {
  const [active, setActive] = useState<Section>("home");
  useEffect(() => {
    const els = SECTIONS.map((s) => document.getElementById(s.id)).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (vis) setActive(vis.target.id as Section);
      },
      { rootMargin: "-35% 0px -55% 0px", threshold: [0, 0.25, 0.5, 1] },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, []);
  return active;
}

export default function Landing({ signedIn }: { signedIn: boolean }) {
  const { t } = useI18n();
  const active = useActiveSection();
  return (
    <div className="landing-page flex min-h-screen w-full flex-col">
      <Header active={active} signedIn={signedIn} />
      <main id="main" className="flex-1">
        <Hero signedIn={signedIn} />
        <Features />
        <ForYou />
        <About signedIn={signedIn} />
      </main>
      <footer className="border-t border-line bg-surface px-4 py-6 sm:px-8">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-3 text-[13.5px] text-muted">
          <span className="flex items-center gap-2.5">
            <Logo size={28} />
            <span className="font-brand text-[18px] font-bold text-crust">LakuLaba</span>
            <span>{t("brand.by")}</span>
          </span>
          <span>{t("land.footer", { year: 2026 })}</span>
        </div>
      </footer>
    </div>
  );
}
