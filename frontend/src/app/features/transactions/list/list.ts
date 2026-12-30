import { Component, OnInit, inject, signal } from '@angular/core';
import { DecimalPipe, DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatTableModule } from '@angular/material/table';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AccountService } from '../../accounts/account.service';
import { TransactionService } from '../transaction.service';
import { Account } from '../../../shared/models/account.model';
import { EstadoTransaccion, Transaction } from '../../../shared/models/transaction.model';
import { extractErrorMessage } from '../../../shared/utils/api-error.util';

@Component({
  imports: [
    DecimalPipe,
    DatePipe,
    RouterLink,
    MatTableModule,
    MatFormFieldModule,
    MatSelectModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  selector: 'app-list',
  styleUrl: './list.css',
  templateUrl: './list.html',
})
export class List implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly accountService = inject(AccountService);
  private readonly transactionService = inject(TransactionService);

  readonly ownAccounts = signal<Account[]>([]);
  readonly selectedAccount = signal<string | null>(null);
  readonly transactions = signal<Transaction[]>([]);
  readonly loading = signal(false);
  readonly errorMessage = signal<string | null>(null);

  readonly columns = ['direccion', 'cuentaOrigen', 'cuentaDestino', 'monto', 'estado', 'creadoEn', 'acciones'];

  ngOnInit(): void {
    this.accountService.list().subscribe((accounts) => this.ownAccounts.set(accounts));

    const numeroCuenta = this.route.snapshot.queryParamMap.get('numeroCuenta');
    if (numeroCuenta) {
      this.selectedAccount.set(numeroCuenta);
      this.loadTransactions(numeroCuenta);
    }
  }

  onAccountChange(numeroCuenta: string): void {
    this.selectedAccount.set(numeroCuenta);
    this.loadTransactions(numeroCuenta);
  }

  signedMonto(tx: Transaction): number {
    return tx.cuentaOrigen === this.selectedAccount() ? -tx.monto : tx.monto;
  }

  isOutgoing(tx: Transaction): boolean {
    return tx.cuentaOrigen === this.selectedAccount();
  }

  estadoClass(estado: EstadoTransaccion): string {
    return 'estado-' + estado.toLowerCase();
  }

  private loadTransactions(numeroCuenta: string): void {
    this.loading.set(true);
    this.errorMessage.set(null);

    this.transactionService.listByAccount(numeroCuenta).subscribe({
      next: (transactions) => {
        this.transactions.set(transactions);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(extractErrorMessage(err, 'No se pudieron cargar los movimientos'));
        this.loading.set(false);
      },
    });
  }
}
