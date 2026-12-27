"use client";

import Link from "next/link";
import { useEffect } from "react";
import { MessagePage } from "@/components/MessagePage";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => { console.error(error); }, [error]);
  return <MessagePage scene="pradera" phase="noche" title="Algo falló al cargar">
    <p role="alert">Tus datos siguen guardados. Prueba de nuevo en un momento.</p>
    <div className="mp-actions"><button type="button" className="ui-button" onClick={retry}>Reintentar</button><Link href="/" className="ui-button-ghost">Ir a Hoy</Link></div>
  </MessagePage>;
}
