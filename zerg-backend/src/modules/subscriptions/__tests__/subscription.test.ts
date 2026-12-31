import { describe, it, expect } from "vitest";
import "../../../test/mocks/prisma.mock.js";
import { DAY, daysLeft, monthsOf, renewedExpiry } from "../subscription.dates.js";
import { reminderStep, reminderText } from "../subscription.service.js";

// 15 de enero de 2027, 10:00 en Perú
const now = new Date("2027-01-15T15:00:00Z");

describe("fechas de suscripción", () => {
  it("lee los meses de la duración del plan", () => {
    expect([monthsOf("1 mes"), monthsOf("3 meses"), monthsOf("12 meses"), monthsOf("Anual")]).toEqual([1, 3, 12, 1]);
  });

  it("cuenta los días por calendario de Perú, no por horas", () => {
    expect(daysLeft(new Date("2027-01-16T04:59:59Z"), now)).toBe(0); // hoy 23:59 en Lima
    expect(daysLeft(new Date("2027-01-16T05:00:00Z"), now)).toBe(1); // mañana 00:00 en Lima
    expect(daysLeft(new Date("2027-01-18T15:00:00Z"), now)).toBe(3);
    expect(daysLeft(new Date("2027-01-13T15:00:00Z"), now)).toBe(-2);
  });

  it("al renovar a tiempo se suman los días que quedaban; vencida, cuenta desde hoy", () => {
    const vence = new Date(now.getTime() + 3 * DAY);
    expect(renewedExpiry(vence, "3 meses", now).getTime()).toBe(vence.getTime() + 90 * DAY);
    expect(renewedExpiry(new Date(now.getTime() - 2 * DAY), "1 mes", now).getTime()).toBe(now.getTime() + 30 * DAY);
    expect(renewedExpiry(null, "1 mes", now).getTime()).toBe(now.getTime() + 30 * DAY);
  });
});

describe("avisos de vencimiento", () => {
  it("avisa a 7 y 3 días y el último día", () => {
    expect([8, 7, 5, 4, 3, 1, 0, -1].map(reminderStep)).toEqual([null, 7, 7, 7, 3, 3, 0, null]);
  });

  it("redacta el aviso según los días", () => {
    expect(reminderText("Netflix Premium", 0)).toBe("Tu Netflix Premium vence hoy");
    expect(reminderText("Netflix Premium", 1)).toBe("Tu Netflix Premium vence mañana");
    expect(reminderText("Netflix Premium", 7)).toBe("Tu Netflix Premium vence en 7 días");
  });
});
