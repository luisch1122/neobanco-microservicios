import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AccountService } from '../account.service';
import { Account, EstadoCuenta, TipoCuenta } from '../../../shared/models/account.model';
import { extractErrorMessage } from '../../../shared/utils/api-error.util';

@Component({
  imports: [
    DecimalPipe,
    DatePipe,
    RouterLink,
    MatCardModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  selector: 'app-detail',
  styleUrl: './detail.css',
  templateUrl: './detail.html',
})
export class Detail implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly accountService = inject(AccountService);

  readonly account = signal<Account | null>(null);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly updatingStatus = signal(false);

  ngOnInit(): void {
    const numeroCuenta = this.route.snapshot.paramMap.get('numeroCuenta')!;
    this.loadAccount(numeroCuenta);
  }

  private loadAccount(numeroCuenta: string): void {
    this.loading.set(true);
    this.accountService.detail(numeroCuenta).subscribe({
      next: (account) => {
        this.account.set(account);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(extractErrorMessage(err, 'No se pudo cargar la cuenta'));
        this.loading.set(false);
      },
    });
  }

  toggleStatus(): void {
    const account = this.account();
    if (!account) {
      return;
    }

    const nuevoEstado: EstadoCuenta = account.estadoCuenta === 'ACTIVA' ? 'INACTIVA' : 'ACTIVA';
    this.updatingStatus.set(true);

    this.accountService.updateStatus(account.numeroCuenta, { estadoCuenta: nuevoEstado }).subscribe({
      next: (updated) => {
        this.account.set(updated);
        this.updatingStatus.set(false);
      },
      error: (err) => {
        this.errorMessage.set(extractErrorMessage(err, 'No se pudo actualizar el estado de la cuenta'));
        this.updatingStatus.set(false);
      },
    });
  }

  iconForTipo(tipo: TipoCuenta): string {
    return tipo === 'AHORRO' ? 'savings' : 'account_balance_wallet';
  }

  statusClass(estado: Account['estadoCuenta']): string {
    return 'status-' + estado.toLowerCase();
  }
}
