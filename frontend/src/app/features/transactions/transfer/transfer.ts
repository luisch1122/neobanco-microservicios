import { Component, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, FormGroupDirective, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';
import { MatInputModule } from '@angular/material/input';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { AccountService } from '../../accounts/account.service';
import { TransactionService } from '../transaction.service';
import { Account } from '../../../shared/models/account.model';
import { Transaction } from '../../../shared/models/transaction.model';
import { extractErrorMessage } from '../../../shared/utils/api-error.util';

@Component({
  imports: [
    DecimalPipe,
    ReactiveFormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatSelectModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    MatProgressSpinnerModule,
  ],
  selector: 'app-transfer',
  styleUrl: './transfer.css',
  templateUrl: './transfer.html',
})
export class Transfer implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly accountService = inject(AccountService);
  private readonly transactionService = inject(TransactionService);

  @ViewChild(FormGroupDirective) private formDirective?: FormGroupDirective;

  readonly ownAccounts = signal<Account[]>([]);
  readonly loadingAccounts = signal(true);
  readonly sending = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly result = signal<Transaction | null>(null);

  /** Acepta un entero o decimal con máximo 2 dígitos tras el punto (precisión de moneda). */
  private static readonly MONTO_PATTERN = /^\d+(\.\d{1,2})?$/;

  readonly form = this.fb.nonNullable.group({
    cuentaOrigen: ['', [Validators.required]],
    cuentaDestino: ['', [Validators.required, Validators.pattern(/^\d+$/)]],
    monto: ['', [Validators.required, Validators.pattern(Transfer.MONTO_PATTERN), Validators.min(0.01)]],
  });

  private readonly formValue = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  /** Cuenta de origen seleccionada, para mostrar su saldo disponible y validar fondos. */
  readonly selectedOriginAccount = computed(() => {
    const cuentaOrigen = this.formValue().cuentaOrigen;
    return this.ownAccounts().find((account) => account.numeroCuenta === cuentaOrigen) ?? null;
  });

  /** Aviso de fondos insuficientes calculado en cliente, antes de llamar al backend. */
  readonly insufficientFunds = computed(() => {
    const account = this.selectedOriginAccount();
    const monto = Number(this.formValue().monto);
    return !!account && !!monto && monto > account.saldo;
  });

  /** La cuenta destino no puede ser igual a la de origen. */
  readonly sameAccount = computed(() => {
    const { cuentaOrigen, cuentaDestino } = this.formValue();
    return !!cuentaOrigen && !!cuentaDestino && cuentaOrigen === cuentaDestino;
  });

  readonly canSubmit = computed(() => !this.insufficientFunds() && !this.sameAccount());

  ngOnInit(): void {
    this.loadAccounts();
  }

  private loadAccounts(): void {
    this.loadingAccounts.set(true);
    this.accountService.list().subscribe({
      next: (accounts) => {
        this.ownAccounts.set(accounts);
        this.loadingAccounts.set(false);
      },
      error: () => this.loadingAccounts.set(false),
    });
  }

  submit(): void {
    if (this.form.invalid || !this.canSubmit()) {
      this.form.markAllAsTouched();
      return;
    }

    this.sending.set(true);
    this.errorMessage.set(null);
    this.result.set(null);

    const request = {
      ...this.form.getRawValue(),
      monto: Number(this.form.getRawValue().monto),
      idempotencyKey: this.transactionService.generateIdempotencyKey(),
    };

    this.transactionService.transfer(request).subscribe({
      next: (transaction) => {
        this.sending.set(false);
        this.result.set(transaction);
        if (transaction.estado === 'COMPLETADA') {
          this.loadAccounts();
        }
      },
      error: (err) => {
        this.sending.set(false);
        this.errorMessage.set(extractErrorMessage(err, 'No se pudo realizar la transferencia'));
      },
    });
  }

  startNewTransfer(): void {
    this.result.set(null);
    this.errorMessage.set(null);
    this.formDirective?.resetForm({ cuentaOrigen: '', cuentaDestino: '', monto: '' });
  }

  /** Impide introducir caracteres distintos a dígitos en la cuenta de destino. */
  onCuentaDestinoInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const digitsOnly = input.value.replace(/\D/g, '');
    if (digitsOnly !== input.value) {
      input.value = digitsOnly;
      this.form.controls.cuentaDestino.setValue(digitsOnly);
    }
  }

  /**
   * Sanea el monto mientras se escribe: solo dígitos y un único punto decimal,
   * con máximo 2 decimales. Evita que valores con precisión excesiva (donde el
   * exceso se pierde al convertir a number) se puedan introducir siquiera.
   */
  onMontoInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    let sanitized = input.value.replace(/[^\d.]/g, '');

    const firstDot = sanitized.indexOf('.');
    if (firstDot !== -1) {
      sanitized =
        sanitized.slice(0, firstDot + 1) + sanitized.slice(firstDot + 1).replace(/\./g, '').slice(0, 2);
    }

    if (sanitized !== input.value) {
      input.value = sanitized;
    }
    this.form.controls.monto.setValue(sanitized);
  }
}
