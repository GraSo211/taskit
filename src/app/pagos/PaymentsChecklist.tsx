"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { setPaymentMonth } from "@/app/actions/payments";
import { DashboardShell } from "@/components/DashboardShell";
import { IconCalendar, IconCheck, IconHistory, IconHome, IconWallet } from "@/components/icons";
import { signOut } from "@/lib/auth-client";
import type { PaymentMonthItem, PaymentsPageData } from "@/lib/payment-types";
import { useDialogKeyboard } from "@/components/useDialogKeyboard";

export default function PaymentsChecklist({ data }: { data: PaymentsPageData }) {
  const router = useRouter();
  const { month } = data;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [editor, setEditor] = useState<{ item: PaymentMonthItem; field: "amount" | "note" } | null>(null);
  const closeEditor = () => setEditor(null);
  const navItems = [
    { label: "Resumen", href: "/", active: false, icon: <IconHome className="size-5" /> },
    { label: "Diarias", href: "/daily", active: false, icon: <IconCalendar className="size-5" /> },
    { label: "Semanales", href: "/weekly", active: false, icon: <IconCalendar className="size-5" /> },
    { label: "Eventos", href: "/events", active: false, icon: <IconCalendar className="size-5" /> },
    { label: "Pagos", href: "/pagos", active: true, icon: <IconWallet className="size-5" /> },
    { label: "Historial", href: "/history", active: false, icon: <IconHistory className="size-5" /> },
  ];
  const pending = month.items.filter((item) => !item.paid).sort(byDueDate);
  const paid = month.items.filter((item) => item.paid).sort(byDueDate);

  async function logout() {
    await signOut();
    router.push("/inicio");
    router.refresh();
  }

  async function markPaid(item: PaymentMonthItem) {
    setError("");
    setBusyId(item.id);
    try {
      await setPaymentMonth({ paymentId: item.id, monthKey: month.monthKey, paid: !item.paid });
      router.refresh();
    } catch {
      setError("No pudimos actualizar el pago. Inténtalo de nuevo.");
    } finally {
      setBusyId(null);
    }
  }

  async function saveEdit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editor) return;
    const form = new FormData(event.currentTarget);
    setError("");
    setBusyId(editor.item.id);
    try {
      if (editor.field === "amount") {
        const raw = String(form.get("amount") ?? "");
        const amount = Number(raw);
        if (!raw || !Number.isInteger(amount) || amount < 0) {
          setError("Escribe un monto entero igual o mayor que cero.");
          return;
        }
        await setPaymentMonth({ paymentId: editor.item.id, monthKey: month.monthKey, amount });
      } else {
        await setPaymentMonth({ paymentId: editor.item.id, monthKey: month.monthKey, note: String(form.get("note") ?? "").trim() || null });
      }
      setEditor(null);
      router.refresh();
    } catch {
      setError("No pudimos guardar el cambio. Inténtalo de nuevo.");
    } finally {
      setBusyId(null);
    }
  }

  async function resetAmount(item: PaymentMonthItem) {
    setError("");
    setBusyId(item.id);
    try {
      await setPaymentMonth({ paymentId: item.id, monthKey: month.monthKey, amount: null });
      router.refresh();
    } catch {
      setError("No pudimos volver al monto base. Inténtalo de nuevo.");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <DashboardShell userName={data.user.name} navItems={navItems} onSignOut={logout} heading="Pagos" description="Una vista clara de lo que ya está resuelto y lo que queda por pagar.">
      <section aria-labelledby="payments-title">
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[.14em] text-[color:var(--secondary)]">Tu mes, a tu ritmo</p>
            <h2 id="payments-title" className="display-type mt-3 text-4xl text-[color:var(--text-primary)] sm:text-5xl">{capitalizeMonth(month.monthLabel)}</h2>
            <p className="mt-3 text-sm text-[color:var(--text-secondary)]">{month.isCurrentMonth ? "Mes actual" : "Mes elegido"}{month.todayKey.startsWith(month.monthKey) && month.isCurrentMonth ? " · hoy" : ""}</p>
          </div>
          <MonthNavigation month={month} />
        </div>

        {error && <p className="mt-6 rounded-[var(--radius-sm)] border border-[color:var(--danger)]/40 bg-[color:var(--surface)] px-4 py-3 text-sm text-[color:var(--danger)]" role="alert">{error}</p>}

        <section className="mt-8 rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--surface)] p-5 sm:p-6" aria-label="Resumen del mes">
          <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
            <Metric label="Total del mes" value={formatARS(month.summary.total)} />
            <Metric label="Pagado" value={formatARS(month.summary.paidTotal)} tone="sage" />
            <Metric label="Pendiente" value={formatARS(month.summary.pendingTotal)} tone="warm" />
            <Metric label="Pagados / total" value={`${month.summary.paidCount} / ${month.summary.totalCount}`} />
          </div>
          {month.summary.byCategory.length > 0 && (
            <div className="mt-6 border-t border-[color:var(--line)] pt-5">
              <h3 className="text-xs font-semibold uppercase tracking-[.14em] text-[color:var(--text-muted)]">Por categoría</h3>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {month.summary.byCategory.map((category) => {
                  const progress = category.total ? Math.min(100, (category.paid / category.total) * 100) : 0;
                  return <li key={category.categoryId} className="min-w-0">
                    <div className="flex justify-between gap-3 text-sm"><span className="truncate text-[color:var(--text-secondary)]">{category.name}</span><span className="shrink-0 tabular-nums text-[color:var(--text-primary)]">{formatARS(category.total)}</span></div>
                    <div role="progressbar" aria-label={`Pagado en ${category.name}`} aria-valuemin={0} aria-valuemax={category.total} aria-valuenow={category.paid} className="mt-2 h-1.5 overflow-hidden rounded-full bg-[color:var(--canvas)]">
                      <span className="block h-full rounded-full bg-[color:var(--secondary)]" style={{ width: `${progress}%` }} />
                    </div>
                  </li>;
                })}
              </ul>
            </div>
          )}
        </section>

        {month.items.length === 0 ? (
          <div className="mt-8 rounded-[var(--radius-md)] border border-dashed border-[color:var(--line-strong)] bg-[color:var(--canvas-raised)] px-5 py-8 text-center sm:py-10">
            <h3 className="display-type text-3xl text-[color:var(--text-primary)]">Todavía no hay pagos para este mes</h3>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[color:var(--text-secondary)]">Puedes agregar tus pagos desde administración y volver aquí para llevar el seguimiento mensual.</p>
            <Link href="/pagos/administracion" className="iris-button mt-5 inline-flex min-h-11 items-center justify-center px-5 text-sm font-semibold">Administrar pagos</Link>
          </div>
        ) : (
          <div className="mt-10 space-y-10">
            <PaymentList title="Pendientes" items={pending} busyId={busyId} onToggle={markPaid} onEdit={(item, field) => { setError(""); setEditor({ item, field }); }} onReset={resetAmount} />
            <PaymentList title="Pagados" items={paid} busyId={busyId} onToggle={markPaid} onEdit={(item, field) => { setError(""); setEditor({ item, field }); }} onReset={resetAmount} muted />
          </div>
        )}
        <div className="mt-10 border-t border-[color:var(--line)] pt-6">
          <Link href="/pagos/administracion" className="inline-flex min-h-11 items-center text-sm font-medium text-[color:var(--accent-soft)] underline decoration-[color:var(--line-strong)] underline-offset-4 hover:text-[color:var(--text-primary)]">Administrar pagos</Link>
        </div>
      </section>

      {editor && <MonthEditDialog editor={editor} error={error} busy={busyId === editor.item.id} onClose={closeEditor} onSubmit={(event) => void saveEdit(event)} />}
    </DashboardShell>
  );
}

function MonthEditDialog({ editor, error, busy, onClose, onSubmit }: { editor: { item: PaymentMonthItem; field: "amount" | "note" }; error: string; busy: boolean; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const focusRef = useRef<HTMLElement | null>(null);
  const { dialogRef, onKeyDown } = useDialogKeyboard<HTMLFormElement>(onClose, focusRef);
  return <div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-[color:var(--canvas)]/90 p-4" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form ref={dialogRef} onKeyDown={onKeyDown} onSubmit={onSubmit} className="w-full max-w-md rounded-[var(--radius-lg)] border border-[color:var(--line-strong)] bg-[color:var(--canvas-raised)] p-5 shadow-[var(--shadow-soft)] sm:p-7" role="dialog" aria-modal="true" aria-labelledby="month-edit-title">
      <p className="text-xs font-semibold uppercase tracking-[.14em] text-[color:var(--secondary)]">Este mes solamente</p>
      <h2 id="month-edit-title" className="display-type mt-3 text-3xl text-[color:var(--text-primary)]">{editor.field === "amount" ? "Editar monto" : "Editar nota"}</h2>
      <p className="mt-2 break-words text-sm text-[color:var(--text-secondary)]">{editor.item.title}</p>
      {editor.field === "amount" ? <label className="mt-6 block text-sm text-[color:var(--text-secondary)]">Monto en pesos<input ref={(node) => { focusRef.current = node; }} autoFocus name="amount" type="number" min="0" step="1" required defaultValue={editor.item.amount} className={inputClass} /></label> : <label className="mt-6 block text-sm text-[color:var(--text-secondary)]">Nota del mes<textarea ref={(node) => { focusRef.current = node; }} autoFocus name="note" rows={3} defaultValue={editor.item.note ?? ""} className={`${inputClass} py-3`} /></label>}
      {error && <p className="mt-4 text-sm text-[color:var(--danger)]" role="alert">{error}</p>}
      <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onClose} className="min-h-11 rounded-full px-4 text-sm text-[color:var(--text-secondary)] hover:bg-[color:var(--surface)]">Cancelar</button>
        <button type="submit" disabled={busy} className="iris-button min-h-11 px-5 text-sm font-semibold disabled:opacity-50">{busy ? "Guardando…" : "Guardar"}</button>
      </div>
    </form>
  </div>;
}

function PaymentList({ title, items, busyId, onToggle, onEdit, onReset, muted = false }: { title: string; items: PaymentMonthItem[]; busyId: string | null; onToggle: (item: PaymentMonthItem) => void; onEdit: (item: PaymentMonthItem, field: "amount" | "note") => void; onReset: (item: PaymentMonthItem) => void; muted?: boolean }) {
  return <section aria-label={title}>
    <div className="mb-4 flex items-baseline justify-between gap-4"><h3 className="display-type text-3xl text-[color:var(--text-primary)]">{title}</h3><span className="text-sm tabular-nums text-[color:var(--text-muted)]">{items.length}</span></div>
    {items.length ? <ul className="space-y-3">{items.map((item) => {
      const busy = busyId === item.id;
      return <li key={item.id}>
        <article className={`min-w-0 rounded-[var(--radius-md)] border border-[color:var(--line)] p-4 sm:p-5 ${muted ? "bg-[color:var(--canvas-raised)]" : "bg-[color:var(--surface)]"}`}>
          <div className="flex min-w-0 items-start gap-3 sm:gap-4">
            <button type="button" disabled={busy} aria-pressed={item.paid} aria-label={`${item.paid ? "Marcar como pendiente" : "Marcar como pagado"}: ${item.title}`} onClick={() => void onToggle(item)} className={`mt-0.5 grid size-11 shrink-0 place-items-center rounded-full border transition-colors disabled:cursor-wait disabled:opacity-50 ${item.paid ? "border-[color:var(--secondary)] bg-[color:var(--secondary)] text-[color:var(--canvas)]" : "border-[color:var(--line-strong)] text-transparent hover:border-[color:var(--accent)] hover:bg-[color:var(--surface-raised)]"}`}><IconCheck className="size-4" /></button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                <div className="min-w-0">
                  <h4 className={`break-words text-base font-medium leading-6 ${muted ? "text-[color:var(--text-secondary)]" : "text-[color:var(--text-primary)]"}`}>{item.title}</h4>
                  <p className="mt-1 text-sm text-[color:var(--text-muted)]">{item.categoryName}{item.installmentNumber && item.installmentsTotal ? ` · Cuota ${item.installmentNumber} de ${item.installmentsTotal}` : ""}</p>
                </div>
                <p className={`shrink-0 tabular-nums text-base font-semibold ${muted ? "text-[color:var(--text-secondary)]" : "text-[color:var(--text-primary)]"}`}>{formatARS(item.amount)}</p>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[color:var(--text-muted)]">
                <span>{item.dueDateKey ? `Vence el ${Number(item.dueDateKey.slice(8))}` : "Sin fecha"}</span>
                {item.overdue && !item.paid && <span className="rounded-full border border-[color:var(--warm)]/50 bg-[color:var(--warm)]/10 px-2 py-1 font-medium text-[color:var(--warm)]">Vencido</span>}
              </div>
              {item.note && <p className="mt-3 break-words border-l border-[color:var(--line-strong)] pl-3 text-sm leading-6 text-[color:var(--text-secondary)]">{item.note}</p>}
              <div className="mt-3 flex flex-wrap gap-1">
                <button type="button" disabled={busy} onClick={() => onEdit(item, "amount")} className="min-h-11 rounded-lg px-3 text-xs text-[color:var(--text-secondary)] underline decoration-[color:var(--line-strong)] underline-offset-4 hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)]">Editar monto del mes</button>
                <button type="button" disabled={busy} onClick={() => onEdit(item, "note")} className="min-h-11 rounded-lg px-3 text-xs text-[color:var(--text-secondary)] underline decoration-[color:var(--line-strong)] underline-offset-4 hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)]">{item.note ? "Editar nota" : "Agregar nota"}</button>
                <button type="button" disabled={busy} onClick={() => void onReset(item)} className="min-h-11 rounded-lg px-3 text-xs text-[color:var(--text-muted)] hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)]">Volver al monto base</button>
              </div>
            </div>
          </div>
        </article>
      </li>;
    })}</ul> : <p className="rounded-[var(--radius-md)] border border-dashed border-[color:var(--line)] px-5 py-6 text-sm text-[color:var(--text-muted)]">{muted ? "Todavía no hay pagos marcados como pagados." : "No quedan pagos pendientes para este mes."}</p>}
  </section>;
}

function MonthNavigation({ month }: { month: PaymentsPageData["month"] }) {
  return <nav aria-label="Cambiar mes" className="flex flex-wrap items-center gap-1 self-start rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--canvas-raised)] p-1 sm:self-auto">
    <Link href={`/pagos?month=${month.previousMonthKey}`} aria-label="Ver mes anterior" className="grid size-11 place-items-center rounded-xl text-2xl text-[color:var(--secondary)] hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)]">‹</Link>
    <span aria-live="polite" className="min-w-28 px-2 text-center text-xs font-medium text-[color:var(--text-secondary)]">{month.isCurrentMonth ? "Mes actual" : "Mes elegido"}</span>
    <Link href={`/pagos?month=${month.nextMonthKey}`} aria-label="Ver mes siguiente" className="grid size-11 place-items-center rounded-xl text-2xl text-[color:var(--secondary)] hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--text-primary)]">›</Link>
    {!month.isCurrentMonth && <Link href="/pagos" className="min-h-11 rounded-xl bg-[color:var(--accent)] px-3 py-3 text-xs font-semibold text-[color:var(--canvas)] hover:bg-[color:var(--accent-soft)]">Este mes</Link>}
  </nav>;
}

function Metric({ label, value, tone = "normal" }: { label: string; value: string; tone?: "normal" | "sage" | "warm" }) {
  return <div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-[.13em] text-[color:var(--text-muted)] sm:text-xs">{label}</p><p className={`mt-2 break-words text-base font-medium tabular-nums sm:text-lg ${tone === "sage" ? "text-[color:var(--secondary)]" : tone === "warm" ? "text-[color:var(--warm)]" : "text-[color:var(--text-primary)]"}`}>{value}</p></div>;
}

function byDueDate(a: PaymentMonthItem, b: PaymentMonthItem) {
  return (a.dueDateKey ?? "9999-99-99").localeCompare(b.dueDateKey ?? "9999-99-99") || a.title.localeCompare(b.title, "es");
}

function formatARS(amount: number) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(amount);
}

function capitalizeMonth(label: string) {
  return label ? label[0].toLocaleUpperCase("es-ES") + label.slice(1) : label;
}

const inputClass = "mt-2 min-h-12 w-full rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas)] px-4 text-base text-[color:var(--text-primary)] outline-none focus:border-[color:var(--accent)]";
