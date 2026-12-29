import { Component, OnInit, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatTableModule } from '@angular/material/table';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AccountService } from '../account.service';
import { Account } from '../../../shared/models/account.model';
import { extractErrorMessage } from '../../../shared/utils/api-error.util';

@Component({
  imports: [RouterLink, DecimalPipe, MatTableModule, MatButtonModule, MatProgressSpinnerModule],
  selector: 'app-list',
  styleUrl: './list.css',
  templateUrl: './list.html',
})
export class List implements OnInit {
  private readonly accountService = inject(AccountService);

  readonly accounts = signal<Account[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);

  readonly columns = ['numeroCuenta', 'tipoCuenta', 'saldo', 'estadoCuenta', 'acciones'];

  ngOnInit(): void {
    this.accountService.list().subscribe({
      next: (accounts) => {
        this.accounts.set(accounts);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(extractErrorMessage(err, 'No se pudieron cargar tus cuentas'));
        this.loading.set(false);
      },
    });
  }
}
