import { HttpException, HttpStatus } from '@nestjs/common';

/** API.md dagi xato kodlari. UI ularni o'z tilida ko'rsatadi. */
export type ErrorCode =
  | 'SETUP_REQUIRED'
  | 'SETUP_DONE'
  | 'INVALID_CREDENTIALS'
  | 'WRONG_PASSWORD'
  | 'EMPLOYEE_NO_TAKEN'
  | 'PLAN_IN_USE'
  | 'DEVICE_IP_TAKEN'
  | 'DEVICE_UNREACHABLE'
  | 'DEVICE_AUTH_FAILED'
  | 'DEVICE_ERROR'
  | 'TELEGRAM_TOKEN_INVALID'
  | 'TELEGRAM_NOT_CONFIGURED'
  | 'TELEGRAM_CENTRAL'
  | 'HR_CENTRAL'
  | 'HR_MOVING'
  | 'STAFF_DISMISSED'
  | 'NOT_FOUND'
  // NYFF markazi bilan bog'lanish (`/api/nyff`)
  | 'NYFF_INVALID_URL'
  | 'NYFF_INVALID_KEY'
  | 'NYFF_KEY_REJECTED'
  | 'NYFF_UNREACHABLE'
  | 'NYFF_NOT_CONFIGURED';

/** Javob tanasi: `{ statusCode, code, message }`. */
export function appError(status: HttpStatus, code: ErrorCode, message: string): HttpException {
  return new HttpException({ statusCode: status, code, message }, status);
}

export function notFound(what = 'Topilmadi'): HttpException {
  return appError(HttpStatus.NOT_FOUND, 'NOT_FOUND', what);
}
