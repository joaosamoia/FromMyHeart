// lib/demo-retro.ts
// Retrospectiva de exemplo (dados fictícios), usada em /retrospectiva/exemplo e /presente.
import type { CouplePageDoc } from "@/types/page";

const ano = new Date().getFullYear();

export const DEMO_RETRO: Partial<CouplePageDoc> = {
  style: "retro",
  theme: "scrap-kraft",
  retroYear: ano,
  retroNameA: "Julia",
  retroNameB: "João",
  startDate: `${ano - 2}-06-12`,
  retroMonths: [
    { month: 0, title: "Réveillon na praia, de pé na areia", photo: "/exemplo/jan.jpg" },
    { month: 2, title: "Aquele jantar que deu tudo errado (e foi perfeito)", photo: "/exemplo/mar.jpg" },
    { month: 5, title: "Nosso aniversário de namoro", photo: "/exemplo/jun.jpg" },
    { month: 6, title: "Malas prontas (e a ansiedade também)", photo: "/exemplo/jul.jpg" },
    { month: 7, title: "Passaporte na mão: primeira viagem só nós dois", photo: "/exemplo/ago.jpg" },
    { month: 8, title: "Selfie nas nuvens a caminho do paraíso", photo: "/exemplo/set.jpg" },
    { month: 9, title: "Mergulho no mar mais azul do mundo", photo: "/exemplo/out.jpg" },
    { month: 11, title: "A foto mais boba (e mais nossa) do ano", photo: "/exemplo/dez.jpg" },
  ],
  retroSongs: [
    { title: "Perfect - Ed Sheeran", url: "https://open.spotify.com/track/0tgVpDi06FyKpA1z0VMD4v" },
    { title: "Meu Abrigo - Melim" },
    { title: "Trem-Bala - Ana Vilela" },
    { title: "All of Me - John Legend" },
    { title: "Velha Infância - Tribalistas" },
  ],
  retroStats: [
    { value: "1.247", label: "vezes que eu disse “te amo”" },
    { value: "57", label: "pizzas divididas (você comeu mais)" },
    { value: "38", label: "brigas por causa de onde jantar" },
  ],
  retroPromises: ["Viajar pra um lugar novo juntos", "Mais encontros sem celular", "Nunca dormir brigados"],
  retroVoucher: "um jantar no nosso restaurante favorito",
  retroPalavra: "sorriso",
  retroCover: "/exemplo/capa.jpg",
  message:
    "Esse ano teve de tudo: risada, perrengue, viagem, briga boba e muito colo. E em todos os dias, o melhor pedaço foi você. Que o próximo seja ainda mais nosso. Te amo. ♥",
};
