import { describe, expect, it } from "vitest";

import { parseCapture, parseQuickCapture, splitLines } from "@/lib/quick-capture";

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

describe("parseCapture", () => {
  const capture = (text: string) => parseCapture(text, "2026-12-22", "15:00");

  it.each([
    ["gym lunes, miércoles y viernes 7:00", "gym", [1, 3, 5], "07:00"],
    ["gym lun mié vie 7am", "gym", [1, 3, 5], "07:00"],
    ["Gimnasio todos los lunes", "Gimnasio", [1], null],
    ["Clase cada martes y jueves a las 18:30", "Clase", [2, 4], "18:30"],
    ["Pasear todos los días a las 18:00", "Pasear", [], "18:00"],
    ["cada día leer", "leer", [], null],
    ["Trabajo profundo de lunes a viernes 9:00", "Trabajo profundo", [1, 2, 3, 4, 5], "09:00"],
    ["Turno de sábado a lunes", "Turno", [0, 1, 6], null],
    ["Madrugar entre semana", "Madrugar", [1, 2, 3, 4, 5], null],
    ["Descansar los fines de semana", "Descansar", [0, 6], null],
    ["Llamar a mamá los domingos", "Llamar a mamá", [0], null],
  ])("reads %s as a routine", (text, title, weekdays, reminderTime) => {
    expect(capture(text)).toEqual({ kind: "ROUTINE", title, weekdays, reminderTime });
  });

  it.each([
    ["dentista martes 16:00", "dentista", "2026-12-29", "16:00"],
    ["comprar flores", "comprar flores", null, null],
    ["Informe para el viernes", "Informe", "2026-12-25", null],
    ["todos los días", "todos los días", null, null],
    ["Ir al mar", "Ir al mar", null, null],
    ["Ver el partido del domingo con Ana", "Ver el partido del domingo con Ana", null, null],
  ])("reads %s as a task", (text, title, dateKey, reminderTime) => {
    expect(capture(text)).toEqual({ kind: "TASK", title, dateKey, reminderTime });
  });

  it("splits a pasted list and drops its marks", () => {
    expect(splitLines("- pan\n\n2. leche\r\n• [ ] huevos\n  3 manzanas\n-5 grados")).toEqual(["pan", "leche", "huevos", "3 manzanas", "-5 grados"]);
  });
});
