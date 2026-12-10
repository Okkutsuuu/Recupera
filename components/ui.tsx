"use client";

import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Boton({
  variante = "primario",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variante?: "primario" | "secundario" }) {
  const base =
    "flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl px-5 text-lg font-semibold transition-colors disabled:opacity-50";
  const estilo =
    variante === "primario"
      ? "boton-primario bg-tinta text-white"
      : "boton-secundario border-2 border-tinta text-tinta bg-transparent";
  return <button type="button" className={`${base} ${estilo} ${className}`} {...props} />;
}

export function Pie() {
  return (
    <footer className="px-6 pb-6 pt-8 text-sm text-grafito">
      Recupera no es asesoría legal. Revisa el reclamo antes de enviarlo.
    </footer>
  );
}

export function Marca({ onInicio }: { onInicio?: () => void }) {
  return (
    <header className="flex items-center justify-between px-6 pt-[max(1.25rem,env(safe-area-inset-top))]">
      <button
        type="button"
        onClick={onInicio}
        className="font-serif text-xl font-semibold tracking-tight text-tinta"
        aria-label="Recupera, volver al inicio"
      >
        Recupera
      </button>
    </header>
  );
}

export function Sello({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`sello ${className}`}>{children}</div>;
}
