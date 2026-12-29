package com.banco.ms_cuentas.controller;

import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

import com.banco.ms_cuentas.dto.AmountRequest;
import com.banco.ms_cuentas.model.Account;
import com.banco.ms_cuentas.repository.AccountRepository;

import jakarta.validation.Valid;

/**
 * Controlador exclusivo del perfil "test": permite asignar saldo inicial a
 * una cuenta propia sin pasar por el flujo de debito/credito del saga de
 * transferencias (el cual exige un debito previo). Sirve unicamente para
 * poder probar transferencias manualmente en entornos de desarrollo/QA.
 * No se activa en produccion (requiere el perfil "test").
 */
@RestController
@RequestMapping("/test/account")
@Profile("test")
public class TestSeedController {

    private final AccountRepository accountRepository;

    public TestSeedController(AccountRepository accountRepository) {
        this.accountRepository = accountRepository;
    }

    @PostMapping("/{numeroCuenta}/seed-saldo")
    public ResponseEntity<?> seedSaldo(@PathVariable String numeroCuenta,
            @Valid @RequestBody AmountRequest amountRequest,
            Authentication authentication) {

        Long userId = (Long) authentication.getDetails();

        Account account = accountRepository.findByNumeroCuenta(numeroCuenta);

        if (account == null) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Cuenta no encontrada");
        }

        if (!account.getUserId().equals(userId)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "No tienes permiso para acceder a esta cuenta");
        }

        account.setSaldo(amountRequest.getMonto());

        return ResponseEntity.ok(accountRepository.save(account));
    }
}
