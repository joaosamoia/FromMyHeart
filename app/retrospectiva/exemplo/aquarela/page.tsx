// app/retrospectiva/exemplo/aquarela/page.tsx
// Demo da Retrospectiva no tema "Aquarela Azul" (premium-aquarela), com os dados fictícios de
// lib/demo-retro.ts. URL própria pra usar em anúncio, bio e gravação de vídeo:
//   /retrospectiva/exemplo/aquarela
import type { Metadata } from "next";
import RetroStories from "@/components/RetroStories";
import { DEMO_RETRO } from "@/lib/demo-retro";

export const metadata: Metadata = {
  title: "Exemplo · Aquarela Azul · Retrospectiva do Casal",
  description: "Veja como fica a retrospectiva do ano de vocês no visual Aquarela Azul. ♥",
};

export default function RetroExemploAquarela() {
  return <RetroStories page={{ ...DEMO_RETRO, theme: "premium-aquarela" }} />;
}
