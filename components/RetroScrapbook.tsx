"use client";

// components/RetroScrapbook.tsx
// Retrospectiva do Casal no estilo COLAGEM (scrapbook) — papel, fita adesiva,
// polaroids e caneta. Duas variações, pra testar em anúncio:
//
//   "scrap-kraft" → Kraft Polaroid: papel pardo, polaroid grande com legenda
//                   à mão, polaroids nos cantos e tiras de papel rasgado.
//   "scrap-sol"   → Colagem Sol: papel creme + papel amarelo rasgado, nomes em
//                   letras recortadas, o ano com as fotos DENTRO dos números e
//                   adesivos — cores alegres (mostarda, tomate, petróleo) que
//                   servem pra qualquer casal.
//   ("scrap-rosa" e "scrap-creme" eram versões antigas — hoje caem no Sol.)
//
// É uma página de rolagem (igual à Clássica): capa "toque para abrir" →
// abertura → contador → linha do tempo → mixtape (top 5) → recibo do ano
// (números) → promessas → carta → final com QR. A música nº 1 fica num player
// embaixo, pra pessoa dar play se quiser (ver MusicDock).
//
// Tamanhos em cqw (unidade do container) pra escalar do preview do quiz até a
// tela cheia do celular.

import { limitesRetro, mesesDoPlano } from "@/lib/plano";
import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { CouplePageDoc, RetroSong, RetroStat } from "@/types/page";
import MusicDock, { parseMusic, type MusicApi } from "@/components/MusicDock";
import RetroStarMap, { STARMAP_COLORS } from "@/components/RetroStarMap";
import RetroMoon, { MOON_COLORS, faseDaLua, FRASE_LUA } from "@/components/RetroMoon";

type Doc = Partial<CouplePageDoc> & { slug?: string };
export type ScrapVariant = "sol" | "kraft" | "violeta" | "teamo" | "aquarela" | "natal";
const PREMIUM: ScrapVariant[] = ["violeta", "teamo", "aquarela"];

const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];

const HAND = "'Caveat', 'Segoe Print', cursive";
const TYPE = "'Special Elite', 'Courier New', monospace";
const SERIF = "'Abril Fatface', 'Playfair Display', Georgia, serif";
const BOLD = "'Bricolage Grotesque', 'Inter', system-ui, sans-serif";
const BODY = "Inter, system-ui, sans-serif";

// granulado de papel (SVG inline, sem baixar imagem)
const NOISE = `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 0.25  0 0 0 0 0.18  0 0 0 0 0.1  0 0 0 .13 0'/></filter><rect width='100%25' height='100%25' filter='url(%23n)'/></svg>")`;

// fontes dos temas premium (carregadas só quando o tema é usado)
const CORMORANT = "'Cormorant Garamond', Georgia, serif";
const PLAYFAIR = "'Playfair Display', Georgia, serif";
const SCRIPT = "'Pinyon Script', cursive";
const MAO = "'Homemade Apple', 'Caveat', cursive";
const FONTES_PREMIUM = "https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,700;0,900;1,600&family=Cormorant+Garamond:ital,wght@0,500;0,600;0,700;1,500;1,600&family=Pinyon+Script&family=Homemade+Apple&display=swap";
// Natal Vermelho: letras grossas e condensadas (Anton) + legenda à mão (Kalam)
const ANTON = "'Anton', 'Bebas Neue', Impact, 'Arial Narrow', sans-serif";
const KALAM = "'Kalam', 'Caveat', cursive";
const FONTES_NATAL = "https://fonts.googleapis.com/css2?family=Anton&family=Kalam:wght@400;700&display=swap";

type LookBase = {
  paper: string; paper2: string; paper2Dark: string; ink: string; soft: string; accent: string;
  tape: string; tape2: string; heart: string; heart2: string; heart3: string;
  hand: string; type: string; serif: string;
  onBg: string; softBg: string; // texto direto sobre o fundo da seção (≠ ink quando o fundo é escuro)
  washes?: string[]; // manchas de aquarela atrás das seções
  washBlend?: React.CSSProperties["mixBlendMode"];
  gold?: boolean; // títulos com brilho dourado
  stickers?: boolean;
  snow?: boolean; // neve caindo nas seções (Natal)
  accentOnBg?: string; // destaque escrito direto no fundo (quando o accent não contrasta com ele)
  band?: string; // faixa do topo da fita cassete
};

const LOOK: Record<ScrapVariant, LookBase> = {
  sol: {
    paper: "#FBF4E6",
    paper2: "#F6C453",
    paper2Dark: "#EDB23C",
    ink: "#2B2420",
    soft: "#6B5B4E",
    accent: "#E4572E",
    tape: "rgba(160, 214, 205, .85)",
    tape2: "rgba(250, 226, 160, .9)",
    heart: "#E4572E",
    heart2: "#2A8C82",
    heart3: "#F6C453",
    hand: HAND, type: TYPE, serif: SERIF, onBg: "#2B2420", softBg: "#6B5B4E", stickers: true,
  },
  kraft: {
    paper: "#C9A378",
    paper2: "#BE9568",
    paper2Dark: "#A97F55",
    ink: "#33241A",
    soft: "#5E4634",
    accent: "#B8473B",
    tape: "rgba(242, 232, 206, .82)",
    tape2: "rgba(236, 208, 196, .82)",
    heart: "#C9504A",
    heart2: "#6F8F7A",
    heart3: "#E9C46A",
    hand: HAND, type: TYPE, serif: SERIF, onBg: "#33241A", softBg: "#5E4634",
  },
  // Clássico Violeta: fundo violeta, dourado, serifa clássica
  violeta: {
    paper: "#3E1A5C",
    paper2: "#4A2270",
    paper2Dark: "#2E1046",
    ink: "#2A1240",
    soft: "#6A3A8A",
    accent: "#D9AE55",
    tape: "rgba(233, 200, 119, .78)",
    tape2: "rgba(200, 170, 230, .8)",
    heart: "#B07AD6",
    heart2: "#E9C877",
    heart3: "#F3D58A",
    hand: CORMORANT, type: "Inter, system-ui, sans-serif", serif: PLAYFAIR,
    onBg: "#F6EEF9", softBg: "#D9C4EA",
    washes: ["rgba(150,100,200,.55)", "rgba(233,200,119,.28)", "rgba(190,150,225,.45)"],
    washBlend: "screen",
    gold: true,
  },
  // Colagem Te Amo: creme e pôr do sol em aquarela, recortes e corações
  teamo: {
    paper: "#FBF1E8",
    paper2: "#F9E6DA",
    paper2Dark: "#F3D3C2",
    ink: "#5A1426",
    soft: "#8A4A52",
    accent: "#C4314B",
    tape: "rgba(255, 186, 170, .85)",
    tape2: "rgba(231, 166, 74, .8)",
    heart: "#E8336D",
    heart2: "#C4314B",
    heart3: "#FF8FA3",
    hand: HAND, type: TYPE, serif: SERIF, onBg: "#5A1426", softBg: "#8A4A52",
    washes: ["rgba(247,160,120,.55)", "rgba(232,110,130,.45)", "rgba(250,200,120,.42)"],
    washBlend: "multiply",
    stickers: true,
  },
  // Aquarela Azul: manchas azuis, papel rasgado, florzinhas e borboleta
  aquarela: {
    paper: "#F8FAFD",
    paper2: "#EEF4FB",
    paper2Dark: "#E3ECF7",
    ink: "#2C3E5C",
    soft: "#4E6488",
    accent: "#3E6DAE",
    tape: "rgba(156, 193, 236, .78)",
    tape2: "rgba(233, 205, 150, .7)",
    heart: "#6FA0DE",
    heart2: "#9CC1EC",
    heart3: "#C9A24A",
    hand: CORMORANT, type: "Inter, system-ui, sans-serif", serif: PLAYFAIR,
    onBg: "#2C3E5C", softBg: "#4E6488",
    washes: ["rgba(111,160,222,.5)", "rgba(160,195,240,.5)", "rgba(130,175,230,.42)"],
    washBlend: "multiply",
  },
  // Natal Vermelho: vermelho, creme e vinho, letras grandes e neve
  natal: {
    paper: "#D7262E",
    paper2: "#6E0E1A",
    paper2Dark: "#560A14",
    ink: "#2A0B10",
    soft: "#7A3A40",
    accent: "#8E1424",
    tape: "rgba(246, 236, 220, .92)",
    tape2: "rgba(242, 193, 78, .88)",
    heart: "#D7262E",
    heart2: "#1F6B45",
    heart3: "#F2C14E",
    hand: KALAM, type: "Inter, system-ui, sans-serif", serif: ANTON,
    onBg: "#FFF4E6", softBg: "#FFD6C9",
    snow: true,
    accentOnBg: "#FFD98A",
    band: "#F6D3CC",
  },
};
type Look = LookBase;

// números "aleatórios" mas sempre iguais pro mesmo casal (nada pula a cada render)
function rng(seed: string) {
  let s = 2166136261;
  for (let i = 0; i < seed.length; i++) s = ((s ^ seed.charCodeAt(i)) * 16777619) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function computeDays(startDate: string | undefined, year: number) {
  if (!startDate) return null;
  const start = new Date(startDate + "T00:00:00");
  if (isNaN(start.getTime())) return null;
  const today = new Date();
  const yStart = new Date(year, 0, 1);
  const yEnd = new Date(year, 11, 31);
  const from = start > yStart ? start : yStart;
  const to = today < yEnd ? today : yEnd;
  const inYear = Math.max(0, Math.floor((to.getTime() - from.getTime()) / 86400000) + 1);
  const total = Math.max(0, Math.floor((today.getTime() - start.getTime()) / 86400000));
  return { inYear, total, start };
}

function useLiveCounter(startDate?: string) {
  const [t, setT] = useState<{ y: number; mo: number; da: number; h: number; mi: number; se: number } | null>(null);
  useEffect(() => {
    if (!startDate) return;
    const start = new Date(startDate + "T00:00:00");
    if (isNaN(start.getTime())) return;
    const tick = () => {
      const now = new Date();
      let y = now.getFullYear() - start.getFullYear();
      let mo = now.getMonth() - start.getMonth();
      let da = now.getDate() - start.getDate();
      if (da < 0) {
        mo--;
        da += new Date(now.getFullYear(), now.getMonth(), 0).getDate();
      }
      if (mo < 0) {
        y--;
        mo += 12;
      }
      const rem = (now.getTime() - start.getTime()) % 86400000;
      setT({ y, mo, da, h: Math.floor(rem / 3600000), mi: Math.floor((rem % 3600000) / 60000), se: Math.floor((rem % 60000) / 1000) });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [startDate]);
  return startDate ? t : null;
}

function useInView<T extends Element>() {
  const ref = useRef<T>(null);
  const [inView, setInView] = useState(() => typeof window !== "undefined" && typeof IntersectionObserver === "undefined");
  useEffect(() => {
    const el = ref.current;
    if (!el || inView) return;
    const io = new IntersectionObserver(
      (es) => {
        if (es.some((e) => e.isIntersecting)) {
          setInView(true);
          io.disconnect();
        }
      },
      { threshold: 0, rootMargin: "0px 0px -12% 0px" }
    );
    io.observe(el);
    return () => io.disconnect();
  }, [inView]);
  return [ref, inView] as const;
}

function useCountUp(target: number, active: boolean, ms = 1600) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!active) return;
    let raf = 0;
    const t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / ms);
      setN(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, active, ms]);
  return n;
}

// ═════════════════════════════════════════════════════════════════════════
export default function RetroScrapbook({ page, variant, compact = false, corte }: { page: Doc; variant: ScrapVariant; compact?: boolean; corte?: React.ReactNode }) {
  const L = LOOK[variant];
  const year = page.retroYear || new Date().getFullYear();
  const nameA = page.retroNameA?.trim() || "você";
  const nameB = page.retroNameB?.trim() || "eu";
  const days = computeDays(page.startDate, year);
  const months = useMemo(
    () =>
      [...(page.retroMonths ?? [])]
        .filter((m) => m.title?.trim() || m.photo)
        .sort((a, b) => a.month - b.month)
        .filter((m, _i, todos) => mesesDoPlano(page, todos).includes(m)),
    [page.retroMonths, page.retroPlano, page.retroMesesEssencial]
  );
  // a foto de capa (1ª etapa do quiz) vem primeiro: é ela que aparece na abertura
  const photos = useMemo(
    () => [...new Set([page.retroCover, ...months.map((m) => m.photo), ...(page.retroMonths ?? []).map((m) => m.photo), ...(page.photos ?? [])].filter(Boolean))] as string[],
    [page.retroCover, months, page.retroMonths, page.photos]
  );
  // Música vale se tiver nome OU link (antes, quem só colava o link perdia a
  // música). Sem nome, aparece como "Nossa música nº N".
  const songs = (page.retroSongs ?? [])
    .filter((s) => s.title?.trim() || s.url?.trim())
    .slice(0, limitesRetro(page).musicas)
    .map((s, i) => ({ ...s, title: s.title?.trim() || `Nossa música nº ${i + 1}` }));
  // o player usa a 1ª música que tiver link que dá pra tocar (senão, a nº 1 com busca no Spotify)
  const tocavel = songs.find((s) => parseMusic(s.url)) ?? songs[0];
  const stats = (page.retroStats ?? []).filter((s) => s.value?.trim() && s.label?.trim()).slice(0, 5);
  const promises = (page.retroPromises ?? []).map((p) => p.trim()).filter(Boolean).slice(0, 5);
  const message = page.message?.trim() ?? "";
  const [opened, setOpened] = useState(compact);
  const music = useRef<MusicApi | null>(null);

  const open = () => {
    // a música NÃO começa sozinha: o player fica embaixo e a pessoa decide
    // se quer dar play (som surpresa no meio da rua/trabalho constrange).
    setOpened(true);
  };

  const paperBg = (color: string): React.CSSProperties => ({ backgroundColor: color, backgroundImage: NOISE });

  return (
    <div style={{ minHeight: compact ? "100%" : "100vh", ...paperBg(L.paper2Dark), fontFamily: BODY, color: L.onBg, ["--sc-ink" as string]: L.ink, overflowX: "hidden", ...(opened ? {} : { height: "100vh", overflow: "hidden" }) } as React.CSSProperties}>
      <style>{CSS}</style>
      {PREMIUM.includes(variant) && (
        <link rel="stylesheet" href={FONTES_PREMIUM} precedence="default" />
      )}
      {variant === "natal" && <link rel="stylesheet" href={FONTES_NATAL} precedence="default" />}
      {L.washes && (
        <svg aria-hidden width="0" height="0" style={{ position: "absolute" }}>
          <filter id="sc-aq" x="-30%" y="-30%" width="160%" height="160%">
            <feTurbulence type="fractalNoise" baseFrequency="0.012" numOctaves="4" seed="7" result="n" />
            <feDisplacementMap in="SourceGraphic" in2="n" scale="55" />
            <feGaussianBlur stdDeviation="1.4" />
          </filter>
        </svg>
      )}
      <div style={{ maxWidth: compact ? "none" : 520, margin: "0 auto", containerType: "inline-size", position: "relative", boxShadow: compact ? "none" : "0 0 40px rgba(0,0,0,.25)" }}>
        {variant === "sol" ? (
          <HeroSol L={L} year={year} nameA={nameA} nameB={nameB} photos={photos} opened={opened} compact={compact} />
        ) : variant === "violeta" ? (
          <HeroVioleta L={L} year={year} nameA={nameA} nameB={nameB} photos={photos} opened={opened} compact={compact} />
        ) : variant === "teamo" ? (
          <HeroTeAmo L={L} year={year} nameA={nameA} nameB={nameB} photos={photos} opened={opened} compact={compact} />
        ) : variant === "aquarela" ? (
          <HeroAquarela L={L} year={year} nameA={nameA} nameB={nameB} photos={photos} opened={opened} compact={compact} />
        ) : variant === "natal" ? (
          <HeroNatal L={L} year={year} nameA={nameA} nameB={nameB} photos={photos} opened={opened} compact={compact} />
        ) : (
          <HeroKraft L={L} year={year} nameA={nameA} nameB={nameB} photos={photos} opened={opened} compact={compact} />
        )}

        {days && (
          <Sheet L={L} bg={variant === "sol" ? L.paper2 : L.paper} edge seed="w1" stickers={L.stickers ? "s1" : undefined}>
            <Counter L={L} days={days} year={year} startDate={page.startDate!} variant={variant} />
            <StarMapCard L={L} startDate={page.startDate!} seed={`${page.startDate}${nameA}${nameB}`} />
            <MoonCard L={L} startDate={page.startDate!} />
          </Sheet>
        )}

        {months.length > 0 && (
          <Sheet L={L} bg={variant === "sol" ? L.paper : L.paper2} edge seed="w2" stickers={L.stickers ? "s2" : undefined}>
            {variant === "natal" ? <TimelineNatal L={L} months={months} year={year} /> : <Timeline L={L} months={months} year={year} variant={variant} />}
          </Sheet>
        )}

        {corte ? (
          corte
        ) : (
          <>
        {songs.length > 0 && (
          <Sheet L={L} bg={variant === "sol" ? L.paper2 : L.paper} edge seed="w3" stickers={L.stickers ? "s3" : undefined}>
            <Mixtape L={L} songs={songs} year={year} nameA={nameA} nameB={nameB} />
          </Sheet>
        )}

        {variant === "natal" ? (
          // no Natal, os "números do casal" viram um joguinho: adivinhar o que eu mais amo em você
          <Sheet L={L} bg={L.paper2} edge seed="w4">
            <PalavraSecreta L={L} palavra={page.retroPalavra} nameA={nameA} />
          </Sheet>
        ) : stats.length > 0 && (
          <Sheet L={L} bg={variant === "sol" ? L.paper : L.paper2} edge seed="w4" stickers={L.stickers ? "s4" : undefined}>
            <Receipt L={L} stats={stats} year={year} nameA={nameA} nameB={nameB} />
          </Sheet>
        )}

        {promises.length > 0 && (
          <Sheet L={L} bg={variant === "sol" ? L.paper2 : L.paper} edge seed="w5" stickers={L.stickers ? "s5" : undefined}>
            <Promises L={L} promises={promises} year={year} />
          </Sheet>
        )}

        {message && (
          <Sheet L={L} bg={variant === "sol" ? L.paper : L.paper2} edge seed="w6" stickers={L.stickers ? "s6" : undefined}>
            <Letter L={L} message={message} nameA={nameA} nameB={nameB} />
          </Sheet>
        )}

        <Sheet L={L} bg={variant === "sol" ? L.paper2 : L.paper} edge seed="w7" stickers={L.stickers ? "s7" : undefined}>
          <Final L={L} year={year} nameA={nameA} nameB={nameB} voucher={page.retroVoucher} comVale={limitesRetro(page).vale} />
        </Sheet>
          </>
        )}
        {!compact && songs[0] && <div style={{ height: 140 }} />}
      </div>

      {!compact && (
        <MusicDock
          url={tocavel?.url}
          title={tocavel?.title ?? ""}
          apiRef={music}
          capa={page.retroCover || page.retroMonths?.find((m) => m.photo)?.photo}
        />
      )}

      {!compact && (variant === "natal"
        ? <CoverNatal L={L} year={year} nameA={nameA} nameB={nameB} opened={opened} onOpen={open} photo={photos[0]} />
        : <Cover L={L} variant={variant} year={year} nameA={nameA} nameB={nameB} opened={opened} onOpen={open} photo={photos[0]} />)}
    </div>
  );
}

// ───────── capa ─────────
function Cover({ L, variant, year, nameA, nameB, opened, onOpen, photo }: { L: Look; variant: ScrapVariant; year: number; nameA: string; nameB: string; opened: boolean; onOpen: () => void; photo?: string }) {
  return (
    <button
      onClick={onOpen}
      aria-hidden={opened}
      tabIndex={opened ? -1 : 0}
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 50,
        border: "none",
        cursor: "pointer",
        backgroundColor: variant === "sol" ? L.paper2 : L.paper,
        backgroundImage: NOISE,
        color: L.onBg,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 28,
        transform: opened ? "translateY(-105%)" : "none",
        transition: "transform 1s cubic-bezier(.7,0,.25,1)",
        pointerEvents: opened ? "none" : "auto",
        overflow: "hidden",
        fontFamily: BODY,
      }}
    >
      {/* envelope */}
      <div style={{ position: "relative", width: "min(78vw, 340px)", aspectRatio: "1.45", background: "#FBF6EC", boxShadow: "0 18px 40px rgba(0,0,0,.25)", borderRadius: 4, transform: "rotate(-3deg)" }}>
        <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to bottom right, transparent 49.5%, rgba(0,0,0,.06) 50%), linear-gradient(to bottom left, transparent 49.5%, rgba(0,0,0,.06) 50%)" }} />
        <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: "58%", background: "#F3EADA", clipPath: "polygon(0 0, 100% 0, 50% 100%)", boxShadow: "inset 0 -2px 0 rgba(0,0,0,.05)" }} />
        {photo && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={photo} alt="" style={{ position: "absolute", right: "8%", bottom: "12%", width: "26%", aspectRatio: "1", objectFit: "cover", border: "5px solid #fff", transform: "rotate(7deg)", boxShadow: "0 4px 10px rgba(0,0,0,.2)" }} />
        )}
        <div style={{ position: "absolute", left: "8%", bottom: "14%", textAlign: "left", fontFamily: L.hand, fontSize: 26, lineHeight: 1, color: L.ink }}>
          pra {nameA}
          <div style={{ fontSize: 18, color: L.soft, marginTop: 4 }}>de {nameB} ♥</div>
        </div>
        <Heart color={L.heart} size={58} style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)" }} className="sc-beat" />
      </div>
      <div style={{ marginTop: 40, fontFamily: L.hand, fontSize: 30, lineHeight: 1.1 }}>a nossa retrospectiva de {year}</div>
      <div style={{ marginTop: 22, display: "inline-flex", alignItems: "center", gap: 8, padding: "13px 26px", background: L.gold ? "linear-gradient(100deg,#B8893A,#F3D58A 45%,#C9973F)" : L.ink, color: L.gold ? "#2A1240" : "#FFF8EE", fontFamily: L.type, fontSize: 16, letterSpacing: 1, borderRadius: 3, boxShadow: "3px 4px 0 rgba(0,0,0,.2)", animation: "scPulse 1.8s ease-in-out infinite" }}>
        toque para abrir ♥
      </div>
    </button>
  );
}


// capa do Natal: envelope vermelho com borda dourada e lacre de cera.
// Ao tocar: o lacre se desfaz, a aba abre, a cartinha sobe e só então a capa sai.
function CoverNatal({ L, year, nameA, nameB, opened, onOpen, photo }: { L: Look; year: number; nameA: string; nameB: string; opened: boolean; onOpen: () => void; photo?: string }) {
  const [abrindo, setAbrindo] = useState(false);
  const abrir = () => {
    if (abrindo) return;
    setAbrindo(true);
    const reduz = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    setTimeout(onOpen, reduz ? 0 : 1700);
  };
  const ouro = "linear-gradient(100deg,#B8893A 0%,#F3D58A 28%,#C9973F 52%,#F7E2A6 76%,#B8893A 100%)";
  const ease = "cubic-bezier(.6,0,.2,1)";
  return (
    <button
      onClick={abrir}
      aria-hidden={opened}
      tabIndex={opened ? -1 : 0}
      aria-label={`Abrir a retrospectiva de ${nameB} pra ${nameA}`}
      className={abrindo ? "nt-open" : undefined}
      style={{
        position: "fixed", inset: 0, zIndex: 50, border: "none", cursor: "pointer", padding: 28,
        background: "radial-gradient(120% 80% at 50% 40%, #A3162A 0%, #6E0E1A 55%, #3A0610 100%)",
        color: L.onBg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
        transform: opened ? "translateY(-105%)" : "none", transition: "transform 1s cubic-bezier(.7,0,.25,1)",
        pointerEvents: opened ? "none" : "auto", overflow: "hidden", fontFamily: BODY,
      }}
    >
      <div style={{ position: "absolute", inset: 0, containerType: "inline-size" }}>
        <Snow seed="capa-natal" n={22} />
        {[[8, 12, 3.2], [86, 9, 2.6], [14, 78, 2.4], [90, 70, 3], [50, 6, 2], [72, 88, 2.2]].map(([x, y, sz], i) => (
          <Sparkle key={i} color="#F3D58A" size={`${sz}cqw`} style={{ left: `${x}%`, top: `${y}%`, ["--d" as string]: `${-i * 0.7}s` } as React.CSSProperties} />
        ))}
      </div>

      <div className="nt-fade" style={{ position: "relative", fontFamily: "Inter, system-ui, sans-serif", fontWeight: 800, fontSize: 12, letterSpacing: "0.34em", textTransform: "uppercase", background: ouro, WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent", marginBottom: 34 }}>
        ★ um presente pra você ★
      </div>

      {/* envelope */}
      <div style={{ position: "relative", width: "min(80vw, 340px)", aspectRatio: "1.42", perspective: 1100 }}>
        {/* cartinha (sobe ao abrir) */}
        <div className="nt-card" style={{ position: "absolute", left: "7%", right: "7%", top: "8%", bottom: "6%", background: "#FBF4E8", borderRadius: 4, boxShadow: "0 6px 18px rgba(0,0,0,.25)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, transition: `transform 1s ${ease} .55s`, zIndex: 1 }}>
          <div style={{ fontFamily: KALAM, fontWeight: 700, fontSize: 20, color: L.ink }}>pra {nameA}</div>
          <div style={{ fontFamily: ANTON, fontSize: 40, lineHeight: 1, color: L.paper, textTransform: "uppercase" }}>Nosso {year}</div>
          <div style={{ fontFamily: KALAM, fontSize: 15, color: L.soft }}>com amor, {nameB} ♥</div>
        </div>

        {/* corpo do envelope (bolso da frente) */}
        <div style={{ position: "absolute", inset: 0, zIndex: 2, borderRadius: 6, background: "linear-gradient(160deg,#E0303A,#B71C27 70%)", clipPath: "polygon(0 0, 50% 52%, 100% 0, 100% 100%, 0 100%)", boxShadow: "0 22px 50px rgba(0,0,0,.45)" }}>
          <div style={{ position: "absolute", inset: 9, border: "1.5px solid rgba(243,213,138,.75)", borderRadius: 3 }} />
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(to top right, transparent 49.6%, rgba(0,0,0,.12) 50%, transparent 51%), linear-gradient(to top left, transparent 49.6%, rgba(0,0,0,.12) 50%, transparent 51%)" }} />
          {photo && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={photo} alt="" style={{ position: "absolute", left: "7%", bottom: "10%", width: "22%", aspectRatio: "1", objectFit: "cover", border: "4px solid #FBF4E8", transform: "rotate(-6deg)", boxShadow: "0 4px 10px rgba(0,0,0,.3)" }} />
          )}
          <div style={{ position: "absolute", right: "8%", bottom: "11%", textAlign: "right", fontFamily: KALAM, fontWeight: 700, fontSize: 19, lineHeight: 1.1, color: "#FFF4E6" }}>
            pra {nameA}
            <div style={{ fontSize: 14, fontWeight: 400, opacity: 0.85 }}>de {nameB}</div>
          </div>
        </div>

        {/* aba de cima (vira pra trás ao abrir) */}
        <div className="nt-flap" style={{ position: "absolute", left: 0, right: 0, top: 0, height: "56%", zIndex: 3, transformOrigin: "top center", transition: `transform .7s ${ease} .25s, z-index 0s linear .6s` }}>
          <div style={{ position: "absolute", inset: 0, background: "linear-gradient(180deg,#C42330,#9E1622)", clipPath: "polygon(0 0, 100% 0, 50% 100%)", filter: "drop-shadow(0 3px 3px rgba(0,0,0,.25))" }} />
          <div style={{ position: "absolute", inset: 0, clipPath: "polygon(3% 3%, 97% 3%, 50% 94%)", border: "none", background: "linear-gradient(180deg, rgba(243,213,138,.0), rgba(243,213,138,.0))", boxShadow: "inset 0 0 0 1.5px rgba(243,213,138,.7)" }} />
        </div>

        {/* lacre de cera dourado */}
        <div className="nt-seal" style={{ position: "absolute", left: "50%", top: "56%", width: 66, height: 66, marginLeft: -33, marginTop: -33, zIndex: 4, borderRadius: "50%", background: "radial-gradient(circle at 34% 30%, #FFF0C2 0%, #E9C877 22%, #B8893A 62%, #8A6324 100%)", boxShadow: "0 6px 14px rgba(0,0,0,.45), inset 0 -3px 6px rgba(0,0,0,.25)", display: "grid", placeItems: "center", transition: "transform .45s cubic-bezier(.5,-.4,.6,1), opacity .45s ease" }}>
          <div style={{ width: 48, height: 48, borderRadius: "50%", border: "1.5px solid rgba(110,70,20,.45)", display: "grid", placeItems: "center" }}>
            <svg aria-hidden viewBox="0 0 32 30" width="24" height="24"><path d="M16 28 C 6 20, 1 14, 1 8.5 A 7 7 0 0 1 16 6 A 7 7 0 0 1 31 8.5 C 31 14, 26 20, 16 28 Z" fill="#8A6324" opacity=".8" /></svg>
          </div>
        </div>
      </div>

      <div className="nt-fade" style={{ position: "relative", marginTop: 42, fontFamily: ANTON, fontSize: 30, lineHeight: 1, letterSpacing: "0.02em", textTransform: "uppercase" }}>
        A nossa retrospectiva
      </div>
      <div className="nt-fade" style={{ position: "relative", marginTop: 20, padding: "13px 28px", borderRadius: 999, background: ouro, backgroundSize: "200% 100%", color: "#3A0610", fontWeight: 800, fontSize: 14, letterSpacing: "0.12em", textTransform: "uppercase", boxShadow: "0 8px 22px rgba(0,0,0,.35)", animation: "scGold 4s linear infinite, scPulse 2s ease-in-out infinite" }}>
        toque para abrir ♥
      </div>
    </button>
  );
}

// ───────── aberturas ─────────
function HeroSol({ L, year, nameA, nameB, photos, opened, compact }: { L: Look; year: number; nameA: string; nameB: string; photos: string[]; opened: boolean; compact: boolean }) {
  const [ref, inView] = useInView<HTMLElement>();
  const on = opened && inView;
  return (
    <section ref={ref} className={on ? "sc-on" : undefined} style={{ position: "relative", minHeight: compact ? 560 : "100svh", overflow: "hidden", backgroundColor: L.paper, backgroundImage: NOISE, padding: "14cqw 6cqw 12cqw", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
      {/* papel rosa rasgado no lado direito */}
      {/* borda branca do rasgo + papel amarelo */}
      <div style={{ position: "absolute", top: 0, bottom: 0, right: 0, width: "45.2%", background: "#FFFDF6", clipPath: tornV(nameA + year + "b", 5) }} />
      <div style={{ position: "absolute", top: 0, bottom: 0, right: 0, width: "44%", backgroundColor: L.paper2, backgroundImage: NOISE, clipPath: tornV(nameA + year, 6) }} />
      {/* polaroid de canto */}
      <div className="sc-in" style={{ ["--d" as string]: "800ms", position: "absolute", right: "-6cqw", bottom: "10cqw" }}>
        <Polaroid src={photos[1] ?? photos[0]} w="24cqw" rot={9} L={L} />
      </div>

      <div style={{ position: "relative", width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div className="sc-in" style={{ ["--d" as string]: "0ms", position: "relative", padding: "2.6cqw 6cqw", background: "#FFFDF8", boxShadow: "0 1cqw 2.5cqw rgba(0,0,0,.12)", transform: "rotate(-1.5deg)", fontFamily: L.hand, fontSize: "7cqw", lineHeight: 1 }}>
          <Tape L={L} w="16cqw" rot={-8} style={{ left: "-5cqw", top: "-2cqw" }} />
          a nossa retrospectiva
        </div>

        <div className="sc-in" style={{ ["--d" as string]: "150ms", marginTop: "7cqw" }}>
          <Ransom text={`${nameA} & ${nameB}`} seed={nameA + nameB} L={L} size={8.6} />
        </div>

        <div className="sc-pop" style={{ ["--d" as string]: "350ms", position: "relative", marginTop: "6cqw" }}>
          <PhotoYear year={year} photos={photos} L={L} />
          <Heart color={L.heart} size="11cqw" style={{ position: "absolute", top: "-6cqw", left: "38%", transform: "rotate(-12deg)" }} />
          <Heart color={L.heart2} size="10cqw" style={{ position: "absolute", bottom: "-3cqw", left: "-3cqw", transform: "rotate(-18deg)" }} />
          <Heart color={L.heart3} size="9cqw" style={{ position: "absolute", top: "-2cqw", right: "-2cqw", transform: "rotate(14deg)" }} />
          <Star color={L.heart2} size="8cqw" style={{ position: "absolute", bottom: "-4cqw", right: "18%", transform: "rotate(12deg)" }} />
        </div>

        <div className="sc-in" style={{ ["--d" as string]: "650ms", position: "relative", marginTop: "10cqw", width: "78cqw", transform: "rotate(-1deg)" }}>
          <Tape L={L} w="20cqw" rot={-30} style={{ left: "-6cqw", bottom: "-1cqw" }} color={L.tape2} />
          <Lined style={{ padding: "5cqw 5cqw 4cqw 9cqw", boxShadow: "0 1.5cqw 4cqw rgba(0,0,0,.12)" }}>
            <div style={{ fontFamily: L.hand, fontSize: "5.6cqw", lineHeight: "7cqw", color: L.ink }}>
              Tudo o que vivemos esse ano, numa página só. ♥
            </div>
          </Lined>
        </div>

        <ScrollHint L={L} />
      </div>
    </section>
  );
}

function HeroKraft({ L, year, nameA, nameB, photos, opened, compact }: { L: Look; year: number; nameA: string; nameB: string; photos: string[]; opened: boolean; compact: boolean }) {
  const [ref, inView] = useInView<HTMLElement>();
  const on = opened && inView;
  // cada lugar da abertura usa uma foto DIFERENTE (nunca repete); sem foto sobrando, o lugar some
  const p = (i: number) => photos[i];
  return (
    <section ref={ref} className={on ? "sc-on" : undefined} style={{ position: "relative", minHeight: compact ? 560 : "100svh", overflow: "hidden", backgroundColor: L.paper, backgroundImage: NOISE, padding: "12cqw 6cqw 12cqw", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
      {/* tiras de papel rasgado */}
      <TornStrip style={{ top: "3cqw", left: "-10cqw", width: "70cqw", transform: "rotate(-8deg)" }} seed="a" />
      <TornStrip style={{ bottom: "8cqw", right: "-12cqw", width: "60cqw", transform: "rotate(-14deg)" }} seed="b" />

      {/* polaroids de canto */}
      {p(1) && (
      <div className="sc-in" style={{ ["--d" as string]: "500ms", position: "absolute", right: "-6cqw", top: "16cqw" }}>
        <Polaroid src={p(1)} w="30cqw" rot={6} L={L} />
      </div>
      )}
      {p(2) && (
      <div className="sc-in" style={{ ["--d" as string]: "600ms", position: "absolute", left: "-5cqw", bottom: "30cqw" }}>
        <Polaroid src={p(2)} w="27cqw" rot={-7} L={L} />
      </div>
      )}
      {p(3) && (
      <div className="sc-in" style={{ ["--d" as string]: "700ms", position: "absolute", left: "-4cqw", top: "46cqw" }}>
        <Polaroid src={p(3)} w="22cqw" rot={-4} L={L} />
      </div>
      )}

      <div style={{ position: "relative", width: "100%", display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div className="sc-in" style={{ ["--d" as string]: "0ms", position: "relative", zIndex: 2, marginBottom: "-4cqw", padding: "1.6cqw 6cqw", background: L.tape, fontFamily: L.hand, fontWeight: 700, fontSize: "8cqw", lineHeight: 1, transform: "rotate(-2deg)", clipPath: TAPE_CLIP }}>
          {year}
        </div>
        <div className="sc-pop" style={{ ["--d" as string]: "150ms" }}>
          <Polaroid src={p(0)} w="70cqw" rot={-3} L={L} bigCaption>
            <div style={{ fontFamily: L.hand, fontSize: "7.6cqw", lineHeight: 1.05, color: L.ink }}>
              A nossa retrospectiva...
              <br />
              <span style={{ marginLeft: "8cqw" }}>
                {nameA} &amp; {nameB}
              </span>
            </div>
          </Polaroid>
        </div>

        <div className="sc-in" style={{ ["--d" as string]: "450ms", position: "relative", alignSelf: "flex-end", marginTop: "6cqw", marginRight: "2cqw", width: "58cqw", transform: "rotate(2deg)" }}>
          <Clip L={L} style={{ top: "-4cqw", left: "8cqw" }} />
          <Lined style={{ padding: "5cqw 4cqw 4cqw 8cqw", boxShadow: "0 1.5cqw 4cqw rgba(0,0,0,.2)" }}>
            <div style={{ fontFamily: L.hand, fontSize: "5.2cqw", lineHeight: "7cqw" }}>
              Tudo o que vivemos esse ano, numa página só.
              <span style={{ color: L.accent }}> ♥</span>
            </div>
          </Lined>
        </div>
        <ScrollHint L={L} />
      </div>
    </section>
  );
}

// ───────── aberturas dos temas premium ─────────
// foto solta (com fallback quando o casal mandou menos fotos)
function Foto({ src, L, style, className }: { src?: string; L: Look; style?: React.CSSProperties; className?: string }) {
  return src ? (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt="" className={className} style={{ display: "block", objectFit: "cover", ...style }} />
  ) : (
    <div className={className} style={{ display: "grid", placeItems: "center", background: `linear-gradient(160deg, ${L.paper2}, ${L.heart2})`, ...style }}>
      <Heart color={L.heart} size="30%" />
    </div>
  );
}

function Sparkle({ color, size, style }: { color: string; size: string; style?: React.CSSProperties }) {
  return (
    <svg aria-hidden viewBox="0 0 24 24" className="sc-twinkle" style={{ position: "absolute", width: size, height: size, ...style }}>
      <path d="M12 2l2.2 7.8L22 12l-7.8 2.2L12 22l-2.2-7.8L2 12l7.8-2.2z" fill={color} />
    </svg>
  );
}

function HeroVioleta({ L, year, nameA, nameB, photos, opened, compact }: { L: Look; year: number; nameA: string; nameB: string; photos: string[]; opened: boolean; compact: boolean }) {
  const [ref, inView] = useInView<HTMLElement>();
  const on = opened && inView;
  const p = (i: number) => photos[i]; // sem repetir foto: lugar sem foto some
  return (
    <section ref={ref} className={on ? "sc-on" : undefined} style={{ position: "relative", minHeight: compact ? 560 : "100svh", overflow: "hidden", backgroundColor: L.paper, backgroundImage: NOISE, padding: "12cqw 6cqw 12cqw", display: "flex", flexDirection: "column", alignItems: "center", color: L.onBg }}>
      <Washes L={L} seed="hero-violeta" />
      <Sparkle color="#E9C877" size="4cqw" style={{ top: "8cqw", left: "8cqw", ["--d" as string]: "0s" } as React.CSSProperties} />
      <Sparkle color="#E9C877" size="5cqw" style={{ top: "14cqw", right: "9cqw", ["--d" as string]: "-1s" } as React.CSSProperties} />
      <Sparkle color="#E9C877" size="3.4cqw" style={{ top: "56%", left: "4cqw", ["--d" as string]: "-1.7s" } as React.CSSProperties} />

      <div style={{ position: "relative", zIndex: 2, width: "100%", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        <div className="sc-in" style={{ ["--d" as string]: "0ms", padding: "1.4cqw 5cqw", background: L.tape, color: "#2A1240", fontFamily: "Inter, system-ui, sans-serif", fontWeight: 700, fontSize: "3.2cqw", letterSpacing: "0.28em", textTransform: "uppercase", clipPath: TAPE_CLIP, transform: "rotate(-2deg)" }}>
          a nossa retrospectiva {year}
        </div>
        <div className="sc-in" style={{ ["--d" as string]: "120ms", fontFamily: SCRIPT, fontSize: "8.4cqw", lineHeight: 1, marginTop: "5cqw", color: L.softBg }}>Um registro eterno de</div>
        <div className="sc-pop sc-gold" style={{ ["--d" as string]: "220ms", fontFamily: PLAYFAIR, fontWeight: 900, fontSize: "15cqw", lineHeight: 0.95, letterSpacing: "0.03em" }}>NÓS DOIS</div>
        <div className="sc-in" style={{ ["--d" as string]: "320ms", display: "flex", alignItems: "center", gap: "3cqw", marginTop: "2.4cqw" }}>
          <span style={{ width: "10cqw", height: 1, background: "#D9AE55" }} />
          <span style={{ fontFamily: CORMORANT, fontStyle: "italic", fontWeight: 600, fontSize: "6cqw" }}>{nameA} &amp; {nameB}</span>
          <span style={{ width: "10cqw", height: 1, background: "#D9AE55" }} />
        </div>

        {/* moldura dourada + polaroids */}
        <div style={{ position: "relative", width: "88cqw", height: "92cqw", marginTop: "8cqw" }}>
          <div className="sc-pop" style={{ ["--d" as string]: "400ms", position: "absolute", left: 0, top: "4cqw", width: "50cqw", height: "74cqw", padding: "2.4cqw", boxSizing: "border-box", background: "linear-gradient(135deg,#B8893A,#F3D58A 40%,#B8893A 70%,#E9C877)", boxShadow: "0 4cqw 8cqw rgba(0,0,0,.4)" }}>
            <div style={{ width: "100%", height: "100%", padding: "1.6cqw", boxSizing: "border-box", background: "#F6F0EA" }}>
              <Foto src={p(0)} L={L} style={{ width: "100%", height: "100%" }} />
            </div>
          </div>
          {p(1) && (
          <div className="sc-in sc-float" style={{ ["--d" as string]: "600ms", ["--f" as string]: "0s", position: "absolute", right: 0, top: 0 } as React.CSSProperties}>
            <Polaroid src={p(1)} w="36cqw" rot={6} L={L}>
              <div style={{ fontFamily: SCRIPT, fontSize: "5.6cqw", lineHeight: 1, color: "#5B2A7A" }}>nosso começo</div>
            </Polaroid>
          </div>
          )}
          {p(2) && (
          <div className="sc-in sc-float" style={{ ["--d" as string]: "750ms", ["--f" as string]: "-2s", position: "absolute", right: "2cqw", top: "46cqw" } as React.CSSProperties}>
            <Polaroid src={p(2)} w="34cqw" rot={-5} L={L} />
          </div>
          )}
          {/* lacre de cera */}
          <div className="sc-pop" style={{ ["--d" as string]: "900ms", position: "absolute", left: "40cqw", top: "66cqw", width: "16cqw", height: "16cqw", borderRadius: "50%", background: "radial-gradient(circle at 35% 30%, #9A6BC0, #4E1F70 70%)", boxShadow: "0 1.6cqw 3cqw rgba(0,0,0,.45)", display: "grid", placeItems: "center" }}>
            <div style={{ width: "11cqw", height: "11cqw", borderRadius: "50%", border: "0.4cqw solid rgba(243,213,138,.6)", display: "grid", placeItems: "center" }}>
              <Heart color="#E9C877" size="6cqw" style={{ filter: "none" }} />
            </div>
          </div>
          {/* raminho de lavanda */}
          <svg aria-hidden viewBox="0 0 70 130" className="sc-in" style={{ ["--d" as string]: "1000ms", position: "absolute", left: "-4cqw", bottom: "-6cqw", width: "16cqw", transform: "rotate(-18deg)" } as React.CSSProperties}>
            <path d="M35 128 C 34 90, 36 50, 35 10" stroke="#9FB07A" strokeWidth="1.8" fill="none" />
            {Array.from({ length: 9 }).map((_, i) => {
              const x = 35 + (i % 2 ? 6 : -6);
              const y = 14 + i * 8;
              return <ellipse key={i} cx={x} cy={y} rx="4" ry="6.5" fill={i % 3 ? "#C3A6E3" : "#A585C9"} transform={`rotate(${i % 2 ? 25 : -25} ${x} ${y})`} />;
            })}
          </svg>
        </div>

        <div className="sc-in" style={{ ["--d" as string]: "1100ms", position: "relative", marginTop: "10cqw", width: "78cqw", background: "#FBF7F2", color: "#3A1E52", padding: "6cqw 6cqw 5cqw", boxShadow: "0 2cqw 5cqw rgba(0,0,0,.3)", transform: "rotate(-1.2deg)" }}>
          <Tape L={L} w="18cqw" rot={6} style={{ top: "-2.4cqw", right: "8cqw" }} color={L.tape2} />
          <div style={{ fontFamily: SCRIPT, fontSize: "8cqw", lineHeight: 1, color: "#5B2A7A" }}>meu amor,</div>
          <div style={{ fontFamily: CORMORANT, fontStyle: "italic", fontSize: "5.4cqw", lineHeight: 1.35, marginTop: "1.6cqw" }}>tudo o que vivemos esse ano, numa página só.</div>
        </div>
        <ScrollHint L={L} />
      </div>
    </section>
  );
}

function HeroTeAmo({ L, year, nameA, nameB, photos, opened, compact }: { L: Look; year: number; nameA: string; nameB: string; photos: string[]; opened: boolean; compact: boolean }) {
  const [ref, inView] = useInView<HTMLElement>();
  const on = opened && inView;
  const p = (i: number) => photos[i]; // sem repetir foto: lugar sem foto some
  const letras = ["T", "E", " ", "A", "M", "O"];
  const recorte: React.CSSProperties = { border: "1.8cqw solid #FFFFFF", boxShadow: "0 3cqw 6cqw rgba(110,30,40,.35)", boxSizing: "border-box" };
  return (
    <section ref={ref} className={on ? "sc-on" : undefined} style={{ position: "relative", minHeight: compact ? 560 : "100svh", overflow: "hidden", backgroundColor: L.paper, backgroundImage: NOISE, padding: "10cqw 5cqw 12cqw", display: "flex", flexDirection: "column", alignItems: "center", color: L.onBg }}>
      <Washes L={L} seed="hero-teamo" />
      {[
        { x: "8%", y: "62%", s: "6cqw", c: L.heart, d: "0s" },
        { x: "86%", y: "58%", s: "5cqw", c: L.heart3, d: "-1.6s" },
        { x: "20%", y: "92%", s: "5.4cqw", c: L.heart2, d: "-3s" },
        { x: "74%", y: "88%", s: "6.4cqw", c: L.heart, d: "-2.2s" },
      ].map((h, i) => (
        <Heart key={i} color={h.c} size={h.s} className="sc-rise" style={{ position: "absolute", left: h.x, top: h.y, zIndex: 1, ["--d" as string]: h.d } as React.CSSProperties} />
      ))}
      <Sparkle color="#E7A64A" size="4cqw" style={{ top: "6cqw", left: "48%", zIndex: 3 }} />
      <Sparkle color="#E7A64A" size="3.6cqw" style={{ top: "44%", right: "6cqw", zIndex: 3, ["--d" as string]: "-1s" } as React.CSSProperties} />

      <div style={{ position: "relative", zIndex: 2, width: "100%", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        {/* recortes */}
        <div style={{ position: "relative", width: "90cqw", height: "64cqw" }}>
          <div className="sc-pop sc-float" style={{ ["--d" as string]: "100ms", ["--f" as string]: "0s", position: "absolute", left: 0, top: "2cqw", rotate: "-6deg" } as React.CSSProperties}>
            <Foto src={p(0)} L={L} style={{ ...recorte, width: "46cqw", height: "56cqw", borderRadius: "46% 54% 42% 58% / 52% 44% 56% 48%" }} />
          </div>
          {p(1) && (
          <div className="sc-pop sc-float" style={{ ["--d" as string]: "250ms", ["--f" as string]: "-1.4s", position: "absolute", right: 0, top: "6cqw", rotate: "7deg" } as React.CSSProperties}>
            <Foto src={p(1)} L={L} style={{ ...recorte, width: "42cqw", height: "58cqw", borderRadius: "50% 50% 44% 56% / 40% 46% 54% 60%" }} />
          </div>
          )}
          <Tape L={L} w="20cqw" rot={-12} style={{ top: 0, left: "34cqw" }} />
        </div>

        {/* TE AMO */}
        <div style={{ display: "flex", gap: "1.6cqw", marginTop: "2cqw" }}>
          {letras.map((t, i) =>
            t === " " ? (
              <span key={i} style={{ width: "3cqw" }} />
            ) : (
              <span key={i} className="sc-pop" style={{ ["--d" as string]: `${400 + i * 90}ms`, display: "inline-flex", alignItems: "center", justifyContent: "center", width: "12cqw", height: "15cqw", background: i % 2 ? "#FFFFFF" : L.accent, color: i % 2 ? L.accent : "#FFFFFF", fontFamily: SERIF, fontSize: "10cqw", lineHeight: 1, rotate: `${[-6, 4, 0, -3, 5, -4][i]}deg`, clipPath: "polygon(0 6%,10% 0,22% 5%,36% 1%,50% 6%,64% 0,78% 5%,92% 1%,100% 6%,98% 50%,100% 95%,86% 100%,70% 95%,54% 100%,38% 95%,22% 100%,6% 95%,0 100%,2% 50%)", filter: "drop-shadow(0 1cqw 1.4cqw rgba(110,30,40,.3))" } as React.CSSProperties}>
                <span className="sc-float" style={{ ["--f" as string]: `${-i * 0.3}s` } as React.CSSProperties}>{t}</span>
              </span>
            )
          )}
        </div>

        {/* foto em coração + rosas + rabisco */}
        <div style={{ position: "relative", width: "90cqw", height: "46cqw", marginTop: "4cqw" }}>
          <div className="sc-pop sc-float" style={{ ["--d" as string]: "900ms", ["--f" as string]: "-2s", position: "absolute", left: "27cqw", top: 0, width: "38cqw", height: "36cqw", filter: "drop-shadow(0 2.4cqw 3cqw rgba(110,30,40,.35))" } as React.CSSProperties}>
            <svg aria-hidden viewBox="0 0 24 23" style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }}>
              <path d="M12 22.5s-11-6.4-11.8-13C-.4 4.6 3 1 7 1c2.3 0 3.9 1.3 5 3 1.1-1.7 2.7-3 5-3 4 0 7.4 3.6 6.8 8.5C23 16.1 12 22.5 12 22.5z" fill="#FFFFFF" />
            </svg>
            <div style={{ position: "absolute", inset: "7%", clipPath: "path('M50 94 C 20 74, 4 52, 6 30 C 8 12, 22 4, 34 4 C 42 4, 48 10, 50 16 C 52 10, 58 4, 66 4 C 78 4, 92 12, 94 30 C 96 52, 80 74, 50 94 Z')" }}>
              <Foto src={p(2)} L={L} style={{ width: "100%", height: "100%" }} />
            </div>
          </div>
          <svg aria-hidden viewBox="0 0 130 120" className="sc-in" style={{ ["--d" as string]: "1100ms", position: "absolute", right: 0, top: "6cqw", width: "26cqw" } as React.CSSProperties}>
            {[[30, 70, 1.1], [66, 50, 1.3], [100, 76, 1]].map(([x, y, sc], i) => (
              <g key={i} transform={`translate(${x} ${y}) scale(${sc})`}>
                <circle r="18" fill={L.accent} />
                <path d="M-10 -4 C -6 -14, 8 -14, 10 -2 C 6 -8, -4 -8, -6 2 C -2 -4, 4 -4, 4 2" stroke="#8E1A30" strokeWidth="2" fill="none" />
                <path d="M-14 6 C -8 14, 8 14, 14 6" stroke="#8E1A30" strokeWidth="2" fill="none" />
              </g>
            ))}
            <ellipse cx="22" cy="100" rx="16" ry="6" fill="#6F8C4E" transform="rotate(-30 22 100)" />
            <ellipse cx="104" cy="104" rx="16" ry="6" fill="#6F8C4E" transform="rotate(25 104 104)" />
          </svg>
          <div className="sc-in" style={{ ["--d" as string]: "1200ms", position: "absolute", left: 0, top: "4cqw", fontFamily: HAND, fontSize: "6cqw", color: L.accent, rotate: "-8deg" } as React.CSSProperties}>a melhor foto</div>
          <svg aria-hidden viewBox="0 0 120 70" className="sc-in" style={{ ["--d" as string]: "1200ms", position: "absolute", left: "2cqw", top: "12cqw", width: "26cqw" } as React.CSSProperties}>
            <path d="M10 50 C 30 10, 70 10, 104 34" stroke={L.accent} strokeWidth="2.6" fill="none" strokeLinecap="round" strokeDasharray="5 6" />
            <path d="M96 24 L 106 35 L 92 40" stroke={L.accent} strokeWidth="2.6" fill="none" strokeLinecap="round" />
          </svg>
        </div>

        <div className="sc-in" style={{ ["--d" as string]: "1300ms", fontFamily: HAND, fontWeight: 700, fontSize: "11cqw", lineHeight: 1, marginTop: "4cqw" }}>
          {nameA} + {nameB}
        </div>
        <div className="sc-pop" style={{ ["--d" as string]: "1450ms", marginTop: "3cqw", padding: "2cqw 5cqw", background: L.accent, color: "#FFFFFF", fontFamily: L.type, fontSize: "3.8cqw", letterSpacing: "0.12em", textTransform: "uppercase", clipPath: "polygon(0 8%,8% 0,20% 6%,34% 0,50% 6%,66% 0,80% 6%,92% 0,100% 8%,100% 92%,90% 100%,76% 94%,60% 100%,44% 94%,28% 100%,12% 94%,0 100%)", rotate: "-2deg" } as React.CSSProperties}>
          a nossa retrospectiva {year}
        </div>
        <ScrollHint L={L} />
      </div>
    </section>
  );
}

function HeroAquarela({ L, year, nameA, nameB, photos, opened, compact }: { L: Look; year: number; nameA: string; nameB: string; photos: string[]; opened: boolean; compact: boolean }) {
  const [ref, inView] = useInView<HTMLElement>();
  const on = opened && inView;
  const p = (i: number) => photos[i]; // sem repetir foto: lugar sem foto some
  const foto: React.CSSProperties = { border: "2cqw solid #FFFFFF", boxShadow: "0 3cqw 6.4cqw rgba(40,70,110,.24)", boxSizing: "border-box" };
  const pauta: React.CSSProperties = { background: "#FFFFFF", backgroundImage: "repeating-linear-gradient(180deg,transparent 0,transparent calc(6cqw - 1px),#DCE7F5 calc(6cqw - 1px),#DCE7F5 6cqw)", clipPath: "polygon(0 4%,6% 0,14% 3%,22% 0,31% 2%,40% 0,50% 3%,61% 0,70% 2%,80% 0,90% 3%,100% 1%,98% 30%,100% 60%,98% 100%,88% 97%,76% 100%,64% 97%,52% 100%,40% 97%,28% 100%,16% 97%,4% 100%,2% 60%,0 30%)", boxShadow: "0 2cqw 4cqw rgba(40,70,110,.12)" };
  const flores = [
    { x: "36%", y: "50%", s: "7cqw" }, { x: "42%", y: "53.5%", s: "4.6cqw" }, { x: "31%", y: "54%", s: "4cqw" },
    { x: "84%", y: "64%", s: "6.4cqw" }, { x: "90%", y: "67.5%", s: "4cqw" }, { x: "6%", y: "70%", s: "4.6cqw" },
  ];
  return (
    <section ref={ref} className={on ? "sc-on" : undefined} style={{ position: "relative", minHeight: compact ? 560 : "100svh", overflow: "hidden", backgroundColor: L.paper, backgroundImage: NOISE, padding: "8cqw 5cqw 12cqw", display: "flex", flexDirection: "column", alignItems: "center", color: L.onBg }}>
      <Washes L={L} seed="hero-aquarela" />
      <Washes L={L} seed="hero-aquarela-2" />
      {[{ x: "24%", y: "62%", d: "0s" }, { x: "70%", y: "66%", d: "-2s" }, { x: "50%", y: "80%", d: "-4s" }].map((pt, i) => (
        <span key={i} aria-hidden className="sc-fall" style={{ position: "absolute", left: pt.x, top: pt.y, width: "2.6cqw", height: "3.6cqw", borderRadius: "50% 50% 50% 0", background: "#A2C3EF", zIndex: 1, ["--d" as string]: pt.d } as React.CSSProperties} />
      ))}
      {[{ x: "18%", y: "12%" }, { x: "78%", y: "44%" }, { x: "12%", y: "86%" }, { x: "64%", y: "92%" }, { x: "90%", y: "20%" }].map((pt, i) => (
        <span key={`o${i}`} aria-hidden className="sc-twinkle" style={{ position: "absolute", left: pt.x, top: pt.y, width: "1.4cqw", height: "1.4cqw", borderRadius: "40% 60% 50% 50%", background: "linear-gradient(135deg,#C9A24A,#F5DE9B)", zIndex: 1, ["--d" as string]: `${-i * 0.6}s` } as React.CSSProperties} />
      ))}

      <div style={{ position: "relative", zIndex: 2, width: "100%", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        <div className="sc-in" style={{ ["--d" as string]: "0ms", fontFamily: "Inter, system-ui, sans-serif", fontWeight: 600, fontSize: "3cqw", letterSpacing: "0.3em", textTransform: "uppercase", color: L.accent }}>a nossa retrospectiva {year}</div>

        <div style={{ position: "relative", width: "90cqw", height: "118cqw", marginTop: "5cqw" }}>
          {/* bilhete rasgado */}
          <div className="sc-in" style={{ ["--d" as string]: "150ms", position: "absolute", right: 0, top: 0, width: "56cqw", padding: "4.4cqw 4cqw", boxSizing: "border-box", textAlign: "left", fontFamily: MAO, fontSize: "3.3cqw", lineHeight: "6cqw", color: "#34466A", rotate: "3deg", ...pauta } as React.CSSProperties}>
            meu amor, esse foi o nosso {year}. obrigada por cada café, cada risada, cada abraço...
          </div>
          {/* borboleta */}
          <div className="sc-fly" style={{ position: "absolute", right: "-2cqw", top: "-4cqw", width: "12cqw", zIndex: 3 }}>
            <svg aria-hidden viewBox="0 0 44 38" className="sc-wing" style={{ width: "100%", display: "block" }}>
              <path d="M22 19 C 12 2, 0 4, 3 16 C 5 24, 14 24, 22 19z" fill="#6FA0DE" opacity=".92" />
              <path d="M22 19 C 32 2, 44 4, 41 16 C 39 24, 30 24, 22 19z" fill="#6FA0DE" opacity=".92" />
              <path d="M22 20 C 15 26, 9 36, 15 36 C 19 36, 21 30, 22 21z" fill="#9CC1EC" />
              <path d="M22 20 C 29 26, 35 36, 29 36 C 25 36, 23 30, 22 21z" fill="#9CC1EC" />
              <circle cx="11" cy="13" r="2" fill="#FFF" opacity=".8" />
              <circle cx="33" cy="13" r="2" fill="#FFF" opacity=".8" />
              <rect x="21" y="12" width="2" height="18" rx="1" fill="#2C3E5C" />
            </svg>
          </div>
          <div className="sc-pop sc-float" style={{ ["--d" as string]: "300ms", ["--f" as string]: "0s", position: "absolute", left: 0, top: "20cqw", rotate: "-3deg" } as React.CSSProperties}>
            <Foto src={p(0)} L={L} style={{ ...foto, width: "44cqw", height: "54cqw" }} />
          </div>
          {p(1) && (
          <div className="sc-pop sc-float" style={{ ["--d" as string]: "450ms", ["--f" as string]: "-2s", position: "absolute", right: 0, top: "44cqw", rotate: "2deg", zIndex: 2 } as React.CSSProperties}>
            <Foto src={p(1)} L={L} style={{ ...foto, width: "56cqw", height: "70cqw" }} />
          </div>
          )}
          {p(2) && (
          <div className="sc-pop sc-float" style={{ ["--d" as string]: "600ms", ["--f" as string]: "-1s", position: "absolute", left: "3cqw", top: "80cqw", rotate: "-4deg", zIndex: 3 } as React.CSSProperties}>
            <Tape L={L} w="16cqw" rot={-5} style={{ top: "-2cqw", left: "10cqw" }} />
            <Foto src={p(2)} L={L} style={{ ...foto, width: "36cqw", height: "30cqw" }} />
            <div style={{ fontFamily: MAO, fontSize: "3cqw", color: "#34466A", marginTop: "2cqw", textAlign: "left" }}>nós, {year}</div>
          </div>
          )}
          {/* laço */}
          <svg aria-hidden viewBox="0 0 74 44" className="sc-in" style={{ ["--d" as string]: "800ms", position: "absolute", right: "4cqw", top: "34cqw", width: "16cqw", zIndex: 3 } as React.CSSProperties}>
            <path d="M37 22 C 24 6, 6 6, 6 18 C 6 28, 24 28, 37 22z" fill="none" stroke="#6FA0DE" strokeWidth="3" />
            <path d="M37 22 C 50 6, 68 6, 68 18 C 68 28, 50 28, 37 22z" fill="none" stroke="#6FA0DE" strokeWidth="3" />
            <path d="M37 22 L 26 42 M 37 22 L 48 42" stroke="#6FA0DE" strokeWidth="3" strokeLinecap="round" />
            <circle cx="37" cy="22" r="4" fill="#6FA0DE" />
          </svg>
          {flores.map((f, i) => (
            <svg key={i} aria-hidden viewBox="0 0 24 24" className="sc-pop" style={{ ["--d" as string]: `${900 + i * 80}ms`, position: "absolute", left: f.x, top: f.y, width: f.s, zIndex: 4, rotate: `${i * 23}deg` } as React.CSSProperties}>
              <circle cx="12" cy="6" r="4.6" fill="#7FA8E2" /><circle cx="6.3" cy="10.4" r="4.6" fill="#A2C3EF" /><circle cx="17.7" cy="10.4" r="4.6" fill="#A2C3EF" /><circle cx="8.4" cy="17.2" r="4.6" fill="#7FA8E2" /><circle cx="15.6" cy="17.2" r="4.6" fill="#8DB4E8" /><circle cx="12" cy="12" r="2.8" fill="#FFF" /><circle cx="12" cy="12" r="1.2" fill="#F4C860" />
            </svg>
          ))}
        </div>

        <div className="sc-in" style={{ ["--d" as string]: "1100ms", fontFamily: SCRIPT, fontSize: "12cqw", lineHeight: 1.1, marginTop: "8cqw" }}>
          {nameA} &amp; {nameB}
        </div>
        <div className="sc-in" style={{ ["--d" as string]: "1200ms", display: "flex", alignItems: "center", gap: "2.6cqw", marginTop: "1cqw" }}>
          <span style={{ width: "9cqw", height: 1, background: "#C9A24A" }} />
          <span style={{ fontFamily: CORMORANT, fontStyle: "italic", fontSize: "5.4cqw", color: L.softBg }}>tudo o que vivemos esse ano</span>
          <span style={{ width: "9cqw", height: 1, background: "#C9A24A" }} />
        </div>
        <ScrollHint L={L} />
      </div>
    </section>
  );
}

// ───────── contador ─────────
function Counter({ L, days, year, startDate, variant }: { L: Look; days: NonNullable<ReturnType<typeof computeDays>>; year: number; startDate: string; variant: ScrapVariant }) {
  const [ref, on] = useInView<HTMLDivElement>();
  const n = useCountUp(days.inYear, on);
  const t = useLiveCounter(startDate);
  const since = days.start.toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
  const pad = (x: number) => String(x).padStart(2, "0");
  return (
    <div ref={ref} className={on ? "sc-on" : undefined} style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
      <Label L={L}>{days.start.getFullYear() === year ? `desde ${since}` : `em ${year}`}, foram...</Label>

      {/* folha de calendário */}
      <div className="sc-pop" style={{ ["--d" as string]: "150ms", position: "relative", marginTop: "7cqw", width: "64cqw", background: "#FFFDF8", boxShadow: "0 2cqw 5cqw rgba(0,0,0,.18)", transform: "rotate(-2deg)" }}>
        <div style={{ background: L.accent, color: "#FFF8EE", fontFamily: L.type, fontSize: "3.6cqw", letterSpacing: "0.12em", padding: "3cqw 0 2.4cqw" }}>DIAS JUNTOS EM {year}</div>
        <div style={{ position: "absolute", top: "-2.4cqw", left: 0, right: 0, display: "flex", justifyContent: "space-around", padding: "0 8cqw" }}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} style={{ width: "2.6cqw", height: "6cqw", borderRadius: 99, background: "linear-gradient(#999,#ddd 40%,#888)", boxShadow: "0 .5cqw 1cqw rgba(0,0,0,.3)" }} />
          ))}
        </div>
        <div style={{ fontFamily: L.serif, fontSize: n > 999 ? "24cqw" : "30cqw", lineHeight: 1.05, padding: "3cqw 0 1cqw", color: L.ink }}>{n}</div>
        <div style={{ fontFamily: L.hand, fontSize: "6cqw", paddingBottom: "4cqw", color: L.soft }}>dias de nós dois ♥</div>
      </div>

      {t && (
        <div className="sc-in" style={{ ["--d" as string]: "600ms", marginTop: "9cqw", display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ fontFamily: L.hand, fontSize: "6.4cqw", lineHeight: 1.1 }}>e estamos juntos desde {since}:</div>
          <div style={{ display: "flex", gap: "3cqw", marginTop: "4cqw" }}>
            {[
              [t.y, t.y === 1 ? "ano" : "anos", -3],
              [t.mo, t.mo === 1 ? "mês" : "meses", 2],
              [t.da, t.da === 1 ? "dia" : "dias", -1.5],
            ].map(([v, l, r]) => (
              <div key={l as string} style={{ position: "relative", color: L.ink, width: "21cqw", padding: "3.5cqw 0 2.5cqw", background: variant === "sol" ? "#FFFDF8" : "#F6EEDC", boxShadow: "0 1cqw 2.5cqw rgba(0,0,0,.15)", transform: `rotate(${r}deg)` }}>
                <Tape L={L} w="10cqw" rot={(r as number) * -2} style={{ top: "-2.2cqw", left: "5.5cqw" }} />
                <div style={{ fontFamily: L.serif, fontSize: "10cqw", lineHeight: 1 }}>{v as number}</div>
                <div style={{ fontFamily: L.hand, fontSize: "5cqw", color: L.soft }}>{l as string}</div>
              </div>
            ))}
          </div>
          <div style={{ marginTop: "5cqw", fontFamily: L.type, fontSize: "5cqw", letterSpacing: "0.08em", background: L.ink, color: "#FFF8EE", padding: "1.6cqw 4cqw", transform: "rotate(1deg)", fontVariantNumeric: "tabular-nums" }}>
            {pad(t.h)}:{pad(t.mi)}:{pad(t.se)}
          </div>
          <div style={{ fontFamily: L.hand, fontSize: "5.2cqw", marginTop: "3cqw", color: L.softBg }}>…e contando ♥</div>
        </div>
      )}
    </div>
  );
}

// ───────── mapa das estrelas ─────────
function StarMapCard({ L, startDate, seed }: { L: Look; startDate: string; seed: string }) {
  const [ref, on] = useInView<HTMLDivElement>();
  const quando = new Date(startDate + "T00:00:00").toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
  return (
    <div ref={ref} className={on ? "sc-on" : undefined} style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", marginTop: "16cqw" }}>
      <Label L={L}>o céu de quando tudo começou</Label>
      <div className="sc-pop" style={{ ["--d" as string]: "150ms", position: "relative", marginTop: "7cqw", width: "76cqw", background: "#FFFDF8", padding: "6cqw 5cqw 5cqw", boxShadow: "0 2cqw 5cqw rgba(0,0,0,.2)", transform: "rotate(1.5deg)" }}>
        <Tape L={L} w="18cqw" rot={-6} style={{ top: "-2.4cqw", left: "29cqw" }} />
        <RetroStarMap seed={seed} colors={STARMAP_COLORS.papel} id="colagem" />
        <div style={{ fontFamily: L.type, fontSize: "3.6cqw", letterSpacing: "0.14em", marginTop: "4.5cqw", color: L.ink }}>{quando.toUpperCase()}</div>
        <div style={{ width: "30cqw", height: "0.4cqw", background: L.accent, opacity: 0.5, margin: "2.5cqw auto" }} />
        <div style={{ fontFamily: L.hand, fontSize: "5.6cqw", lineHeight: 1.15, color: L.soft }}>as nossas estrelas do dia em que tudo começou ♥</div>
      </div>
    </div>
  );
}

// ───────── a lua do dia em que tudo começou ─────────
function MoonCard({ L, startDate }: { L: Look; startDate: string }) {
  const [ref, on] = useInView<HTMLDivElement>();
  const fase = faseDaLua(startDate);
  if (!fase) return null;
  return (
    <div ref={ref} className={on ? "sc-on" : undefined} style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", marginTop: "16cqw" }}>
      <Label L={L}>e a lua daquele dia</Label>
      <div className="sc-pop" style={{ ["--d" as string]: "150ms", position: "relative", marginTop: "7cqw", width: "70cqw", background: "#FFFDF8", color: L.ink, padding: "6cqw 5cqw 5cqw", boxShadow: "0 2cqw 5cqw rgba(0,0,0,.2)", transform: "rotate(-1.5deg)" }}>
        <Tape L={L} w="18cqw" rot={5} style={{ top: "-2.4cqw", left: "26cqw" }} color={L.tape2} />
        <RetroMoon date={startDate} colors={MOON_COLORS.papel} id="colagem" />
        <div style={{ fontFamily: L.serif, fontSize: "7.4cqw", lineHeight: 1, marginTop: "4.5cqw" }}>{fase.nome}</div>
        <div style={{ fontFamily: L.type, fontSize: "3.4cqw", letterSpacing: "0.14em", marginTop: "2cqw", color: L.soft }}>{Math.round(fase.iluminacao * 100)}% ILUMINADA</div>
        <div style={{ width: "26cqw", height: "0.4cqw", background: L.accent, opacity: 0.5, margin: "3cqw auto" }} />
        <div style={{ fontFamily: L.hand, fontSize: "5.4cqw", lineHeight: 1.15, color: L.soft }}>{FRASE_LUA[fase.nome]} ♥</div>
      </div>
    </div>
  );
}

// ───────── linha do tempo ─────────
function Timeline({ L, months, year, variant }: { L: Look; months: { month: number; title: string; photo?: string }[]; year: number; variant: ScrapVariant }) {
  const [ref, on] = useInView<HTMLDivElement>();
  return (
    <div>
      <div ref={ref} className={on ? "sc-on" : undefined} style={{ textAlign: "center" }}>
        <Label L={L}>a nossa linha do tempo</Label>
        <div className="sc-in" style={{ ["--d" as string]: "120ms", fontFamily: L.hand, fontWeight: 700, fontSize: "13cqw", lineHeight: 0.95, marginTop: "3cqw" }}>
          {year}, mês a mês
        </div>
      </div>
      <div style={{ position: "relative", marginTop: "8cqw" }}>
        {/* barbante */}
        <div style={{ position: "absolute", top: 0, bottom: 0, left: "50%", width: 0, borderLeft: `0.6cqw dashed ${variant === "sol" ? "rgba(58,38,38,.35)" : variant === "kraft" ? "rgba(51,36,26,.45)" : L.onBg + "5C"}`, transform: "translateX(-50%)" }} />
        {months.map((m, i) => (
          <TimelineItem key={`${m.month}-${i}`} L={L} m={m} i={i} />
        ))}
      </div>
    </div>
  );
}

function TimelineItem({ L, m, i }: { L: Look; m: { month: number; title: string; photo?: string }; i: number }) {
  const [ref, on] = useInView<HTMLDivElement>();
  const left = i % 2 === 0;
  const rot = left ? -3 : 3;
  return (
    <div ref={ref} className={on ? "sc-on" : undefined} style={{ position: "relative", display: "flex", justifyContent: left ? "flex-start" : "flex-end", paddingBottom: "8cqw" }}>
      {/* coração no barbante */}
      <Heart color={L.heart} size="7cqw" className="sc-pop" style={{ ["--d" as string]: "0ms", position: "absolute", left: "50%", top: "8cqw", transform: "translateX(-50%)" } as React.CSSProperties} />
      <div className="sc-in" style={{ ["--d" as string]: "100ms", width: "56cqw", position: "relative" }}>
        <div style={{ position: "relative", zIndex: 2, display: "inline-block", marginBottom: "-3cqw", marginLeft: left ? "4cqw" : "14cqw", padding: "1cqw 4cqw", background: i % 2 ? L.tape2 : L.tape, clipPath: TAPE_CLIP, fontFamily: L.type, fontSize: "4cqw", letterSpacing: "0.06em", transform: `rotate(${-rot}deg)` }}>
          {MESES[m.month]?.toUpperCase()}
        </div>
        {m.photo ? (
          <Polaroid src={m.photo} w="56cqw" rot={rot} L={L}>
            {m.title && <div style={{ fontFamily: L.hand, fontSize: "5.6cqw", lineHeight: 1.1, color: L.ink }}>{m.title}</div>}
          </Polaroid>
        ) : (
          <div style={{ transform: `rotate(${rot}deg)` }}>
            <Lined style={{ padding: "5cqw 4cqw 4cqw 8cqw", boxShadow: "0 1.5cqw 4cqw rgba(0,0,0,.14)" }}>
              <div style={{ fontFamily: L.hand, fontSize: "6cqw", lineHeight: "7cqw" }}>{m.title}</div>
            </Lined>
          </div>
        )}
      </div>
    </div>
  );
}

// ───────── mixtape (top 5) ─────────
function Mixtape({ L, songs, year, nameA, nameB }: { L: Look; songs: RetroSong[]; year: number; nameA: string; nameB: string }) {
  const [ref, on] = useInView<HTMLDivElement>();
  return (
    <div ref={ref} className={on ? "sc-on" : undefined} style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
      <Label L={L}>a nossa trilha sonora</Label>
      {/* fita cassete */}
      <div className="sc-pop" style={{ ["--d" as string]: "150ms", position: "relative", marginTop: "7cqw", width: "74cqw", aspectRatio: "1.6", background: "#2E2A2B", borderRadius: "3cqw", boxShadow: "0 2cqw 5cqw rgba(0,0,0,.3)", transform: "rotate(-2deg)", padding: "4cqw" }}>
        <div style={{ position: "relative", height: "62%", background: "#FFFDF8", color: L.ink, borderRadius: "1.5cqw", padding: "2cqw 3cqw", backgroundImage: `linear-gradient(${L.band ?? (L.gold ? "#E9C877" : L.paper2)} 0 22%, transparent 22%)` }}>
          <div style={{ fontFamily: L.hand, fontWeight: 700, fontSize: "6.2cqw", lineHeight: 1, textAlign: "left" }}>nossa mixtape {year}</div>
          <div style={{ position: "absolute", left: "16%", right: "16%", top: "48%", height: "36%", background: "#3A3536", borderRadius: 99, display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0 3cqw" }}>
            {[0, 1].map((k) => (
              <span key={k} className="sc-spin" style={{ width: "9cqw", height: "9cqw", borderRadius: "50%", background: "#fff", border: "1.6cqw dashed #3A3536", boxSizing: "border-box" }} />
            ))}
          </div>
        </div>
        <div style={{ fontFamily: L.type, fontSize: "3cqw", color: "#cfc6c0", marginTop: "2.5cqw", textAlign: "left" }}>
          LADO A · {nameA.toUpperCase()} &amp; {nameB.toUpperCase()}
        </div>
      </div>

      <div className="sc-in" style={{ ["--d" as string]: "400ms", position: "relative", marginTop: "8cqw", width: "82cqw", transform: "rotate(1deg)" }}>
        <Tape L={L} w="18cqw" rot={-4} style={{ top: "-2.5cqw", left: "32cqw" }} />
        <Lined style={{ padding: "6cqw 5cqw 4cqw 10cqw", boxShadow: "0 1.5cqw 4cqw rgba(0,0,0,.14)", textAlign: "left" }}>
          {songs.map((s, i) => {
            const [nome, artista] = s.title.split(/\s+-\s+/);
            return (
              <div key={i} style={{ display: "flex", alignItems: "baseline", gap: "2.5cqw", minHeight: "7cqw", lineHeight: "7cqw" }}>
                <span style={{ fontFamily: L.hand, fontWeight: 700, fontSize: "6cqw", color: L.accent, width: "5cqw" }}>{i + 1}.</span>
                <span style={{ fontFamily: L.hand, fontSize: "6cqw", flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
                  {nome}
                  {artista && <span style={{ color: L.soft, fontSize: "4.6cqw" }}> — {artista}</span>}
                </span>
                {i === 0 && <span style={{ fontFamily: L.hand, fontSize: "4.4cqw", color: L.accent, whiteSpace: "nowrap" }}>♪ no player</span>}
              </div>
            );
          })}
        </Lined>
      </div>
    </div>
  );
}

// ───────── recibo (números do casal) ─────────
function Receipt({ L, stats, year, nameA, nameB }: { L: Look; stats: RetroStat[]; year: number; nameA: string; nameB: string }) {
  const [ref, on] = useInView<HTMLDivElement>();
  return (
    <div ref={ref} className={on ? "sc-on" : undefined} style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
      <Label L={L}>o nosso ano em números</Label>
      <div className="sc-in" style={{ ["--d" as string]: "150ms", position: "relative", marginTop: "7cqw", width: "76cqw", background: "#FFFEFA", fontFamily: L.type, color: "#2B2B2B", padding: "7cqw 6cqw 10cqw", boxShadow: "0 2cqw 5cqw rgba(0,0,0,.16)", transform: "rotate(-1.5deg)", clipPath: RECEIPT_CLIP }}>
        <div style={{ fontSize: "5cqw", letterSpacing: "0.1em" }}>RECIBO DO AMOR</div>
        <div style={{ fontSize: "3.2cqw", marginTop: "1.5cqw", opacity: 0.7 }}>
          {nameA.toUpperCase()} &amp; {nameB.toUpperCase()} · {year}
        </div>
        <Dashes />
        {stats.map((s, i) => (
          <div key={i} style={{ display: "flex", gap: "3cqw", textAlign: "left", fontSize: "3.8cqw", lineHeight: 1.35, margin: "2.6cqw 0" }}>
            <span style={{ flex: 1 }}>{s.label}</span>
            <span style={{ fontSize: "5cqw", whiteSpace: "nowrap" }}>{s.value}</span>
          </div>
        ))}
        <Dashes />
        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "4.6cqw" }}>
          <span>TOTAL</span>
          <span>impagável ♥</span>
        </div>
        <div style={{ fontSize: "3.2cqw", marginTop: "5cqw", opacity: 0.7 }}>obrigado pela preferência.
          <br />volte sempre (de preferência pra sempre)</div>
        <div style={{ marginTop: "4cqw", height: "9cqw", background: "repeating-linear-gradient(90deg,#222 0 .6cqw,transparent .6cqw 1.1cqw,#222 1.1cqw 1.5cqw,transparent 1.5cqw 2.4cqw)" }} />
      </div>
    </div>
  );
}

// ───────── promessas ─────────
function Promises({ L, promises, year }: { L: Look; promises: string[]; year: number }) {
  const [ref, on] = useInView<HTMLDivElement>();
  return (
    <div ref={ref} className={on ? "sc-on" : undefined} style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <Label L={L}>pro ano que vem</Label>
      <div className="sc-in" style={{ ["--d" as string]: "150ms", position: "relative", marginTop: "7cqw", width: "84cqw", transform: "rotate(-1deg)" }}>
        {/* espiral do caderno */}
        <div style={{ position: "absolute", left: "-2.5cqw", top: "4cqw", bottom: "4cqw", display: "flex", flexDirection: "column", justifyContent: "space-between", zIndex: 2 }}>
          {Array.from({ length: 9 }).map((_, i) => (
            <span key={i} style={{ width: "6cqw", height: "2.2cqw", borderRadius: 99, border: "0.7cqw solid #8a8a8a", background: "transparent" }} />
          ))}
        </div>
        <Lined style={{ padding: "6cqw 5cqw 6cqw 12cqw", boxShadow: "0 1.5cqw 4cqw rgba(0,0,0,.16)" }}>
          <div style={{ fontFamily: L.hand, fontWeight: 700, fontSize: "8cqw", lineHeight: "7cqw", marginBottom: "3cqw", color: L.accent }}>Promessas pra {year + 1}</div>
          {promises.map((p, i) => (
            <div key={i} className="sc-in" style={{ ["--d" as string]: `${300 + i * 180}ms`, display: "flex", alignItems: "flex-start", gap: "3cqw", fontFamily: L.hand, fontSize: "6cqw", lineHeight: "7cqw" }}>
              <Heart color={L.heart} size="5cqw" style={{ flexShrink: 0, marginTop: "1cqw" }} />
              <span>{p}</span>
            </div>
          ))}
        </Lined>
      </div>
    </div>
  );
}

// ───────── carta ─────────
function Letter({ L, message, nameA, nameB }: { L: Look; message: string; nameA: string; nameB: string }) {
  const [ref, on] = useInView<HTMLDivElement>();
  return (
    <div ref={ref} className={on ? "sc-on" : undefined} style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <Label L={L}>uma cartinha pra você</Label>
      <div className="sc-in" style={{ ["--d" as string]: "150ms", position: "relative", marginTop: "7cqw", width: "86cqw", transform: "rotate(1deg)" }}>
        <Tape L={L} w="18cqw" rot={-35} style={{ top: "-1cqw", left: "-5cqw" }} />
        <Tape L={L} w="18cqw" rot={35} style={{ top: "-1cqw", right: "-5cqw" }} color={L.tape2} />
        <Lined style={{ padding: "7cqw 5cqw 6cqw 10cqw", boxShadow: "0 1.5cqw 4cqw rgba(0,0,0,.16)" }}>
          <div style={{ fontFamily: L.hand, fontSize: "6.4cqw", lineHeight: "7cqw" }}>{nameA},</div>
          <div style={{ fontFamily: L.hand, fontSize: message.length > 300 ? "5.4cqw" : "6cqw", lineHeight: "7cqw", whiteSpace: "pre-wrap" }}>{message}</div>
          <div style={{ fontFamily: L.hand, fontSize: "6.4cqw", lineHeight: "7cqw", textAlign: "right", marginTop: "3cqw" }}>
            com amor, {nameB} <span style={{ color: L.accent }}>♥</span>
          </div>
        </Lined>
      </div>
    </div>
  );
}

// ───────── final ─────────
// Final: no lugar do QR (que virou adicional pago, pra imprimir e entregar
// pessoalmente), um VALE-DATE — um ingresso que a pessoa "resgata" tocando.
export const VALE_PADRAO = "um date surpresa planejado por mim";

function Final({ L, year, nameA, nameB, voucher, comVale = true }: { L: Look; year: number; nameA: string; nameB: string; voucher?: string; comVale?: boolean }) {
  const [ref, on] = useInView<HTMLDivElement>();
  const [resgatado, setResgatado] = useState(false);
  const oQue = voucher?.trim() || VALE_PADRAO;
  return (
    <div ref={ref} className={on ? "sc-on" : undefined} style={{ display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
      <div className="sc-in" style={{ ["--d" as string]: "0ms", fontFamily: L.hand, fontSize: "8cqw" }}>e o melhor ainda vem aí...</div>
      <div className="sc-pop" style={{ ["--d" as string]: "200ms", fontFamily: L.serif, fontSize: "17cqw", lineHeight: 1, marginTop: "2cqw" }}>
        que venha <span style={{ color: L.accentOnBg ?? L.accent }}>{year + 1}</span>
      </div>

      {comVale && (
        <>
          <div className="sc-in" style={{ ["--d" as string]: "450ms", fontFamily: L.hand, fontSize: "6cqw", marginTop: "8cqw" }}>
            e pra começar, um presentinho:
          </div>

      {/* ingresso */}
      <div className="sc-pop" style={{ ["--d" as string]: "600ms", position: "relative", marginTop: "5cqw", width: "86cqw", transform: "rotate(-2deg)" }}>
        <Tape L={L} w="18cqw" rot={-10} style={{ top: "-2.4cqw", left: "8cqw" }} />
        <div
          style={{
            position: "relative",
            display: "flex",
            color: L.ink,
            background: "#FFFBF2",
            boxShadow: "0 2cqw 5cqw rgba(0,0,0,.22)",
            // recortes redondos nas laterais, como ingresso destacável
            WebkitMaskImage: "radial-gradient(circle at 0 50%, transparent 3.2cqw, #000 3.3cqw), radial-gradient(circle at 100% 50%, transparent 3.2cqw, #000 3.3cqw)",
            WebkitMaskComposite: "source-in",
            maskImage: "radial-gradient(circle at 0 50%, transparent 3.2cqw, #000 3.3cqw), radial-gradient(circle at 100% 50%, transparent 3.2cqw, #000 3.3cqw)",
            maskComposite: "intersect",
          }}
        >
          <div style={{ flex: 1, padding: "5cqw 4cqw 5cqw 7cqw", textAlign: "left", borderRight: `0.6cqw dashed ${L.soft}55` }}>
            <div style={{ fontFamily: L.type, fontSize: "3.2cqw", letterSpacing: "0.2em", color: L.accent }}>FROMMYHEART · Nº 0001</div>
            <div style={{ fontFamily: L.serif, fontSize: "11cqw", lineHeight: 1, marginTop: "1.5cqw" }}>
              Vale um <span style={{ color: L.accent }}>date</span>
            </div>
            <div style={{ fontFamily: L.hand, fontSize: "6cqw", lineHeight: 1.15, marginTop: "2.5cqw" }}>{oQue}</div>
            <div style={{ fontFamily: L.type, fontSize: "3.2cqw", lineHeight: 1.6, marginTop: "3cqw", color: L.soft }}>
              válido para: {nameA.toUpperCase()}
              <br />
              emitido por: {nameB.toUpperCase()}
              <br />
              validade: {year + 1} inteiro
            </div>
          </div>
          <div style={{ width: "17cqw", display: "flex", alignItems: "center", justifyContent: "center", padding: "3cqw 2cqw" }}>
            <div style={{ transform: "rotate(90deg)", whiteSpace: "nowrap", fontFamily: L.type, fontSize: "3.4cqw", letterSpacing: "0.25em", color: L.soft }}>ADMITE 2 ♥</div>
          </div>
          {resgatado && (
            <div
              aria-live="polite"
              className="sc-stamp"
              style={{ position: "absolute", left: "26%", top: "26%", padding: "1.5cqw 4cqw", border: `0.9cqw solid ${L.accent}`, color: L.accent, fontFamily: L.type, fontSize: "7cqw", letterSpacing: "0.12em", borderRadius: "2cqw", transform: "rotate(-14deg)", background: "rgba(255,251,242,.6)" }}
            >
              RESGATADO
            </div>
          )}
        </div>
      </div>

      <button
        onClick={() => setResgatado(true)}
        disabled={resgatado}
        className="sc-in"
        style={{ ["--d" as string]: "800ms", marginTop: "7cqw", padding: "3.4cqw 7cqw", border: "none", borderRadius: "1.5cqw", background: resgatado ? "transparent" : L.ink, color: resgatado ? L.onBg : "#FFF8EE", fontFamily: resgatado ? L.hand : L.type, fontSize: resgatado ? "6cqw" : "4.2cqw", letterSpacing: resgatado ? 0 : "0.06em", cursor: resgatado ? "default" : "pointer", boxShadow: resgatado ? "none" : "0.8cqw 1cqw 0 rgba(0,0,0,.2)" }}
      >
        {resgatado ? `tira um print e me manda, ${nameA.toLowerCase()} ♥` : "resgatar meu vale ♥"}
      </button>
        </>
      )}

      <Link href="/criar?estilo=retro" style={{ marginTop: "12cqw", fontFamily: L.hand, fontSize: "4.6cqw", color: L.softBg, textDecoration: "underline", textUnderlineOffset: "1cqw" }}>
        feito com ♥ no FromMyHeart
      </Link>
    </div>
  );
}


// ───────── Natal Vermelho ─────────
// neve caindo (bolinhas brancas que descem devagar)
function Snow({ seed, n = 12 }: { seed: string; n?: number }) {
  const r = rng(seed + "neve");
  return (
    <div aria-hidden style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 1 }}>
      {Array.from({ length: n }).map((_, i) => {
        const s = 1 + r() * 1.8;
        return (
          <span
            key={i}
            className="sc-snow"
            style={{ position: "absolute", left: `${r() * 100}%`, top: `${-5 + r() * 60}%`, width: `${s}cqw`, height: `${s}cqw`, borderRadius: "50%", background: "#FFFFFF", opacity: 0.55 + r() * 0.35, filter: "blur(.15cqw)", ["--d" as string]: `${-r() * 9}s`, ["--t" as string]: `${7 + r() * 5}s` } as React.CSSProperties}
          />
        );
      })}
    </div>
  );
}

// bolinha de árvore pendurada num fio
function Ornament({ color, size, line, style }: { color: string; size: string; line: string; style?: React.CSSProperties }) {
  return (
    <div aria-hidden className="sc-swing" style={{ position: "absolute", top: 0, display: "flex", flexDirection: "column", alignItems: "center", transformOrigin: "top center", ...style }}>
      <span style={{ width: "0.35cqw", height: line, background: "rgba(255,244,230,.65)" }} />
      <span style={{ width: `calc(${size} * .32)`, height: `calc(${size} * .2)`, background: "linear-gradient(90deg,#B8893A,#F3D58A,#B8893A)", borderRadius: "0.4cqw 0.4cqw 0 0" }} />
      <span style={{ width: size, height: size, borderRadius: "50%", background: `radial-gradient(circle at 32% 30%, rgba(255,255,255,.75), ${color} 38%, rgba(0,0,0,.35) 100%)`, boxShadow: "0 1.2cqw 2.4cqw rgba(0,0,0,.3)" }} />
    </div>
  );
}

function HeroNatal({ L, year, nameA, nameB, photos, opened, compact }: { L: Look; year: number; nameA: string; nameB: string; photos: string[]; opened: boolean; compact: boolean }) {
  const [ref, inView] = useInView<HTMLElement>();
  const on = opened && inView;
  const p = (i: number) => photos[i]; // sem repetir foto: lugar sem foto some
  return (
    <section ref={ref} className={on ? "sc-on" : undefined} style={{ position: "relative", minHeight: compact ? 560 : "100svh", overflow: "hidden", backgroundColor: L.paper, backgroundImage: NOISE, padding: "26cqw 6cqw 12cqw", display: "flex", flexDirection: "column", alignItems: "center", color: L.onBg }}>
      <Snow seed="hero-natal" n={18} />
      <Ornament color="#F2C14E" size="9cqw" line="10cqw" style={{ left: "8cqw", ["--d" as string]: "0s" } as React.CSSProperties} />
      <Ornament color="#6E0E1A" size="7cqw" line="17cqw" style={{ left: "22cqw", ["--d" as string]: "-1.3s" } as React.CSSProperties} />
      <Ornament color="#FFF4E6" size="8cqw" line="6cqw" style={{ right: "20cqw", ["--d" as string]: "-.6s" } as React.CSSProperties} />
      <Ornament color="#F2C14E" size="10cqw" line="14cqw" style={{ right: "6cqw", ["--d" as string]: "-2s" } as React.CSSProperties} />

      {/* o ano gigante, apagadinho no fundo */}
      <div aria-hidden style={{ position: "absolute", left: 0, right: 0, top: "92cqw", textAlign: "center", fontFamily: ANTON, fontSize: "62cqw", lineHeight: 0.8, color: "rgba(110,14,26,.28)", letterSpacing: "-0.02em", userSelect: "none" }}>{year}</div>

      <div style={{ position: "relative", zIndex: 2, width: "100%", display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center" }}>
        <div className="sc-in" style={{ ["--d" as string]: "0ms", fontFamily: "Inter, system-ui, sans-serif", fontWeight: 800, fontSize: "3.3cqw", letterSpacing: "0.3em", textTransform: "uppercase" }}>
          ★ a nossa retrospectiva ★
        </div>
        <div className="sc-pop" style={{ ["--d" as string]: "120ms", fontFamily: ANTON, fontSize: "21cqw", lineHeight: 0.92, marginTop: "3cqw", textTransform: "uppercase" }}>
          Nosso <span style={{ color: L.paper2 }}>{year}</span>
        </div>

        <div className="sc-pop" style={{ ["--d" as string]: "300ms", position: "relative", marginTop: "7cqw" }}>
          <div style={{ position: "relative", width: "72cqw", background: "#FFFEFA", padding: "3cqw 3cqw 4cqw", boxShadow: `2.4cqw 2.4cqw 0 ${L.paper2}, 0 3cqw 6cqw rgba(0,0,0,.3)`, transform: "rotate(-3deg)" }}>
            <div style={{ width: "100%", aspectRatio: "4/5", overflow: "hidden" }}>
              <Foto src={p(0)} L={L} style={{ width: "100%", height: "100%" }} />
            </div>
            <div style={{ paddingTop: "3cqw", fontFamily: KALAM, fontWeight: 700, fontSize: "6.4cqw", lineHeight: 1.1, color: L.ink }}>pra {nameA}, com amor ♥</div>
          </div>
          {/* laço de presente no canto da foto */}
          <svg aria-hidden viewBox="0 0 64 44" style={{ position: "absolute", top: "-6cqw", right: "-5cqw", width: "22cqw", transform: "rotate(14deg)", filter: "drop-shadow(0 1cqw 1.4cqw rgba(0,0,0,.3))" }}>
            <path d="M32 22 C 18 4, 2 6, 6 18 C 9 28, 24 26, 32 22 Z" fill="#F2C14E" stroke="#B8893A" strokeWidth="1.5" />
            <path d="M32 22 C 46 4, 62 6, 58 18 C 55 28, 40 26, 32 22 Z" fill="#F2C14E" stroke="#B8893A" strokeWidth="1.5" />
            <path d="M30 24 L 22 42 L 28 40 L 31 44 L 33 26 Z" fill="#E0AE3C" />
            <path d="M34 24 L 42 42 L 36 40 L 33 44 L 31 26 Z" fill="#E0AE3C" />
            <circle cx="32" cy="22" r="5" fill="#E0AE3C" stroke="#B8893A" strokeWidth="1.5" />
          </svg>
          {p(1) && (
            <div className="sc-in" style={{ ["--d" as string]: "650ms", position: "absolute", left: "-11cqw", top: "34cqw" }}>
              <Polaroid src={p(1)} w="26cqw" rot={-9} L={L} />
            </div>
          )}
        </div>

        <div className="sc-in" style={{ ["--d" as string]: "500ms", fontFamily: ANTON, fontSize: "12cqw", lineHeight: 1, marginTop: "11cqw", textTransform: "uppercase" }}>
          {nameA} <span style={{ color: L.accentOnBg }}>&amp;</span> {nameB}
        </div>
        <div className="sc-in" style={{ ["--d" as string]: "700ms", fontFamily: KALAM, fontSize: "5.6cqw", lineHeight: 1.3, marginTop: "3cqw", maxWidth: "80cqw" }}>
          tudo o que vivemos esse ano, embrulhado pra você.
        </div>
        <ScrollHint L={L} />
      </div>
    </section>
  );
}

function TimelineNatal({ L, months, year }: { L: Look; months: { month: number; title: string; photo?: string }[]; year: number }) {
  const [ref, on] = useInView<HTMLDivElement>();
  return (
    <div>
      <div ref={ref} className={on ? "sc-on" : undefined} style={{ textAlign: "center" }}>
        <div className="sc-in" style={{ ["--d" as string]: "0ms", fontFamily: "Inter, system-ui, sans-serif", fontWeight: 800, fontSize: "3.3cqw", letterSpacing: "0.3em", textTransform: "uppercase", color: L.softBg }}>
          a nossa linha do tempo
        </div>
        <div className="sc-pop" style={{ ["--d" as string]: "120ms", fontFamily: ANTON, fontSize: "13cqw", lineHeight: 0.95, marginTop: "3cqw", textTransform: "uppercase" }}>
          {year}, <span style={{ color: L.accentOnBg }}>mês a mês</span>
        </div>
      </div>
      <div style={{ margin: "12cqw -6cqw -16cqw" }}>
        {months.map((m, i) => (
          <TimelineItemNatal key={`${m.month}-${i}`} L={L} m={m} i={i} total={months.length} year={year} />
        ))}
      </div>
    </div>
  );
}

function TimelineItemNatal({ L, m, i, total, year }: { L: Look; m: { month: number; title: string; photo?: string }; i: number; total: number; year: number }) {
  const [ref, on] = useInView<HTMLDivElement>();
  const claro = i % 2 === 1; // alterna vermelho e creme
  const bg = claro ? "#F4EBDD" : L.paper;
  const fg = claro ? L.ink : L.onBg;
  const ano = claro ? L.paper : L.paper2;
  const mes = (MESES[m.month] ?? "").slice(0, 3).toUpperCase();
  const pad = (x: number) => String(x).padStart(2, "0");
  const rot = i % 2 ? 2.5 : -2.5;
  return (
    <div ref={ref} className={on ? "sc-on" : undefined} style={{ position: "relative", overflow: "hidden", backgroundColor: bg, backgroundImage: NOISE, color: fg, padding: "14cqw 7cqw 16cqw" }}>
      {!claro && <Snow seed={`tl${i}`} n={7} />}
      {/* número do mês gigante, apagadinho */}
      <div aria-hidden style={{ position: "absolute", right: "-4cqw", top: "34cqw", fontFamily: ANTON, fontSize: "70cqw", lineHeight: 0.8, color: claro ? "rgba(215,38,46,.08)" : "rgba(110,14,26,.22)", userSelect: "none" }}>{pad(m.month + 1)}</div>
      <div style={{ position: "relative", zIndex: 2 }}>
        <div className="sc-in" style={{ ["--d" as string]: "0ms", fontFamily: "Inter, system-ui, sans-serif", fontWeight: 800, fontSize: "3.2cqw", letterSpacing: "0.28em", opacity: 0.85 }}>
          CAPÍTULO {pad(i + 1)} DE {pad(total)}
        </div>
        <div className="sc-in" style={{ ["--d" as string]: "100ms", fontFamily: ANTON, fontSize: "15cqw", lineHeight: 1, marginTop: "1.5cqw" }}>
          {mes} <span style={{ color: ano }}>{year}</span>
        </div>
        <div className="sc-pop" style={{ ["--d" as string]: "220ms", display: "flex", justifyContent: "center", marginTop: "5cqw" }}>
          {m.photo ? (
            <div style={{ width: "78cqw", background: "#FFFEFA", padding: "3cqw 3cqw 4cqw", boxShadow: `2cqw 2cqw 0 ${claro ? L.paper : L.paper2}, 0 3cqw 6cqw rgba(0,0,0,.25)`, transform: `rotate(${rot}deg)` }}>
              <div style={{ width: "100%", aspectRatio: "4/5", overflow: "hidden" }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={m.photo} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
              </div>
              {m.title && <div style={{ paddingTop: "3cqw", textAlign: "center", fontFamily: KALAM, fontWeight: 700, fontSize: "6cqw", lineHeight: 1.15, color: L.ink }}>{m.title}</div>}
            </div>
          ) : (
            <div style={{ width: "78cqw", background: "#FFFEFA", color: L.ink, padding: "8cqw 6cqw", boxShadow: `2cqw 2cqw 0 ${claro ? L.paper : L.paper2}`, transform: `rotate(${rot}deg)`, textAlign: "center", fontFamily: KALAM, fontWeight: 700, fontSize: "7cqw", lineHeight: 1.2 }}>
              {m.title}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}


// ───────── palavra secreta (Natal) ─────────
// Joguinho tipo "termo": a pessoa que recebeu tenta adivinhar o que mais amam
// nela. Verde = letra no lugar, amarelo = tem na palavra, escuro = não tem.
// Sem dicionário: qualquer tentativa vale. Acentos não importam (SORRISO = sorriso).
export const PALAVRA_PADRAO = "SORRISO";
export function normalizaPalavra(p?: string) {
  const w = (p ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z]/g, "");
  return w.length >= 3 && w.length <= 8 ? w : "";
}
const TENTATIVAS = 6;
const TECLAS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM"];
type Marca = "ok" | "tem" | "nao";
function avalia(chute: string, alvo: string): Marca[] {
  const res: Marca[] = Array(alvo.length).fill("nao");
  const sobra: Record<string, number> = {};
  for (let i = 0; i < alvo.length; i++) {
    if (chute[i] === alvo[i]) res[i] = "ok";
    else sobra[alvo[i]] = (sobra[alvo[i]] ?? 0) + 1;
  }
  for (let i = 0; i < alvo.length; i++) {
    if (res[i] === "ok") continue;
    if (sobra[chute[i]]) {
      res[i] = "tem";
      sobra[chute[i]]--;
    }
  }
  return res;
}
const COR_MARCA: Record<Marca, string> = { ok: "#1F7A4D", tem: "#D9A32E", nao: "#3A2A2D" };

function PalavraSecreta({ L, palavra, nameA }: { L: Look; palavra?: string; nameA: string }) {
  const [ref, on] = useInView<HTMLDivElement>();
  const alvo = normalizaPalavra(palavra) || PALAVRA_PADRAO;
  const n = alvo.length;
  const [chutes, setChutes] = useState<string[]>([]);
  const [atual, setAtual] = useState("");
  const [dica, setDica] = useState(false);
  const [tremer, setTremer] = useState(false);
  const acertou = chutes.includes(alvo);
  const acabou = acertou || chutes.length >= TENTATIVAS;
  const marcas = chutes.map((c) => avalia(c, alvo));
  // a melhor marca de cada letra já tentada (pra pintar o teclado)
  const teclado: Record<string, Marca> = {};
  chutes.forEach((c, ci) =>
    Array.from(c).forEach((ch, i) => {
      const m = marcas[ci][i];
      const antes = teclado[ch];
      if (m === "ok" || (m === "tem" && antes !== "ok") || (!antes)) teclado[ch] = m;
    })
  );
  const digita = (ch: string) => !acabou && atual.length < n && setAtual((a) => a + ch);
  const apaga = () => !acabou && setAtual((a) => a.slice(0, -1));
  const envia = () => {
    if (acabou) return;
    if (atual.length < n) {
      setTremer(true);
      setTimeout(() => setTremer(false), 450);
      return;
    }
    setChutes((c) => [...c, atual]);
    setAtual("");
  };
  const ouro = "linear-gradient(100deg,#B8893A 0%,#F3D58A 28%,#C9973F 52%,#F7E2A6 76%,#B8893A 100%)";
  const cel = `${Math.min(10.4, 74 / n)}cqw`;
  return (
    <div ref={ref} className={on ? "sc-on" : undefined} style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
      <div className="sc-in" style={{ ["--d" as string]: "0ms", fontFamily: "Inter, system-ui, sans-serif", fontWeight: 800, fontSize: "3.3cqw", letterSpacing: "0.3em", textTransform: "uppercase", color: L.softBg }}>
        ★ um joguinho pra você ★
      </div>
      <div className="sc-pop" style={{ ["--d" as string]: "120ms", position: "relative", marginTop: "6cqw", width: "88cqw", background: "#F4EBDD", backgroundImage: NOISE, color: L.ink, padding: "7cqw 5cqw 6cqw", boxShadow: `2.4cqw 2.4cqw 0 ${L.paper}, 0 3cqw 6cqw rgba(0,0,0,.3)` }}>
        <div style={{ fontFamily: "Inter, system-ui, sans-serif", fontWeight: 800, fontSize: "3.2cqw", letterSpacing: "0.2em", color: L.soft }}>PALAVRA SECRETA · {n} LETRAS</div>
        <div style={{ display: "inline-block", marginTop: "4cqw", padding: "1.2cqw 3.4cqw", background: L.ink, color: "#FFF4E6", borderRadius: "1.6cqw", fontFamily: "Inter, system-ui, sans-serif", fontWeight: 800, fontSize: "3cqw", letterSpacing: "0.2em" }}>DICA</div>
        <div style={{ fontFamily: ANTON, fontSize: "12.5cqw", lineHeight: 0.98, marginTop: "2.4cqw", textTransform: "uppercase" }}>
          O que mais
          <br />
          amo em <span style={{ color: L.paper }}>você?</span>
        </div>

        {/* grade de tentativas */}
        <div style={{ display: "grid", gap: "1.6cqw", marginTop: "6cqw", justifyContent: "center" }}>
          {Array.from({ length: TENTATIVAS }).map((_, r) => {
            const chute = r < chutes.length ? chutes[r] : r === chutes.length ? atual : "";
            const feita = r < chutes.length;
            return (
              <div key={r} className={!feita && r === chutes.length && tremer ? "nt-shake" : undefined} style={{ display: "grid", gridTemplateColumns: `repeat(${n}, ${cel})`, gap: "1.6cqw" }}>
                {Array.from({ length: n }).map((_, i) => {
                  const ch = chute[i] ?? "";
                  const m = feita ? marcas[r][i] : null;
                  return (
                    <div
                      key={i}
                      className={feita ? "nt-flip" : ch ? "nt-pop" : undefined}
                      style={{
                        ["--d" as string]: `${i * 110}ms`,
                        height: cel, display: "grid", placeItems: "center", borderRadius: "1.6cqw",
                        fontFamily: ANTON, fontSize: `calc(${cel} * .55)`, lineHeight: 1,
                        background: m ? COR_MARCA[m] : ch ? "#FFFDF8" : "rgba(255,255,255,.55)",
                        color: m ? "#FFF" : L.ink,
                        border: m ? "none" : `0.5cqw solid ${ch ? L.ink : "rgba(42,11,16,.18)"}`,
                        boxSizing: "border-box",
                      } as React.CSSProperties}
                    >
                      {ch}
                    </div>
                  );
                })}
              </div>
            );
          })}
        </div>

        {/* legenda */}
        <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: "2cqw 4cqw", marginTop: "4.5cqw", fontFamily: "Inter, system-ui, sans-serif", fontWeight: 600, fontSize: "3cqw" }}>
          {([["ok", "No lugar"], ["tem", "Tem na palavra"], ["nao", "Não tem"]] as [Marca, string][]).map(([m, t]) => (
            <span key={m} style={{ display: "inline-flex", alignItems: "center", gap: "1.4cqw" }}>
              <span style={{ width: "3.4cqw", height: "3.4cqw", borderRadius: "0.8cqw", background: COR_MARCA[m] }} />
              {t}
            </span>
          ))}
        </div>

        {!acabou ? (
          <>
            {/* teclado */}
            <div style={{ display: "grid", gap: "1.4cqw", marginTop: "5cqw" }}>
              {TECLAS.map((linha, li) => (
                <div key={li} style={{ display: "flex", justifyContent: "center", gap: "1cqw" }}>
                  {li === 2 && (
                    <button onClick={envia} aria-label="Enviar tentativa" style={{ flex: "0 0 auto", width: "12cqw", height: "11cqw", border: "none", borderRadius: "1.4cqw", background: L.paper, color: "#FFF", fontFamily: "Inter, system-ui, sans-serif", fontWeight: 800, fontSize: "2.8cqw", cursor: "pointer" }}>
                      ENVIAR
                    </button>
                  )}
                  {Array.from(linha).map((ch) => {
                    const m = teclado[ch];
                    return (
                      <button key={ch} onClick={() => digita(ch)} style={{ flex: "0 0 auto", width: "6.6cqw", height: "11cqw", border: "none", borderRadius: "1.4cqw", background: m ? COR_MARCA[m] : "#FFFDF8", color: m ? "#FFF" : L.ink, fontFamily: "Inter, system-ui, sans-serif", fontWeight: 700, fontSize: "4cqw", cursor: "pointer", boxShadow: "0 .5cqw 0 rgba(42,11,16,.15)", padding: 0 }}>
                        {ch}
                      </button>
                    );
                  })}
                  {li === 2 && (
                    <button onClick={apaga} aria-label="Apagar letra" style={{ flex: "0 0 auto", width: "10cqw", height: "11cqw", border: "none", borderRadius: "1.4cqw", background: "#E5D8C6", color: L.ink, fontSize: "4.6cqw", cursor: "pointer", padding: 0 }}>
                      ⌫
                    </button>
                  )}
                </div>
              ))}
            </div>
            <div style={{ textAlign: "center", marginTop: "4.5cqw", minHeight: "6cqw" }}>
              {dica ? (
                <span style={{ fontFamily: KALAM, fontWeight: 700, fontSize: "5.2cqw", color: L.paper }}>
                  começa com “{alvo[0]}” e termina com “{alvo[n - 1]}” ♥
                </span>
              ) : (
                chutes.length >= 2 && (
                  <button onClick={() => setDica(true)} style={{ background: "none", border: "none", cursor: "pointer", fontFamily: KALAM, fontSize: "5cqw", color: L.soft, textDecoration: "underline", textUnderlineOffset: "1cqw" }}>
                    quer uma dica?
                  </button>
                )
              )}
            </div>
          </>
        ) : (
          <div className="nt-pop" style={{ ["--d" as string]: `${n * 110 + 250}ms`, marginTop: "6cqw", textAlign: "center" } as React.CSSProperties}>
            <div style={{ fontFamily: ANTON, fontSize: "10cqw", lineHeight: 1, textTransform: "uppercase", color: acertou ? "#1F7A4D" : L.paper }}>
              {acertou ? "Acertou! ♥" : "Era essa:"}
            </div>
            <div style={{ display: "inline-block", marginTop: "3cqw", padding: "2cqw 5cqw", background: ouro, color: "#3A0610", fontFamily: ANTON, fontSize: "9cqw", letterSpacing: "0.08em", borderRadius: "2cqw" }}>{alvo}</div>
            <div style={{ fontFamily: KALAM, fontWeight: 700, fontSize: "5.6cqw", lineHeight: 1.25, marginTop: "4cqw" }}>
              {acertou ? `é isso que eu mais amo em você, ${nameA}.` : `é o que eu mais amo em você, ${nameA}.`}
              <br />
              (mas a lista é bem maior ♥)
            </div>
          </div>
        )}
        {acertou && <Confete />}
      </div>
    </div>
  );
}

// chuva de coraçõezinhos e estrelas quando acerta
function Confete() {
  const r = rng("confete");
  const cores = ["#D7262E", "#F2C14E", "#1F7A4D", "#FFFFFF", "#8E1424"];
  return (
    <div aria-hidden style={{ position: "absolute", inset: 0, overflow: "hidden", pointerEvents: "none" }}>
      {Array.from({ length: 26 }).map((_, i) => {
        const c = cores[i % cores.length];
        const st = { position: "absolute", left: `${r() * 100}%`, top: "-6cqw", ["--d" as string]: `${r() * 0.8}s`, ["--x" as string]: `${(r() - 0.5) * 30}cqw` } as React.CSSProperties;
        return i % 2 ? (
          <span key={i} className="nt-conf" style={st}><Heart color={c} size={`${3 + r() * 3}cqw`} /></span>
        ) : (
          <span key={i} className="nt-conf" style={st}><Star color={c} size={`${3 + r() * 3}cqw`} /></span>
        );
      })}
    </div>
  );
}

// ───────── peças de colagem ─────────
function Sheet({ L, bg, children, edge, stickers, seed: seedProp }: { L: Look; bg: string; children: React.ReactNode; edge?: boolean; stickers?: string; seed?: string }) {
  const seed = bg;
  return (
    <section style={{ position: "relative", backgroundColor: bg, backgroundImage: NOISE, padding: "18cqw 6cqw 16cqw", color: L.onBg, overflow: L.washes ? "clip" : undefined, overflowClipMargin: L.washes ? "6cqw" : undefined }}>
      {L.washes && <Washes L={L} seed={seedProp ?? bg} />}
      {stickers && <Stickers L={L} seed={stickers} />}
      {L.snow && <Snow seed={seed} n={10} />}
      {edge && <div aria-hidden style={{ position: "absolute", left: 0, right: 0, top: "-3.5cqw", height: "4cqw", backgroundColor: bg, backgroundImage: NOISE, clipPath: tornH(seed, true), zIndex: 1 }} />}
      <div style={{ position: "relative", zIndex: 2 }}>{children}</div>
    </section>
  );
}

// manchas de aquarela (temas premium): borda irregular via filtro SVG #sc-aq,
// pigmento mais escuro na borda (inset shadow) e mistura com o papel
function Washes({ L, seed }: { L: Look; seed: string }) {
  const r = rng(seed + "aq");
  const cores = L.washes ?? [];
  const n = 3;
  return (
    <div aria-hidden style={{ position: "absolute", inset: 0, zIndex: 0, pointerEvents: "none" }}>
      {Array.from({ length: n }).map((_, i) => {
        const c = cores[i % cores.length];
        const w = 62 + r() * 40;
        const h = w * (0.75 + r() * 0.4);
        const left = (i % 2 ? 40 : -25) + r() * 30;
        const top = (i / n) * 70 + r() * 18;
        return (
          <div
            key={i}
            className="sc-wash"
            style={{
              position: "absolute",
              left: `${left}%`,
              top: `${top}%`,
              width: `${w}cqw`,
              height: `${h}cqw`,
              borderRadius: "50%",
              background: `radial-gradient(ellipse at 45% 45%, ${c} 0%, ${c.replace(/[\d.]+\)$/, (a) => String(parseFloat(a) * 0.5) + ")")} 55%, transparent 72%)`,
              boxShadow: `inset 0 0 6cqw ${c}`,
              filter: "url(#sc-aq)",
              mixBlendMode: L.washBlend ?? "multiply",
              ["--d" as string]: `${-i * 2.5}s`,
            }}
          />
        );
      })}
      {L.gold &&
        Array.from({ length: 4 }).map((_, i) => (
          <Star key={`s${i}`} color="#E9C877" size={`${2.4 + r() * 2}cqw`} className="sc-twinkle" style={{ position: "absolute", left: `${6 + r() * 86}%`, top: `${4 + r() * 90}%`, filter: "none", ["--d" as string]: `${-r() * 3}s` } as React.CSSProperties} />
        ))}
    </div>
  );
}

function Label({ L, children }: { L: Look; children: React.ReactNode }) {
  return (
    <div className="sc-in" style={{ ["--d" as string]: "0ms", display: "inline-block", padding: "1.6cqw 5cqw", background: "#FFFDF8", fontFamily: L.type, fontSize: "3.8cqw", letterSpacing: "0.05em", color: L.ink, boxShadow: "0 1cqw 2cqw rgba(0,0,0,.12)", transform: "rotate(-1.5deg)" }}>
      {children}
    </div>
  );
}

function Lined({ children, style }: { children: React.ReactNode; style?: React.CSSProperties }) {
  return (
    <div
      style={{
        position: "relative",
        color: "var(--sc-ink)",
        background: "#FFFDF7",
        backgroundImage: "linear-gradient(90deg, transparent 6cqw, rgba(226,90,110,.45) 6cqw, rgba(226,90,110,.45) 6.3cqw, transparent 6.3cqw), repeating-linear-gradient(transparent 0, transparent calc(7cqw - 1px), rgba(120,150,200,.35) calc(7cqw - 1px), rgba(120,150,200,.35) 7cqw)",
        backgroundPosition: "0 0, 0 5cqw",
        ...style,
      }}
    >
      {children}
    </div>
  );
}

const TAPE_CLIP = "polygon(3% 0, 97% 0, 100% 18%, 97% 36%, 100% 54%, 97% 72%, 100% 90%, 97% 100%, 3% 100%, 0 82%, 3% 64%, 0 46%, 3% 28%, 0 10%)";
const RECEIPT_CLIP = "polygon(0 0, 100% 0, 100% 97%, 96% 100%, 92% 97%, 88% 100%, 84% 97%, 80% 100%, 76% 97%, 72% 100%, 68% 97%, 64% 100%, 60% 97%, 56% 100%, 52% 97%, 48% 100%, 44% 97%, 40% 100%, 36% 97%, 32% 100%, 28% 97%, 24% 100%, 20% 97%, 16% 100%, 12% 97%, 8% 100%, 4% 97%, 0 100%)";

function Tape({ L, w, rot, style, color }: { L: Look; w: string; rot: number; style?: React.CSSProperties; color?: string }) {
  return <span aria-hidden style={{ position: "absolute", zIndex: 3, width: w, height: "5cqw", background: color ?? L.tape, clipPath: TAPE_CLIP, transform: `rotate(${rot}deg)`, boxShadow: "inset 0 0 0 100px rgba(255,255,255,.08)", ...style }} />;
}

function Clip({ L, style }: { L: Look; style?: React.CSSProperties }) {
  return (
    <svg aria-hidden viewBox="0 0 24 60" style={{ position: "absolute", zIndex: 3, width: "5cqw", ...style }}>
      <path d="M8 52 V12 a6 6 0 0 1 12 0 V46 a10 10 0 0 1 -20 0 V16" fill="none" stroke={L.soft} strokeWidth="2.6" strokeLinecap="round" />
    </svg>
  );
}

function Heart({ color, size, style, className }: { color: string; size: number | string; style?: React.CSSProperties; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 30" className={className} style={{ width: size, height: size, display: "block", filter: "drop-shadow(0 .6cqw .8cqw rgba(0,0,0,.25))", ...style }}>
      <path d="M16 28 C 6 20, 1 14, 1 8.5 A 7 7 0 0 1 16 6 A 7 7 0 0 1 31 8.5 C 31 14, 26 20, 16 28 Z" fill={color} stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" />
      <path d="M7 8 a3 3 0 0 1 4 -2" fill="none" stroke="rgba(255,255,255,.7)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function Star({ color, size, style, className }: { color: string; size: number | string; style?: React.CSSProperties; className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 32 32" className={className} style={{ width: size, height: size, display: "block", filter: "drop-shadow(0 .6cqw .8cqw rgba(0,0,0,.25))", ...style }}>
      <path d="M16 2.5 l3.9 8.3 9.1 1.1 -6.7 6.2 1.8 9 -8.1 -4.5 -8.1 4.5 1.8 -9 -6.7 -6.2 9.1 -1.1 z" fill={color} stroke="#fff" strokeWidth="2.4" strokeLinejoin="round" />
    </svg>
  );
}

// adesivos soltos nas seções (só no visual Sol — "as coisinhas")
function Stickers({ L, seed }: { L: Look; seed: string }) {
  const r = rng(seed);
  const items = [
    { kind: "heart", c: L.heart2, top: 5 + r() * 4, side: "left", x: 4 + r() * 6, rot: -15 + r() * 10, size: 8 },
    { kind: "star", c: L.accent, top: 6 + r() * 6, side: "right", x: 5 + r() * 6, rot: r() * 25, size: 7.5 },
  ];
  return (
    <>
      {items.map((it, i) => {
        const st: React.CSSProperties = { position: "absolute", top: `${it.top}cqw`, [it.side]: `${it.x}cqw`, transform: `rotate(${it.rot}deg)`, zIndex: 2 };
        return it.kind === "heart" ? <Heart key={i} color={it.c} size={`${it.size}cqw`} style={st} /> : <Star key={i} color={it.c} size={`${it.size}cqw`} style={st} />;
      })}
    </>
  );
}

function Polaroid({ src, w, rot, L, children, bigCaption, qr, qrPhoto }: { src?: string; w: string; rot: number; L: Look; children?: React.ReactNode; bigCaption?: boolean; qr?: string; qrPhoto?: string }) {
  return (
    <div style={{ position: "relative", width: w, background: "#FFFEFA", padding: `3cqw 3cqw ${children ? (bigCaption ? "4cqw" : "3cqw") : "11cqw"}`, boxShadow: "0 1.5cqw 4cqw rgba(0,0,0,.25)", transform: `rotate(${rot}deg)` }}>
      <Tape L={L} w="16cqw" rot={rot * -1.5} style={{ top: "-2.4cqw", left: "50%", marginLeft: "-8cqw" }} />
      <div style={{ position: "relative", width: "100%", aspectRatio: qr ? "1" : "4/5", overflow: "hidden", background: qr ? "#fff" : "#E8DDD0" }}>
        {qr ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(qr)}`} alt="QR code" style={{ width: "100%", height: "100%", display: "block" }} />
            {qrPhoto && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={qrPhoto} alt="" style={{ position: "absolute", top: "50%", left: "50%", width: "22%", height: "22%", transform: "translate(-50%,-50%)", borderRadius: "50%", border: "0.8cqw solid #fff", objectFit: "cover" }} />
            )}
          </>
        ) : src ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={src} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block", filter: "sepia(.12) saturate(1.05) contrast(1.02)" }} />
        ) : (
          <div style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", background: `linear-gradient(160deg, ${L.paper2}, ${L.paper})` }}>
            <Heart color={L.heart} size="30%" />
          </div>
        )}
      </div>
      {children && <div style={{ paddingTop: "3cqw", textAlign: "center" }}>{children}</div>}
    </div>
  );
}

function TornStrip({ style, seed, color = "#F8F4EC" }: { style?: React.CSSProperties; seed: string; color?: string }) {
  return <div aria-hidden style={{ position: "absolute", height: "12cqw", background: color, clipPath: tornBoth(seed), boxShadow: "0 1cqw 2cqw rgba(0,0,0,.15)", ...style }} />;
}

// letras recortadas de revista
function Ransom({ text, seed, L, size }: { text: string; seed: string; L: Look; size: number }) {
  const r = rng(seed);
  const styles = [
    { bg: "#FFFDF8", fg: L.ink, font: L.serif },
    { bg: L.ink, fg: "#FFF8EE", font: BOLD },
    { bg: L.paper2, fg: L.ink, font: L.type },
    { bg: "#FFFFFF", fg: L.accent, font: L.serif },
    { bg: L.heart2, fg: "#FFF", font: BOLD },
    { bg: L.accent, fg: "#FFF", font: L.serif },
  ];
  const words = text.split(" ");
  return (
    <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: `${size * 0.45}cqw ${size * 0.6}cqw`, maxWidth: "88cqw" }}>
      {words.map((w, wi) =>
        w === "&" ? (
          <span key={wi} style={{ fontFamily: L.hand, fontWeight: 700, fontSize: `${size * 1.25}cqw`, color: L.accent, lineHeight: 1, alignSelf: "center" }}>
            &amp;
          </span>
        ) : (
          <span key={wi} style={{ display: "inline-flex", gap: `${size * 0.08}cqw` }}>
            {Array.from(w).map((ch, ci) => {
              const s = styles[Math.floor(r() * styles.length)];
              const rot = (r() - 0.5) * 12;
              const dy = (r() - 0.5) * size * 0.25;
              return (
                <span
                  key={ci}
                  style={{
                    display: "inline-block",
                    background: s.bg,
                    color: s.fg,
                    fontFamily: s.font,
                    fontSize: `${size * (0.85 + r() * 0.3)}cqw`,
                    lineHeight: 1,
                    padding: `${size * 0.1}cqw ${size * 0.12}cqw`,
                    transform: `rotate(${rot}deg) translateY(${dy}cqw)`,
                    boxShadow: "0 .5cqw 1cqw rgba(0,0,0,.18)",
                    textTransform: r() > 0.5 ? "uppercase" : "lowercase",
                  }}
                >
                  {ch}
                </span>
              );
            })}
          </span>
        )
      )}
    </div>
  );
}

// o ano com fotos dentro dos números
function PhotoYear({ year, photos, L }: { year: number; photos: string[]; L: Look }) {
  const digits = String(year).split("");
  const size = "33cqw";
  return (
    <div style={{ display: "flex", gap: "0.5cqw" }}>
      {digits.map((dg, i) => {
        const ph = photos.length ? photos[i % photos.length] : undefined;
        const fill: React.CSSProperties = ph
          ? { backgroundImage: `url("${ph}")`, backgroundSize: "cover", backgroundPosition: "center" }
          : { backgroundImage: `repeating-linear-gradient(45deg, ${L.soft} 0 2cqw, ${L.paper2} 2cqw 4cqw)` };
        return (
          <span key={i} style={{ position: "relative", display: "inline-block", fontFamily: BOLD, fontWeight: 800, fontSize: size, lineHeight: 0.92, letterSpacing: "-0.04em", transform: `rotate(${[-3, 2, -2, 3][i % 4]}deg)` }}>
            {/* contorno branco + sombra (camada de baixo) */}
            <span aria-hidden style={{ color: "#fff", WebkitTextStroke: "3.2cqw #fff", filter: "drop-shadow(0 1.2cqw 1.6cqw rgba(0,0,0,.25))" }}>{dg}</span>
            {/* foto recortada no formato do número */}
            <span style={{ position: "absolute", inset: 0, color: "transparent", WebkitBackgroundClip: "text", backgroundClip: "text", ...fill }}>{dg}</span>
          </span>
        );
      })}
    </div>
  );
}

function ScrollHint({ L }: { L: Look }) {
  return (
    <div className="sc-in" style={{ ["--d" as string]: "900ms", marginTop: "9cqw", fontFamily: L.hand, fontSize: "5cqw", color: L.softBg, display: "flex", flexDirection: "column", alignItems: "center" }}>
      role pra baixo
      <span style={{ fontSize: "6cqw", lineHeight: 1, animation: "scBounce 1.6s ease-in-out infinite" }}>↓</span>
    </div>
  );
}

// bordas rasgadas (clip-path com pontos "aleatórios" fixos por seed)
function tornH(seed: string, top: boolean) {
  const r = rng(seed);
  const pts: string[] = [];
  for (let x = 0; x <= 100; x += 2.5) pts.push(`${x}% ${top ? 20 + r() * 80 : r() * 80}%`);
  return top ? `polygon(0 100%, ${pts.join(", ")}, 100% 100%)` : `polygon(0 0, 100% 0, ${pts.reverse().join(", ")})`;
}
function tornV(seed: string, amp: number) {
  const r = rng(seed);
  const pts: string[] = [];
  for (let y = 0; y <= 100; y += 2) pts.push(`${r() * amp}% ${y}%`);
  return `polygon(${pts.join(", ")}, 100% 100%, 100% 0)`;
}
function tornBoth(seed: string) {
  const r = rng(seed);
  const top: string[] = [];
  const bot: string[] = [];
  for (let x = 0; x <= 100; x += 3) {
    top.push(`${x}% ${r() * 22}%`);
    bot.push(`${100 - x}% ${78 + r() * 22}%`);
  }
  return `polygon(${top.join(", ")}, ${bot.join(", ")})`;
}

function Dashes() {
  return <div style={{ borderTop: "0.5cqw dashed #9a9a9a", margin: "4cqw 0" }} />;
}

const CSS = `
@keyframes scPulse { 0%,100% { transform: scale(1) rotate(-1deg) } 50% { transform: scale(1.05) rotate(1deg) } }
@keyframes scBounce { 0%,100% { transform: translateY(0) } 50% { transform: translateY(1.5cqw) } }
@keyframes scBeat { 0%,100% { transform: translate(-50%,-50%) scale(1) } 15% { transform: translate(-50%,-50%) scale(1.15) } 30% { transform: translate(-50%,-50%) scale(1) } }
@keyframes scSpin { to { transform: rotate(360deg) } }
@keyframes scStamp { 0% { opacity: 0; scale: 2.2 } 60% { opacity: 1; scale: .92 } 100% { opacity: 1; scale: 1 } }
.sc-stamp { animation: scStamp .45s cubic-bezier(.2,.8,.2,1) both; }
@keyframes scTwinkle { 0%,100% { opacity: .2; scale: .7 } 50% { opacity: 1; scale: 1 } }
@keyframes scGold { to { background-position: 200% 50% } }
@keyframes scFloat { 0%,100% { translate: 0 0 } 50% { translate: 0 -1.6cqw } }
@keyframes scRise { 0% { translate: 0 0; opacity: 0 } 15% { opacity: 1 } 100% { translate: 0 -60cqw; opacity: 0 } }
@keyframes scFly { 0%,100% { translate: 0 0; rotate: -6deg } 25% { translate: -4cqw -3cqw; rotate: 4deg } 50% { translate: -1cqw -6cqw; rotate: -2deg } 75% { translate: 3cqw -2cqw; rotate: 6deg } }
@keyframes scWing { 0%,100% { scale: 1 1 } 50% { scale: .35 1 } }
@keyframes scFall { 0% { translate: 0 -4cqw; rotate: 0deg; opacity: 0 } 15% { opacity: 1 } 100% { translate: 0 70cqw; rotate: 160deg; opacity: 0 } }
@keyframes scVinil { to { rotate: 360deg } }
.sc-twinkle { animation: scTwinkle 2.6s ease-in-out infinite; animation-delay: var(--d, 0s); }
.sc-gold { background: linear-gradient(100deg,#B8893A 0%,#F3D58A 25%,#C9973F 50%,#F7E2A6 75%,#B8893A 100%); background-size: 200% 100%; -webkit-background-clip: text; background-clip: text; color: transparent; animation: scGold 6s linear infinite; }
.sc-float { animation: scFloat 4.5s ease-in-out infinite; animation-delay: var(--f, 0s); }
.sc-rise { animation: scRise 5s ease-in infinite; animation-delay: var(--d, 0s); }
.sc-fly { animation: scFly 7s ease-in-out infinite; }
.sc-wing { transform-origin: center; animation: scWing .5s ease-in-out infinite; }
.sc-fall { animation: scFall 6.5s linear infinite; animation-delay: var(--d, 0s); }
.sc-vinil { animation: scVinil 6s linear infinite; }
.nt-open .nt-seal { transform: scale(1.35); opacity: 0; }
.nt-open .nt-flap { transform: rotateX(180deg); z-index: 0 !important; }
.nt-open .nt-card { transform: translateY(-58%); }
.nt-fade { transition: opacity .5s ease; }
@keyframes ntFlip { 0% { transform: rotateX(0) } 50% { transform: rotateX(90deg) } 100% { transform: rotateX(0) } }
.nt-flip { animation: ntFlip .5s ease both; animation-delay: var(--d, 0ms); }
@keyframes ntPop { 0% { scale: .6; opacity: 0 } 70% { scale: 1.08 } 100% { scale: 1; opacity: 1 } }
.nt-pop { animation: ntPop .35s ease-out both; animation-delay: var(--d, 0ms); }
@keyframes ntShake { 0%,100% { translate: 0 } 20%,60% { translate: -2cqw } 40%,80% { translate: 2cqw } }
.nt-shake { animation: ntShake .4s ease; }
@keyframes ntConf { 0% { translate: 0 0; rotate: 0deg; opacity: 1 } 100% { translate: var(--x, 0) 160cqw; rotate: 540deg; opacity: 0 } }
.nt-conf { animation: ntConf 2.6s cubic-bezier(.3,.5,.6,1) both; animation-delay: var(--d, 0s); }
.nt-open .nt-fade { opacity: 0; }
@keyframes scSnow { 0% { translate: 0 0; opacity: 0 } 10% { opacity: 1 } 100% { translate: 3cqw 120cqw; opacity: 0 } }
.sc-snow { animation: scSnow var(--t, 9s) linear infinite; animation-delay: var(--d, 0s); }
@keyframes scSwing { 0%,100% { rotate: -5deg } 50% { rotate: 5deg } }
.sc-swing { animation: scSwing 3.2s ease-in-out infinite; animation-delay: var(--d, 0s); }
.sc-beat { animation: scBeat 1.6s ease-in-out infinite; }
.sc-spin { animation: scSpin 3s linear infinite; }
.sc-in, .sc-pop { opacity: 0; transition: opacity .8s cubic-bezier(.2,.8,.2,1), translate .8s cubic-bezier(.2,.8,.2,1), scale .8s cubic-bezier(.2,.8,.2,1); transition-delay: var(--d, 0ms); }
.sc-in { translate: 0 6cqw; }
.sc-pop { scale: .8; }
.sc-on .sc-in, .sc-on .sc-pop { opacity: 1; translate: 0 0; scale: 1; }
@media (prefers-reduced-motion: reduce) {
  .sc-in, .sc-pop { transition: none !important; opacity: 1 !important; translate: none !important; scale: none !important; }
  .sc-beat, .sc-spin, .sc-twinkle, .sc-gold, .sc-float, .sc-rise, .sc-fly, .sc-wing, .sc-fall, .sc-vinil, .sc-snow, .sc-swing { animation: none !important; }
  .nt-seal, .nt-flap, .nt-card { transition: none !important; }
  .nt-flip, .nt-pop, .nt-shake, .nt-conf { animation: none !important; }
}
`;
