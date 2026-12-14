"use client";

// Guarda o código de afiliado (?affiliate=) de quem chega por qualquer página.
// Ver lib/afiliado.ts.
import { useEffect } from "react";
import { guardarAfiliadoDaUrl } from "@/lib/afiliado";

export default function AfiliadoTracker() {
  useEffect(() => {
    guardarAfiliadoDaUrl();
  }, []);
  return null;
}
