"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { setPaymentMonth } from "@/app/actions/payments";
import { DashboardShell } from "@/components/DashboardShell";
import { IconCalendar, IconCheck, IconHistory, IconHome, IconTarget, IconWallet } from "@/components/icons";
import { signOut } from "@/lib/auth-client";
import type { PaymentMonthItem, PaymentsPageData } from "@/lib/payment-types";
import { useDialogKeyboard } from "@/components/useDialogKeyboard";
import "@/app/views.css";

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
    { label: "Proyectos", href: "/projects", active: false, icon: <IconTarget className="size-5" /> },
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
      <section className="vw-payments ui-enter" aria-labelledby="payments-title">
        <div className="vw-section-heading">
          <div>
            <p className="ui-label vw-eyebrow">Tu mes, a tu ritmo</p>
            <h2 id="payments-title">{capitalizeMonth(month.monthLabel)}</h2>
            <p>{month.isCurrentMonth ? "Mes actual" : "Mes elegido"}{month.todayKey.startsWith(month.monthKey) && month.isCurrentMonth ? " · hoy" : ""}</p>
          </div>
          <MonthNavigation month={month} />
        </div>

        {error && <p className="vw-state-message" role="alert">{error}</p>}

        <section className="ui-card vw-month-summary" aria-label="Resumen del mes">
          <div className="vw-metrics">
            <Metric label="Total del mes" value={formatARS(month.summary.total)} />
            <Metric label="Pagado" value={formatARS(month.summary.paidTotal)} tone="success" />
            <Metric label="Pendiente" value={formatARS(month.summary.pendingTotal)} tone="warm" />
            <Metric label="Pagados / total" value={`${month.summary.paidCount} / ${month.summary.totalCount}`} />
          </div>
          {month.summary.byCategory.length > 0 && (
            <div className="vw-category-progress mt-5">
              <h3 className="ui-label">Por categoría</h3>
              <ul>
                {month.summary.byCategory.map((category) => {
                  const progress = category.total ? Math.min(100, (category.paid / category.total) * 100) : 0;
                  return <li key={category.categoryId} className="min-w-0">
                    <div className="flex justify-between gap-3 text-sm"><span className="truncate text-[color:var(--text-secondary)]">{category.name}</span><span className="shrink-0 tabular-nums text-[color:var(--text-primary)]">{formatARS(category.total)}</span></div>
                    <div role="progressbar" aria-label={`Pagado en ${category.name}`} aria-valuemin={0} aria-valuemax={category.total} aria-valuenow={category.paid} className="mt-2 h-1.5 overflow-hidden rounded-full bg-[color:var(--canvas)]">
                      <span style={{ width: `${progress}%` }} />
                    </div>
                  </li>;
                })}
              </ul>
            </div>
          )}
        </section>

        {month.items.length === 0 ? (
          <div className="vw-payment-empty text-center">
            <h3 className="display-type text-3xl text-[color:var(--text-primary)]">Todavía no hay pagos para este mes</h3>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[color:var(--text-secondary)]">Puedes agregar tus pagos desde administración y volver aquí para llevar el seguimiento mensual.</p>
            <Link href="/pagos/administracion" className="ui-button mt-5">Administrar pagos</Link>
          </div>
        ) : (
          <div className="mt-10 space-y-10">
            <PaymentList title="Pendientes" items={pending} busyId={busyId} onToggle={markPaid} onEdit={(item, field) => { setError(""); setEditor({ item, field }); }} onReset={resetAmount} />
            <PaymentList title="Pagados" items={paid} busyId={busyId} onToggle={markPaid} onEdit={(item, field) => { setError(""); setEditor({ item, field }); }} onReset={resetAmount} muted />
          </div>
        )}
        <div className="border-t border-[color:var(--line)] pt-5">
          <Link href="/pagos/administracion" className="vw-action-link text-sm font-medium">Administrar pagos</Link>
        </div>
      </section>

      {editor && <MonthEditDialog editor={editor} error={error} busy={busyId === editor.item.id} onClose={closeEditor} onSubmit={(event) => void saveEdit(event)} />}
    </DashboardShell>
  );
}

function MonthEditDialog({ editor, error, busy, onClose, onSubmit }: { editor: { item: PaymentMonthItem; field: "amount" | "note" }; error: string; busy: boolean; onClose: () => void; onSubmit: (event: FormEvent<HTMLFormElement>) => void }) {
  const focusRef = useRef<HTMLElement | null>(null);
  const { dialogRef, onKeyDown } = useDialogKeyboard<HTMLFormElement>(onClose, focusRef);
  return <div className="vw-dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <form ref={dialogRef} onKeyDown={onKeyDown} onSubmit={onSubmit} className="vw-dialog max-w-md" role="dialog" aria-modal="true" aria-labelledby="month-edit-title" data-lenis-prevent>
      <p className="ui-label vw-eyebrow">Este mes solamente</p>
      <h2 id="month-edit-title" className="display-type mt-2 text-2xl">{editor.field === "amount" ? "Editar monto" : "Editar nota"}</h2>
      <p className="mt-2 break-words text-sm text-[color:var(--text-secondary)]">{editor.item.title}</p>
      {editor.field === "amount" ? <label className="ui-label mt-6">Monto en pesos<input ref={(node) => { focusRef.current = node; }} autoFocus name="amount" type="number" min="0" step="1" required defaultValue={editor.item.amount} className="ui-field" /></label> : <label className="ui-label mt-6">Nota del mes<textarea ref={(node) => { focusRef.current = node; }} autoFocus name="note" rows={3} defaultValue={editor.item.note ?? ""} className="ui-field" /></label>}
      {error && <p className="vw-state-message mt-4" role="alert">{error}</p>}
      <div className="vw-dialog-actions">
        <button type="button" onClick={onClose} className="ui-button-ghost">Cancelar</button>
        <button type="submit" disabled={busy} className="ui-button disabled:opacity-50">{busy ? "Guardando…" : "Guardar"}</button>
      </div>
    </form>
  </div>;
}

function PaymentList({ title, items, busyId, onToggle, onEdit, onReset, muted = false }: { title: string; items: PaymentMonthItem[]; busyId: string | null; onToggle: (item: PaymentMonthItem) => void; onEdit: (item: PaymentMonthItem, field: "amount" | "note") => void; onReset: (item: PaymentMonthItem) => void; muted?: boolean }) {
  return <section aria-label={title}>
    <div className="mb-3 flex items-baseline justify-between gap-4"><h3 className="text-lg font-semibold text-[color:var(--text-primary)]">{title}</h3><span className="ui-chip">{items.length}</span></div>
    {items.length ? <ul className="vw-payment-list">{items.map((item) => {
      const busy = busyId === item.id;
      return <li key={item.id}>
        <article className={`ui-card vw-payment-item ${muted ? "opacity-80" : ""}`}>
          <div className="flex min-w-0 items-start gap-3 sm:gap-4">
            <button type="button" disabled={busy} aria-pressed={item.paid} aria-label={`${item.paid ? "Marcar como pendiente" : "Marcar como pagado"}: ${item.title}`} onClick={() => void onToggle(item)} className="vw-payment-checkbox mt-0.5 disabled:cursor-wait disabled:opacity-50"><IconCheck className="size-4" /></button>
            <div className="min-w-0 flex-1">
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                <div className="min-w-0">
                  <h4 className="break-words text-base font-medium leading-6 text-[color:var(--text-primary)]">{item.title}</h4>
                  <div className="mt-1 flex flex-wrap items-center gap-2">
                    <span className="ui-chip">{item.categoryName}</span>
                    {item.installmentNumber && item.installmentsTotal && <span className="text-xs text-[color:var(--text-muted)]">Cuota {item.installmentNumber} de {item.installmentsTotal}</span>}
                  </div>
                </div>
                <p className="vw-payment-amount shrink-0 text-base font-semibold text-[color:var(--text-primary)]">{formatARS(item.amount)}</p>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[color:var(--text-muted)]">
                <span>{item.dueDateKey ? `Vence el ${Number(item.dueDateKey.slice(8))}` : "Sin fecha"}</span>
                <span className={`ui-chip ${item.paid ? "vw-payment-status-paid" : item.overdue ? "vw-payment-status-overdue" : "vw-payment-status-pending"}`}>{item.paid ? "Pagado" : item.overdue ? "Vencido" : "Pendiente"}</span>
              </div>
              {item.note && <p className="vw-payment-note mt-3 break-words text-sm leading-6 text-[color:var(--text-secondary)]">{item.note}</p>}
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
  return <nav aria-label="Cambiar mes" className="vw-month-nav">
    <Link href={`/pagos?month=${month.previousMonthKey}`} aria-label="Ver mes anterior">‹</Link>
    <span aria-live="polite" className="vw-month-label">{month.isCurrentMonth ? "Mes actual" : "Mes elegido"}</span>
    <Link href={`/pagos?month=${month.nextMonthKey}`} aria-label="Ver mes siguiente">›</Link>
    {!month.isCurrentMonth && <Link href="/pagos" className="ui-button vw-current-month">Este mes</Link>}
  </nav>;
}

function Metric({ label, value, tone = "normal" }: { label: string; value: string; tone?: "normal" | "success" | "warm" }) {
  return <div className={`vw-metric ${tone === "success" ? "vw-metric-success" : tone === "warm" ? "vw-metric-warm" : ""}`}><p className="ui-label">{label}</p><p className="ui-kpi">{value}</p></div>;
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
