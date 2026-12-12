export function buildSuccessResponse({
  message = 'Request completed successfully',
  data = null,
  meta = null,
}) {
  return {
    success: true,
    message,
    data,
    meta,
  };
}

export function sendSuccess(
  res,
  { statusCode = 200, message = 'Request completed successfully', data = null, meta = null }
) {
  return res.status(statusCode).json(buildSuccessResponse({ message, data, meta }));
}

