// lib/afiliado.ts
// Afiliados da Cakto: o link do afiliado traz o código dele em ?affiliate=CODIGO.
// Como a pessoa passa pelo /criar (às vezes por vários minutos) antes de chegar
// ao checkout, guardamos o código no aparelho e o checkout da Cakto recebe ele
// de volta em ?affiliate=. Assim a comissão não depende só do cookie da Cakto.

const CHAVE = "fmh_affiliate";
const VALIDADE_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias
const FORMATO = /^[A-Za-z0-9_-]{2,40}$/;

// Lê ?affiliate= (ou ?afiliado=) da URL atual e guarda. O último clique vale.
export function guardarAfiliadoDaUrl() {
  try {
    const p = new URLSearchParams(window.location.search);
    const code = (p.get("affiliate") ?? p.get("afiliado") ?? "").trim();
    if (FORMATO.test(code)) localStorage.setItem(CHAVE, JSON.stringify({ code, t: Date.now() }));
  } catch {}
}

// Código guardado, se ainda estiver valendo.
export function afiliadoGuardado(): string {
  try {
    const raw = localStorage.getItem(CHAVE);
    if (!raw) return "";
    const { code, t } = JSON.parse(raw) as { code?: string; t?: number };
    if (!code || !FORMATO.test(code) || !t || Date.now() - t > VALIDADE_MS) return "";
    return code;
  } catch {
    return "";
  }
}
