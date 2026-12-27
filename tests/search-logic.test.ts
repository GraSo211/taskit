import { describe, expect, it } from "vitest";
import { searchItems } from "../src/lib/search-logic";

const items = [
  { title: "Pagar el gimnasio", detail: "Tarea de hoy" },
  { title: "Turno médico", detail: "Tarea, mar 5 ene" },
  { title: "Medir la mesa", detail: "En Mudanza" },
  { title: "Comprar remedios", detail: "Nota: turno, farmacia" },
];
const titles = (query: string, limit?: number) => searchItems(items, query, limit).map((item) => item.title);

describe("searchItems", () => {
  it("ignores accents and case", () => {
    expect(titles("MEDICO")).toEqual(["Turno médico"]);
    expect(titles("médic")).toEqual(["Turno médico"]);
  });

  it("puts the start of the title before other words, and those before the detail", () => {
    expect(titles("med")).toEqual(["Medir la mesa", "Turno médico", "Comprar remedios"]);
    expect(titles("turno")).toEqual(["Turno médico", "Comprar remedios"]);
  });

  it("needs every word, in the title or the detail", () => {
    expect(titles("mesa mudanza")).toEqual(["Medir la mesa"]);
    expect(titles("mesa farmacia")).toEqual([]);
  });

  it("finds nothing without words and respects the limit", () => {
    expect(titles("   ")).toEqual([]);
    expect(titles("tarea", 1)).toEqual(["Pagar el gimnasio"]);
  });
});
