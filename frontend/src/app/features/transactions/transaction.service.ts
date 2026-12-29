import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Transaction, TransactionRequest } from '../../shared/models/transaction.model';

@Injectable({ providedIn: 'root' })
export class TransactionService {
  private readonly apiUrl = environment.transaccionesApiUrl;

  constructor(private readonly http: HttpClient) {}

  transfer(request: TransactionRequest): Observable<Transaction> {
    return this.http.post<Transaction>(`${this.apiUrl}/transactions/transfer`, request);
  }

  listByAccount(numeroCuenta: string): Observable<Transaction[]> {
    return this.http.get<Transaction[]>(`${this.apiUrl}/transactions/account/${numeroCuenta}`);
  }

  detail(id: number): Observable<Transaction> {
    return this.http.get<Transaction>(`${this.apiUrl}/transactions/${id}`);
  }

  /** Genera una clave de idempotencia nueva para cada intento de transferencia desde el formulario. */
  generateIdempotencyKey(): string {
    return crypto.randomUUID();
  }
}
