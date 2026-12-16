import multer from 'multer';
import { ZodError } from 'zod';
import { ApiError } from '../utils/ApiError.js';
import { logStructured } from '../utils/logger.js';

export function errorHandler(err, _req, res, _next) {
  let statusCode = 500;
  let code = 'INTERNAL_SERVER_ERROR';
  let message = 'An unexpected server error occurred.';
  let errors = null;

  if (err instanceof ApiError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
    errors = err.errors;
  } else if (err instanceof multer.MulterError) {
    statusCode = 400;
    if (err.code === 'LIMIT_FILE_SIZE') {
      code = 'FILE_TOO_LARGE';
      message = 'Uploaded file exceeds the maximum allowed file size limit.';
    } else if (err.code === 'LIMIT_FILE_COUNT') {
      code = 'TOO_MANY_FILES';
      message = 'Too many files uploaded in a single request.';
    } else {
      code = 'UPLOAD_ERROR';
      message = err.message || 'File upload failed.';
    }
  } else if (err instanceof ZodError) {
    statusCode = 422;
    code = 'VALIDATION_ERROR';
    message = 'Request validation failed.';
    errors = err.issues.map((issue) => ({
      field: issue.path.join('.'),
      message: issue.message,
    }));
  } else if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    code = 'INVALID_JSON';
    message = 'Malformed JSON payload in request body.';
  } else if (err?.name === 'CastError') {
    statusCode = 400;
    code = 'INVALID_IDENTIFIER';
    message = 'Invalid resource identifier format.';
  } else if (err?.code === 11000) {
    statusCode = 409;
    code = 'DUPLICATE_RESOURCE';
    message = 'A record with the provided unique value already exists.';
  }

  if (statusCode >= 500) {
    logStructured('error', 'unhandled_api_error', {
      requestId: _req?.requestId || null,
      method: _req?.method,
      path: _req?.originalUrl ? String(_req.originalUrl).split('?')[0] : null,
      code,
      message: err?.message || 'Unexpected error',
    });
  }

  res.status(statusCode).json({
    success: false,
    message,
    code,
    requestId: _req?.requestId || null,
    errors,
  });
}

