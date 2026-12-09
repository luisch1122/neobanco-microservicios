package com.banco.ms_transacciones.client;

import static org.junit.jupiter.api.Assertions.assertEquals;

import java.io.IOException;
import java.math.BigDecimal;
import java.net.InetSocketAddress;
import java.util.concurrent.atomic.AtomicReference;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import com.sun.net.httpserver.HttpServer;

/**
 * Verifica, contra un servidor HTTP real embebido (sin mocks de RestClient),
 * que AccountClient efectivamente envía la cabecera X-Internal-Api-Key en
 * cada llamada y que verifyMovement clasifica correctamente las respuestas
 * de ms-cuentas (200/404/otros) en los MovementStatus correspondientes.
 */
class AccountClientTest {

    private static final String API_KEY = "clave-de-prueba-123";

    private HttpServer httpServer;
    private AccountClient accountClient;
    private final AtomicReference<String> cabeceraRecibida = new AtomicReference<>();
    private volatile int statusRespuesta = 200;

    @BeforeEach
    void setUp() throws IOException {
        httpServer = HttpServer.create(new InetSocketAddress("localhost", 0), 0);
        httpServer.createContext("/", exchange -> {
            cabeceraRecibida.set(exchange.getRequestHeaders().getFirst("X-Internal-Api-Key"));
            exchange.sendResponseHeaders(statusRespuesta, -1);
            exchange.close();
        });
        httpServer.start();

        String baseUrl = "http://localhost:" + httpServer.getAddress().getPort();
        accountClient = new AccountClient(baseUrl, API_KEY);
    }

    @AfterEach
    void tearDown() {
        httpServer.stop(0);
    }

    @Test
    void debit_enviaLaApiKeyInternaEnLaCabecera() {
        accountClient.debit("001", new BigDecimal("10.00"), "Bearer token", "key-1:DEBITO");

        assertEquals(API_KEY, cabeceraRecibida.get());
    }

    @Test
    void credit_enviaLaApiKeyInternaEnLaCabecera() {
        accountClient.credit("002", new BigDecimal("10.00"), "Bearer token", "key-1:CREDITO");

        assertEquals(API_KEY, cabeceraRecibida.get());
    }

    @Test
    void verify_enviaLaApiKeyInternaEnLaCabecera() {
        accountClient.verify("001", "Bearer token");

        assertEquals(API_KEY, cabeceraRecibida.get());
    }

    @Test
    void verifyMovement_enviaLaApiKeyInternaEnLaCabecera() {
        accountClient.verifyMovement("key-1:DEBITO", "Bearer token");

        assertEquals(API_KEY, cabeceraRecibida.get());
    }

    @Test
    void verifyMovement_conRespuesta200_devuelveExiste() {
        statusRespuesta = 200;

        MovementStatus status = accountClient.verifyMovement("key-1:DEBITO", "Bearer token");

        assertEquals(MovementStatus.EXISTE, status);
    }

    @Test
    void verifyMovement_conRespuesta404_devuelveNoExiste() {
        statusRespuesta = 404;

        MovementStatus status = accountClient.verifyMovement("key-1:DEBITO", "Bearer token");

        assertEquals(MovementStatus.NO_EXISTE, status);
    }

    @Test
    void verifyMovement_conRespuesta500_devuelveDesconocido() {
        statusRespuesta = 500;

        MovementStatus status = accountClient.verifyMovement("key-1:DEBITO", "Bearer token");

        assertEquals(MovementStatus.DESCONOCIDO, status);
    }
}
