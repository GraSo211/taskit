"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AuthFrame } from "@/components/AuthFrame";
import { formatAuthError, signIn } from "@/lib/auth-client";
import "@/app/views.css";

export default function SignInPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function continueWithGoogle() {
    setBusy(true);
    setError("");
    try {
      const result = await signIn.social({ provider: "google" });
      if (result.error) {
        setError(
          formatAuthError(
            result.error,
            "No hemos podido continuar con Google. Inténtalo de nuevo.",
          ),
        );
      } else {
        router.push("/");
      }
    } catch (error) {
      setError(
        formatAuthError(
          error,
          "No hemos podido continuar con Google. Revisa la conexión e inténtalo de nuevo.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <AuthFrame
      title="Qué bueno verte."
      description="Entra con tu cuenta de Google y continúa con tu ritmo."
      footer="Taskit usa Google para proteger tu acceso."
    >
      <button
        type="button"
        disabled={busy}
        aria-busy={busy}
        onClick={() => void continueWithGoogle()}
        className="button-primary auth-submit disabled:cursor-wait disabled:opacity-60"
      >
        {busy ? "Abriendo Google…" : "Continuar con Google"}
        {!busy && <span aria-hidden="true">↗</span>}
      </button>
      {error && (
        <p role="alert" className="auth-error">
          {error}
        </p>
      )}
    </AuthFrame>
  );
}
