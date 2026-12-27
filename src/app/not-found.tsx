import type { Metadata } from "next";
import Link from "next/link";
import { MessagePage } from "@/components/MessagePage";

export const metadata: Metadata = { title: "No encontramos esa página" };

export default function NotFound() {
  return <MessagePage scene="pradera" phase="tarde" title="Por acá no hay nada">
    <p>La página no existe o lo que buscas se eliminó. Si era un proyecto, puede estar en el historial.</p>
    <div className="mp-actions"><Link href="/" className="ui-button">Ir a Hoy</Link><Link href="/history" className="ui-button-ghost">Ver el historial</Link></div>
  </MessagePage>;
}
