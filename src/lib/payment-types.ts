// Contrato compartido entre la capa de datos/servidor y las vistas de pagos.
// Mantener en sincronía con prisma/schema.prisma y src/lib/dal.ts.

export type PaymentKind = "MONTHLY" | "INSTALLMENTS" | "ONE_TIME";

export type PaymentCategoryView = { id: string; name: string };

export type PaymentMonthItem = {
  id: string;
  title: string;
  categoryId: string;
  categoryName: string;
  kind: PaymentKind;
  amount: number;
  dueDay: number | null;
  dueDateKey: string | null;
  paid: boolean;
  paidAt: string | null;
  note: string | null;
  installmentsTotal: number | null;
  installmentNumber: number | null;
  overdue: boolean;
};

export type PaymentCategoryTotal = {
  categoryId: string;
  name: string;
  total: number;
  paid: number;
};

export type PaymentMonthSummary = {
  total: number;
  paidTotal: number;
  pendingTotal: number;
  totalCount: number;
  paidCount: number;
  byCategory: PaymentCategoryTotal[];
};

export type PaymentsMonthView = {
  monthKey: string;
  monthLabel: string;
  isCurrentMonth: boolean;
  todayKey: string;
  previousMonthKey: string;
  /** Payments of the month before still not marked as paid. Only told on the current month. */
  previousPending: number;
  nextMonthKey: string;
  items: PaymentMonthItem[];
  summary: PaymentMonthSummary;
};

export type PaymentsPageData = {
  user: { name: string; email: string };
  month: PaymentsMonthView;
};

export type PaymentAdminItem = {
  id: string;
  title: string;
  note: string | null;
  categoryId: string;
  categoryName: string;
  kind: PaymentKind;
  amount: number;
  dueDay: number | null;
  startMonth: string;
  installmentsTotal: number | null;
  active: boolean;
  remainingInstallments: number | null;
};

export type PaymentAdminPageData = {
  user: { name: string; email: string };
  categories: PaymentCategoryView[];
  payments: PaymentAdminItem[];
};

export type PaymentPendingSummary = {
  monthKey: string;
  pendingCount: number;
  pendingTotal: number;
  totalCount: number;
};
