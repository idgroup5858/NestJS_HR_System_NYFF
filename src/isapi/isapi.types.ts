import type { IncomingHttpHeaders } from 'node:http';

export interface IsapiTarget {
  ip: string;
  port: number;
  useHttps: boolean;
  username: string;
  password: string;
}

export type IsapiErrorKind = 'unreachable' | 'timeout' | 'auth' | 'device' | 'parse';

export class IsapiError extends Error {
  kind: IsapiErrorKind;
  httpStatus?: number;
  subStatusCode?: string;
  deviceMessage?: string;

  constructor(
    kind: IsapiErrorKind,
    message: string,
    details: { httpStatus?: number; subStatusCode?: string; deviceMessage?: string } = {},
  ) {
    super(message);
    this.name = 'IsapiError';
    this.kind = kind;
    this.httpStatus = details.httpStatus;
    this.subStatusCode = details.subStatusCode;
    this.deviceMessage = details.deviceMessage;
  }
}

export interface IsapiResponse {
  status: number;
  headers: IncomingHttpHeaders;
  body: Buffer;
}

export interface DeviceInfo {
  deviceName: string | null;
  model: string | null;
  serialNo: string | null;
  mac: string | null;
  firmware: string | null;
}

export interface AttendanceFlags {
  check: boolean;
  break: boolean;
  overtime: boolean;
}

export interface StepResult {
  name: string;
  ok: boolean;
  error: string | null;
}

export interface DeviceUserInfo {
  employeeNo: string;
  name: string;
  numOfFace: number;
}

export interface AcsEventInfo {
  serialNo: number;
  time: string;
  employeeNo: string;
  name: string | null;
  major: number;
  minor: number;
  attendanceStatus: string | null;
  label: string | null;
  pictureURL: string | null;
}
