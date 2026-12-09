package com.banco.ms_transacciones.service;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doNothing;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.math.BigDecimal;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.client.ResourceAccessException;

import com.banco.ms_transacciones.client.AccountClient;
import com.banco.ms_transacciones.client.MovementStatus;
import com.banco.ms_transacciones.config.SystemTokenProvider;
import com.banco.ms_transacciones.model.Transaction;
import com.banco.ms_transacciones.model.Transaction.EstadoTransaccion;
import com.banco.ms_transacciones.model.Transaction.PasoSaga;
import com.banco.ms_transacciones.repository.TransactionRepository;

@ExtendWith(MockitoExtension.class)
class ReconciliationServiceTest {

    private static final String AUTH = "Bearer token-sistema";

    @Mock
    private TransactionRepository transactionRepository;

    @Mock
    private AccountClient accountClient;

    @Mock
    private SystemTokenProvider systemTokenProvider;

    @InjectMocks
    private ReconciliationService reconciliationService;

    private Transaction pendienteCon(PasoSaga paso, EstadoTransaccion estado) {
        Transaction transaction = new Transaction();
        transaction.setIdempotencyKey("key-1");
        transaction.setCuentaOrigen("001");
        transaction.setCuentaDestino("002");
        transaction.setMonto(new BigDecimal("10.00"));
        transaction.setEstado(estado);
        transaction.setPasoPendiente(paso);
        transaction.setIntentosConciliacion(0);
        return transaction;
    }

    private void stubPendientes(Transaction... transacciones) {
        when(systemTokenProvider.generarTokenSistema()).thenReturn(AUTH);
        when(transactionRepository.findByEstadoIn(
                List.of(EstadoTransaccion.PENDIENTE_VERIFICACION, EstadoTransaccion.FALLO_CRITICO_SIN_COMPENSAR)))
                .thenReturn(List.of(transacciones));
    }

    // ---------------------------------------------------------------
    // Paso pendiente: DEBITO_ORIGEN
    // ---------------------------------------------------------------

    @Test
    void conciliar_debitoConfirmadoExiste_intentaElCreditoYCompleta() {
        Transaction transaction = pendienteCon(PasoSaga.DEBITO_ORIGEN, EstadoTransaccion.PENDIENTE_VERIFICACION);
        stubPendientes(transaction);
        when(accountClient.verifyMovement(eq("key-1:DEBITO"), eq(AUTH))).thenReturn(MovementStatus.EXISTE);
        doNothing().when(accountClient).credit(eq("002"), any(BigDecimal.class), eq(AUTH), eq("key-1:CREDITO"));

        reconciliationService.conciliar();

        assertEquals(EstadoTransaccion.COMPLETADA, transaction.getEstado());
        assertNull(transaction.getPasoPendiente());
        assertEquals(1, transaction.getIntentosConciliacion());
        verify(transactionRepository).save(transaction);
    }

    @Test
    void conciliar_debitoNoExiste_marcaFallida() {
        Transaction transaction = pendienteCon(PasoSaga.DEBITO_ORIGEN, EstadoTransaccion.PENDIENTE_VERIFICACION);
        stubPendientes(transaction);
        when(accountClient.verifyMovement(eq("key-1:DEBITO"), eq(AUTH))).thenReturn(MovementStatus.NO_EXISTE);

        reconciliationService.conciliar();

        assertEquals(EstadoTransaccion.FALLIDA, transaction.getEstado());
        assertNull(transaction.getPasoPendiente());
        verify(accountClient, never()).credit(anyString(), any(BigDecimal.class), anyString(), anyString());
    }

    @Test
    void conciliar_debitoSigueDesconocido_noCambiaEstadoPeroCuentaElIntento() {
        Transaction transaction = pendienteCon(PasoSaga.DEBITO_ORIGEN, EstadoTransaccion.PENDIENTE_VERIFICACION);
        stubPendientes(transaction);
        when(accountClient.verifyMovement(eq("key-1:DEBITO"), eq(AUTH))).thenReturn(MovementStatus.DESCONOCIDO);

        reconciliationService.conciliar();

        assertEquals(EstadoTransaccion.PENDIENTE_VERIFICACION, transaction.getEstado());
        assertEquals(PasoSaga.DEBITO_ORIGEN, transaction.getPasoPendiente());
        assertEquals(1, transaction.getIntentosConciliacion());
        verify(transactionRepository).save(transaction);
    }

    // ---------------------------------------------------------------
    // Paso pendiente: CREDITO_DESTINO
    // ---------------------------------------------------------------

    @Test
    void conciliar_creditoConfirmadoExiste_marcaCompletada() {
        Transaction transaction = pendienteCon(PasoSaga.CREDITO_DESTINO, EstadoTransaccion.PENDIENTE_VERIFICACION);
        stubPendientes(transaction);
        when(accountClient.verifyMovement(eq("key-1:CREDITO"), eq(AUTH))).thenReturn(MovementStatus.EXISTE);

        reconciliationService.conciliar();

        assertEquals(EstadoTransaccion.COMPLETADA, transaction.getEstado());
        assertNull(transaction.getPasoPendiente());
        verify(accountClient, never()).credit(anyString(), any(BigDecimal.class), anyString(), anyString());
    }

    @Test
    void conciliar_creditoNoExiste_compensaYRevierte() {
        Transaction transaction = pendienteCon(PasoSaga.CREDITO_DESTINO, EstadoTransaccion.PENDIENTE_VERIFICACION);
        stubPendientes(transaction);
        when(accountClient.verifyMovement(eq("key-1:CREDITO"), eq(AUTH))).thenReturn(MovementStatus.NO_EXISTE);
        doNothing().when(accountClient).credit(eq("001"), any(BigDecimal.class), eq(AUTH), eq("key-1:COMPENSACION"));

        reconciliationService.conciliar();

        assertEquals(EstadoTransaccion.REVERTIDA, transaction.getEstado());
        assertNull(transaction.getPasoPendiente());
        verify(accountClient).credit(eq("001"), any(BigDecimal.class), eq(AUTH), eq("key-1:COMPENSACION"));
    }

    // ---------------------------------------------------------------
    // Paso pendiente: COMPENSACION_ORIGEN
    // ---------------------------------------------------------------

    @Test
    void conciliar_compensacionConfirmadaExiste_marcaRevertida() {
        Transaction transaction = pendienteCon(PasoSaga.COMPENSACION_ORIGEN, EstadoTransaccion.FALLO_CRITICO_SIN_COMPENSAR);
        stubPendientes(transaction);
        when(accountClient.verifyMovement(eq("key-1:COMPENSACION"), eq(AUTH))).thenReturn(MovementStatus.EXISTE);

        reconciliationService.conciliar();

        assertEquals(EstadoTransaccion.REVERTIDA, transaction.getEstado());
        assertNull(transaction.getPasoPendiente());
    }

    @Test
    void conciliar_compensacionNoExisteYReintentoFalla_marcaFalloCriticoDeNuevo() {
        Transaction transaction = pendienteCon(PasoSaga.COMPENSACION_ORIGEN, EstadoTransaccion.FALLO_CRITICO_SIN_COMPENSAR);
        stubPendientes(transaction);
        when(accountClient.verifyMovement(eq("key-1:COMPENSACION"), eq(AUTH))).thenReturn(MovementStatus.NO_EXISTE);
        doThrow(new ResourceAccessException("ms-cuentas no disponible"))
                .when(accountClient).credit(eq("001"), any(BigDecimal.class), eq(AUTH), eq("key-1:COMPENSACION"));

        reconciliationService.conciliar();

        assertEquals(EstadoTransaccion.FALLO_CRITICO_SIN_COMPENSAR, transaction.getEstado());
        assertEquals(PasoSaga.COMPENSACION_ORIGEN, transaction.getPasoPendiente());
    }

    @Test
    void conciliar_compensacionNoExisteYReintentoExitoso_marcaRevertida() {
        Transaction transaction = pendienteCon(PasoSaga.COMPENSACION_ORIGEN, EstadoTransaccion.FALLO_CRITICO_SIN_COMPENSAR);
        stubPendientes(transaction);
        when(accountClient.verifyMovement(eq("key-1:COMPENSACION"), eq(AUTH))).thenReturn(MovementStatus.NO_EXISTE);
        doNothing().when(accountClient).credit(eq("001"), any(BigDecimal.class), eq(AUTH), eq("key-1:COMPENSACION"));

        reconciliationService.conciliar();

        assertEquals(EstadoTransaccion.REVERTIDA, transaction.getEstado());
        assertNull(transaction.getPasoPendiente());
    }

    // ---------------------------------------------------------------
    // Casos generales
    // ---------------------------------------------------------------

    @Test
    void conciliar_pasoPendienteNulo_asumeCompensacionOrigen() {
        Transaction transaction = pendienteCon(null, EstadoTransaccion.FALLO_CRITICO_SIN_COMPENSAR);
        stubPendientes(transaction);
        when(accountClient.verifyMovement(eq("key-1:COMPENSACION"), eq(AUTH))).thenReturn(MovementStatus.EXISTE);

        reconciliationService.conciliar();

        assertEquals(EstadoTransaccion.REVERTIDA, transaction.getEstado());
    }

    @Test
    void conciliar_transaccionAlcanzoElMaximoDeIntentos_noSeToca() {
        Transaction transaction = pendienteCon(PasoSaga.DEBITO_ORIGEN, EstadoTransaccion.PENDIENTE_VERIFICACION);
        transaction.setIntentosConciliacion(5);
        stubPendientes(transaction);

        reconciliationService.conciliar();

        assertEquals(5, transaction.getIntentosConciliacion());
        verify(accountClient, never()).verifyMovement(anyString(), anyString());
        verify(transactionRepository, never()).save(any(Transaction.class));
    }

    @Test
    void conciliar_unaTransaccionFallaConExcepcion_noInterrumpeElRestoDelLote() {
        Transaction falla = pendienteCon(PasoSaga.DEBITO_ORIGEN, EstadoTransaccion.PENDIENTE_VERIFICACION);
        Transaction ok = pendienteCon(PasoSaga.CREDITO_DESTINO, EstadoTransaccion.PENDIENTE_VERIFICACION);
        ok.setIdempotencyKey("key-2");
        stubPendientes(falla, ok);
        when(accountClient.verifyMovement(eq("key-1:DEBITO"), eq(AUTH)))
                .thenThrow(new RuntimeException("error inesperado"));
        when(accountClient.verifyMovement(eq("key-2:CREDITO"), eq(AUTH))).thenReturn(MovementStatus.EXISTE);

        reconciliationService.conciliar();

        assertEquals(EstadoTransaccion.PENDIENTE_VERIFICACION, falla.getEstado());
        assertEquals(EstadoTransaccion.COMPLETADA, ok.getEstado());
        verify(accountClient, times(2)).verifyMovement(anyString(), eq(AUTH));
    }
}
