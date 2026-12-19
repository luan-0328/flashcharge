package com.flashcharge.gateway;

import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.concurrent.atomic.AtomicReference;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;

import static org.junit.jupiter.api.Assertions.assertEquals;

class GatewayHealthTest {

    @Test
    void forwardsOnlyTheUserHealthRoute() throws Exception {
        var downstreamRequests = new AtomicInteger();
        var downstreamPath = new AtomicReference<URI>();
        var downstream = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        var health = "{\"status\":\"UP\",\"source\":\"user-fixture\"}";
        downstream.createContext("/actuator/health", exchange -> {
            downstreamRequests.incrementAndGet();
            downstreamPath.set(exchange.getRequestURI());
            var body = health.getBytes(StandardCharsets.UTF_8);
            exchange.getResponseHeaders().set("Content-Type", "application/json");
            exchange.sendResponseHeaders(200, body.length);
            try (var output = exchange.getResponseBody()) {
                output.write(body);
            }
        });
        downstream.start();

        try (var gateway = new SpringApplicationBuilder(GatewayApplication.class).run(
                "--server.port=0",
                "--spring.cloud.discovery.client.simple.instances.user[0].uri=http://127.0.0.1:"
                        + downstream.getAddress().getPort());
             var client = HttpClient.newHttpClient()) {
            var base = "http://127.0.0.1:" + gateway.getEnvironment().getRequiredProperty("local.server.port");
            var response = send(client, base + "/api/v1/health/user", "GET");
            assertEquals(200, response.statusCode());
            assertEquals(health, response.body());
            assertEquals(URI.create("/actuator/health"), downstreamPath.get());
            assertEquals(200, send(client, base + "/actuator/health", "GET").statusCode());

            assertEquals(403, send(client, base + "/api/v1/health/user", "POST").statusCode());
            assertEquals(403, send(client, base + "/api/v1/health/user/details", "GET").statusCode());
            assertEquals(403, send(client, base + "/api/v1/users/me", "GET").statusCode());
            assertEquals(403, send(client, base + "/actuator/env", "GET").statusCode());
            assertEquals(1, downstreamRequests.get());
        } finally {
            downstream.stop(0);
        }
    }

    private static HttpResponse<String> send(HttpClient client, String url, String method) throws Exception {
        var request = HttpRequest.newBuilder(URI.create(url))
                .method(method, HttpRequest.BodyPublishers.noBody())
                .timeout(Duration.ofSeconds(10))
                .build();
        return client.send(request, HttpResponse.BodyHandlers.ofString());
    }
}
