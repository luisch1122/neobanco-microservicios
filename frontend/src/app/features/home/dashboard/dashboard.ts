import { Component, OnInit, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AccountService } from '../../accounts/account.service';
import { AuthService } from '../../../core/auth/auth.service';
import { Account } from '../../../shared/models/account.model';
import { extractErrorMessage } from '../../../shared/utils/api-error.util';

@Component({
  imports: [RouterLink, DecimalPipe, MatCardModule, MatButtonModule, MatProgressSpinnerModule],
  selector: 'app-dashboard',
  styleUrl: './dashboard.css',
  templateUrl: './dashboard.html',
})
export class Dashboard implements OnInit {
  private readonly accountService = inject(AccountService);
  protected readonly authService = inject(AuthService);

  readonly accounts = signal<Account[]>([]);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);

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
