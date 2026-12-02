"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { createPayment, createPaymentCategory, importOdsPayments, setPaymentActive, updatePayment } from "@/app/actions/payments";
import { DashboardShell } from "@/components/DashboardShell";
import { IconCalendar, IconHistory, IconHome, IconWallet } from "@/components/icons";
import { useDialogKeyboard } from "@/components/useDialogKeyboard";
import { signOut } from "@/lib/auth-client";
import { isValidMonthKey, monthsElapsed } from "@/lib/payment-logic";
import type { PaymentAdminItem, PaymentAdminPageData, PaymentKind } from "@/lib/payment-types";

type EditorValue = PaymentAdminItem | "new";

export default function PaymentAdmin({ data }: { data: PaymentAdminPageData }) {
  const router = useRouter();
  const [editor, setEditor] = useState<EditorValue | null>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navItems = [
    { label: "Resumen", href: "/", active: false, icon: <IconHome className="size-5" /> },
    { label: "Diarias", href: "/daily", active: false, icon: <IconCalendar className="size-5" /> },
    { label: "Semanales", href: "/weekly", active: false, icon: <IconCalendar className="size-5" /> },
    { label: "Eventos", href: "/events", active: false, icon: <IconCalendar className="size-5" /> },
    { label: "Pagos", href: "/pagos", active: true, icon: <IconWallet className="size-5" /> },
    { label: "Historial", href: "/history", active: false, icon: <IconHistory className="size-5" /> },
  ];
  const active = data.payments.filter((item) => item.active);
  const archived = data.payments.filter((item) => !item.active);
  const groups = data.categories
    .map((category) => [category.name, active.filter((payment) => payment.categoryId === category.id)] as const)
    .filter(([, payments]) => payments.length > 0);

  async function logout() {
    await signOut();
    router.push("/inicio");
    router.refresh();
  }

  async function toggleActive(payment: PaymentAdminItem) {
    setError("");
    setMessage("");
    setBusy(true);
    try {
      await setPaymentActive(payment.id, !payment.active);
      router.refresh();
    } catch {
      setError("No pudimos actualizar este pago. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  async function importPayments() {
    setError("");
    setMessage("");
    setBusy(true);
    try {
      const result = await importOdsPayments();
      setMessage(`Se importaron ${result.created} gastos.`);
      router.refresh();
    } catch {
      setError("No pudimos importar los gastos. Inténtalo de nuevo.");
    } finally {
      setBusy(false);
    }
  }

  function closeEditor() {
    if (!busy) setEditor(null);
  }

  return <DashboardShell userName={data.user.name} navItems={navItems} onSignOut={logout} heading="Administración de pagos" description="Organiza los pagos de tu checklist mensual. Puedes agregar tantos como necesites.">
    <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <Link href="/pagos" className="min-h-11 self-start py-3 text-sm text-[color:var(--text-secondary)] underline decoration-[color:var(--line-strong)] underline-offset-4 hover:text-[color:var(--text-primary)]">Volver a la checklist</Link>
      <button type="button" onClick={() => { setError(""); setMessage(""); setEditor("new"); }} className="iris-button min-h-11 px-5 text-sm font-semibold">Agregar pago</button>
    </div>

    <section className="mb-9 rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--canvas-raised)] p-5 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-6">
      <div className="min-w-0">
        <h2 className="text-base font-medium text-[color:var(--text-primary)]">Importar gastos del ODS</h2>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[color:var(--text-secondary)]">Carga los 13 gastos de tu planilla de ejemplo —suscripciones, mascotas, servicios, tarjeta y cuotas—. No duplica pagos por título y no limita cuántos puedes agregar después.</p>
        {message && <p className="mt-3 text-sm text-[color:var(--secondary)]" role="status">{message}</p>}
        {error && <p className="mt-3 text-sm text-[color:var(--danger)]" role="alert">{error}</p>}
      </div>
      <button type="button" disabled={busy} onClick={() => void importPayments()} className="mt-4 min-h-11 shrink-0 rounded-full border border-[color:var(--line-strong)] px-4 text-sm font-medium text-[color:var(--text-secondary)] transition-colors hover:border-[color:var(--accent)] hover:text-[color:var(--text-primary)] disabled:cursor-wait disabled:opacity-50 sm:mt-0">{busy ? "Procesando…" : "Importar gastos del ODS"}</button>
    </section>

    {active.length ? <div className="space-y-10">
      {groups.map(([category, payments]) => <section key={category} aria-labelledby={`category-${slug(category)}`}>
        <div className="mb-4 flex flex-col justify-between gap-1 border-b border-[color:var(--line)] pb-3 sm:flex-row sm:items-end">
          <h2 id={`category-${slug(category)}`} className="text-lg font-medium text-[color:var(--text-primary)]">{category}</h2>
          <p className="text-sm text-[color:var(--text-muted)]">Total mensual <span className="ml-1 tabular-nums text-[color:var(--text-secondary)]">{formatARS(monthlyTotal(payments))}</span></p>
        </div>
        <ul className="space-y-3">{payments.map((payment) => <li key={payment.id}><PaymentCard payment={payment} busy={busy} onEdit={() => { setError(""); setEditor(payment); }} onToggle={() => void toggleActive(payment)} /></li>)}</ul>
      </section>)}
    </div> : <EmptyPayments onAdd={() => setEditor("new")} />}

    {archived.length > 0 && <section className="mt-12" aria-labelledby="archived-title">
      <h2 id="archived-title" className="display-type mb-4 text-3xl text-[color:var(--text-primary)]">Archivados</h2>
      <ul className="space-y-3">{archived.map((payment) => <li key={payment.id}><PaymentCard payment={payment} busy={busy} onEdit={() => { setError(""); setEditor(payment); }} onToggle={() => void toggleActive(payment)} /></li>)}</ul>
    </section>}

    {editor && <PaymentEditor data={data} payment={editor === "new" ? undefined : editor} busy={busy} error={error} onError={setError} onClose={closeEditor} onSaved={() => { setEditor(null); router.refresh(); }} />}
  </DashboardShell>;
}

function PaymentCard({ payment, busy, onEdit, onToggle }: { payment: PaymentAdminItem; busy: boolean; onEdit: () => void; onToggle: () => void }) {
  return <article className={`rounded-[var(--radius-md)] border border-[color:var(--line)] bg-[color:var(--surface)] p-4 sm:p-5 ${payment.active ? "" : "opacity-65"}`}>
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h3 className="break-words text-base font-medium text-[color:var(--text-primary)]">{payment.title}</h3>
          {!payment.active && <span className="rounded-full border border-[color:var(--line-strong)] px-2 py-1 text-[10px] uppercase tracking-[.12em] text-[color:var(--text-muted)]">Archivado</span>}
        </div>
        <p className="mt-2 text-sm text-[color:var(--text-secondary)]">{kindLabel(payment.kind)} <span className="px-1 text-[color:var(--line-strong)]">·</span> {formatARS(payment.amount)} <span className="px-1 text-[color:var(--line-strong)]">·</span> {payment.dueDay ? `Día ${payment.dueDay}` : "Sin fecha"}</p>
        <p className="mt-1 text-xs text-[color:var(--text-muted)]">Inicio: {readableMonth(payment.startMonth)}{payment.kind === "INSTALLMENTS" && payment.remainingInstallments !== null ? ` · ${payment.remainingInstallments} cuotas restantes` : ""}</p>
        {payment.note && <p className="mt-3 break-words text-sm leading-6 text-[color:var(--text-secondary)]">{payment.note}</p>}
      </div>
      <div className="flex shrink-0 gap-2">
        <button type="button" disabled={busy} onClick={onEdit} className="min-h-11 rounded-full border border-[color:var(--line-strong)] px-4 text-sm text-[color:var(--text-secondary)] hover:border-[color:var(--accent)] hover:text-[color:var(--text-primary)] disabled:opacity-50">Editar</button>
        <button type="button" disabled={busy} onClick={onToggle} className={`min-h-11 rounded-full px-4 text-sm disabled:opacity-50 ${payment.active ? "text-[color:var(--danger)] hover:bg-[color:var(--danger)]/10" : "text-[color:var(--secondary)] hover:bg-[color:var(--secondary)]/10"}`}>{payment.active ? "Archivar" : "Restaurar"}</button>
      </div>
    </div>
  </article>;
}

function PaymentEditor({ data, payment, busy, error, onError, onClose, onSaved }: { data: PaymentAdminPageData; payment?: PaymentAdminItem; busy: boolean; error: string; onError: (message: string) => void; onClose: () => void; onSaved: () => void }) {
  const router = useRouter();
  const titleRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [kind, setKind] = useState<PaymentKind>(payment?.kind ?? "MONTHLY");
  const [categoryId, setCategoryId] = useState(payment?.categoryId ?? data.categories[0]?.id ?? "");
  const [addingCategory, setAddingCategory] = useState(false);
  const [categoryName, setCategoryName] = useState("");
  const [categoryBusy, setCategoryBusy] = useState(false);
  const close = () => { if (!busy && !saving) onClose(); };
  const { dialogRef, onKeyDown } = useDialogKeyboard<HTMLDivElement>(close, titleRef);
  const now = new Date();
  const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [startMonth, setStartMonth] = useState(payment?.startMonth ?? currentMonth);
  const [installmentsTotal, setInstallmentsTotal] = useState(payment?.installmentsTotal ?? 0);
  const elapsed = isValidMonthKey(startMonth) ? monthsElapsed(startMonth, currentMonth) : 0;
  const remaining = installmentsTotal > 0 ? Math.max(0, installmentsTotal - Math.max(0, elapsed)) : 0;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onError("");
    const form = new FormData(event.currentTarget);
    const title = String(form.get("title") ?? "").trim();
    const category = categoryId;
    const amount = Number(form.get("amount"));
    const dueDayRaw = String(form.get("dueDay") ?? "");
    const dueDay = dueDayRaw ? Number(dueDayRaw) : null;
    const startMonthValue = String(form.get("startMonth") ?? "");
    const installmentsTotalValue = kind === "INSTALLMENTS" ? Number(form.get("installmentsTotal")) : null;
    if (!title || !category || !Number.isInteger(amount) || amount < 0 || !/^\d{4}-\d{2}$/.test(startMonthValue) || (dueDay !== null && (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31)) || (kind === "INSTALLMENTS" && (!installmentsTotalValue || !Number.isInteger(installmentsTotalValue) || installmentsTotalValue < 1))) {
      onError("Revisa el título, la categoría, el monto y los datos de inicio. El día debe estar entre 1 y 31.");
      return;
    }
    const values = { title, categoryId: category, kind, amount, dueDay, startMonth: startMonthValue, installmentsTotal: installmentsTotalValue, note: String(form.get("note") ?? "").trim() || null };
    setSaving(true);
    try {
      if (payment) await updatePayment({ paymentId: payment.id, ...values });
      else await createPayment(values);
      onSaved();
    } catch {
      onError("No pudimos guardar el pago. Revisa los datos e inténtalo de nuevo.");
    } finally {
      setSaving(false);
    }
  }

  async function addCategory() {
    const name = categoryName.trim();
    if (!name) { onError("Escribe el nombre de la categoría."); return; }
    onError("");
    setCategoryBusy(true);
    try {
      const created = await createPaymentCategory({ name });
      setCategoryId(created.id);
      setCategoryName("");
      setAddingCategory(false);
      router.refresh();
    } catch {
      onError("No pudimos crear la categoría. Inténtalo de nuevo.");
    } finally {
      setCategoryBusy(false);
    }
  }

  return <div className="fixed inset-0 z-50 overflow-y-auto bg-[color:var(--canvas)]/90 p-4 sm:grid sm:place-items-center" data-lenis-prevent>
    <div ref={dialogRef} onKeyDown={onKeyDown} role="dialog" aria-modal="true" aria-labelledby="payment-editor-title" className="mx-auto my-4 w-full max-w-2xl rounded-[var(--radius-lg)] border border-[color:var(--line-strong)] bg-[color:var(--canvas-raised)] p-5 shadow-[var(--shadow-soft)] sm:p-8">
      <p className="text-xs font-semibold uppercase tracking-[.14em] text-[color:var(--secondary)]">{payment ? "Editar pago" : "Nuevo pago"}</p>
      <h2 id="payment-editor-title" className="display-type mt-3 text-4xl text-[color:var(--text-primary)]">{payment ? "Ajusta sus detalles" : "Añade un pago"}</h2>
      <form onSubmit={(event) => void submit(event)} className="mt-6 grid gap-4 sm:grid-cols-2">
        <label className="sm:col-span-2">Título<input ref={titleRef} autoFocus name="title" required maxLength={120} defaultValue={payment?.title ?? ""} className={inputClass} /></label>
        <div>
          <label htmlFor="payment-category">Categoría</label>
          <div className="flex gap-2">
            <select id="payment-category" value={categoryId} onChange={(event) => setCategoryId(event.target.value)} required className={`${inputClass} min-w-0 flex-1`}>
              <option value="" disabled>Elige una categoría</option>
              {data.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
            <button type="button" onClick={() => { onError(""); setAddingCategory((current) => !current); }} aria-label="Agregar categoría" className="mt-2 grid size-12 shrink-0 place-items-center rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] text-xl text-[color:var(--secondary)] hover:bg-[color:var(--surface)]">+</button>
          </div>
          {addingCategory && <div className="mt-3 flex gap-2">
            <label className="sr-only" htmlFor="new-category">Nombre de la categoría nueva</label>
            <input id="new-category" value={categoryName} onChange={(event) => setCategoryName(event.target.value)} maxLength={60} required placeholder="Nueva categoría" className={`${inputClass} mt-0 min-w-0 flex-1`} />
            <button type="button" disabled={categoryBusy} onClick={() => void addCategory()} className="min-h-12 rounded-full border border-[color:var(--line-strong)] px-3 text-xs text-[color:var(--text-secondary)] disabled:opacity-50">Crear</button>
          </div>}
        </div>
        <label>Tipo<select value={kind} onChange={(event) => setKind(event.target.value as PaymentKind)} className={inputClass}><option value="MONTHLY">Mensual</option><option value="INSTALLMENTS">Cuotas</option><option value="ONE_TIME">Única vez</option></select></label>
        <label>Monto en pesos<input name="amount" type="number" min="0" step="1" required defaultValue={payment?.amount ?? ""} className={inputClass} /></label>
        <label>Día de vencimiento <span className="text-[color:var(--text-muted)]">(opcional)</span><input name="dueDay" type="number" min="1" max="31" step="1" defaultValue={payment?.dueDay ?? ""} className={inputClass} /></label>
        <label>Mes de inicio<input name="startMonth" type="month" required value={startMonth} onChange={(event) => setStartMonth(event.target.value)} className={inputClass} /></label>
        {kind === "INSTALLMENTS" && <div>
          <label>Cantidad de cuotas<input name="installmentsTotal" type="number" min="1" step="1" required value={installmentsTotal || ""} onChange={(event) => setInstallmentsTotal(Number(event.target.value))} className={inputClass} /></label>
          <p className="mt-2 text-xs leading-5 text-[color:var(--text-muted)]">{elapsed >= 0 ? remaining > 0 ? `Quedan ${remaining} ${remaining === 1 ? "cuota" : "cuotas"} desde este mes.` : "El plan ya terminó: no aparece en la checklist." : `${installmentsTotal || 0} cuotas desde ${readableMonth(startMonth)}.`}</p>
          {elapsed >= 0 && remaining > 1 && <button type="button" onClick={() => setInstallmentsTotal(Math.max(0, elapsed) + 1)} className="mt-1 min-h-11 rounded-full border border-[color:var(--line-strong)] px-3 text-xs text-[color:var(--text-secondary)] hover:border-[color:var(--accent)] hover:text-[color:var(--text-primary)]">Recortar cuotas futuras</button>}
        </div>}
        <label className="sm:col-span-2">Nota <span className="text-[color:var(--text-muted)]">(opcional)</span><textarea name="note" rows={3} maxLength={500} defaultValue={payment?.note ?? ""} className={`${inputClass} py-3`} /></label>
        {error && <p className="sm:col-span-2 text-sm leading-6 text-[color:var(--danger)]" role="alert">{error}</p>}
        <div className="mt-2 flex flex-col-reverse gap-2 sm:col-span-2 sm:flex-row sm:justify-end">
          <button type="button" disabled={busy || saving} onClick={close} className="min-h-11 rounded-full px-4 text-sm text-[color:var(--text-secondary)] hover:bg-[color:var(--surface)]">Cancelar</button>
          <button type="submit" disabled={busy || saving || !data.categories.length} className="iris-button min-h-11 px-5 text-sm font-semibold disabled:opacity-50">{busy || saving ? "Guardando…" : payment ? "Guardar cambios" : "Crear pago"}</button>
        </div>
      </form>
    </div>
  </div>;
}

function EmptyPayments({ onAdd }: { onAdd: () => void }) {
  return <div className="rounded-[var(--radius-md)] border border-dashed border-[color:var(--line-strong)] bg-[color:var(--canvas-raised)] px-5 py-8 text-center">
    <h2 className="display-type text-3xl text-[color:var(--text-primary)]">Todavía no hay pagos</h2>
    <p className="mt-3 text-sm text-[color:var(--text-secondary)]">Agrega un pago o importa tus gastos del ODS para empezar.</p>
    <button type="button" onClick={onAdd} className="iris-button mt-5 min-h-11 px-5 text-sm font-semibold">Agregar pago</button>
  </div>;
}

function monthlyTotal(items: PaymentAdminItem[]) {
  const now = new Date();
  const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  return items.reduce((total, item) => {
    if (item.startMonth > month) return total;
    if (item.kind === "ONE_TIME") return total + (item.startMonth === month ? item.amount : 0);
    if (item.kind === "INSTALLMENTS" && !item.remainingInstallments) return total;
    return total + item.amount;
  }, 0);
}

function kindLabel(kind: PaymentKind) {
  return kind === "MONTHLY" ? "Mensual" : kind === "INSTALLMENTS" ? "Cuotas" : "Única vez";
}

function readableMonth(monthKey: string) {
  const [year, month] = monthKey.split("-").map(Number);
  return new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric" }).format(new Date(year, month - 1, 1));
}

function formatARS(amount: number) {
  return new Intl.NumberFormat("es-AR", { style: "currency", currency: "ARS", maximumFractionDigits: 0 }).format(amount);
}

function slug(value: string) {
  return value.toLocaleLowerCase("es").replace(/[^a-z0-9]+/g, "-");
}

const inputClass = "mt-2 min-h-12 w-full rounded-[var(--radius-sm)] border border-[color:var(--line-strong)] bg-[color:var(--canvas)] px-4 text-base text-[color:var(--text-primary)] outline-none focus:border-[color:var(--accent)]";
