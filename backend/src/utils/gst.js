function round2(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function calculateLineTax(quantity, unitPrice, gstPercent) {
  const qty = Number(quantity);
  const price = Number(unitPrice);
  const rate = Number(gstPercent);
  const lineSubtotal = round2(qty * price);
  const gstAmount = round2((lineSubtotal * rate) / 100);
  const totalAmount = round2(lineSubtotal + gstAmount);
  return { lineSubtotal, gstAmount, totalAmount };
}

function splitGstByState(gstAmount, businessStateCode, partyStateCode) {
  const totalGst = round2(gstAmount);
  const isInterstate = Boolean(
    businessStateCode &&
    partyStateCode &&
    String(businessStateCode).trim() !== String(partyStateCode).trim()
  );

  if (isInterstate) {
    return { isInterstate: true, cgst: 0, sgst: 0, igst: totalGst };
  }
  const half = round2(totalGst / 2);
  const otherHalf = round2(totalGst - half);
  return { isInterstate: false, cgst: half, sgst: otherHalf, igst: 0 };
}

function generateDocNumber(prefix, id) {
  const year = new Date().getFullYear();
  return `${prefix}-${year}-${String(id).padStart(5, '0')}`;
}

module.exports = { round2, calculateLineTax, splitGstByState, generateDocNumber };
