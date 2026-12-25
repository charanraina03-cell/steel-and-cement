function ok(res, data = null, message = 'Success', statusCode = 200, meta = undefined) {
  const payload = { success: true, message, data };
  if (meta !== undefined) payload.meta = meta;
  return res.status(statusCode).json(payload);
}

function created(res, data = null, message = 'Created successfully') {
  return ok(res, data, message, 201);
}

module.exports = { ok, created };
