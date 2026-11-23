// app/retrospectiva/exemplo/te-amo/page.tsx
// Demo da Retrospectiva no tema "Colagem Te Amo" (premium-teamo), com os dados fictícios de
// lib/demo-retro.ts. URL própria pra usar em anúncio, bio e gravação de vídeo:
//   /retrospectiva/exemplo/te-amo
import type { Metadata } from "next";
import RetroStories from "@/components/RetroStories";
import { DEMO_RETRO } from "@/lib/demo-retro";

export const metadata: Metadata = {
  title: "Exemplo · Colagem Te Amo · Retrospectiva do Casal",
  description: "Veja como fica a retrospectiva do ano de vocês no visual Colagem Te Amo. ♥",
};

export default function RetroExemploTeAmo() {
  return <RetroStories page={{ ...DEMO_RETRO, theme: "premium-teamo" }} />;
}
