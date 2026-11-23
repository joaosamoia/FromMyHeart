// app/retrospectiva/exemplo/violeta/page.tsx
// Demo da Retrospectiva no tema "Clássico Violeta" (premium-violeta), com os dados fictícios de
// lib/demo-retro.ts. URL própria pra usar em anúncio, bio e gravação de vídeo:
//   /retrospectiva/exemplo/violeta
import type { Metadata } from "next";
import RetroStories from "@/components/RetroStories";
import { DEMO_RETRO } from "@/lib/demo-retro";

export const metadata: Metadata = {
  title: "Exemplo · Clássico Violeta · Retrospectiva do Casal",
  description: "Veja como fica a retrospectiva do ano de vocês no visual Clássico Violeta. ♥",
};

export default function RetroExemploVioleta() {
  return <RetroStories page={{ ...DEMO_RETRO, theme: "premium-violeta" }} />;
}
