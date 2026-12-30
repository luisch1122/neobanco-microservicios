// Modelos correspondientes a ms-cuentas/openapi.yaml

export type TipoCuenta = 'AHORRO' | 'CORRIENTE';
export type EstadoCuenta = 'ACTIVA' | 'INACTIVA' | 'BLOQUEADA';

export interface AccountRequest {
  tipoCuenta: TipoCuenta;
  moneda?: string;
}

export interface StatusRequest {
  estadoCuenta: EstadoCuenta;
}

export interface Account {
  id: number;
  numeroCuenta: string;
  userId: number;
  tipoCuenta: TipoCuenta;
  moneda: string;
  saldo: number;
  estadoCuenta: EstadoCuenta;
  creadoEn: string;
  actualizadoEn: string | null;
}

/** Formato de error por defecto de Spring Boot (401/403/404/409). */
export interface ApiErrorResponse {
  timestamp?: string;
  status?: number;
  error: string;
  path?: string;
}
