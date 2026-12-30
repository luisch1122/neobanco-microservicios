import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Account, AccountRequest, StatusRequest } from '../../shared/models/account.model';

@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly apiUrl = environment.cuentasApiUrl;

  constructor(private readonly http: HttpClient) {}

  create(request: AccountRequest): Observable<Account> {
    return this.http.post<Account>(`${this.apiUrl}/account`, request);
  }

  list(): Observable<Account[]> {
    return this.http.get<Account[]>(`${this.apiUrl}/account`);
  }

  detail(numeroCuenta: string): Observable<Account> {
    return this.http.get<Account>(`${this.apiUrl}/account/${numeroCuenta}`);
  }

  updateStatus(numeroCuenta: string, request: StatusRequest): Observable<Account> {
    return this.http.patch<Account>(`${this.apiUrl}/account/${numeroCuenta}/status`, request);
  }
}
