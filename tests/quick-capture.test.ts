import { describe, expect, it } from "vitest";

import { parseQuickCapture } from "@/lib/quick-capture";

// Tuesday 22 December 2026, 15:00.
const parse = (text: string) => {
  const { title, dateKey, reminderTime } = parseQuickCapture(text, "2026-12-22", "15:00");
  return [title, dateKey, reminderTime];
};

describe("parseQuickCapture", () => {
  it.each([
    ["Comprar pan", "Comprar pan", "2026-12-22", null],
    ["comprar pan mañana 18:00", "comprar pan", "2026-12-23", "18:00"],
    ["Mañana a las 9 llamar a Ana", "llamar a Ana", "2026-12-23", "09:00"],
    ["llamar a Ana a las 9 de la mañana", "llamar a Ana", "2026-12-23", "09:00"],
    ["Cena a las 9 de la noche", "Cena", "2026-12-22", "21:00"],
    ["Regar pasado manana", "Regar", "2026-12-24", null],
    ["Informe para el viernes a las 18hs", "Informe", "2026-12-25", "18:00"],
    ["Reunión martes 10:30", "Reunión", "2026-12-29", "10:30"],
    ["Dentista 3/1", "Dentista", "2027-01-03", null],
    ["Dentista el 5 de enero de 2028", "Dentista", "2028-01-05", null],
    ["Alquiler el 5", "Alquiler", "2027-01-05", null],
    ["Revisar en 3 días", "Revisar", "2026-12-25", null],
    ["Siesta 3pm", "Siesta", "2026-12-23", "15:00"],
    ["Brindis 12 am", "Brindis", "2026-12-23", "00:00"],
  ])("reads %s", (text, title, dateKey, time) => {
    expect(parse(text)).toEqual([title, dateKey, time]);
  });

  it.each([
    "Gimnasio todos los lunes",
    "Correr por la mañana",
    "Leer el diario de hoy",
    "Correr 2h",
    "Comprar 6 huevos",
    "Pagar 3.50",
    "Turno de 18:00 a 19:00",
    "Preparar lo de mañana con Ana",
    "mañana",
    "Ver a las 25",
  ])("leaves %s alone", (text) => {
    expect(parse(text)).toEqual([text, "2026-12-22", null]);
  });
});
