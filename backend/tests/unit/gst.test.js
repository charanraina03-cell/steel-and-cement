const { round2, calculateLineTax, splitGstByState, generateDocNumber } = require('../../src/utils/gst');

describe('GST & Document Numbering Utilities', () => {
  test('round2 rounds half-up accurately to 2 decimal places', () => {
    expect(round2(10.005)).toBe(10.01);
    expect(round2(123.454)).toBe(123.45);
    expect(round2(0)).toBe(0);
  });

  test('calculateLineTax computes 18% GST for Steel TMT bars', () => {
    const res = calculateLineTax(5, 61500, 18);
    expect(res.lineSubtotal).toBe(307500);
    expect(res.gstAmount).toBe(55350);
    expect(res.totalAmount).toBe(362850);
  });

  test('calculateLineTax computes 28% GST for Cement bags', () => {
    const res = calculateLineTax(500, 415, 28);
    expect(res.lineSubtotal).toBe(207500);
    expect(res.gstAmount).toBe(58100);
    expect(res.totalAmount).toBe(265600);
  });

  test('splitGstByState splits 50/50 CGST/SGST for intra-state supply', () => {
    const res = splitGstByState(55350, '27', '27');
    expect(res.isInterstate).toBe(false);
    expect(res.cgst).toBe(27675);
    expect(res.sgst).toBe(27675);
    expect(res.igst).toBe(0);
  });

  test('splitGstByState handles odd-paisa rounding without losing 1 paisa', () => {
    const res = splitGstByState(100.01, '27', '27');
    expect(res.cgst + res.sgst).toBeCloseTo(100.01, 2);
  });

  test('splitGstByState applies 100% IGST for inter-state supply', () => {
    const res = splitGstByState(55350, '27', '29');
    expect(res.isInterstate).toBe(true);
    expect(res.cgst).toBe(0);
    expect(res.sgst).toBe(0);
    expect(res.igst).toBe(55350);
  });

  test('generateDocNumber pads ID to 5 digits with current year', () => {
    const year = new Date().getFullYear();
    expect(generateDocNumber('INV', 1)).toBe(`INV-${year}-00001`);
    expect(generateDocNumber('PO', 42)).toBe(`PO-${year}-00042`);
  });
});
