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

    public InternalApiKeyFilter(String apiKey) {
        this.apiKey = apiKey;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException {

        if(!request.getRequestURI().startsWith("/internal/")){

            filterChain.doFilter(request, response);

            return;
        } else {

            String receiveApiKey = request.getHeader("X-Internal-Api-Key");

            if(receiveApiKey == null || !MessageDigest.isEqual(receiveApiKey.getBytes(), apiKey.getBytes())){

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

    

}
