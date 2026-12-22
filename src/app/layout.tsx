import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import "./globals.css";

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

function resolveSiteUrl(): URL {
  const candidates = [
    process.env.BETTER_AUTH_URL,
    process.env.VERCEL_PROJECT_PRODUCTION_URL &&
      `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`,
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      return new URL(candidate);
    } catch {
      // Valor no válido: probamos el siguiente.
    }
  }
  return new URL("http://localhost:3001");
}

const title = "Taskit — un paso cada día";
const description =
  "Un espacio tranquilo para cuidar tus tareas, rutinas y metas, un paso cada día.";

export const metadata: Metadata = {
  metadataBase: resolveSiteUrl(),
  title: { default: title, template: "%s · Taskit" },
  description,
  applicationName: "Taskit",
  appleWebApp: { capable: true, title: "Taskit", statusBarStyle: "black" },
  openGraph: {
    type: "website",
    siteName: "Taskit",
    locale: "es_ES",
    title,
    description,
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
};

// "cover" is what gives env(safe-area-inset-*) a value on notched phones.
export const viewport: Viewport = {
  themeColor: "#1A1C21",
  viewportFit: "cover",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="es-ES"
      className={`${poppins.variable} antialiased`}
    >
      <body className="flex min-h-svh flex-col">{children}</body>
    </html>
  );
}
