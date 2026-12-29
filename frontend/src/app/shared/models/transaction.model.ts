// Modelos correspondientes a ms-transacciones/openapi.yaml

export interface TransactionRequest {
  idempotencyKey: string;
  cuentaOrigen: string;
  cuentaDestino: string;
  monto: number;
}

export type EstadoTransaccion =
  | 'PENDIENTE'
  | 'COMPLETADA'
  | 'FALLIDA'
  | 'REVERTIDA'
  | 'FALLO_CRITICO_SIN_COMPENSAR'
  | 'PENDIENTE_VERIFICACION';

export type PasoSaga = 'DEBITO_ORIGEN' | 'CREDITO_DESTINO' | 'COMPENSACION_ORIGEN';

export interface Transaction {
  id: number;
  idempotencyKey: string;
  cuentaOrigen: string;
  cuentaDestino: string;
  monto: number;
  estado: EstadoTransaccion;
  tipo: 'TRANSFERENCIA';
  motivoFallo: string | null;
  pasoPendiente: PasoSaga | null;
  intentosConciliacion: number;
  creadoEn: string;
  actualizadoEn: string | null;
}
