import type { PaymentKind } from "@/lib/payment-types";

export const ODS_PAYMENT_CATEGORIES = [
  { name: "Mascotas", position: 0 },
  { name: "Suscripciones", position: 1 },
  { name: "Servicios", position: 2 },
  { name: "Bancario", position: 3 },
  { name: "Cuotas", position: 4 },
  { name: "Otros", position: 5 },
] as const;

export type OdsPaymentSeed = {
  title: string;
  category: string;
  amount: number;
  kind: PaymentKind;
  installmentsTotal?: number;
};

export const ODS_PAYMENTS: readonly OdsPaymentSeed[] = [
  { title: "Suscripción cámara V380", category: "Suscripciones", amount: 4000, kind: "MONTHLY" },
  { title: "Comida gatos de la calle", category: "Mascotas", amount: 70000, kind: "MONTHLY" },
  { title: "Comida gatos de mi casa", category: "Mascotas", amount: 80000, kind: "MONTHLY" },
  { title: "Pipetas", category: "Mascotas", amount: 40000, kind: "MONTHLY" },
  { title: "Mantenimiento de la tarjeta", category: "Bancario", amount: 30000, kind: "MONTHLY" },
  { title: "Crunchyroll", category: "Suscripciones", amount: 4000, kind: "MONTHLY" },
  { title: "Claude", category: "Suscripciones", amount: 35000, kind: "MONTHLY" },
  { title: "Internet", category: "Servicios", amount: 27000, kind: "MONTHLY" },
  { title: "Teclado Aula F108", category: "Cuotas", amount: 27800, kind: "INSTALLMENTS", installmentsTotal: 5 },
  { title: "Youtube", category: "Suscripciones", amount: 10000, kind: "MONTHLY" },
  { title: "E reader Kobo", category: "Cuotas", amount: 46666, kind: "INSTALLMENTS", installmentsTotal: 2 },
  { title: "Google one", category: "Suscripciones", amount: 4000, kind: "MONTHLY" },
  { title: "Arena Gatos", category: "Mascotas", amount: 65000, kind: "MONTHLY" },
];
