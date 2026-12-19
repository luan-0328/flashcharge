package com.flashcharge.user;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;

import org.junit.jupiter.api.Test;
import org.springframework.boot.builder.SpringApplicationBuilder;
import tools.jackson.databind.json.JsonMapper;

import static org.junit.jupiter.api.Assertions.assertEquals;

class UserHealthTest {

    @Test
    void exposesHealthAndProbesWhileDenyingOtherRequests() throws Exception {
        try (var user = new SpringApplicationBuilder(UserApplication.class).run("--server.port=0");
             var client = HttpClient.newHttpClient()) {
            var base = "http://127.0.0.1:" + user.getEnvironment().getRequiredProperty("local.server.port");
            var json = JsonMapper.builder().build();
            for (var path : new String[]{"/actuator/health", "/actuator/health/liveness", "/actuator/health/readiness"}) {
                var response = get(client, base + path);
                assertEquals(200, response.statusCode(), path);
                assertEquals("UP", json.readTree(response.body()).required("status").asString(), path);
            }
            assertEquals(403, get(client, base + "/api/v1/users/me").statusCode());
            assertEquals(403, get(client, base + "/actuator/env").statusCode());
        }
    }

    private static HttpResponse<String> get(HttpClient client, String url) throws Exception {
        var request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(10)).build();
        return client.send(request, HttpResponse.BodyHandlers.ofString());
    }
}
