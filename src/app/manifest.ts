import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Taskit",
    short_name: "Taskit",
    description: "Un espacio tranquilo para cuidar tus tareas, rutinas y metas, un paso cada día.",
    lang: "es",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#F5F2EC",
    theme_color: "#F5F2EC",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Calendario", url: "/calendar" },
      { name: "Notas", url: "/notas" },
      { name: "Enfoque", url: "/enfoque" },
      { name: "Pagos", url: "/pagos" },
    ],
  };
}
