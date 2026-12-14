"use client";

// app/criar/page.tsx
// Quiz de personalização — versão completa, com preview AO VIVO no iPhone,
// modo imersivo ("deslize para abrir") e checkout em 3 fases.
//
// Fluxo: preenche → salva rascunho no Firestore (status "pendente") →
// redireciona pro checkout certo da Kiwify (8 combinações de plano × addons)
// → o webhook confirma o pagamento e libera a página.

import Suporte from "@/components/Suporte";
import { useState, useRef, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { doc, setDoc, getDoc } from "firebase/firestore";
import {
  Heart, ArrowRight, ArrowLeft, Eye, ChevronDown, ChevronUp, Rocket, Sparkles, X,
  Palette, Check, Calendar, Upload, Image as ImageIcon, Wand2, Search, Music,
  Trash2, Plus, Crown, ShieldCheck, Zap, Star, EyeOff, LayoutTemplate, MessageCircle, Mail, Send,
} from "lucide-react";
import { db } from "@/lib/firebase";
import { emptyCouplePageDoc, type CoupleMoment, type RetroMonth, type RetroSong, type RetroStat } from "@/types/page";
import CouplePageContent, { THEMES, getTheme, MOMENT_ICONS } from "@/components/CouplePageContent";
import DatePage, { DATE_TEMPLATES, type DateTemplateId } from "@/components/DatePage";
import { BR, D_FONT, BRAND_CSS, Blobs, Logo } from "@/components/brand";
import { track, eventoEtapa, slugEtapa, type Produto } from "@/lib/funil";
import { CHECKOUT, montarCheckout, ehCakto } from "@/lib/checkout";
import { afiliadoGuardado } from "@/lib/afiliado";
import { LIMITES_RETRO, PRECO_RETRO, type PlanoRetro } from "@/lib/plano";

const MESES_CURTO = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
import { OfertaBanner } from "@/components/Oferta";
import ProvaSocial from "@/components/ProvaSocial";
import {
  OPCIONAIS, AjudaEtapa, BarraEtapas, TempoRestante, Pendencias, SalvarDepois, BotaoSalvar, BarraEnvio,
  minutosRestantes, etapaVazia, salvarRascunhoNuvem, carregarRascunhoNuvem, uploadTo, enviarVarias,
} from "./fluxo";
import { musicLinkStatus, embedSrc, parseMusic } from "@/components/MusicDock";
import RetroStories, { RETRO_THEMES, SCRAP_THEMES, DEFAULT_RETRO_THEME, MESES, RETRO_STAT_IDEAS } from "@/components/RetroStories";
import { normalizaPalavra } from "@/components/RetroScrapbook";

// Links da Kiwify e montagem do checkout ficam em lib/checkout.ts
// (a prévia /previa também usa).
function checkoutUrl(base: string, d: { slug: string; buyerName?: string; buyerEmail?: string; buyerPhone?: string }) {
  // guarda o slug no aparelho: a página /obrigado usa isso se o checkout não devolver o parâmetro
  try {
    localStorage.setItem("fmh_last_slug", d.slug);
  } catch {}
  // cupom do remarketing: vem em ?cupom= (link da prévia) ou ficou guardado no aparelho
  let cupom = "";
  try {
    const daUrl = new URLSearchParams(window.location.search).get("cupom") ?? "";
    if (/^[A-Za-z0-9]{3,25}$/.test(daUrl)) localStorage.setItem("fmh_cupom", daUrl.toUpperCase());
    cupom = localStorage.getItem("fmh_cupom") ?? "";
  } catch {}
  // código de afiliado guardado quando a pessoa chegou pelo link dele (só a Cakto usa)
  const afiliado = ehCakto(base) ? afiliadoGuardado() : "";
  return montarCheckout(base, d, { ...(cupom ? { coupon: cupom } : {}), ...(afiliado ? { affiliate: afiliado } : {}) });
}

const PRICES = { "1dia": 24.9, eterno: 39.9, astral: 10, qr: 4.9, date: 19.9 };
// Mesma regra do Date: cadastre R$59,90 como preço cheio na Kiwify pra âncora ser real.
const PRECO_CHEIO_RETRO = 59.9;
// Preço "de" do Date. Pra isso não ser propaganda enganosa, cadastre R$39,90
// como preço cheio na Kiwify e R$19,90 como promocional — aí a âncora é real.
const PRECO_CHEIO_DATE = 39.9;
const fmtBRL = (n: number) => n.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

// Paleta "Paixão" (mesma da Retrospectiva e da home) — ver components/brand.tsx
const P = {
  bg: BR.cream, bgTint: "#FFE6EE", ink: BR.wine, sub: BR.mutedInk,
  pink: BR.pink, pinkSoft: BR.blush, pinkBorder: BR.pink,
  card: "#ffffff", cardBorder: BR.line, gold: BR.orange,
};
const STICKER = `0 5px 0 ${BR.wine}`; // sombra "chapada" dos botões principais

const STEPS_FULL = ["Estilo", "Tema", "Nome", "Mensagem", "Fotos", "Música", "Timeline", "Finalizar"] as const;
const STEPS_DATE = ["Estilo", "Date", "Finalizar"] as const;
// Kraft Polaroid já vem escolhido: a pessoa entra direto preenchendo e troca o visual (e põe a capa) no fim.
const STEPS_RETRO = ["Estilo", "Casal", "Meses", "Músicas", "Números", "Promessas", "Mensagem", "Visual", "Finalizar"] as const;
const getSteps = (style: string): readonly string[] => (style === "date" ? STEPS_DATE : style === "retro" ? STEPS_RETRO : STEPS_FULL);
const EMOJI: Record<string, string> = { Estilo: "✦", Tema: "🎨", Nome: "📝", Mensagem: "💌", Fotos: "📷", Música: "🎵", Timeline: "🕰️", Date: "🐧", Finalizar: "✨", Casal: "💞", Meses: "🗓️", Músicas: "🎧", Números: "🔢", Promessas: "🤞", Visual: "🎨" };
const CHEER = (p: number) =>
  p >= 100 ? "Tudo pronto! ♥" : p >= 72 ? "Reta final!" : p >= 45 ? "Metade do caminho!" : p >= 22 ? "Está ficando lindo!" : p > 0 ? "Ótimo começo!" : "Vamos começar!";

const DECLARACAO =
  "Desde o dia em que você entrou na minha vida, tudo passou a fazer mais sentido. Você é o meu lugar favorito, a minha paz e a minha aventura preferida. Obrigado por cada sorriso, cada abraço e cada bom dia. Eu escolheria você em todas as vidas. Te amo mais a cada dia. ♥";

const DECLARACAO_RETRO =
  "Esse ano teve de tudo: risada, perrengue, viagem, briga boba e muito colo. E em todos os dias, o melhor pedaço foi você. Obrigado por ter escolhido dividir esse ano comigo. Que o próximo seja ainda mais nosso. Te amo. ♥";

const SUGGESTIONS = [
  { cat: "ROMÂNTICAS INTERNACIONAIS", songs: ["Perfect - Ed Sheeran", "All of Me - John Legend", "A Thousand Years - Christina Perri", "Thinking Out Loud - Ed Sheeran"] },
  { cat: "SERTANEJO", songs: ["Meu Abrigo - Melim", "Amor da Sua Cama - Jorge & Mateus", "Evidências - Chitãozinho & Xororó"] },
  { cat: "MPB & NACIONAIS", songs: ["Trem-Bala - Ana Vilela", "Velha Infância - Tribalistas", "Sozinho - Caetano Veloso"] },
];

// ───────── link da página (slug) ─────────
// Rotas do próprio site que não podem virar link de cliente.
// O endereço que aparece antes do link (ex.: datecriativo.fun/). Vem da
// NEXT_PUBLIC_SITE_URL da Vercel, então troca sozinho se o domínio mudar.
const DOMINIO = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SITE_URL || "").host || "seu-link";
  } catch {
    return "seu-link";
  }
})();

const SLUGS_RESERVADOS = ["criar", "date", "obrigado", "retrospectiva", "api", "admin", "exemplo", "previa", "presente"];
const limparSlug = (v: string) => v.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9-]/g, "-").replace(/-{2,}/g, "-").replace(/^-/, "").slice(0, 40);
function meusSlugs(): string[] {
  try {
    return JSON.parse(localStorage.getItem("fmh_my_slugs") || "[]");
  } catch {
    return [];
  }
}
function guardarMeuSlug(slug: string) {
  try {
    localStorage.setItem("fmh_my_slugs", JSON.stringify([...new Set([...meusSlugs(), slug])].slice(-20)));
  } catch {}
}
type SlugStatus = "empty" | "short" | "checking" | "ok" | "taken" | "error";
// Confere no Firestore se o link já é de outra pessoa (evita sobrescrever a página
// de alguém). Rascunho "pendente" criado neste mesmo aparelho conta como seu.
function useSlugStatus(slug: string): SlugStatus {
  const [res, setRes] = useState<{ slug: string; status: "ok" | "taken" | "error" } | null>(null);
  const clean = slug.replace(/-+$/, "");
  useEffect(() => {
    if (clean.length < 3 || SLUGS_RESERVADOS.includes(clean)) return;
    let alive = true;
    const t = window.setTimeout(async () => {
      try {
        const snap = await getDoc(doc(db, "pages", clean));
        if (!alive) return;
        const meu = meusSlugs().includes(clean) && snap.data()?.status === "pendente";
        setRes({ slug: clean, status: snap.exists() && !meu ? "taken" : "ok" });
      } catch {
        if (alive) setRes({ slug: clean, status: "error" });
      }
    }, 450);
    return () => {
      alive = false;
      window.clearTimeout(t);
    };
  }, [clean]);
  if (!clean) return "empty";
  if (SLUGS_RESERVADOS.includes(clean)) return "taken";
  if (clean.length < 3) return "short";
  if (!res || res.slug !== clean) return "checking";
  return res.status;
}
const slugLivre = (st: SlugStatus) => st === "ok" || st === "error"; // erro de rede não trava a pessoa

function SlugHint({ status }: { status: SlugStatus }) {
  const map: Record<SlugStatus, [string, string] | null> = {
    empty: null,
    short: ["#8A6B86", "Use pelo menos 3 letras."],
    checking: ["#8A6B86", "Conferindo se esse link está livre…"],
    ok: ["#1F9D72", "✓ Link livre, é seu!"],
    taken: ["#C0392B", "Esse link já está em uso. Tente outro (ex.: some o ano ou um apelido)."],
    error: ["#8A6B86", "Não deu pra conferir agora, mas você pode seguir."],
  };
  const m = map[status];
  if (!m) return null;
  return <div style={{ fontSize: 12.5, color: m[0], margin: "-8px 0 14px" }}>{m[1]}</div>;
}

// useSearchParams exige um limite de Suspense no App Router — por isso o
// componente real fica separado, e o export default só o envolve.
export default function CriarPage() {
  return (
    <Suspense fallback={<div style={{ minHeight: "100vh", background: P.bg }} />}>
      <CriarInner />
    </Suspense>
  );
}

function CriarInner() {
  // Quem chega pela landing do Date (/date) vem com ?estilo=date — já entra no
  // fluxo certo, sem passar pela tela de escolha de estilo.
  const sp = useSearchParams();
  const estiloParam = sp.get("estilo");
  const rascunhoParam = sp.get("rascunho");
  const veioDaLandingDate = estiloParam === "date";
  const veioDaLandingRetro = estiloParam === "retro";
  // ?tema= (ex.: vindo do /presente) já deixa o visual escolhido
  const temaParam = sp.get("tema") ?? "";
  const temaInicial = SCRAP_THEMES[temaParam] || RETRO_THEMES[temaParam] ? temaParam : DEFAULT_RETRO_THEME;

  const [step, setStep] = useState(veioDaLandingDate || veioDaLandingRetro ? 1 : 0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [immersive, setImmersive] = useState(false);
  // etapas já abertas — é o que deixa marcar "feita" / "pulada" na barra
  const [vistos, setVistos] = useState<number[]>([]);
  const [salvarAberto, setSalvarAberto] = useState(false);
  const [salvoNuvemEm, setSalvoNuvemEm] = useState<number | null>(null);

  const [d, setD] = useState({
    ...emptyCouplePageDoc(),
    slug: "",
    ...(veioDaLandingDate ? { style: "date" as const } : {}),
    ...(veioDaLandingRetro ? { style: "retro" as const, theme: temaInicial } : {}),
  });
  const set = (k: keyof typeof d) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setD((s) => ({ ...s, [k]: e.target.value }));
  const slugStatus = useSlugStatus(d.slug);
  const produto: Produto = d.style === "retro" ? "retro" : d.style === "date" ? "date" : "classica";

  // Rascunho: fica no aparelho (localStorage) E na nuvem (/api/rascunho).
  // Se a pessoa chegar por um link "?rascunho=..." (o do e-mail), carrega da
  // nuvem — funciona até em outro celular. Senão, usa o que estiver no aparelho.
  const restored = useRef(false);
  const [draftNotice, setDraftNotice] = useState(false);
  useEffect(() => {
    let cancelado = false;
    const aplicar = (saved: any, origem: "nuvem" | "local") => {
      const { _vistos, _etapa, ...dSalvo } = saved.d ?? {};
      void _vistos;
      void _etapa;
      setD((x) => ({ ...x, ...dSalvo }));
      setStep(Number(saved.step) || 0);
      const v = saved.vistos ?? saved.d?._vistos;
      if (Array.isArray(v)) setVistos(v.filter((n: unknown) => typeof n === "number"));
      setDraftNotice(true);
      if (origem === "nuvem") {
        setSalvoNuvemEm(Date.now());
        track(saved.d?.style === "retro" ? "retro" : saved.d?.style === "date" ? "date" : "classica", "retomou", { unico: true });
      }
    };
    const local = () => {
      try {
        const saved = JSON.parse(localStorage.getItem("fmh_draft_v1") || "null");
        const temAlgo = saved?.d && (saved.d.slug || saved.d.retroNameA || saved.d.title || saved.d.whatsapp);
        if (temAlgo && (!estiloParam || saved.d.style === estiloParam)) aplicar(saved, "local");
      } catch {}
      restored.current = true;
    };
    if (rascunhoParam && /^[A-Za-z0-9]{24}$/.test(rascunhoParam)) {
      carregarRascunhoNuvem(rascunhoParam).then((r) => {
        if (cancelado) return;
        if (r?.d) {
          try {
            localStorage.setItem("fmh_draft_id", rascunhoParam);
          } catch {}
          aplicar(r, "nuvem");
          restored.current = true;
        } else local();
      });
    } else local();
    return () => {
      cancelado = true;
    };
    // só na abertura da página
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!restored.current) return;
    const t = window.setTimeout(() => {
      try {
        localStorage.setItem("fmh_draft_v1", JSON.stringify({ d, step, vistos }));
      } catch {}
    }, 400);
    return () => window.clearTimeout(t);
  }, [d, step, vistos]);

  // Cópia na nuvem: só depois que a pessoa já preencheu algo que valha guardar
  // (os nomes ou o link), e no máximo a cada 6 s enquanto ela digita.
  const temConteudo = !!(d.slug || d.retroNameA || d.retroNameB || d.title || d.whatsapp);
  useEffect(() => {
    if (!restored.current || !temConteudo) return;
    const t = window.setTimeout(() => {
      salvarRascunhoNuvem({ ...d, _vistos: vistos, _etapa: getSteps(d.style)[Math.min(step, getSteps(d.style).length - 1)] }, step).then((r) => {
        if (r?.ok) {
          setSalvoNuvemEm(Date.now());
          track(produto, "rascunho", { unico: true });
        }
      });
    }, 6000);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d, step]);
  // ...e uma última cópia quando ela sai do app (troca de aba, vai pro WhatsApp)
  const ultimo = useRef({ d, step, temConteudo });
  useEffect(() => {
    ultimo.current = { d, step, temConteudo };
  });
  useEffect(() => {
    const onHide = () => {
      if (document.visibilityState === "hidden" && ultimo.current.temConteudo) {
        const st = getSteps(ultimo.current.d.style);
        salvarRascunhoNuvem({ ...ultimo.current.d, _etapa: st[Math.min(ultimo.current.step, st.length - 1)] }, ultimo.current.step);
      }
    };
    document.addEventListener("visibilitychange", onHide);
    return () => document.removeEventListener("visibilitychange", onHide);
  }, []);

  const recomecar = () => {
    try {
      localStorage.removeItem("fmh_draft_v1");
      localStorage.removeItem("fmh_draft_id");
    } catch {}
    window.location.href = window.location.pathname + (estiloParam ? `?estilo=${estiloParam}` : "");
  };

  const STEPS = getSteps(d.style);
  const stepC = Math.min(step, STEPS.length - 1);
  const progress = Math.round((stepC / (STEPS.length - 1)) * 100);
  const last = stepC === STEPS.length - 1;
  const name = STEPS[stepC];

  // Etapas obrigatórias: só o que a página precisa pra existir.
  const etapaOk = (n: string) => {
    if (n === "Nome") return d.title.trim() !== "" && slugLivre(slugStatus) && d.startDate !== "";
    if (n === "Mensagem") return d.message.trim() !== "";
    if (n === "Date") return (d.whatsapp ?? "").replace(/\D/g, "").length >= 10 && slugLivre(slugStatus);
    if (n === "Casal") return (d.retroNameA ?? "").trim() !== "" && (d.retroNameB ?? "").trim() !== "" && slugLivre(slugStatus) && d.startDate !== "";
    return true;
  };
  const canNext = () => etapaOk(name);
  const ok = canNext();
  // Dá pra pular pra qualquer etapa até a primeira obrigatória que falta.
  const travaEm = STEPS.findIndex((n) => !etapaOk(n));
  const liberadoAte = travaEm === -1 ? STEPS.length - 1 : travaEm;
  const irPara = (i: number) => {
    if (i < 0 || i > liberadoAte) return;
    setStep(i);
    window.scrollTo({ top: 0 });
    document.querySelector(".scr-quiz")?.scrollTo({ top: 0 });
  };
  const opcional = OPCIONAIS.has(name);
  const vazia = etapaVazia(name, d);
  const pular = () => {
    track(produto, `pulou:${slugEtapa(name)}`);
    irPara(stepC + 1);
  };

  // marca a etapa atual como vista (ajuste de estado durante o render, sem efeito)
  if (!vistos.includes(stepC)) setVistos([...vistos, stepC]);

  // Analytics: "começou" = escolheu o produto e entrou na 1ª etapa dele; depois,
  // "viu a etapa N". Cada um conta 1x por sessão. (A tela de escolha do estilo
  // fica de fora porque ali ainda não dá pra saber qual produto é.)
  useEffect(() => {
    if (stepC < 1) return;
    track(produto, "inicio", { unico: true });
    track(produto, eventoEtapa(stepC, name), { unico: true });
  }, [produto, stepC, name]);

  return (
    <div style={{ minHeight: "100vh", background: P.bg, fontFamily: "Inter, system-ui, sans-serif", display: "flex", flexWrap: "wrap" }}>
      <style>{BRAND_CSS}</style>
      <style>{`
        @keyframes stepIn { from{opacity:0; transform:translateY(10px);} to{opacity:1; transform:none;} }
        @keyframes beatBig {0%,100%{transform:scale(1);}14%{transform:scale(1.18);}28%{transform:scale(1);}42%{transform:scale(1.12);}70%{transform:scale(1);}}
        @keyframes nudge {0%,100%{transform:translateX(0);opacity:.5;}50%{transform:translateX(7px);opacity:1;}}
        @media (prefers-reduced-motion: reduce){ *{animation:none!important;} }
        .qi { animation: stepIn .45s ease both; }
        .qinput:focus { border-color:${P.pinkBorder} !important; box-shadow:0 0 0 3px ${P.pinkSoft}; }
        .drop:hover { border-color:${P.pinkBorder} !important; background:${P.pinkSoft} !important; }
        .scr::-webkit-scrollbar{ width:0; height:0; }
        /* No iPhone o campo de data tem largura própria e "vaza" por cima do
           vizinho; sem a aparência nativa ele respeita a coluna. */
        .qinput[type="date"] { -webkit-appearance:none; appearance:none; display:block; width:100%; min-width:0; max-width:100%; min-height:48px; box-sizing:border-box; color:${P.ink}; }
        .qinput[type="date"]::-webkit-date-and-time-value { text-align:center; margin:0; }
        .qinput[type="date"]::-webkit-calendar-picker-indicator { margin-left:0; }
        select.qinput { min-height:48px; color:${P.ink}; }
        input.qinput, textarea.qinput, select.qinput { color:${P.ink}; -webkit-text-fill-color:${P.ink}; }
        input.qinput::placeholder, textarea.qinput::placeholder { color:#B79AB8; -webkit-text-fill-color:#B79AB8; opacity:1; }
        /* iPhone dá zoom sozinho em campo com fonte < 16px — e não desfaz. */
        @media (max-width: 900px) { .qinput, select.qinput, textarea.qinput { font-size:16px !important; } .quiz-logo { margin-bottom: 8px !important; } .scr-quiz { padding-bottom: 84px !important; } }
        @media (max-width: 900px) { .preview-col { display:none !important; } }
        /* No celular a coluna de preview não cabe, mas o preview é justamente
           o que vende — então em vez de esconder e pronto, damos um botão
           flutuante que abre a versão em tela cheia. */
        .preview-mobile { display: none; }
        @media (max-width: 900px) {
          .preview-mobile {
            display: inline-flex;
            position: fixed;
            right: 16px;
            bottom: 92px;
            z-index: 50;
          }
        }
      `}</style>

      {/* ───────── ESQUERDA: QUIZ ───────── */}
      <div style={{ flex: "1 1 440px", minWidth: 320, display: "flex", flexDirection: "column", background: `linear-gradient(180deg, ${P.bgTint}, ${P.bg})`, minHeight: "100vh" }}>
        <div style={{ padding: "18px 28px 0" }}>
          <div className="quiz-logo" style={{ marginBottom: 18 }}>
            <Logo color={P.ink} size={30} />
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
            <span style={{ display: "inline-flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 500, color: P.ink }}>
              <Rocket size={16} color={P.pink} /> {CHEER(progress)}
            </span>
            <span style={{ fontSize: 13, fontWeight: 600, color: P.pink }}>{progress}%</span>
          </div>
          <div style={{ height: 6, borderRadius: 99, background: P.pinkSoft, overflow: "hidden" }}>
            <div style={{ height: "100%", width: `${progress}%`, borderRadius: 99, background: `linear-gradient(90deg,${P.pink},${BR.orange})`, transition: "width .5s ease" }} />
          </div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", margin: "9px 0 10px" }}>
            <TempoRestante min={minutosRestantes(STEPS, stepC)} />
            {stepC > 0 && <BotaoSalvar onClick={() => setSalvarAberto(true)} salvoEm={salvoNuvemEm} />}
          </div>
          {stepC > 0 && <BarraEtapas steps={STEPS} atual={stepC} liberadoAte={liberadoAte} vistos={vistos} d={d} emoji={EMOJI} onGo={irPara} />}
        </div>

        <div className="scr scr-quiz" style={{ flex: 1, overflowY: "auto", padding: "22px 28px 20px" }}>
          {d.style === "retro" && (stepC <= 1 || last) && <OfertaBanner variante="compacta" />}
          <div key={stepC} className="qi">
            {draftNotice && stepC > 0 && (
              <div style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 14px", borderRadius: 12, background: "#fff", border: `1px solid ${P.cardBorder}`, marginBottom: 18, fontSize: 13, color: P.ink }}>
                <span style={{ flex: 1 }}>Recuperamos o que você já tinha preenchido. ♥</span>
                <button onClick={recomecar} style={{ background: "none", border: "none", color: P.pink, fontWeight: 600, cursor: "pointer", fontSize: 13 }}>
                  Começar do zero
                </button>
              </div>
            )}
            <AjudaEtapa key={name} name={name} />
            <StepBody
              irPara={irPara}
              steps={STEPS}
              produto={produto}
              name={name}
              slugStatus={slugStatus}
              d={d}
              set={set}
              setD={setD}
              saving={saving}
              setSaving={setSaving}
              error={error}
              setError={setError}
              onBack={() => setStep((s) => Math.max(0, s - 1))}
              onPular={pular}
            />
            {d.style === "retro" && name === "Meses" && <WhatsLembrete d={d} setD={setD} produto={produto} />}
          </div>
        </div>

        {!last && (
          <div style={{ borderTop: `1px solid ${P.cardBorder}`, background: "rgba(255,255,255,0.6)", backdropFilter: "blur(6px)", padding: "12px 20px" }}>
            <div style={{ textAlign: "center", fontSize: 12, color: P.sub, marginBottom: 10 }}>
              {EMOJI[name]} {name} · etapa {stepC + 1} de {STEPS.length}
              {opcional && <b style={{ color: "#9A7300" }}> · opcional, dá pra fazer depois</b>}
            </div>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <button
                onClick={() => irPara(Math.max(0, stepC - 1))}
                disabled={stepC === 0}
                style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "none", border: "none", color: stepC === 0 ? "#D8BFD0" : P.sub, fontSize: 14, cursor: stepC === 0 ? "default" : "pointer" }}
              >
                {stepC === 0 ? <X size={16} /> : <ArrowLeft size={16} />} {stepC === 0 ? "Cancelar" : "Voltar"}
              </button>
              {opcional && vazia && (
                <button onClick={pular} style={{ marginLeft: "auto", marginRight: 10, display: "inline-flex", alignItems: "center", gap: 6, padding: "11px 18px", borderRadius: 99, border: `1.5px solid ${P.pinkBorder}`, background: "#fff", color: P.pink, fontSize: 14, fontWeight: 700, cursor: "pointer" }}>
                  Pular <ArrowRight size={15} />
                </button>
              )}
              <button
                onClick={() => ok && irPara(stepC + 1)}
                disabled={!ok}
                style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "12px 26px", borderRadius: 99, border: "none", cursor: ok ? "pointer" : "default", fontSize: 14, fontWeight: 600, color: "#fff", opacity: ok ? 1 : 0.55, background: P.pink, boxShadow: ok ? STICKER : "none" }}
              >
                Continuar <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ───────── DIREITA: PREVIEW AO VIVO ───────── */}
      <div className="preview-col" style={{ position: "relative", overflow: "hidden", flex: "1 1 400px", minWidth: 360, display: "flex", flexDirection: "column", alignItems: "center", padding: "30px 20px 40px", background: BR.wine, color: BR.cream }}>
        <Blobs a={BR.pink} b={BR.orange} opacity={0.4} />
        <div style={{ position: "relative", fontSize: 12, fontWeight: 800, letterSpacing: "0.22em", color: BR.blush, margin: "6px 0 8px" }}>PREVIEW AO VIVO</div>
        <div style={{ position: "relative", fontFamily: D_FONT, fontWeight: 800, fontSize: 26, letterSpacing: "-0.02em", textAlign: "center", lineHeight: 1.05 }}>
          Veja como está ficando
        </div>
        <ChevronDown size={20} color={BR.yellow} style={{ position: "relative", margin: "8px 0 14px" }} />

        <div style={{ position: "relative", width: 280, borderRadius: 44, padding: 10, background: "#120419", boxShadow: "0 30px 60px -20px rgba(0,0,0,0.7)", border: "1px solid rgba(255,255,255,0.08)" }}>
          <div style={{ position: "relative", borderRadius: 34, overflow: "hidden", height: 540 }}>
            <div style={{ position: "absolute", top: 10, left: "50%", transform: "translateX(-50%)", width: 74, height: 20, background: "#0f0f12", borderRadius: 99, zIndex: 3 }} />
            <div className="scr" style={{ position: "absolute", inset: 0, overflowY: "auto" }}>
              {d.style === "date" ? (
                <DatePage whatsapp={d.whatsapp} nickname={d.nickname} template={d.dateTemplate} />
              ) : d.style === "retro" ? (
                <RetroStories page={d} compact />
              ) : (
                <CouplePageContent page={d} compact />
              )}
            </div>
          </div>
        </div>

        <button
          onClick={() => setImmersive(true)}
          className="br-btn"
          style={{ position: "relative", marginTop: 22, display: "inline-flex", alignItems: "center", gap: 8, padding: "13px 24px", borderRadius: 99, border: "none", background: BR.yellow, cursor: "pointer", fontSize: 14.5, fontWeight: 800, fontFamily: D_FONT, color: BR.wine, boxShadow: `0 5px 0 ${BR.night}` }}
        >
          <Sparkles size={15} /> Ver em tela cheia
        </button>
      </div>

      {immersive && <ImmersivePreview d={d} onClose={() => setImmersive(false)} />}
      {salvarAberto && (
        <SalvarDepois
          d={d}
          step={stepC}
          onClose={() => setSalvarAberto(false)}
          onSaved={(email) => {
            setSalvoNuvemEm(Date.now());
            if (!d.buyerEmail) setD((x) => ({ ...x, buyerEmail: email }));
          }}
        />
      )}

      <button
        className="preview-mobile"
        onClick={() => setImmersive(true)}
        aria-label="Ver preview em tela cheia"
        style={{
          alignItems: "center",
          gap: 8,
          padding: "12px 18px",
          borderRadius: 99,
          border: "none",
          background: P.pink,
          color: "#fff",
          fontSize: 13.5,
          fontWeight: 700,
          fontFamily: "inherit",
          cursor: "pointer",
          boxShadow: STICKER,
        }}
      >
        <Eye size={16} /> Ver preview
      </button>
    </div>
  );
}

// ───────────────── etapas ─────────────────
function StepBody({ name, d, set, setD, saving, setSaving, error, setError, onBack, slugStatus, irPara, steps, produto, onPular }: any) {
  if (name === "Estilo")
    return (
      <>
        <Head title="Escolha o estilo do presente" sub="Como você quer surpreender quem você ama?" />
        <div style={{ display: "grid", gap: 12 }}>
          {[
            { id: "classica", Icon: Heart, name: "Clássica", desc: "Contador, fotos, timeline e mensagem", price: "a partir de R$ 24,90" },
            { id: "retro", Icon: Sparkles, name: "Retrospectiva do Casal", desc: "O ano de vocês com linha do tempo mês a mês 🎞️", price: "a partir de R$ 19,99", novo: true },
            { id: "date", Icon: LayoutTemplate, name: "Date", desc: "Convite interativo: \"Aceita um date?\" 🐧💙", price: "R$ 19,90" },
          ].map((s: any) => {
            const active = d.style === s.id;
            return (
              <button
                key={s.id}
                onClick={() =>
                  setD((x: any) => {
                    const isRetroTheme = /^(retro|scrap|premium|natal)-/.test(String(x.theme));
                    const theme = s.id === "retro" ? (isRetroTheme ? x.theme : DEFAULT_RETRO_THEME) : isRetroTheme ? "branco-rosa" : x.theme;
                    return { ...x, style: s.id, theme };
                  })
                }
                style={{ position: "relative", textAlign: "left", display: "flex", alignItems: "center", gap: 14, padding: 16, borderRadius: 16, cursor: "pointer", background: active ? P.pinkSoft : P.card, border: `1.5px solid ${active ? P.pinkBorder : P.cardBorder}`, transition: "all .2s" }}
              >
                <span style={{ flexShrink: 0, width: 44, height: 44, borderRadius: 12, background: active ? "#fff" : P.pinkSoft, display: "grid", placeItems: "center" }}>
                  <s.Icon size={20} color={P.pink} />
                </span>
                <span style={{ flex: 1 }}>
                  <div style={{ fontFamily: D_FONT, fontSize: 19, fontWeight: 800, letterSpacing: "-0.01em", color: P.ink, display: "flex", alignItems: "center", gap: 8 }}>
                    {s.name}
                    {s.novo && <span style={{ fontSize: 9.5, fontWeight: 800, color: BR.wine, background: BR.yellow, padding: "2px 7px", borderRadius: 99, letterSpacing: "0.04em" }}>NOVO</span>}
                  </div>
                  <div style={{ fontSize: 13, color: P.sub, marginTop: 1 }}>{s.desc}</div>
                  <div style={{ fontSize: 12, color: P.pink, fontWeight: 600, marginTop: 4 }}>{s.price}</div>
                </span>
                {active && <Check size={18} color={P.pink} />}
              </button>
            );
          })}
        </div>
        <ProvaSocial variante="clara" />
      </>
    );

  if (name === "Tema")
    return (
      <>
        <div style={{ textAlign: "center", marginBottom: 20 }}>
          <div style={{ width: 60, height: 60, borderRadius: "50%", background: P.pinkSoft, display: "grid", placeItems: "center", margin: "0 auto 16px" }}>
            <Palette size={26} color={P.pink} />
          </div>
          <h2 style={h2}>Escolha o tema da página</h2>
          <p style={subTxt}>As cores que combinam com vocês</p>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3,1fr)", gap: 10 }}>
          {Object.entries(THEMES).map(([id, t]) => {
            const active = d.theme === id;
            return (
              <button
                key={id}
                onClick={() => setD((s: any) => ({ ...s, theme: id }))}
                style={{ position: "relative", height: 96, borderRadius: 16, padding: 10, cursor: "pointer", background: t.swatch, border: `2px solid ${active ? P.pinkBorder : "transparent"}`, boxShadow: active ? `0 0 0 3px ${P.pinkSoft}` : "0 2px 8px rgba(120,40,90,0.12)", display: "flex", flexDirection: "column", justifyContent: "space-between", overflow: "hidden", transition: "all .18s" }}
              >
                {active && (
                  <span style={{ position: "absolute", top: 7, right: 7, width: 20, height: 20, borderRadius: "50%", background: P.pink, display: "grid", placeItems: "center" }}>
                    <Check size={13} color="#fff" strokeWidth={3} />
                  </span>
                )}
                <div style={{ flex: 1, display: "grid", placeItems: "center" }}>
                  <Heart size={22} color={t.dark ? "rgba(255,255,255,0.9)" : "#f07bad"} fill={t.dark ? "rgba(255,255,255,0.9)" : "#f7c6dc"} />
                </div>
                <div style={{ display: "flex", alignItems: "flex-end", justifyContent: "space-between", gap: 4 }}>
                  <span style={{ fontSize: 10.5, fontWeight: 600, lineHeight: 1.15, textAlign: "left", color: t.dark ? "#fff" : "#5a4a52" }}>{t.name}</span>
                  {t.vip && <span style={{ flexShrink: 0, fontSize: 8, fontWeight: 800, color: "#fff", background: "#ef9f2e", padding: "2px 6px", borderRadius: 99 }}>VIP</span>}
                </div>
              </button>
            );
          })}
        </div>
      </>
    );

  if (name === "Nome")
    return (
      <>
        <Head title="Vamos criar seu presente!" sub="Link, título e a data que marca o início de tudo." />
        <label style={lbl}>
          <span style={lblTxt}>Link da sua página</span>
          <div style={{ display: "flex", alignItems: "center", border: `1.5px solid ${P.cardBorder}`, borderRadius: 12, background: P.card }}>
            <span style={{ padding: "12px 2px 12px 14px", color: P.sub, fontSize: 14, flexShrink: 0, whiteSpace: "nowrap" }}>{DOMINIO}/</span>
            <input
              className="qinput"
              value={d.slug}
              onChange={(e) => setD((s: any) => ({ ...s, slug: limparSlug(e.target.value) }))}
              placeholder="joao-e-maria"
              style={{ flex: 1, minWidth: 0, border: "none", outline: "none", padding: "12px 14px 12px 0", fontSize: 14, background: "transparent", color: P.ink, WebkitTextFillColor: P.ink, fontWeight: 600 }}
            />
          </div>
        </label>
        <SlugHint status={slugStatus} />
        <label style={lbl}>
          <span style={lblTxt}>Título da página</span>
          <input className="qinput" value={d.title} onChange={set("title")} placeholder="Ex: Para o amor da minha vida" style={inp} />
        </label>
        <label style={lbl}>
          <span style={lblTxt}>Quando essa história começou?</span>
          <input className="qinput" type="date" value={d.startDate} onChange={set("startDate")} style={{ ...inp, textAlign: "center", colorScheme: "light", cursor: "pointer" }} />
        </label>
        <Hint>O título aparece no topo da página, e a data alimenta o contador ao vivo.</Hint>
      </>
    );

  if (name === "Mensagem")
    return (
      <>
        <Head title="Escreva sua declaração de amor" sub="As palavras que vão emocionar quem você ama." />
        <button
          onClick={() => setD((s: any) => ({ ...s, message: s.style === "retro" ? DECLARACAO_RETRO : DECLARACAO }))}
          style={{ width: "100%", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, padding: 14, borderRadius: 12, border: "none", cursor: "pointer", color: "#fff", fontSize: 14, fontWeight: 600, background: BR.wine, boxShadow: `0 5px 0 ${BR.pink}`, marginBottom: 14 }}
        >
          <Wand2 size={17} /> Gerar declaração automática
        </button>
        <div style={{ textAlign: "center", fontSize: 12, color: P.sub, marginBottom: 12 }}>ou escreva manualmente</div>
        <textarea className="qinput" rows={6} value={d.message} onChange={set("message")} placeholder="Escreva aqui tudo o que você sente..." style={{ ...inp, resize: "vertical", lineHeight: 1.5 }} />
        <div style={{ textAlign: "right", fontSize: 12, color: P.sub, marginTop: 6 }}>{d.message.length} caracteres</div>
      </>
    );

  if (name === "Fotos") return <FotosStep d={d} setD={setD} />;
  if (name === "Música") return <MusicStep d={d} setD={setD} />;
  if (name === "Timeline") return <TimelineStep d={d} setD={setD} />;

  // ───── Retrospectiva ─────
  if (name === "Casal") return <RetroCasalStep d={d} setD={setD} set={set} slugStatus={slugStatus} />;
  if (name === "Visual") return <RetroCoresStep d={d} setD={setD} slugStatus={slugStatus} />;
  if (name === "Meses") return <RetroMesesStep d={d} setD={setD} />;
  if (name === "Músicas") return <RetroMusicasStep d={d} setD={setD} onPular={onPular} />;
  if (name === "Números") return <RetroNumerosStep d={d} setD={setD} />;
  if (name === "Promessas") return <RetroPromessasStep d={d} setD={setD} />;

  if (name === "Date") {
    const phoneMask = (v: string) => {
      const n = v.replace(/\D/g, "").slice(0, 11);
      if (n.length <= 2) return n.length ? `(${n}` : "";
      if (n.length <= 6) return `(${n.slice(0, 2)}) ${n.slice(2)}`;
      if (n.length <= 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
      return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
    };
    return (
      <>
        <Head title="Configure seu convite" sub="Só o essencial pra enviar seu 'aceita um date?'" />

        <span style={lblTxt}>Escolha o visual do convite</span>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginBottom: 18 }}>
          {(Object.keys(DATE_TEMPLATES) as (keyof typeof DATE_TEMPLATES)[]).map((id) => {
            const t = DATE_TEMPLATES[id];
            const active = (d.dateTemplate ?? "sunset") === id;
            return (
              <button
                key={id}
                onClick={() => setD((s: any) => ({ ...s, dateTemplate: id }))}
                style={{
                  position: "relative",
                  padding: "16px 12px",
                  borderRadius: 16,
                  cursor: "pointer",
                  textAlign: "center",
                  background: t.bg,
                  color: t.text,
                  border: `2px solid ${active ? P.pinkBorder : "transparent"}`,
                  boxShadow: active ? `0 0 0 3px ${P.pinkSoft}` : "0 2px 8px rgba(120,40,90,0.12)",
                  transition: "all .18s",
                }}
              >
                {active && (
                  <span style={{ position: "absolute", top: 7, right: 7, width: 20, height: 20, borderRadius: "50%", background: P.pink, display: "grid", placeItems: "center" }}>
                    <Check size={13} color="#fff" strokeWidth={3} />
                  </span>
                )}
                <div style={{ fontSize: 30, lineHeight: 1 }}>{t.emojiFinal}</div>
                <div style={{ fontSize: 13, fontWeight: 800, marginTop: 8 }}>{t.nome}</div>
                <div style={{ fontSize: 10.5, opacity: 0.85, marginTop: 2, lineHeight: 1.3 }}>{t.descricao}</div>
              </button>
            );
          })}
        </div>

        <label style={lbl}>
          <span style={lblTxt}>Seu WhatsApp (onde chega a resposta)</span>
          <input
            className="qinput"
            value={d.whatsapp ?? ""}
            onChange={(e) => setD((s: any) => ({ ...s, whatsapp: phoneMask(e.target.value) }))}
            placeholder="(41) 99999-9999"
            style={inp}
          />
        </label>
        <label style={lbl}>
          <span style={lblTxt}>Apelido carinhoso (opcional)</span>
          <input className="qinput" value={d.nickname ?? ""} onChange={set("nickname")} placeholder="Ex: gata, amor, princesa" style={inp} />
        </label>
        <label style={lbl}>
          <span style={lblTxt}>Link da página</span>
          <div style={{ display: "flex", alignItems: "center", border: `1.5px solid ${P.cardBorder}`, borderRadius: 12, background: P.card }}>
            <span style={{ padding: "12px 2px 12px 14px", color: P.sub, fontSize: 14, flexShrink: 0, whiteSpace: "nowrap" }}>{DOMINIO}/</span>
            <input
              className="qinput"
              value={d.slug}
              onChange={(e) => setD((s: any) => ({ ...s, slug: limparSlug(e.target.value) }))}
              placeholder="aceita-um-date"
              style={{ flex: 1, minWidth: 0, border: "none", outline: "none", padding: "12px 14px 12px 0", fontSize: 14, background: "transparent", color: P.ink, WebkitTextFillColor: P.ink, fontWeight: 600 }}
            />
          </div>
        </label>
        <SlugHint status={slugStatus} />
        <Hint>A pessoa recebe o convite, aceita, escolhe data/comida/vibe — e a resposta cai direto no seu WhatsApp. 💌</Hint>
      </>
    );
  }

  return <FinalStep d={d} setD={setD} saving={saving} setSaving={setSaving} error={error} setError={setError} onBack={onBack} irPara={irPara} steps={steps} produto={produto} />;
}

function FotosStep({ d, setD }: any) {
  const [envio, setEnvio] = useState({ feitas: 0, total: 0 });
  const [erro, setErro] = useState("");
  // Antes subia uma por vez, sem comprimir (foto de 8 MB no 4G = minutos) e sem
  // aviso de erro. Agora: comprime, sobe 3 por vez, mostra o progresso e tenta
  // de novo sozinho se a internet oscilar.
  const onFiles = async (files: FileList | null) => {
    if (!files?.length || !d.slug) return;
    setErro("");
    const lista = Array.from(files).slice(0, 10 - d.photos.length);
    const { urls, erros } = await enviarVarias(d.slug, (i) => `foto${i + 1}`, lista, (feitas, total) => setEnvio({ feitas, total }));
    const ok = urls.filter(Boolean) as string[];
    setD((s: any) => ({ ...s, photos: [...s.photos, ...ok].slice(0, 10) }));
    if (ok.length) track("classica", "upload_ok");
    if (erros.length) {
      track("classica", "upload_erro");
      setErro(`${erros.length} foto(s) não subiram. ${mensagemErroUpload(erros[0])}`);
    }
    setEnvio({ feitas: 0, total: 0 });
  };
  return (
    <>
      <Head title="Adicione fotos especiais" sub="Os momentos mais marcantes do seu amor." />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontSize: 14, fontWeight: 600, color: P.ink }}>
          <ImageIcon size={17} color={P.pink} /> Fotos
        </span>
        <span style={{ fontSize: 13, color: P.sub }}>{d.photos.length}/10</span>
      </div>
      {!d.slug && <p style={{ color: "#c0392b", fontSize: 13, marginBottom: 10 }}>Volte e defina o link da página antes de subir fotos.</p>}
      {d.photos.length < 10 && (
        <label className="drop" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, padding: "30px 16px", borderRadius: 16, border: `2px dashed ${P.pinkBorder}`, background: "rgba(255,255,255,0.4)", cursor: d.slug ? "pointer" : "not-allowed", opacity: d.slug ? 1 : 0.5, transition: "all .2s" }}>
          <input type="file" accept="image/*" multiple disabled={!d.slug || !!envio.total} onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }} style={{ display: "none" }} />
          <div style={{ width: 46, height: 46, borderRadius: "50%", background: P.pinkSoft, display: "grid", placeItems: "center" }}>
            <Upload size={20} color={P.pink} />
          </div>
          <div style={{ fontSize: 15, fontWeight: 600, color: P.ink }}>Adicionar fotos</div>
          <div style={{ fontSize: 12.5, color: P.sub }}>Escolha várias de uma vez · até 10 (opcional)</div>
        </label>
      )}
      <BarraEnvio feitas={envio.feitas} total={envio.total} />
      {erro && <p style={{ color: "#C0392B", fontSize: 13, marginTop: 8 }}>{erro}</p>}
      {d.photos.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8, marginTop: 14 }}>
          {d.photos.map((p: string, i: number) => (
            <div key={i} style={{ position: "relative", aspectRatio: "1", borderRadius: 10, overflow: "hidden", border: `1px solid ${P.cardBorder}` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              <button
                onClick={() => setD((s: any) => ({ ...s, photos: s.photos.filter((_: any, j: number) => j !== i) }))}
                style={{ position: "absolute", top: 3, right: 3, width: 18, height: 18, borderRadius: "50%", border: "none", background: "rgba(0,0,0,0.55)", color: "#fff", cursor: "pointer", fontSize: 11, lineHeight: 1 }}
              >
                ×
              </button>
            </div>
          ))}
        </div>
      )}
    </>
  );
}

function MusicStep({ d, setD }: any) {
  const [query, setQuery] = useState("");
  const [showSug, setShowSug] = useState(true);
  const link = d.music && /^https?:/i.test(d.music) ? d.music : "";
  const linkType = /youtu\.?be/i.test(link) ? "YouTube" : /spotify/i.test(link) ? "Spotify" : "";
  const q = query.trim().toLowerCase();
  const setMusic = (v: string) => setD((s: any) => ({ ...s, music: v }));

  return (
    <>
      <Head title="A música de vocês" sub="Busque a trilha sonora do casal." />
      <div style={{ display: "grid", placeItems: "center", marginBottom: 18 }}>
        <Music size={30} color={P.pink} />
      </div>
      <div style={{ display: "flex", alignItems: "center", gap: 8, border: `1.5px solid ${P.cardBorder}`, borderRadius: 12, background: "#fff", padding: "0 12px", marginBottom: 18 }}>
        <Search size={16} color={P.sub} />
        <input className="qinput" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar música..." style={{ flex: 1, border: "none", outline: "none", padding: "12px 0", fontSize: 14, background: "transparent" }} />
      </div>

      <div style={{ textAlign: "center", fontSize: 12, color: P.sub, margin: "0 0 12px" }}>ou cole um link</div>
      <input
        className="qinput"
        value={link}
        onChange={(e) => setMusic(e.target.value)}
        placeholder="https://open.spotify.com/track/…"
        style={{ ...inp, borderColor: linkType ? "#1F9D72" : P.cardBorder, boxShadow: linkType ? "0 0 0 3px rgba(63,174,143,0.14)" : "none" }}
      />
      {linkType && (
        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: 12.5, color: "#1F9D72", marginTop: 8 }}>
          <Check size={14} /> Música do {linkType} adicionada!
        </div>
      )}

      <button onClick={() => setShowSug((s) => !s)} style={{ width: "100%", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 18, padding: 11, borderRadius: 12, border: `1px solid ${P.cardBorder}`, background: "#fff", cursor: "pointer", fontSize: 13.5, fontWeight: 500, color: P.ink }}>
        <Sparkles size={15} color={P.gold} /> {showSug ? "Ocultar sugestões" : "Ver sugestões"} {showSug ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
      </button>

      {showSug && (
        <div style={{ marginTop: 16, padding: 14, borderRadius: 14, background: "rgba(255,255,255,0.5)", border: `1px solid ${P.cardBorder}` }}>
          {SUGGESTIONS.map((group) => {
            const songs = q ? group.songs.filter((s) => s.toLowerCase().includes(q)) : group.songs;
            if (!songs.length) return null;
            return (
              <div key={group.cat} style={{ marginBottom: 14 }}>
                <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", color: P.sub, marginBottom: 8 }}>{group.cat}</div>
                <div style={{ display: "grid", gap: 6 }}>
                  {songs.map((song) => {
                    const active = d.music === song;
                    return (
                      <button
                        key={song}
                        onClick={() => setMusic(song)}
                        style={{ display: "flex", alignItems: "center", gap: 9, textAlign: "left", padding: "10px 14px", borderRadius: 99, cursor: "pointer", fontSize: 13.5, fontWeight: active ? 600 : 400, border: "none", color: active ? "#fff" : P.ink, background: active ? P.pink : "transparent" }}
                      >
                        <Music size={14} color={active ? "#fff" : P.pink} /> {song}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}

function TimelineStep({ d, setD }: any) {
  const moments: CoupleMoment[] = d.moments ?? [];
  const add = () => setD((s: any) => ({ ...s, moments: [...s.moments, { date: "", icon: "amor", title: "", desc: "" }] }));
  const remove = (i: number) => setD((s: any) => ({ ...s, moments: s.moments.filter((_: any, j: number) => j !== i) }));
  const update = (i: number, patch: Partial<CoupleMoment>) =>
    setD((s: any) => ({ ...s, moments: s.moments.map((m: CoupleMoment, j: number) => (j === i ? { ...m, ...patch } : m)) }));

  const setPhoto = async (i: number, file?: File) => {
    if (!file || !d.slug) return;
    try {
      update(i, { photo: await uploadTo(d.slug, `momento${i + 1}`, file) });
    } catch (e) {
      alert(mensagemErroUpload(e));
    }
  };

  return (
    <>
      <div style={{ textAlign: "center", marginBottom: 10 }}>
        <h2 style={h2}>Linha do Tempo</h2>
        <p style={subTxt}>Conte os momentos especiais da história de vocês.</p>
        <div style={{ width: 58, height: 58, borderRadius: "50%", background: P.pinkSoft, display: "grid", placeItems: "center", margin: "16px auto 10px" }}>
          <Calendar size={24} color={P.pink} />
        </div>
        <p style={{ fontSize: 13, color: P.sub, margin: 0 }}>Adicione momentos especiais (opcional)</p>
      </div>

      {moments.map((m, i) => (
        <div key={i} style={{ marginTop: 16, padding: 16, borderRadius: 16, background: "#fff", border: `1px solid ${P.cardBorder}` }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: P.pink }}>Momento {i + 1}</span>
            <button onClick={() => remove(i)} style={{ background: "none", border: "none", cursor: "pointer", color: P.sub }}>
              <Trash2 size={16} />
            </button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)", gap: 10, marginBottom: 4 }}>
            <label style={{ minWidth: 0 }}>
              <span style={lblTxt}>Data</span>
              <input type="date" className="qinput" value={m.date} onChange={(e) => update(i, { date: e.target.value })} style={{ ...inp, padding: "10px", colorScheme: "light" }} />
            </label>
            <label style={{ flex: 1 }}>
              <span style={lblTxt}>Ícone</span>
              <select className="qinput" value={m.icon} onChange={(e) => update(i, { icon: e.target.value })} style={{ ...inp, padding: "10px", cursor: "pointer" }}>
                {MOMENT_ICONS.map((ic) => (
                  <option key={ic.id} value={ic.id}>{ic.label}</option>
                ))}
              </select>
            </label>
          </div>
          <label style={lbl}>
            <span style={lblTxt}>Título</span>
            <input className="qinput" value={m.title} onChange={(e) => update(i, { title: e.target.value })} placeholder="Ex: primeira viagem" style={inp} />
          </label>
          <label style={lbl}>
            <span style={lblTxt}>Descrição (opcional)</span>
            <textarea className="qinput" rows={2} value={m.desc ?? ""} onChange={(e) => update(i, { desc: e.target.value })} placeholder="Conte o que aconteceu…" style={{ ...inp, resize: "vertical" }} />
          </label>
          {m.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={m.photo} alt="" style={{ width: 90, height: 90, borderRadius: 10, objectFit: "cover", border: `1px solid ${P.cardBorder}` }} />
          ) : (
            <label className="drop" style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 14px", borderRadius: 10, border: `1.5px dashed ${P.pinkBorder}`, cursor: "pointer", fontSize: 13, color: P.pink }}>
              <input type="file" accept="image/*" onChange={(e) => setPhoto(i, e.target.files?.[0])} style={{ display: "none" }} />
              <Upload size={15} /> Adicionar foto
            </label>
          )}
        </div>
      ))}

      <button onClick={add} style={{ width: "100%", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 16, padding: 13, borderRadius: 12, border: `1.5px dashed ${P.pinkBorder}`, background: "transparent", cursor: "pointer", fontSize: 14, fontWeight: 500, color: P.ink }}>
        <Plus size={16} color={P.pink} /> Adicionar momento
      </button>
    </>
  );
}

const PLANS = [
  { id: "1dia" as const, name: "1 Dia", tag: "24 horas de amor", from: "R$ 49,90", price: "R$ 24,90", save: "R$ 25", crown: false, best: false, feats: ["10 fotos dos melhores momentos", "Contador de tempo juntos", "Sua declaração de amor", "Link exclusivo para compartilhar"] },
  { id: "eterno" as const, name: "Plano Eterno", tag: "Para sempre, como o seu amor", from: "R$ 79,90", price: "R$ 39,90", save: "R$ 40", crown: true, best: true, feats: ["Fotos ilimitadas", "Tudo do plano 1 Dia", "Livro de visitas para amigos", "Nunca expira"] },
];

function FinalStep({ d, setD, saving, setSaving, error, setError, onBack, irPara, steps, produto }: any) {
  const [phase, setPhase] = useState(0); // 0 conta · 1 planos
  const [showPass, setShowPass] = useState(false);
  const [plan, setPlan] = useState<"1dia" | "eterno">("eterno");
  const [astral, setAstral] = useState(false);
  const [qrOn, setQrOn] = useState(false);
  const [qrStyle, setQrStyle] = useState<"romantico" | "juntos">("romantico");
  const [planoRetro, setPlanoRetro] = useState<PlanoRetro>("completa");

  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.buyerEmail);
  const phoneOk = d.buyerPhone.replace(/\D/g, "").length >= 10;
  const contaOk = d.buyerName.trim() !== "" && emailOk && phoneOk;
  const total = PRICES[plan] + (astral ? PRICES.astral : 0) + (qrOn ? PRICES.qr : 0);

  const phoneMask = (v: string) => {
    const n = v.replace(/\D/g, "").slice(0, 11);
    if (n.length <= 2) return n.length ? `(${n}` : "";
    if (n.length <= 6) return `(${n.slice(0, 2)}) ${n.slice(2)}`;
    if (n.length <= 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
    return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
  };

  const onQrPhoto = async (file?: File) => {
    if (!file || !d.slug) return;
    try {
      const url = await uploadTo(d.slug, "qr", file);
      setD((s: any) => ({ ...s, qrPhoto: url }));
    } catch (e) {
      setError(mensagemErroUpload(e));
    }
  };

  const finish = async () => {
    setError("");
    setSaving(true);
    // o link nunca termina em hífen (ex.: "joao-" enquanto a pessoa digitava)
    const dd = { ...d, slug: d.slug.replace(/-+$/, "") };
    guardarMeuSlug(dd.slug);
    track(produto, "checkout", { unico: true });
    try {
      if (dd.style === "retro") {
        await setDoc(doc(db, "pages", dd.slug), {
          ...dd,
          title: `${(dd.retroNameA ?? "").trim()} & ${(dd.retroNameB ?? "").trim()} · ${dd.retroYear}`,
          plan: "retro",
          astral: false,
          retroPlano: planoRetro,
          // a Completa já vem com QR; no Essencial é adicional
          qrStyle: planoRetro === "completa" || qrOn ? "juntos" : "simples",
          qrPhoto: dd.retroCover || dd.qrPhoto || "",
          qrPaid: false, // só o webhook confirma
          status: "pendente",
          createdAt: Date.now(),
          paidAt: null,
        });
        const chave = planoRetro === "completa" ? "retro" : qrOn ? "retro-essencial-qr" : "retro-essencial";
        track(produto, `plano_${planoRetro}${planoRetro === "essencial" && qrOn ? "_qr" : ""}`, { unico: true });
        window.location.href = checkoutUrl(CHECKOUT[chave], dd);
        return;
      }
      if (dd.style === "date") {
        await setDoc(doc(db, "pages", dd.slug), {
          ...dd,
          plan: "date",
          astral: false,
          qrStyle: "simples",
          qrPaid: false,
          status: "pendente",
          createdAt: Date.now(),
          paidAt: null,
        });
        window.location.href = checkoutUrl(CHECKOUT["date"], dd);
        return;
      }
      await setDoc(doc(db, "pages", dd.slug), {
        ...dd,
        plan,
        astral,
        qrStyle: qrOn ? qrStyle : "simples",
        qrPaid: false, // só o webhook confirma
        status: "pendente",
        createdAt: Date.now(),
        paidAt: null,
      });
      const key = [plan, astral && "astral", qrOn && "qr"].filter(Boolean).join("-");
      window.location.href = checkoutUrl(CHECKOUT[key], dd);
    } catch (err) {
      console.error(err);
      setError("Não foi possível salvar. Tente novamente.");
      setSaving(false);
    }
  };

  const bigBtn = (label: string, onClick: () => void, disabled?: boolean) => (
    <button
      onClick={onClick}
      disabled={disabled}
      style={{ width: "100%", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 18, padding: 15, borderRadius: 14, border: "none", cursor: disabled ? "default" : "pointer", fontSize: 15, fontWeight: 600, color: "#fff", opacity: disabled ? 0.5 : 1, background: P.pink, boxShadow: disabled ? "none" : STICKER }}
    >
      {label} <ArrowRight size={17} />
    </button>
  );

  // FASE 0 — conta
  if (phase === 0)
    return (
      <>
        <Head title="Último passo!" sub="Seus dados para receber o presente." />
        {steps && irPara && <Pendencias steps={steps} d={d} onGo={irPara} />}
        <div style={{ width: 58, height: 58, borderRadius: "50%", background: P.pinkSoft, display: "grid", placeItems: "center", margin: "0 auto 18px" }}>
          <Heart size={26} color={P.pink} fill={P.pink} />
        </div>
        <input className="qinput" value={d.buyerName} onChange={(e) => setD((s: any) => ({ ...s, buyerName: e.target.value }))} placeholder="Seu nome" style={{ ...inp, marginBottom: 14 }} />
        <input className="qinput" type="email" value={d.buyerEmail} onChange={(e) => setD((s: any) => ({ ...s, buyerEmail: e.target.value }))} placeholder="seu@email.com" style={{ ...inp, borderColor: emailOk ? "#1F9D72" : P.cardBorder }} />
        {emailOk && <div style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: 12, color: "#1F9D72", margin: "6px 0 8px" }}><Check size={13} /> Email válido!</div>}
        <input className="qinput" value={d.buyerPhone} onChange={(e) => setD((s: any) => ({ ...s, buyerPhone: phoneMask(e.target.value) }))} placeholder="(41) 99999-9999" style={{ ...inp, marginTop: 8 }} />
        {bigBtn("Continuar", () => setPhase(1), !contaOk)}
        <button onClick={onBack} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "none", border: "none", color: P.sub, fontSize: 14, cursor: "pointer", marginTop: 12 }}>
          <ArrowLeft size={15} /> Voltar
        </button>
      </>
    );

  // FASE 1 — retrospectiva: produto único
  if (d.style === "retro") return <RetroCheckout d={d} saving={saving} error={error} finish={finish} onBack={() => setPhase(0)} bigBtn={bigBtn} qrOn={qrOn} setQrOn={setQrOn} plano={planoRetro} setPlano={setPlanoRetro} setD={setD} />;

  // FASE 1 — planos + addons (ou confirmação simples, se for o estilo Date)
  if (d.style === "date") {
    // A confirmação usa o sotaque do template que a pessoa escolheu (laranja ou
    // roxo) — assim a tela de pagamento parece a continuação do produto que ela
    // acabou de montar, e não uma tela genérica.
    const TD = DATE_TEMPLATES[(d.dateTemplate as DateTemplateId) ?? "sunset"] ?? DATE_TEMPLATES.sunset;
    const entrega = [
      { Icon: Zap, t: "Liberação na hora", d: "Assim que o pagamento cair, seu convite fica no ar." },
      { Icon: Mail, t: "Link no seu e-mail", d: "Você recebe o link pronto pra copiar e guardar." },
      { Icon: Send, t: "É só mandar", d: "Cole no WhatsApp ou Instagram e espere a resposta." },
    ];

    return (
      <>
        <div style={{ textAlign: "center" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/date/penguin-flower.png"
            alt=""
            width={120}
            height={120}
            style={{ objectFit: "contain", display: "block", margin: "0 auto" }}
          />
          <h2 style={{ ...h2, textAlign: "center", marginTop: 6 }}>Seu convite está pronto!</h2>
          <p style={{ ...subTxt, textAlign: "center" }}>Falta só liberar pra mandar pra pessoa.</p>
        </div>

        {/* como recebe */}
        <div style={{ display: "grid", gap: 12, marginTop: 22 }}>
          {entrega.map((e) => (
            <div key={e.t} style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
              <span
                style={{
                  flexShrink: 0,
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: TD.accentSoft,
                  display: "grid",
                  placeItems: "center",
                }}
              >
                <e.Icon size={16} color={TD.accent} />
              </span>
              <span>
                <div style={{ fontSize: 14, fontWeight: 700, color: P.ink }}>{e.t}</div>
                <div style={{ fontSize: 12.5, color: P.sub, lineHeight: 1.45, marginTop: 1 }}>{e.d}</div>
              </span>
            </div>
          ))}
        </div>

        {/* preço */}
        <div
          style={{
            marginTop: 24,
            padding: "22px 20px 20px",
            borderRadius: 20,
            textAlign: "center",
            background: TD.bg,
            border: `1px solid ${TD.cardBorder}`,
            boxShadow: `0 14px 32px -16px ${TD.accent}`,
            position: "relative",
            overflow: "hidden",
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 1.6, color: TD.muted }}>PAGAMENTO ÚNICO</div>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 9, marginTop: 6 }}>
            <span style={{ fontSize: 15, color: TD.muted, textDecoration: "line-through" }}>{fmtBRL(PRECO_CHEIO_DATE)}</span>
            <span style={{ fontSize: 11, fontWeight: 800, color: "#fff", background: "rgba(0,0,0,.28)", padding: "3px 9px", borderRadius: 99 }}>
              -50%
            </span>
          </div>
          <div
            style={{
              fontFamily: "'Bricolage Grotesque', Inter, sans-serif",
              fontSize: 46,
              fontWeight: 700,
              color: TD.text,
              lineHeight: 1.05,
              margin: "2px 0 4px",
              textShadow: "0 2px 0 rgba(0,0,0,.18)",
            }}
          >
            {fmtBRL(PRICES.date)}
          </div>
          <div style={{ fontSize: 12.5, color: TD.muted }}>sem mensalidade · o link é seu</div>

          <div style={{ height: 1, background: TD.cardBorder, margin: "16px 0 14px" }} />

          <div style={{ display: "grid", gap: 8, textAlign: "left" }}>
            {["Convite interativo completo", "Resposta direto no seu WhatsApp", "Funciona em qualquer celular"].map((f) => (
              <div key={f} style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 13, color: TD.text }}>
                <Check size={14} color={TD.accent} strokeWidth={3} />
                {f}
              </div>
            ))}
          </div>
        </div>

        <div style={{ display: "flex", justifyContent: "center", gap: 16, marginTop: 14, fontSize: 11.5, color: P.sub }}>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <ShieldCheck size={14} color="#1F9D72" /> Pagamento seguro
          </span>
          <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
            <Zap size={14} color="#e0a53a" /> Liberação instantânea
          </span>
        </div>

        {error && <p style={{ color: "#c0392b", fontSize: 13, textAlign: "center", marginTop: 10 }}>{error}</p>}
        {bigBtn(saving ? "Salvando..." : "Quero meu convite", finish, saving)}
      <Suporte mensagem="Oi! Tô fazendo o convite de date e fiquei com uma dúvida 💛" />
        <div style={{ textAlign: "center" }}>
          <button
            onClick={() => setPhase(0)}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "none", border: "none", color: P.sub, fontSize: 14, cursor: "pointer", marginTop: 14 }}
          >
            <ArrowLeft size={15} /> Voltar
          </button>
        </div>
      </>
    );
  }

  return (
    <>
      <h2 style={{ ...h2, textAlign: "center" }}>
        Você está a um passo de fazer <span style={{ color: P.pink }}>{d.title || "quem você ama"}</span> chorar de emoção
      </h2>
      <div style={{ textAlign: "center", fontSize: 13, color: P.ink, margin: "12px 0 20px", display: "flex", justifyContent: "center", gap: 6 }}>
        <Star size={14} color={P.pink} fill={P.pink} /> Mais de <b style={{ color: P.pink }}>2.847 casais</b> já emocionaram quem amam
      </div>

      <div style={{ display: "grid", gap: 16 }}>
        {PLANS.map((pl) => {
          const active = plan === pl.id;
          return (
            <button
              key={pl.id}
              onClick={() => setPlan(pl.id)}
              style={{ position: "relative", textAlign: "left", padding: "20px 18px 18px", borderRadius: 20, cursor: "pointer", transition: "all .2s", transform: active ? "translateY(-2px)" : "none", background: pl.best ? "linear-gradient(180deg,#fff,#FFF4F7)" : "#fff", border: `2px solid ${active ? P.pinkBorder : pl.best ? "#FFD9E4" : P.cardBorder}`, boxShadow: pl.best ? STICKER : active ? `0 0 0 3px ${P.pinkSoft}` : "0 2px 10px rgba(120,40,90,0.06)" }}
            >
              {pl.best && (
                <span style={{ position: "absolute", top: -12, left: "50%", transform: "translateX(-50%)", fontSize: 10, fontWeight: 800, color: "#fff", background: BR.wine, padding: "5px 16px", borderRadius: 99, whiteSpace: "nowrap", boxShadow: "none" }}>
                  💕 MAIS ESCOLHIDO
                </span>
              )}
              <span style={{ position: "absolute", top: 18, right: 16, width: 24, height: 24, borderRadius: "50%", border: `2px solid ${active ? P.pink : "#E7C9D6"}`, background: active ? P.pink : "transparent", display: "grid", placeItems: "center" }}>
                {active && <Check size={14} color="#fff" strokeWidth={3} />}
              </span>

              <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: pl.best ? 10 : 0 }}>
                {pl.crown ? (
                  <span style={{ width: 34, height: 34, borderRadius: 10, background: "linear-gradient(135deg,#f2c76a,#e0a53a)", display: "grid", placeItems: "center", boxShadow: "0 4px 10px rgba(224,165,58,0.4)" }}>
                    <Crown size={18} color="#fff" fill="#fff" />
                  </span>
                ) : (
                  <span style={{ width: 34, height: 34, borderRadius: 10, background: P.pinkSoft, display: "grid", placeItems: "center" }}>
                    <Heart size={17} color={P.pink} fill={P.pink} />
                  </span>
                )}
                <div>
                  <div style={{ fontSize: 17, fontWeight: 700, color: P.ink, lineHeight: 1.1 }}>{pl.name}</div>
                  <div style={{ fontSize: 12, color: P.sub }}>{pl.tag}</div>
                </div>
              </div>

              <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 14, flexWrap: "wrap" }}>
                <span style={{ fontSize: 14, color: "#B79AB8", textDecoration: "line-through" }}>{pl.from}</span>
                <span style={{ fontSize: 11, fontWeight: 700, color: "#1F9D72", background: "#FFE7A8", padding: "2px 7px", borderRadius: 6 }}>-50%</span>
                <span style={{ fontSize: 11, fontWeight: 700, color: P.pink, background: P.pinkSoft, padding: "2px 8px", borderRadius: 99 }}>Economize {pl.save}</span>
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 6, marginTop: 4 }}>
                <span style={{ fontSize: 13, color: P.sub }}>por</span>
                <span style={{ fontSize: 34, fontWeight: 700, color: P.ink, fontFamily: "'Bricolage Grotesque', Inter, sans-serif" }}>{pl.price}</span>
              </div>

              <div style={{ height: 1, background: pl.best ? "#F3D3E0" : P.cardBorder, margin: "14px 0" }} />
              <div style={{ display: "grid", gap: 9 }}>
                {pl.feats.map((f) => (
                  <div key={f} style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 13, color: P.ink }}>
                    <span style={{ flexShrink: 0, width: 18, height: 18, borderRadius: "50%", background: P.pinkSoft, display: "grid", placeItems: "center" }}>
                      <Check size={11} color={P.pink} strokeWidth={3} />
                    </span>
                    {f}
                  </div>
                ))}
              </div>
            </button>
          );
        })}
      </div>

      {/* ADDONS */}
      <ToggleCard active={astral} onClick={() => setAstral((a) => !a)} icon="✨" title="Mapa Estelar (+R$ 10,00)" desc="Uma constelação única gerada a partir da sua data." />
      <ToggleCard active={qrOn} onClick={() => setQrOn((q) => !q)} icon="📱" title="QR Code Personalizado (+R$ 4,90)" desc="Perfeito pra imprimir num cartão e dar de presente." mb={qrOn ? 10 : 16} />

      {qrOn && (
        <div style={{ marginBottom: 16 }}>
          <div style={{ display: "flex", gap: 8, marginBottom: 10 }}>
            {(["romantico", "juntos"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setQrStyle(s)}
                style={{ flex: 1, padding: "10px 8px", borderRadius: 10, cursor: "pointer", fontSize: 12.5, fontWeight: 600, border: qrStyle === s ? `2px solid ${P.pinkBorder}` : `1px solid ${P.cardBorder}`, background: qrStyle === s ? P.pinkSoft : "#fff", color: P.ink }}
              >
                {s === "romantico" ? "Romântico" : "Juntos para Sempre"}
              </button>
            ))}
          </div>
          <label className="drop" style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "9px 12px", borderRadius: 10, border: `1.5px dashed ${P.pinkBorder}`, fontSize: 12.5, color: P.pink, cursor: "pointer" }}>
            <input type="file" accept="image/*" onChange={(e) => onQrPhoto(e.target.files?.[0])} style={{ display: "none" }} />
            <Upload size={14} /> {d.qrPhoto ? "Trocar foto do QR" : "Adicionar foto pro centro do QR"}
          </label>
        </div>
      )}

      <div style={{ padding: "14px 16px", borderRadius: 12, background: P.pinkSoft, border: `1px solid ${P.cardBorder}`, fontSize: 15, marginBottom: 8 }}>
        Total: <b style={{ color: P.pink }}>{fmtBRL(total)}</b>
      </div>

      <div style={{ display: "flex", justifyContent: "center", flexWrap: "wrap", gap: 16, margin: "14px 0", fontSize: 11.5, color: P.sub }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><ShieldCheck size={14} color="#1F9D72" /> Pagamento 100% seguro</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><Zap size={14} color="#e0a53a" /> Liberação instantânea</span>
      </div>

      {error && <p style={{ color: "#c0392b", fontSize: 13, textAlign: "center" }}>{error}</p>}
      {bigBtn(saving ? "Salvando..." : "Ir para o pagamento", finish, saving)}
      <Suporte mensagem="Oi! Tô fazendo a página de amor e fiquei com uma dúvida 💛" />
      <button onClick={() => setPhase(0)} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "none", border: "none", color: P.sub, fontSize: 14, cursor: "pointer", marginTop: 12 }}>
        <ArrowLeft size={15} /> Voltar
      </button>
    </>
  );
}

// ───────────────── Retrospectiva do Casal — etapas ─────────────────
// Traduz o erro do Firebase Storage pra algo que a pessoa (e você, no suporte)
// entenda — e manda o detalhe completo pro console do navegador.
function mensagemErroUpload(e: unknown) {
  const err = e as { code?: string; message?: string; customData?: { serverResponse?: string } };
  console.error("[upload] falhou:", err?.code, err?.message, err?.customData?.serverResponse);
  const raw = `${err?.code ?? ""} ${err?.message ?? ""} ${err?.customData?.serverResponse ?? ""}`;
  if (/Spark|402|billing|Blaze/i.test(raw)) return "O envio de fotos está desligado no servidor agora. Tente de novo mais tarde. (código: plano do Storage)";
  if (/unauthorized|403|permission/i.test(raw)) return `O servidor recusou a foto. Tente outra foto em JPG. (código: ${err?.code ?? "403"})`;
  if (/canceled/i.test(raw)) return "Envio cancelado.";
  if (/retry-limit|network|offline/i.test(raw)) return "A internet caiu no meio do envio. Tente de novo.";
  return `Não deu pra enviar essa foto. Tente de novo. (código: ${err?.code ?? "desconhecido"})`;
}

// Link gerado pelos nomes ("maria-e-joao"). Se já for de alguém, tenta com o
// ano e depois com um número, sem a pessoa precisar pensar nisso.
function candidatosSlug(a: string, b: string, ano: number) {
  const base = limparSlug(`${a.trim()}-e-${b.trim()}`).replace(/-+$/, "").slice(0, 30);
  if (!a.trim() || !b.trim() || base.length < 3) return [];
  return [base, `${base}-${ano}`, ...Array.from({ length: 8 }, (_, i) => `${base}-${ano}-${i + 2}`)];
}

function RetroCasalStep({ d, setD, set, slugStatus }: any) {
  const [editando, setEditando] = useState(false);
  const cands = candidatosSlug(d.retroNameA ?? "", d.retroNameB ?? "", Number(d.retroYear) || new Date().getFullYear());
  const chave = cands.join("|");
  const primeira = useRef(true);
  // nomes mudaram → link novo (a não ser que a pessoa tenha escolhido o dela)
  useEffect(() => {
    if (primeira.current) {
      primeira.current = false;
      // rascunho antigo com link escolhido à mão: respeita
      if (d.slug && !d.slugManual && !cands.includes(d.slug)) {
        setD((s: any) => ({ ...s, slugManual: true }));
        return;
      }
    }
    if (d.slugManual || !cands.length || cands.includes(d.slug)) return;
    setD((s: any) => ({ ...s, slug: cands[0] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chave]);
  // link já é de outra pessoa → próxima opção
  useEffect(() => {
    if (d.slugManual || slugStatus !== "taken") return;
    const i = cands.indexOf(d.slug);
    if (i >= 0 && i < cands.length - 1) setD((s: any) => ({ ...s, slug: cands[i + 1] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slugStatus, d.slug, d.slugManual]);

  const procurando = !d.slugManual && (slugStatus === "checking" || slugStatus === "taken");
  return (
    <>
      <Head title="A retrospectiva de vocês" sub="Só os dois nomes e desde quando essa história existe." />
      <div style={{ display: "flex", gap: 10 }}>
        <label style={{ ...lbl, flex: 1, minWidth: 0 }}>
          <span style={lblTxt}>Nome de quem vai receber</span>
          <input className="qinput" value={d.retroNameA ?? ""} onChange={set("retroNameA")} placeholder="Maria" maxLength={20} autoFocus style={inp} />
        </label>
        <label style={{ ...lbl, flex: 1, minWidth: 0 }}>
          <span style={lblTxt}>Seu nome</span>
          <input className="qinput" value={d.retroNameB ?? ""} onChange={set("retroNameB")} placeholder="João" maxLength={20} style={inp} />
        </label>
      </div>

      <label style={lbl}>
        <span style={lblTxt}>Quando vocês começaram?</span>
        <input className="qinput" type="date" value={d.startDate} max={new Date().toISOString().slice(0, 10)} onChange={set("startDate")} style={{ ...inp, textAlign: "center", colorScheme: "light", cursor: "pointer" }} />
      </label>
      <Hint>A data vira o contador de “dias juntos” do ano, a parte que mais emociona.</Hint>

      {d.slug && !editando && (
        <div style={{ marginTop: 18, padding: "10px 14px", borderRadius: 12, background: "rgba(255,255,255,.7)", border: `1px solid ${P.cardBorder}`, fontSize: 13, color: P.sub, display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>
            Link: <b style={{ color: P.ink }}>{DOMINIO}/{d.slug}</b>
            {procurando ? " · conferindo…" : slugStatus === "ok" ? " ✓" : ""}
          </span>
          <button onClick={() => setEditando(true)} style={{ background: "none", border: "none", color: P.pink, fontWeight: 600, fontSize: 13, cursor: "pointer", padding: 0 }}>
            trocar
          </button>
        </div>
      )}
      {editando && (
        <div style={{ marginTop: 18 }}>
          <label style={lbl}>
            <span style={lblTxt}>Link da retrospectiva</span>
            <div style={{ display: "flex", alignItems: "center", border: `1.5px solid ${slugStatus === "taken" ? "#C0392B" : P.cardBorder}`, borderRadius: 12, background: P.card }}>
              <span style={{ padding: "12px 2px 12px 14px", color: P.sub, fontSize: 14, flexShrink: 0, whiteSpace: "nowrap" }}>{DOMINIO}/</span>
              <input
                className="qinput"
                value={d.slug}
                onChange={(e) => setD((s: any) => ({ ...s, slug: limparSlug(e.target.value), slugManual: true }))}
                autoCapitalize="none"
                autoCorrect="off"
                autoFocus
                style={{ flex: 1, minWidth: 0, border: "none", outline: "none", padding: "12px 14px 12px 0", fontSize: 14, background: "transparent", color: P.ink, WebkitTextFillColor: P.ink, fontWeight: 600 }}
              />
            </div>
          </label>
          <SlugHint status={slugStatus} />
        </div>
      )}
    </>
  );
}
function RetroCoresStep({ d, setD, slugStatus }: any) {
  const anoAtual = new Date().getFullYear();
  const [enviando, setEnviando] = useState(false);
  const [erroFoto, setErroFoto] = useState("");
  const podeFoto = slugLivre(slugStatus) && !!d.slug;
  const onCover = async (file?: File) => {
    if (!file || !podeFoto) return;
    setErroFoto("");
    setEnviando(true);
    try {
      const url = await uploadTo(d.slug, "capa", file);
      setD((s: any) => ({ ...s, retroCover: url }));
      track("retro", "upload_ok");
    } catch (e) {
      setErroFoto(mensagemErroUpload(e));
      track("retro", "upload_erro");
    } finally {
      setEnviando(false);
    }
  };
  const card = (id: string, active: boolean, swatch: React.ReactNode, nome: string, desc?: string) => (
    <button
      key={id}
      onClick={() => setD((s: any) => ({ ...s, theme: id }))}
      style={{ display: "flex", alignItems: "center", gap: 14, padding: 12, borderRadius: 16, cursor: "pointer", textAlign: "left", background: active ? P.pinkSoft : P.card, border: `1.5px solid ${active ? P.pinkBorder : P.cardBorder}` }}
    >
      {swatch}
      <span style={{ flex: 1 }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: P.ink }}>{nome}</div>
        {desc && <div style={{ fontSize: 12.5, color: P.sub, marginTop: 2 }}>{desc}</div>}
      </span>
      {active && <Check size={18} color={P.pink} />}
    </button>
  );
  return (
    <>
      <Head title="Último toque: capa e visual" sub="A foto que abre a retrospectiva e o jeito que ela aparece pra pessoa." />
      <span style={lblTxt}>Foto de capa (opcional, aparece logo na abertura)</span>
      <div style={{ display: "flex", gap: 14, alignItems: "center", marginBottom: 16 }}>
        {d.retroCover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={d.retroCover} alt="" style={{ width: 88, height: 110, objectFit: "cover", borderRadius: 10, border: "4px solid #fff", boxShadow: "0 4px 12px rgba(0,0,0,.15)", transform: "rotate(-3deg)" }} />
        ) : (
          <div style={{ width: 88, height: 110, borderRadius: 10, border: `2px dashed ${P.pinkBorder}`, display: "grid", placeItems: "center", background: "rgba(255,255,255,.5)", flexShrink: 0 }}>
            <ImageIcon size={22} color={P.pink} />
          </div>
        )}
        <div style={{ flex: 1 }}>
          <label className="drop" style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 14px", borderRadius: 10, border: `1.5px dashed ${P.pinkBorder}`, cursor: podeFoto ? "pointer" : "not-allowed", fontSize: 13.5, color: P.pink, opacity: podeFoto ? 1 : 0.5, background: "#fff" }}>
            <input type="file" accept="image/*" disabled={!podeFoto || enviando} onChange={(e) => { onCover(e.target.files?.[0]); e.target.value = ""; }} style={{ display: "none" }} />
            <Upload size={15} /> {enviando ? "Enviando…" : d.retroCover ? "Trocar foto" : "Escolher foto"}
          </label>
          <div style={{ fontSize: 12, color: P.sub, marginTop: 6, lineHeight: 1.4 }}>
            {podeFoto ? "Uma foto de vocês dois, de preferência em pé (vertical). Sem capa, a primeira foto dos meses entra no lugar." : "Preencha os nomes na etapa do casal pra liberar o envio."}
          </div>
          {erroFoto && <div style={{ fontSize: 12.5, color: "#C0392B", marginTop: 6 }}>{erroFoto}</div>}
        </div>
      </div>
      <label style={{ ...lbl, marginBottom: 18 }}>
        <span style={lblTxt}>Ano da retrospectiva</span>
        <select className="qinput" value={d.retroYear} onChange={(e) => setD((s: any) => ({ ...s, retroYear: Number(e.target.value) }))} style={{ ...inp, cursor: "pointer" }}>
          {[anoAtual, anoAtual - 1].map((y) => (
            <option key={y} value={y}>{y}</option>
          ))}
        </select>
      </label>
      <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", color: P.sub, margin: "0 0 8px" }}>ESPECIAL DE NATAL</div>
      <div style={{ display: "grid", gap: 10, marginBottom: 18 }}>
        {Object.entries(SCRAP_THEMES).filter(([id]) => id.startsWith("natal-")).map(([id, t]) =>
          card(id, d.theme === id, <span style={{ width: 66, height: 46, borderRadius: 8, background: t.preview, flexShrink: 0, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.08)" }} />, t.name, t.desc)
        )}
        {d.theme === "natal-vermelho" && <PalavraSecretaInput d={d} setD={setD} />}
      </div>
      <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", color: P.sub, margin: "0 0 8px" }}>COLAGEM</div>
      <div style={{ display: "grid", gap: 10 }}>
        {Object.entries(SCRAP_THEMES).filter(([id]) => !id.startsWith("premium-") && !id.startsWith("natal-")).map(([id, t]) =>
          card(id, d.theme === id, <span style={{ width: 66, height: 46, borderRadius: 8, background: t.preview, flexShrink: 0, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.08)" }} />, t.name, t.desc)
        )}
      </div>
      <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", color: P.sub, margin: "18px 0 8px" }}>NOVOS · AQUARELA E DOURADO</div>
      <div style={{ display: "grid", gap: 10 }}>
        {Object.entries(SCRAP_THEMES).filter(([id]) => id.startsWith("premium-")).map(([id, t]) =>
          card(id, d.theme === id, <span style={{ width: 66, height: 46, borderRadius: 8, background: t.preview, flexShrink: 0, boxShadow: "inset 0 0 0 1px rgba(0,0,0,.08)" }} />, t.name, t.desc)
        )}
      </div>
      <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", color: P.sub, margin: "18px 0 8px" }}>COLORIDO</div>
      <div style={{ display: "grid", gap: 10 }}>
        {Object.entries(RETRO_THEMES).map(([id, t]) =>
          card(
            id,
            d.theme === id,
            <span style={{ display: "flex", borderRadius: 8, overflow: "hidden", flexShrink: 0 }}>
              {t.swatches.map((sw, i) => (
                <span key={i} style={{ width: 13.2, height: 46, background: sw.bg }} />
              ))}
            </span>,
            t.name,
            "cores fortes e números gigantes"
          )
        )}
      </div>
    </>
  );
}

function RetroMesesStep({ d, setD }: any) {
  const months: RetroMonth[] = d.retroMonths ?? [];
  const get = (m: number) => months.find((x) => x.month === m);
  const [open, setOpen] = useState<number | null>(months[0]?.month ?? null);
  const [uploading, setUploading] = useState<number | null>(null);
  const [erroFoto, setErroFoto] = useState("");
  const upsert = (m: number, patch: Partial<RetroMonth>) =>
    setD((s: any) => {
      const list: RetroMonth[] = s.retroMonths ?? [];
      const has = list.some((x) => x.month === m);
      const next = has ? list.map((x) => (x.month === m ? { ...x, ...patch } : x)) : [...list, { month: m, title: "", ...patch }];
      return { ...s, retroMonths: next.filter((x) => x.title.trim() || x.photo || x.month === m) };
    });
  const remove = (m: number) => setD((s: any) => ({ ...s, retroMonths: (s.retroMonths ?? []).filter((x: RetroMonth) => x.month !== m) }));
  const onPhoto = async (m: number, file?: File) => {
    if (!file || !d.slug) return;
    setErroFoto("");
    setUploading(m);
    try {
      upsert(m, { photo: await uploadTo(d.slug, `mes${m + 1}`, file) });
      track("retro", "upload_ok");
    } catch (e) {
      setErroFoto(mensagemErroUpload(e));
      track("retro", "upload_erro");
    } finally {
      setUploading(null);
    }
  };

  // Várias fotos de uma vez: cada foto vai pra um mês sem foto, em ordem,
  // começando pelo mês aberto. Depois a pessoa só escreve as legendas.
  const [envio, setEnvio] = useState({ feitas: 0, total: 0 });
  const [avisoVarias, setAvisoVarias] = useState("");
  const onVarias = async (lista: FileList | null) => {
    if (!lista?.length || !d.slug) return;
    setErroFoto("");
    setAvisoVarias("");
    const inicio = open ?? 0;
    const ordem = [...Array(12).keys()].map((k) => (inicio + k) % 12);
    const livres = ordem.filter((m) => !get(m)?.photo);
    const files = Array.from(lista).slice(0, livres.length);
    if (lista.length > livres.length) setAvisoVarias(`Só cabem mais ${livres.length} foto(s) — uma por mês. As outras ficaram de fora.`);
    if (!files.length) return;
    const { urls, erros } = await enviarVarias(d.slug, (i) => `mes${livres[i] + 1}`, files, (feitas, total) => setEnvio({ feitas, total }));
    urls.forEach((u, i) => u && upsert(livres[i], { photo: u }));
    const okN = urls.filter(Boolean).length;
    if (okN) track("retro", "upload_ok");
    if (erros.length) {
      track("retro", "upload_erro");
      setErroFoto(`${erros.length} foto(s) não subiram. ${mensagemErroUpload(erros[0])}`);
    }
    setEnvio({ feitas: 0, total: 0 });
    const primeira = urls.findIndex(Boolean);
    if (primeira >= 0) setOpen(livres[primeira]);
    if (okN > 1) setAvisoVarias((a) => a || `${okN} fotos distribuídas nos meses. Agora toque em cada mês e escreva o que aconteceu. ✍️`);
  };

  return (
    <>
      <Head title="A linha do tempo do ano" sub="Escolha os meses que marcaram vocês. Não precisa preencher todos." />
      {!d.slug && <p style={{ color: "#c0392b", fontSize: 13, marginBottom: 10 }}>Volte e defina o link antes de subir fotos.</p>}
      <label
        className="drop"
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, padding: "13px 14px", marginBottom: 14, borderRadius: 14, border: `1.5px dashed ${P.pinkBorder}`, background: "#fff", cursor: d.slug && !envio.total ? "pointer" : "not-allowed", opacity: d.slug ? 1 : 0.5, fontSize: 14, fontWeight: 600, color: P.ink }}
      >
        <input type="file" accept="image/*" multiple disabled={!d.slug || !!envio.total} onChange={(e) => { onVarias(e.target.files); e.target.value = ""; }} style={{ display: "none" }} />
        <ImageIcon size={17} color={P.pink} /> Escolher várias fotos de uma vez
      </label>
      <BarraEnvio feitas={envio.feitas} total={envio.total} />
      {avisoVarias && <p style={{ fontSize: 12.5, color: P.ink, background: P.pinkSoft, padding: "9px 12px", borderRadius: 10, margin: "0 0 14px", lineHeight: 1.45 }}>{avisoVarias}</p>}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8, marginBottom: 16 }}>
        {MESES.map((nome, m) => {
          const filled = !!(get(m)?.title?.trim() || get(m)?.photo);
          const active = open === m;
          return (
            <button
              key={m}
              onClick={() => setOpen(m)}
              style={{ position: "relative", padding: "10px 4px", borderRadius: 12, cursor: "pointer", fontSize: 12.5, fontWeight: 600, background: active ? P.pink : filled ? P.pinkSoft : "#fff", color: active ? "#fff" : P.ink, border: `1.5px solid ${active ? P.pink : filled ? P.pinkBorder : P.cardBorder}` }}
            >
              {nome.slice(0, 3)}
              {filled && !active && <span style={{ position: "absolute", top: 3, right: 5, fontSize: 9, color: P.pink }}>{get(m)?.photo ? "📷" : "●"}</span>}
            </button>
          );
        })}
      </div>

      {open !== null && (
        <div key={open} className="qi" style={{ padding: 16, borderRadius: 16, background: "#fff", border: `1px solid ${P.cardBorder}` }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
            <span style={{ fontSize: 15, fontWeight: 700, color: P.ink }}>{MESES[open]}</span>
            {get(open) && (
              <button onClick={() => remove(open)} style={{ display: "inline-flex", alignItems: "center", gap: 5, background: "none", border: "none", cursor: "pointer", color: P.sub, fontSize: 12.5 }}>
                <Trash2 size={14} /> limpar
              </button>
            )}
          </div>
          <label style={lbl}>
            <span style={lblTxt}>O que aconteceu?</span>
            <input className="qinput" value={get(open)?.title ?? ""} onChange={(e) => upsert(open, { title: e.target.value })} placeholder="Ex: nossa primeira viagem pra praia" maxLength={70} style={inp} />
          </label>
          {get(open)?.photo ? (
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={get(open)!.photo} alt="" style={{ width: 72, height: 96, borderRadius: 10, objectFit: "cover", border: `1px solid ${P.cardBorder}` }} />
              <button onClick={() => upsert(open, { photo: undefined })} style={{ background: "none", border: "none", cursor: "pointer", color: P.sub, fontSize: 13 }}>
                remover foto
              </button>
            </div>
          ) : (
            <label className="drop" style={{ display: "inline-flex", alignItems: "center", gap: 8, padding: "10px 14px", borderRadius: 10, border: `1.5px dashed ${P.pinkBorder}`, cursor: d.slug ? "pointer" : "not-allowed", fontSize: 13, color: P.pink, opacity: d.slug ? 1 : 0.5 }}>
              <input type="file" accept="image/*" disabled={!d.slug || uploading !== null} onChange={(e) => { onPhoto(open, e.target.files?.[0]); e.target.value = ""; }} style={{ display: "none" }} />
              <Upload size={15} /> {uploading === open ? "Enviando..." : "Adicionar foto (vertical fica melhor)"}
            </label>
          )}
          {open < 11 && (
            <button onClick={() => setOpen(open + 1)} style={{ display: "flex", alignItems: "center", gap: 6, marginTop: 14, background: "none", border: "none", cursor: "pointer", color: P.pink, fontSize: 13, fontWeight: 600 }}>
              Próximo mês: {MESES[open + 1]} <ArrowRight size={14} />
            </button>
          )}
        </div>
      )}
      {erroFoto && <p style={{ color: "#C0392B", fontSize: 13, marginTop: 10 }}>{erroFoto}</p>}
      <Hint>{months.filter((m) => m.title.trim() || m.photo).length} mês(es) preenchido(s) · cada um entra na linha do tempo</Hint>
    </>
  );
}

function RetroMusicasStep({ d, setD, onPular }: any) {
  const songs: RetroSong[] = d.retroSongs ?? [];
  const update = (i: number, patch: Partial<RetroSong>) => setD((s: any) => ({ ...s, retroSongs: (s.retroSongs ?? []).map((x: RetroSong, j: number) => (j === i ? { ...x, ...patch } : x)) }));
  const add = (title = "") => setD((s: any) => ({ ...s, retroSongs: [...(s.retroSongs ?? []), { title, url: "" }].slice(0, 5) }));
  const remove = (i: number) => setD((s: any) => ({ ...s, retroSongs: (s.retroSongs ?? []).filter((_: any, j: number) => j !== i) }));
  const sugestoes = SUGGESTIONS.flatMap((g) => g.songs).filter((t) => !songs.some((s) => s.title === t)).slice(0, 6);
  // Colou o link e deixou o nome vazio? Busca o nome da música pelo link.
  const preencherNome = async (i: number, url: string) => {
    try {
      const r = await fetch(`/api/musica-titulo?url=${encodeURIComponent(url)}`);
      const { title } = (await r.json()) as { title?: string };
      if (!title) return;
      setD((x: any) => ({
        ...x,
        retroSongs: (x.retroSongs ?? []).map((m: RetroSong, j: number) => (j === i && !m.title.trim() && m.url === url ? { ...m, title } : m)),
      }));
    } catch {}
  };

  return (
    <>
      <Head title="O top 5 do casal" sub="As músicas que foram a trilha sonora do ano de vocês." />
      {etapaVazia("Músicas", d) && onPular && (
        <button
          onClick={onPular}
          style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "12px 14px", marginBottom: 14, borderRadius: 14, cursor: "pointer", textAlign: "left", background: "#fff", border: `1.5px dashed ${P.pinkBorder}` }}
        >
          <span style={{ flex: 1, fontSize: 13.5, color: P.ink, lineHeight: 1.4 }}>
            <b>Não lembra agora?</b> Pula essa etapa e continua. Dá pra voltar e colocar as músicas antes de pagar.
          </span>
          <span style={{ flexShrink: 0, display: "inline-flex", alignItems: "center", gap: 6, padding: "9px 14px", borderRadius: 99, background: P.pink, color: "#fff", fontSize: 13.5, fontWeight: 700, boxShadow: STICKER }}>
            Pular <ArrowRight size={14} />
          </span>
        </button>
      )}
      <div style={{ display: "flex", gap: 10, alignItems: "flex-start", padding: "12px 14px", borderRadius: 12, background: P.pinkSoft, border: `1px solid ${P.cardBorder}`, marginBottom: 14, fontSize: 13, color: P.ink, lineHeight: 1.45 }}>
        <Music size={18} color={P.pink} style={{ flexShrink: 0, marginTop: 1 }} />
        <span>
          A <b>música nº 1 fica num player</b> na página, pra pessoa dar play quando quiser. Cole o link dela do Spotify ou do YouTube.
        </span>
      </div>
      {songs.map((s, i) => (
        <div key={i} style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 12, padding: 12, borderRadius: 14, background: "#fff", border: `1px solid ${P.cardBorder}` }}>
          <span style={{ fontFamily: "'Bricolage Grotesque', Inter, sans-serif", fontWeight: 700, fontSize: 22, color: P.pink, width: 20, lineHeight: "40px" }}>{i + 1}</span>
          <div style={{ flex: 1, display: "grid", gap: 8 }}>
            <input className="qinput" value={s.title} onChange={(e) => update(i, { title: e.target.value })} placeholder="Música - Artista (ou cole só o link abaixo)" style={inp} />
            <input className="qinput" value={s.url ?? ""} onChange={(e) => { const url = e.target.value.trim(); update(i, { url }); if (!s.title.trim() && parseMusic(url)) preencherNome(i, url); }} placeholder={i === 0 ? "Link do Spotify ou YouTube (essa vai no player ♪)" : "Link do Spotify ou YouTube (opcional)"} inputMode="url" autoCapitalize="none" style={{ ...inp, fontSize: 12.5, padding: "9px 12px", borderColor: musicLinkStatus(s.url)?.ok === false ? "#C0392B" : P.cardBorder }} />
            {musicLinkStatus(s.url) && (
              <div style={{ fontSize: 12, lineHeight: 1.4, color: musicLinkStatus(s.url)?.ok ? "#1F9D72" : "#C0392B" }}>
                {musicLinkStatus(s.url)?.ok ? "✓ " : ""}
                {musicLinkStatus(s.url)?.msg}
              </div>
            )}
            {i === 0 && embedSrc(s.url) && (
              <div>
                <div style={{ fontSize: 11.5, color: P.sub, margin: "2px 0 6px" }}>Teste aqui: é essa que vai aparecer no player.</div>
                <iframe key={embedSrc(s.url)!} title="prévia da música" src={embedSrc(s.url)!} width="100%" height={/spotify/.test(embedSrc(s.url)!) ? 80 : 160} allow="autoplay; encrypted-media; clipboard-write" loading="lazy" style={{ border: "none", borderRadius: 10, display: "block" }} />
              </div>
            )}
          </div>
          <button onClick={() => remove(i)} style={{ background: "none", border: "none", cursor: "pointer", color: P.sub, marginTop: 10 }}>
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      {songs.some((s) => s.title.trim()) && !songs.some((s) => parseMusic(s.url)) && (
        <div style={{ padding: "11px 13px", borderRadius: 12, background: "#FFF9E6", border: "1px solid #F5E1A4", fontSize: 13, color: P.ink, lineHeight: 1.45, marginBottom: 12 }}>
          ⚠️ <b>Nenhuma música tem link ainda.</b> Sem o link, o player da página não toca: o botão só abre a busca no Spotify. Cole o link da música nº 1 (Spotify ou YouTube) pra ela tocar direto na retrospectiva.
        </div>
      )}
      {songs.length < 5 && (
        <button onClick={() => add()} style={{ width: "100%", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, padding: 13, borderRadius: 12, border: `1.5px dashed ${P.pinkBorder}`, background: "transparent", cursor: "pointer", fontSize: 14, fontWeight: 500, color: P.ink }}>
          <Plus size={16} color={P.pink} /> Adicionar música ({songs.length}/5)
        </button>
      )}
      {songs.length < 5 && sugestoes.length > 0 && (
        <div style={{ marginTop: 16 }}>
          <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", color: P.sub, marginBottom: 8 }}>SUGESTÕES</div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            {sugestoes.map((t) => (
              <button key={t} onClick={() => add(t)} style={{ padding: "6px 10px", borderRadius: 99, border: `1px solid ${P.cardBorder}`, background: "#fff", cursor: "pointer", fontSize: 12, color: P.ink }}>
                + {t}
              </button>
            ))}
          </div>
        </div>
      )}
      <Hint>Dica: no Spotify, toque em ⋯ → Compartilhar → Copiar link. No YouTube a música toca inteira; no Spotify, quem não tem conta logada ouve uma prévia de 30s.</Hint>
    </>
  );
}


// Tema Natal: no lugar dos "números do casal", um joguinho onde a pessoa que
// recebeu adivinha o que você mais ama nela. Aqui você escolhe a palavra.
const PALAVRA_SUGESTOES = ["sorriso", "abraço", "olhar", "carinho", "risada", "jeito", "beijo", "cheiro"];
function PalavraSecretaInput({ d, setD }: any) {
  const valor: string = d.retroPalavra ?? "";
  const limpo = normalizaPalavra(valor);
  const invalida = valor.trim() !== "" && !limpo;
  return (
    <div style={{ padding: 14, borderRadius: 16, background: P.pinkSoft, border: `1.5px solid ${P.pinkBorder}` }}>
      <div style={{ fontSize: 14, fontWeight: 700, color: P.ink }}>🎁 Palavra secreta</div>
      <div style={{ fontSize: 12.5, color: P.sub, margin: "4px 0 10px", lineHeight: 1.45 }}>
        No tema de Natal tem um joguinho: quem receber vai tentar adivinhar <b>o que você mais ama</b> nela(e). Escreva uma palavra só, de 3 a 8 letras.
      </div>
      <input className="qinput" value={valor} onChange={(e) => setD((s: any) => ({ ...s, retroPalavra: e.target.value.replace(/\s/g, "").slice(0, 8) }))} placeholder="sorriso" maxLength={8} style={inp} />
      {invalida && <div style={{ fontSize: 12, color: "#C2185B", marginTop: 6 }}>Use só letras, de 3 a 8. Se ficar assim, vai a palavra “sorriso”.</div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
        {PALAVRA_SUGESTOES.map((t) => (
          <button key={t} onClick={() => setD((s: any) => ({ ...s, retroPalavra: t }))} style={{ padding: "6px 10px", borderRadius: 99, border: `1px solid ${valor === t ? P.pinkBorder : P.cardBorder}`, background: valor === t ? "#fff" : "#fff", cursor: "pointer", fontSize: 12, fontWeight: valor === t ? 700 : 400, color: P.ink }}>
            {t}
          </button>
        ))}
      </div>
    </div>
  );
}

function RetroNumerosStep({ d, setD }: any) {
  const stats: RetroStat[] = d.retroStats ?? [];
  const update = (i: number, patch: Partial<RetroStat>) => setD((s: any) => ({ ...s, retroStats: (s.retroStats ?? []).map((x: RetroStat, j: number) => (j === i ? { ...x, ...patch } : x)) }));
  const add = (st: RetroStat = { value: "", label: "" }) => setD((s: any) => ({ ...s, retroStats: [...(s.retroStats ?? []), st].slice(0, 4) }));
  const remove = (i: number) => setD((s: any) => ({ ...s, retroStats: (s.retroStats ?? []).filter((_: any, j: number) => j !== i) }));
  const ideias = RETRO_STAT_IDEAS.filter((x) => !stats.some((s) => s.label === x.label));

  if (d.theme === "natal-vermelho")
    return (
      <>
        <Head title="O que você mais ama?" sub="No tema de Natal, essa parte vira um joguinho de adivinhar a palavra." />
        <PalavraSecretaInput d={d} setD={setD} />
      </>
    );

  return (
    <>
      <Head title="Os números do casal" sub="Pode ser sério ou zoeira — ninguém vai conferir. 😅" />
      {stats.map((st, i) => (
        <div key={i} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }}>
          <input className="qinput" value={st.value} onChange={(e) => update(i, { value: e.target.value })} placeholder="1.247" maxLength={7} style={{ ...inp, width: 90, flexShrink: 0, textAlign: "center", fontWeight: 700 }} />
          <input className="qinput" value={st.label} onChange={(e) => update(i, { label: e.target.value })} placeholder="vezes que eu disse te amo" maxLength={48} style={inp} />
          <button onClick={() => remove(i)} style={{ background: "none", border: "none", cursor: "pointer", color: P.sub, flexShrink: 0 }}>
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      {stats.length < 4 && (
        <>
          <button onClick={() => add()} style={{ width: "100%", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, padding: 13, borderRadius: 12, border: `1.5px dashed ${P.pinkBorder}`, background: "transparent", cursor: "pointer", fontSize: 14, fontWeight: 500, color: P.ink, marginTop: 4 }}>
            <Plus size={16} color={P.pink} /> Criar número ({stats.length}/4)
          </button>
          <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", color: P.sub, margin: "16px 0 8px" }}>IDEIAS PRONTAS (TOQUE PRA USAR E EDITE O NÚMERO)</div>
          <div style={{ display: "grid", gap: 6 }}>
            {ideias.map((x) => (
              <button key={x.label} onClick={() => add(x)} style={{ display: "flex", gap: 10, alignItems: "center", padding: "9px 12px", borderRadius: 10, border: `1px solid ${P.cardBorder}`, background: "#fff", cursor: "pointer", textAlign: "left", fontSize: 13, color: P.ink }}>
                <b style={{ color: P.pink, minWidth: 50 }}>{x.value}</b> {x.label}
              </button>
            ))}
          </div>
        </>
      )}
    </>
  );
}

const PROMESSAS_SUGESTOES = [
  "Viajar pra um lugar novo juntos",
  "Mais encontros sem celular",
  "Aprender a cozinhar aquele prato juntos",
  "Nunca dormir brigados",
  "Ver o pôr do sol pelo menos uma vez por mês",
  "Te mandar bom dia todo dia (mesmo atrasado)",
];

function RetroPromessasStep({ d, setD }: any) {
  const list: string[] = d.retroPromises ?? [];
  const update = (i: number, v: string) => setD((s: any) => ({ ...s, retroPromises: (s.retroPromises ?? []).map((x: string, j: number) => (j === i ? v : x)) }));
  const add = (v = "") => setD((s: any) => ({ ...s, retroPromises: [...(s.retroPromises ?? []), v].slice(0, 5) }));
  const remove = (i: number) => setD((s: any) => ({ ...s, retroPromises: (s.retroPromises ?? []).filter((_: any, j: number) => j !== i) }));
  const sugestoes = PROMESSAS_SUGESTOES.filter((x) => !list.includes(x));
  return (
    <>
      <Head title={`Promessas pra ${(d.retroYear ?? new Date().getFullYear()) + 1}`} sub="O que vocês vão fazer juntos no ano que vem? Aparece como uma listinha no caderno — e no fim, um vale-date." />
      {list.map((p, i) => (
        <div key={i} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }}>
          <Heart size={16} color={P.pink} fill={P.pink} style={{ flexShrink: 0 }} />
          <input className="qinput" value={p} onChange={(e) => update(i, e.target.value)} placeholder="Ex: viajar pra praia" maxLength={70} style={inp} />
          <button onClick={() => remove(i)} style={{ background: "none", border: "none", cursor: "pointer", color: P.sub, flexShrink: 0 }}>
            <Trash2 size={16} />
          </button>
        </div>
      ))}
      {list.length < 5 && (
        <>
          <button onClick={() => add()} style={{ width: "100%", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: 8, padding: 13, borderRadius: 12, border: `1.5px dashed ${P.pinkBorder}`, background: "transparent", cursor: "pointer", fontSize: 14, fontWeight: 500, color: P.ink, marginTop: 4 }}>
            <Plus size={16} color={P.pink} /> Escrever promessa ({list.length}/5)
          </button>
          {sugestoes.length > 0 && (
            <>
              <div style={{ fontSize: 10.5, fontWeight: 700, letterSpacing: "0.06em", color: P.sub, margin: "16px 0 8px" }}>IDEIAS (TOQUE PRA USAR)</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {sugestoes.map((t) => (
                  <button key={t} onClick={() => add(t)} style={{ padding: "7px 11px", borderRadius: 99, border: `1px solid ${P.cardBorder}`, background: "#fff", cursor: "pointer", fontSize: 12.5, color: P.ink }}>
                    + {t}
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
      <Hint>Opcional — se não escrever nenhuma, essa parte não aparece.</Hint>

      <div style={{ marginTop: 26, padding: 16, borderRadius: 16, background: "#fff", border: `1px solid ${P.cardBorder}` }}>
        <div style={{ fontSize: 15, fontWeight: 700, color: P.ink }}>🎟️ Vale-date do final</div>
        <div style={{ fontSize: 12.5, color: P.sub, margin: "3px 0 12px", lineHeight: 1.45 }}>
          No fim da página aparece um ingresso “Vale um date” pra pessoa resgatar. O que ele vale?
        </div>
        <input className="qinput" value={d.retroVoucher ?? ""} onChange={(e) => setD((s: any) => ({ ...s, retroVoucher: e.target.value }))} placeholder="um date surpresa planejado por mim" maxLength={60} style={inp} />
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 10 }}>
          {VALES_SUGESTOES.map((t) => (
            <button key={t} onClick={() => setD((s: any) => ({ ...s, retroVoucher: t }))} style={{ padding: "6px 10px", borderRadius: 99, border: `1px solid ${d.retroVoucher === t ? P.pinkBorder : P.cardBorder}`, background: d.retroVoucher === t ? P.pinkSoft : "#fff", cursor: "pointer", fontSize: 12, color: P.ink }}>
              {t}
            </button>
          ))}
        </div>
      </div>
    </>
  );
}

const VALES_SUGESTOES = [
  "um jantar no nosso restaurante favorito",
  "um piquenique surpresa",
  "um dia inteiro só nosso, sem celular",
  "um cinema com pipoca grande",
  "um fim de semana viajando",
];

function RetroCheckout({ d, saving, error, finish, onBack, bigBtn, qrOn, setQrOn, plano, setPlano, setD }: any) {
  const preenchidos: RetroMonth[] = [...(d.retroMonths ?? [])].filter((m: RetroMonth) => m.title.trim() || m.photo).sort((a: RetroMonth, b: RetroMonth) => a.month - b.month);
  const nMeses = preenchidos.length;
  const nMusicas = (d.retroSongs ?? []).filter((s: any) => s.title?.trim() || s.url?.trim()).length;
  const lim = LIMITES_RETRO.essencial;
  const completa = plano === "completa";
  // no Essencial a pessoa escolhe quais meses entram (padrão: os primeiros)
  const salvos: number[] = (d.retroMesesEssencial ?? []).filter((n: number) => preenchidos.some((m) => m.month === n));
  const escolhidos: number[] = salvos.length ? salvos : preenchidos.slice(0, lim.meses).map((m) => m.month);
  const alternarMes = (n: number) =>
    setD((s: any) => {
      const atual = escolhidos.includes(n) ? escolhidos.filter((x) => x !== n) : escolhidos.length < lim.meses ? [...escolhidos, n] : escolhidos;
      return { ...s, retroMesesEssencial: atual.length ? atual : escolhidos };
    });
  const total = completa ? PRECO_RETRO.completa : PRECO_RETRO.essencial + (qrOn ? PRECO_RETRO.essencialQr : 0);

  const itensCompleta = [
    nMeses ? `Linha do tempo com ${nMeses} momento(s) do ano` : "Linha do tempo com um momento por mês",
    "Top 5 músicas, com player pra dar play",
    "Vale-date surpresa no final",
    "QR Code pra imprimir e entregar junto do presente",
    `Contador de dias juntos em ${d.retroYear}, mapa das estrelas e card pro story`,
  ];
  const itensEssencial = [`Linha do tempo com até ${lim.meses} meses, você escolhe quais`, `${lim.musicas} música, com player`, "Contador de dias juntos e card pro story"];
  // o que a pessoa já preencheu e ficaria de fora no Essencial
  const perde = [
    nMeses > lim.meses && `${nMeses - lim.meses} dos ${nMeses} meses que você preencheu`,
    nMusicas > lim.musicas && `${nMusicas - lim.musicas} das ${nMusicas} músicas`,
    "o vale-date do final",
  ].filter(Boolean) as string[];

  const cartao = (ativo: boolean): React.CSSProperties => ({
    position: "relative",
    width: "100%",
    textAlign: "left",
    cursor: "pointer",
    borderRadius: 18,
    padding: "16px 16px 14px",
    marginBottom: 12,
    background: ativo ? "#fff" : "rgba(255,255,255,.6)",
    border: `2px solid ${ativo ? P.pink : P.cardBorder}`,
    boxShadow: ativo ? STICKER : "none",
  });
  const bolinha = (ativo: boolean) => (
    <span style={{ width: 20, height: 20, borderRadius: 99, flexShrink: 0, border: `2px solid ${ativo ? P.pink : P.pinkBorder}`, display: "grid", placeItems: "center" }}>
      {ativo && <span style={{ width: 10, height: 10, borderRadius: 99, background: P.pink }} />}
    </span>
  );

  return (
    <>
      <h2 style={{ ...h2, textAlign: "center" }}>
        O ano de <span style={{ color: P.pink }}>{d.retroNameA || "vocês"}</span> e {d.retroNameB || "você"} tá pronto pra ser revivido
      </h2>
      <p style={{ textAlign: "center", color: P.sub, fontSize: 14, margin: "6px 0 18px" }}>Escolha como a pessoa vai receber. Pagamento único, o link fica no ar pra sempre.</p>

      {/* Completa: a mais escolhida */}
      <button onClick={() => setPlano("completa")} style={cartao(completa)}>
        <span style={{ position: "absolute", top: -11, right: 14, fontSize: 10.5, fontWeight: 800, letterSpacing: 0.8, color: "#fff", background: "linear-gradient(90deg,#E8336D,#FF7A59)", padding: "4px 10px", borderRadius: 99 }}>
          ★ MAIS ESCOLHIDA
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {bolinha(completa)}
          <span style={{ flex: 1, fontWeight: 800, fontSize: 16, color: P.ink }}>Completa</span>
          <span style={{ textAlign: "right" }}>
            <span style={{ display: "block", fontSize: 12, color: P.sub, textDecoration: "line-through" }}>{fmtBRL(PRECO_CHEIO_RETRO)}</span>
            <span style={{ fontFamily: "'Bricolage Grotesque', Inter, sans-serif", fontSize: 24, fontWeight: 700, color: P.pink }}>{fmtBRL(PRECO_RETRO.completa)}</span>
          </span>
        </div>
        <div style={{ display: "grid", gap: 6, marginTop: 10, paddingLeft: 30 }}>
          {itensCompleta.map((f) => (
            <div key={f} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, color: P.ink, lineHeight: 1.35 }}>
              <Check size={14} color="#1F9D72" strokeWidth={3} style={{ flexShrink: 0, marginTop: 2 }} /> {f}
            </div>
          ))}
        </div>
      </button>

      {/* Essencial */}
      <button onClick={() => setPlano("essencial")} style={cartao(!completa)}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          {bolinha(!completa)}
          <span style={{ flex: 1, fontWeight: 800, fontSize: 16, color: P.ink }}>Essencial</span>
          <span style={{ fontFamily: "'Bricolage Grotesque', Inter, sans-serif", fontSize: 22, fontWeight: 700, color: P.ink }}>{fmtBRL(PRECO_RETRO.essencial)}</span>
        </div>
        <div style={{ display: "grid", gap: 6, marginTop: 10, paddingLeft: 30 }}>
          {itensEssencial.map((f) => (
            <div key={f} style={{ display: "flex", alignItems: "flex-start", gap: 8, fontSize: 13, color: P.ink, lineHeight: 1.35 }}>
              <Check size={14} color="#1F9D72" strokeWidth={3} style={{ flexShrink: 0, marginTop: 2 }} /> {f}
            </div>
          ))}
        </div>
        {!completa && (
          <div style={{ marginTop: 10, marginLeft: 30, padding: "9px 11px", borderRadius: 10, background: "#FFF6E5", border: "1px solid #F5D9A0", fontSize: 12.5, color: "#7A5300", lineHeight: 1.4 }}>
            No Essencial fica de fora: {perde.join(", ")}.
          </div>
        )}
      </button>

      {!completa && nMeses > lim.meses && (
        <div style={{ padding: "14px 16px", borderRadius: 16, background: "#fff", border: `1.5px solid ${P.cardBorder}`, marginBottom: 12 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: P.ink }}>Quais {lim.meses} meses entram na linha do tempo?</div>
          <div style={{ fontSize: 12.5, color: P.sub, margin: "3px 0 10px" }}>
            Toque pra escolher · {escolhidos.length} de {lim.meses}
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {preenchidos.map((m) => {
              const on = escolhidos.includes(m.month);
              const cheio = !on && escolhidos.length >= lim.meses;
              return (
                <button
                  key={m.month}
                  onClick={() => alternarMes(m.month)}
                  disabled={cheio}
                  style={{ display: "inline-flex", alignItems: "center", gap: 5, padding: "8px 12px", borderRadius: 99, fontSize: 13.5, fontWeight: 700, cursor: cheio ? "not-allowed" : "pointer", border: `1.5px solid ${on ? P.pink : P.cardBorder}`, background: on ? P.pink : "#fff", color: on ? "#fff" : cheio ? P.sub : P.ink, opacity: cheio ? 0.5 : 1 }}
                >
                  {on && <Check size={13} strokeWidth={3} />}
                  {MESES_CURTO[m.month]}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!completa && (
        <ToggleCard
          active={qrOn}
          onClick={() => setQrOn((q: boolean) => !q)}
          icon="💌"
          title={`QR Code personalizado (+${fmtBRL(PRECO_RETRO.essencialQr)})`}
          desc="O QR Code que abre a retrospectiva, pronto pra imprimir e colar no presente: polaroid, vale-presente, etiqueta, adesivo e mais."
          mb={10}
        />
      )}

      <div style={{ padding: "13px 16px", borderRadius: 12, background: P.pinkSoft, border: `1px solid ${P.cardBorder}`, fontSize: 15, marginBottom: 6 }}>
        Total: <b style={{ color: P.pink }}>{fmtBRL(total)}</b>
        {completa && <span style={{ color: P.sub, fontSize: 13 }}> · QR Code incluso</span>}
      </div>
      <div style={{ display: "flex", justifyContent: "center", gap: 16, marginTop: 14, fontSize: 11.5, color: P.sub }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><ShieldCheck size={14} color="#1F9D72" /> Pagamento seguro</span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}><Zap size={14} color="#e0a53a" /> Liberação instantânea</span>
      </div>
      {error && <p style={{ color: "#c0392b", fontSize: 13, textAlign: "center", marginTop: 10 }}>{error}</p>}
      {bigBtn(saving ? "Salvando..." : completa ? "Liberar a retrospectiva completa" : "Liberar nossa retrospectiva", finish, saving)}
      <Suporte mensagem="Oi! Tô fazendo a retrospectiva e fiquei com uma dúvida 💛" />
      <ProvaSocial variante="clara" max={2} />
      <div style={{ textAlign: "center" }}>
        <button onClick={onBack} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "none", border: "none", color: P.sub, fontSize: 14, cursor: "pointer", marginTop: 14 }}>
          <ArrowLeft size={15} /> Voltar
        </button>
      </div>
    </>
  );
}

// ───────── modo imersivo (deslize para abrir) ─────────
function SlideToOpen({ th, onOpen }: any) {
  const [x, setX] = useState(0);
  const drag = useRef(false);
  const trackRef = useRef<HTMLDivElement>(null);
  const W = 280, K = 54, MAX = W - K - 8;

  const onMove = (e: React.PointerEvent) => {
    if (!drag.current || !trackRef.current) return;
    const r = trackRef.current.getBoundingClientRect();
    setX(Math.max(0, Math.min(MAX, e.clientX - r.left - K / 2)));
  };
  const onUp = () => {
    if (!drag.current) return;
    drag.current = false;
    if (x > MAX * 0.6) {
      setX(MAX);
      setTimeout(onOpen, 160);
    } else setX(0);
  };

  return (
    <div ref={trackRef} style={{ position: "relative", width: W, maxWidth: "78vw", height: 62, borderRadius: 99, background: th.dark ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.05)", border: `1px solid ${th.dark ? "rgba(255,255,255,0.2)" : "rgba(0,0,0,0.08)"}`, overflow: "hidden", userSelect: "none", touchAction: "none" }}>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", gap: 8, color: th.sub, fontSize: 14, opacity: 1 - (x / MAX) * 1.5, pointerEvents: "none" }}>
        deslize para abrir <span style={{ animation: "nudge 1.2s ease-in-out infinite" }}>♥</span>
      </div>
      <div
        onPointerDown={(e) => {
          drag.current = true;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        style={{ position: "absolute", top: 4, left: 4, transform: `translateX(${x}px)`, width: K, height: K, borderRadius: "50%", background: th.accent, display: "grid", placeItems: "center", cursor: "grab", boxShadow: "0 4px 12px rgba(0,0,0,0.25)", transition: drag.current ? "none" : "transform .3s ease", touchAction: "none" }}
      >
        <Heart size={22} color={th.dark ? "#1b1b1f" : "#fff"} fill={th.dark ? "#1b1b1f" : "#fff"} />
      </div>
    </div>
  );
}

function ImmersivePreview({ d, onClose }: any) {
  const th = getTheme(d.theme);
  const [opened, setOpened] = useState(false);

  if (d.style === "retro")
    return (
      <div className="scr" style={{ position: "fixed", inset: 0, zIndex: 9999, overflowY: "auto" }}>
        <RetroStories page={d} />
        <button onClick={onClose} aria-label="Fechar" style={{ position: "fixed", top: 16, right: 16, zIndex: 60, width: 42, height: 42, borderRadius: "50%", border: "none", background: "rgba(0,0,0,0.45)", color: "#fff", cursor: "pointer", display: "grid", placeItems: "center", backdropFilter: "blur(4px)" }}>
          <X size={20} />
        </button>
      </div>
    );

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, background: th.screen, overflow: "hidden" }}>
      <button onClick={onClose} aria-label="Fechar" style={{ position: "fixed", top: 16, right: 16, zIndex: 5, width: 42, height: 42, borderRadius: "50%", border: "none", background: "rgba(0,0,0,0.35)", color: "#fff", cursor: "pointer", display: "grid", placeItems: "center", backdropFilter: "blur(4px)" }}>
        <X size={20} />
      </button>

      <div className="scr" style={{ position: "absolute", inset: 0, overflowY: "auto", opacity: opened ? 1 : 0, transition: "opacity .8s .25s ease" }}>
        <CouplePageContent page={d} />
      </div>

      <div style={{ position: "absolute", inset: 0, zIndex: 4, background: th.screen, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", padding: "40px 28px", textAlign: "center", transform: opened ? "translateY(-110%)" : "none", opacity: opened ? 0 : 1, transition: "transform .9s cubic-bezier(.7,0,.25,1), opacity .7s ease", pointerEvents: opened ? "none" : "auto" }}>
        <div style={{ position: "absolute", top: 0, left: 0, right: 0, height: "60%", background: `radial-gradient(60% 60% at 50% 20%, ${th.glow}, transparent)`, pointerEvents: "none" }} />
        <Heart size={76} color={th.accent} fill={th.accent} style={{ animation: "beatBig 1.6s ease-in-out infinite", position: "relative" }} />
        <div style={{ fontFamily: "'Bricolage Grotesque', Inter, sans-serif", fontSize: 30, fontWeight: 600, color: th.ink, marginTop: 22, lineHeight: 1.2, position: "relative" }}>
          {d.title || "Para você"}
        </div>
        <div style={{ fontSize: 14, color: th.sub, marginTop: 8, position: "relative" }}>uma surpresa preparada com muito amor</div>
        <div style={{ marginTop: 40, position: "relative" }}>
          <SlideToOpen th={th} onOpen={() => setOpened(true)} />
        </div>
      </div>
    </div>
  );
}

// WhatsApp opcional depois da 1ª etapa: quem sai no meio (ex.: nas músicas)
// passa a ter contato no /admin/leads. Nunca trava o fluxo.
const mascaraFone = (v: string) => {
  const n = v.replace(/\D/g, "").slice(0, 11);
  if (n.length <= 2) return n.length ? `(${n}` : "";
  if (n.length <= 6) return `(${n.slice(0, 2)}) ${n.slice(2)}`;
  if (n.length <= 10) return `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
  return `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}`;
};
function WhatsLembrete({ d, setD, produto }: any) {
  const fone = String(d.buyerPhone ?? "");
  const ok = fone.replace(/\D/g, "").length >= 10;
  useEffect(() => {
    if (ok) track(produto, "whats_deixou", { unico: true });
  }, [ok, produto]);
  // fica embaixo da linha do tempo: um texto e o campo, sem cara de cadastro
  return (
    <div style={{ marginTop: 26, paddingTop: 18, borderTop: `1px dashed ${P.pinkBorder}` }}>
      <div style={{ fontSize: 13.5, color: P.sub, lineHeight: 1.5, marginBottom: 8 }}>
        Deixe seu WhatsApp e, se sair no meio, sua retrospectiva fica salva pra você continuar de onde parou. <span style={{ opacity: 0.8 }}>(opcional)</span>
      </div>
      <input
        className="qinput"
        value={fone}
        onChange={(e) => setD((s: any) => ({ ...s, buyerPhone: mascaraFone(e.target.value) }))}
        placeholder="(41) 99999-9999"
        inputMode="tel"
        autoComplete="tel"
        style={inp}
      />
      {ok && (
        <div style={{ display: "inline-flex", alignItems: "center", gap: 6, marginTop: 7, fontSize: 12.5, color: "#1F9D72", fontWeight: 600 }}>
          <Check size={15} /> Salvo.
        </div>
      )}
    </div>
  );
}

// ───────── UI helpers ─────────
function Head({ title, sub }: { title: string; sub: string }) {
  return (
    <div style={{ marginBottom: 22, textAlign: "center" }}>
      <h2 style={h2}>{title}</h2>
      {sub && <p style={subTxt}>{sub}</p>}
    </div>
  );
}
function Hint({ children }: { children: React.ReactNode }) {
  return <p style={{ fontSize: 12.5, color: P.sub, marginTop: 6, textAlign: "center" }}>{children}</p>;
}
function ToggleCard({ active, onClick, icon, title, desc, mb = 16 }: any) {
  return (
    <button
      onClick={onClick}
      style={{ width: "100%", textAlign: "left", display: "flex", alignItems: "center", gap: 12, padding: 14, borderRadius: 14, cursor: "pointer", marginTop: 16, marginBottom: mb, border: active ? `2px solid ${P.pinkBorder}` : `1.5px dashed ${P.pinkBorder}`, background: active ? P.pinkSoft : "#fff", boxShadow: active ? `0 0 0 3px ${P.pinkSoft}` : "none" }}
    >
      <span style={{ flexShrink: 0, width: 24, height: 24, borderRadius: 7, border: `2px solid ${active ? P.pink : "#E7C9D6"}`, background: active ? P.pink : "transparent", display: "grid", placeItems: "center" }}>
        {active && <Check size={14} color="#fff" strokeWidth={3} />}
      </span>
      <span style={{ flex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: 14, color: P.ink }}>{icon} {title}</div>
        <div style={{ fontSize: 12, color: P.sub, marginTop: 2 }}>{desc}</div>
      </span>
    </button>
  );
}

const h2: React.CSSProperties = { fontFamily: D_FONT, fontSize: 30, fontWeight: 800, letterSpacing: "-0.025em", color: P.ink, margin: "0 0 8px", lineHeight: 1.05 };
const subTxt: React.CSSProperties = { fontSize: 14.5, color: P.sub, margin: 0, lineHeight: 1.45 };
const lbl: React.CSSProperties = { display: "block", marginBottom: 16 };
const lblTxt: React.CSSProperties = { display: "block", fontSize: 12, fontWeight: 500, color: P.ink, marginBottom: 7 };
const inp: React.CSSProperties = {
  width: "100%",
  boxSizing: "border-box",
  padding: "12px 14px",
  background: "#fff",
  border: `1.5px solid ${P.cardBorder}`,
  borderRadius: 12,
  color: P.ink,
  fontSize: 14,
  fontFamily: "inherit",
  outline: "none",
  transition: "all .2s",
};
