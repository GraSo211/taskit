"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type CSSProperties, type FormEvent } from "react";
import { setPaymentMonth } from "@/app/actions/payments";
import { DashboardShell } from "@/components/DashboardShell";
import { MoreMenu } from "@/components/MoreMenu";
import { IconCheck } from "@/components/icons";
import { signOut } from "@/lib/auth-client";
import type { PaymentMonthItem, PaymentsPageData } from "@/lib/payment-types";
import { useDialogKeyboard } from "@/components/useDialogKeyboard";
import { formatARS, monthLabel } from "@/lib/payment-logic";
import "@/app/views.css";
import "./pagos.css";

export default function PaymentsChecklist({ data }: { data: PaymentsPageData }) {
  const router = useRouter();
  const { month } = data;
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [editor, setEditor] = useState<{ item: PaymentMonthItem; field: "amount" | "note" } | null>(null);
  const closeEditor = () => setEditor(null);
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
    <DashboardShell userName={data.user.name} onSignOut={logout} heading="Pagos" description="Lo que vence este mes y lo que ya está resuelto.">
      <section className="vw-payments ui-enter" aria-labelledby="payments-title">
        <header className="pg-head">
          <h2 id="payments-title">{capitalizeMonth(month.monthLabel)}</h2>
          <MonthNavigation month={month} />
        </header>

        {error && <p className="vw-state-message" role="alert">{error}</p>}

        {month.previousPending > 0 && <p className="pg-before">
          {month.previousPending === 1 ? "Quedó 1 pago" : `Quedaron ${month.previousPending} pagos`} sin marcar de {monthLabel(month.previousMonthKey)}.
          <Link href={`/pagos?month=${month.previousMonthKey}`}>Ver ese mes</Link>
        </p>}
        {month.items.length > 0 && <Summary month={month} />}

        {month.items.length === 0 ? (
          <div className="vw-payment-empty text-center">
            <h3 className="display-type text-3xl text-[color:var(--text-primary)]">Todavía no hay pagos para este mes</h3>
            <p className="mx-auto mt-3 max-w-lg text-sm leading-6 text-[color:var(--text-secondary)]">Puedes agregar tus pagos desde administración y volver aquí para llevar el seguimiento mensual.</p>
            <Link href="/pagos/administracion" className="ui-button mt-5">Administrar pagos</Link>
          </div>
        ) : (
          <div className="pg-lists">
            <PaymentList title="Pendientes" items={pending} busyId={busyId} onToggle={markPaid} onEdit={(item, field) => { setError(""); setEditor({ item, field }); }} onReset={resetAmount} />
            <PaymentList title="Pagados" items={paid} busyId={busyId} onToggle={markPaid} onEdit={(item, field) => { setError(""); setEditor({ item, field }); }} onReset={resetAmount} />
          </div>
        )}
        {month.items.length > 0 && <div className="border-t border-[color:var(--line)] pt-5">
          <Link href="/pagos/administracion" className="vw-action-link text-sm font-medium">Administrar pagos</Link>
        </div>}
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
      <h2 id="month-edit-title" className="display-type mt-2 text-2xl">{editor.field === "amount" ? "Editar monto" : "Editar nota"}</h2>
      <p className="mt-2 break-words text-sm text-[color:var(--text-secondary)]">{editor.item.title}. Cambia solo este mes.</p>
      {editor.field === "amount" ? <label className="ui-label mt-6">Monto en pesos<input ref={(node) => { focusRef.current = node; }} autoFocus name="amount" type="number" min="0" step="1" required defaultValue={editor.item.amount} className="ui-field" /></label> : <label className="ui-label mt-6">Nota del mes<textarea ref={(node) => { focusRef.current = node; }} autoFocus name="note" rows={3} defaultValue={editor.item.note ?? ""} className="ui-field" /></label>}
      {error && <p className="vw-state-message mt-4" role="alert">{error}</p>}
      <div className="vw-dialog-actions">
        <button type="button" onClick={onClose} className="ui-button-ghost">Cancelar</button>
        <button type="submit" disabled={busy} className="ui-button disabled:opacity-50">{busy ? "Guardando…" : "Guardar"}</button>
      </div>
    </form>
  </div>;
}

function Summary({ month }: { month: PaymentsPageData["month"] }) {
  const { total, paidTotal, pendingTotal, paidCount, totalCount, byCategory } = month.summary;
  const progress = total ? Math.min(100, (paidTotal / total) * 100) : 0;
  const headline = formatARS(pendingTotal || total);
  return <section className="pg-receipt" aria-label="Resumen del mes">
    <p>{pendingTotal === 0 ? "Todo pagado" : "Falta pagar"}</p>
    <strong className="pg-total" style={{ "--digits": headline.length } as CSSProperties}>{headline}</strong>
    <div className="pg-bar" role="progressbar" aria-label="Pagado del mes" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress)}><i style={{ width: `${progress}%` }} /></div>
    <p>{paidCount} de {totalCount} pagos hechos. Llevas {formatARS(paidTotal)} de {formatARS(total)}.</p>
    {byCategory.length > 1 && <ul className="pg-categories">{byCategory.map((category) => <li key={category.categoryId} data-paid={category.paid >= category.total}>
      <span>{category.name}</span><i aria-hidden="true" /><b>{formatARS(category.total)}</b></li>)}</ul>}
  </section>;
}

function PaymentList({ title, items, busyId, onToggle, onEdit, onReset }: { title: string; items: PaymentMonthItem[]; busyId: string | null; onToggle: (item: PaymentMonthItem) => void; onEdit: (item: PaymentMonthItem, field: "amount" | "note") => void; onReset: (item: PaymentMonthItem) => void }) {
  if (items.length === 0) return null;
  return <section aria-label={title}>
    <h3 className="pg-title">{title}</h3>
    <ul className="pg-list">{items.map((item) => {
      const busy = busyId === item.id;
      const due = item.dueDateKey ? `${item.overdue && !item.paid ? "Venció" : "Vence"} el ${Number(item.dueDateKey.slice(8))}` : "Sin fecha";
      return <li key={item.id} data-find={item.id} data-paid={item.paid}>
        <button type="button" className="pg-check" disabled={busy} aria-pressed={item.paid} aria-label={`${item.paid ? "Marcar como pendiente" : "Marcar como pagado"}: ${item.title}`} onClick={() => onToggle(item)}>{item.paid && <IconCheck className="size-5" />}</button>
        <div className="pg-text">
          <h4>{item.title}</h4>
          <p>{!item.paid && <span data-overdue={item.overdue}>{due}. </span>}{item.categoryName}{item.installmentNumber && item.installmentsTotal ? `, cuota ${item.installmentNumber} de ${item.installmentsTotal}` : ""}</p>
          {item.note && <p className="pg-note">{item.note}</p>}
        </div>
        <strong>{formatARS(item.amount)}</strong>
        <MoreMenu label={`Cambiar ${item.title}`}>
            <button type="button" disabled={busy} onClick={() => onEdit(item, "amount")}>Cambiar el monto de este mes</button>
            <button type="button" disabled={busy} onClick={() => onReset(item)}>Volver al monto de siempre</button>
            <button type="button" disabled={busy} onClick={() => onEdit(item, "note")}>{item.note ? "Editar la nota" : "Añadir una nota"}</button>
          </MoreMenu>
      </li>;
    })}</ul>
  </section>;
}

function MonthNavigation({ month }: { month: PaymentsPageData["month"] }) {
  return <nav aria-label="Cambiar mes" className="pg-nav">
    {!month.isCurrentMonth && <Link href="/pagos" className="ui-button-ghost">Este mes</Link>}
    <Link href={`/pagos?month=${month.previousMonthKey}`} className="pg-arrow" aria-label="Ver mes anterior">‹</Link>
    <Link href={`/pagos?month=${month.nextMonthKey}`} className="pg-arrow" aria-label="Ver mes siguiente">›</Link>
  </nav>;
}

function byDueDate(a: PaymentMonthItem, b: PaymentMonthItem) {
  return (a.dueDateKey ?? "9999-99-99").localeCompare(b.dueDateKey ?? "9999-99-99") || a.title.localeCompare(b.title, "es");
}


function capitalizeMonth(label: string) {
  return label ? label[0].toLocaleUpperCase("es-ES") + label.slice(1) : label;
}
