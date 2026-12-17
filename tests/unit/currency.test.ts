import { describe, expect, it } from "vitest";
import {
  assertSafeCents,
  formatCentsToBRL,
  MAX_SAFE_CENTS,
  parseBRLToCents,
  sumCents,
  tryParseBRLToCents,
} from "@/lib/currency";

describe("currency helpers", () => {
  describe("formatCentsToBRL", () => {
    it("formats positive, zero, and negative integer cents to pt-BR BRL", () => {
      expect(formatCentsToBRL(0)).toBe("R$ 0,00");
      expect(formatCentsToBRL(1)).toBe("R$ 0,01");
      expect(formatCentsToBRL(99)).toBe("R$ 0,99");
      expect(formatCentsToBRL(100)).toBe("R$ 1,00");
      expect(formatCentsToBRL(123_456)).toBe("R$ 1.234,56");
      expect(formatCentsToBRL(100_000_000)).toBe("R$ 1.000.000,00");
      expect(formatCentsToBRL(-5_025)).toBe("-R$ 50,25");
    });

    it("supports optional formatting flags", () => {
      expect(formatCentsToBRL(12_345, { includeSymbol: false })).toBe("123,45");
      expect(formatCentsToBRL(12_345, { showPositiveSign: true })).toBe("+R$ 123,45");
      expect(formatCentsToBRL(0, { showPositiveSign: true })).toBe("R$ 0,00");
    });

    it("rejects non-integer floating-point values", () => {
      expect(() => formatCentsToBRL(10.5)).toThrow(RangeError);
      expect(() => formatCentsToBRL(Number.NaN)).toThrow(RangeError);
      expect(() => formatCentsToBRL(Number.POSITIVE_INFINITY)).toThrow(RangeError);
    });
  });

  describe("parseBRLToCents", () => {
    it("parses pt-BR currency strings accurately without float drift", () => {
      expect(parseBRLToCents("R$ 1.234,56")).toBe(123_456);
      expect(parseBRLToCents("1.234,56")).toBe(123_456);
      expect(parseBRLToCents("1234,56")).toBe(123_456);
      expect(parseBRLToCents("1234,5")).toBe(123_450);
      expect(parseBRLToCents("1234")).toBe(123_400);
      expect(parseBRLToCents("1.000")).toBe(100_000);
      expect(parseBRLToCents("0,01")).toBe(1);
      expect(parseBRLToCents("0,00")).toBe(0);
    });

    it("parses notoriously tricky decimal values without IEEE-754 precision errors", () => {
      expect(parseBRLToCents("19,99")).toBe(1_999);
      expect(parseBRLToCents("19.99")).toBe(1_999);
      expect(parseBRLToCents("1,00")).toBe(100);
      expect(parseBRLToCents("333,34")).toBe(33_334);
    });

    it("parses negative values cleanly", () => {
      expect(parseBRLToCents("-R$ 50,25")).toBe(-5_025);
      expect(parseBRLToCents("R$ -50,25")).toBe(-5_025);
      expect(parseBRLToCents("-0,00")).toBe(0);
    });

    it("rejects invalid inputs", () => {
      expect(() => parseBRLToCents("")).toThrow();
      expect(() => parseBRLToCents("   ")).toThrow();
      expect(() => parseBRLToCents("R$")).toThrow();
      expect(() => parseBRLToCents("abc")).toThrow();
      expect(() => parseBRLToCents("10,123")).toThrow();
      expect(() => parseBRLToCents("1,2,3")).toThrow();
      expect(() => parseBRLToCents("1.23,45")).toThrow();
    });

    it("returns null on invalid input via tryParseBRLToCents", () => {
      expect(tryParseBRLToCents("R$ 42,50")).toBe(4_250);
      expect(tryParseBRLToCents("invalido")).toBeNull();
    });
  });

  describe("assertSafeCents and sumCents", () => {
    it("sums safe integer cent arrays", () => {
      expect(sumCents([33_334, 33_333, 33_333])).toBe(100_000);
      expect(sumCents([])).toBe(0);
    });

    it("enforces PostgreSQL INT4-compatible bounds", () => {
      expect(assertSafeCents(MAX_SAFE_CENTS)).toBe(MAX_SAFE_CENTS);
      expect(() => assertSafeCents(MAX_SAFE_CENTS + 1)).toThrow(RangeError);
    });
  });
});
