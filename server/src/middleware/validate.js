import { ApiError } from '../utils/ApiError.js';

export function validateBody(schema) {
  return function validateBodyMiddleware(req, _res, next) {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return next(result.error);
    }
    req.validatedBody = result.data;
    req.body = result.data;
    return next();
  };
}

export function validateParams(schema) {
  return function validateParamsMiddleware(req, _res, next) {
    const result = schema.safeParse(req.params);
    if (!result.success) {
      return next(new ApiError(400, 'Invalid route parameter.', 'INVALID_PARAMS', result.error.issues));
    }
    req.validatedParams = result.data;
    req.params = result.data;
    return next();
  };
}

export function validateQuery(schema) {
  return function validateQueryMiddleware(req, _res, next) {
    const result = schema.safeParse(req.query);
    if (!result.success) {
      return next(new ApiError(400, 'Invalid query parameter.', 'INVALID_QUERY', result.error.issues));
    }
    req.validatedQuery = result.data;
    return next();
  };
}
