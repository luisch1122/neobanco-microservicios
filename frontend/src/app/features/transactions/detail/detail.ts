import { Component, OnInit, inject, signal } from '@angular/core';
import { DecimalPipe, DatePipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { TransactionService } from '../transaction.service';
import { EstadoTransaccion, Transaction } from '../../../shared/models/transaction.model';
import { extractErrorMessage } from '../../../shared/utils/api-error.util';

@Component({
  imports: [DecimalPipe, DatePipe, RouterLink, MatCardModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  selector: 'app-detail',
  styleUrl: './detail.css',
  templateUrl: './detail.html',
})
export class Detail implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly transactionService = inject(TransactionService);

  readonly transaction = signal<Transaction | null>(null);
  readonly loading = signal(true);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));

    this.transactionService.detail(id).subscribe({
      next: (transaction) => {
        this.transaction.set(transaction);
        this.loading.set(false);
      },
      error: (err) => {
        this.errorMessage.set(extractErrorMessage(err, 'No se pudo cargar la transacción'));
        this.loading.set(false);
      },
    });
  }

  estadoClass(estado: EstadoTransaccion): string {
    return 'estado-' + estado.toLowerCase();
  }

  estadoIcon(estado: EstadoTransaccion): string {
    switch (estado) {
      case 'COMPLETADA':
        return 'check_circle';
      case 'PENDIENTE':
      case 'PENDIENTE_VERIFICACION':
        return 'hourglass_top';
      case 'REVERTIDA':
        return 'undo';
      default:
        return 'error_outline';
    }
  }
}
