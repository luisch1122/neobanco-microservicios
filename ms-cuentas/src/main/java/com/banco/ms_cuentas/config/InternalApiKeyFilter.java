package com.banco.ms_cuentas.config;

import java.io.IOException;
import java.security.MessageDigest;

import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;


public class InternalApiKeyFilter extends OncePerRequestFilter{

    private final String apiKey;
    private final String previousApiKey;

    public InternalApiKeyFilter(String apiKey, String previousApiKey) {
        this.apiKey = apiKey;
        this.previousApiKey = previousApiKey;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        if(!request.getRequestURI().startsWith("/internal/")){

            filterChain.doFilter(request, response);

            return;
        } else {

            String receiveApiKey = request.getHeader("X-Internal-Api-Key");

            if(receiveApiKey == null || !esApiKeyValida(receiveApiKey)){

                response.setStatus(401);
                response.setContentType("application/json");
                response.getWriter().write("{\"message\":\"API key interna inválida o ausente\"}");

                return;

            } else {

                filterChain.doFilter(request, response);

                return;

            }

        }
        
    }

    /**
     * Acepta la API key actual o, durante una ventana de rotacion, la
     * anterior (previousApiKey), para permitir desplegar el emisor y el
     * receptor sin downtime. previousApiKey puede ser null/vacia fuera de
     * una rotacion.
     */
    private boolean esApiKeyValida(String receiveApiKey) {

        if (MessageDigest.isEqual(receiveApiKey.getBytes(), apiKey.getBytes())) {
            return true;
        }

        return previousApiKey != null && !previousApiKey.isBlank()
            && MessageDigest.isEqual(receiveApiKey.getBytes(), previousApiKey.getBytes());
    }

    

}
