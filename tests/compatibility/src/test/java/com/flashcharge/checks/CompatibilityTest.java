package com.flashcharge.checks;

import java.net.URI;
import java.net.InetSocketAddress;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.Properties;
import java.util.UUID;

import com.alibaba.nacos.api.NacosFactory;
import com.alibaba.nacos.api.config.ConfigService;
import com.alibaba.nacos.api.naming.NamingService;
import com.sun.net.httpserver.HttpServer;
import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.boot.SpringBootConfiguration;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.cloud.client.discovery.DiscoveryClient;
import org.springframework.cloud.client.loadbalancer.LoadBalancerClient;
import org.springframework.cloud.client.loadbalancer.LoadBalancerInterceptor;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.support.RestClientAdapter;
import org.springframework.web.service.annotation.GetExchange;
import org.springframework.web.service.invoker.HttpServiceProxyFactory;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import static org.junit.jupiter.api.Assertions.*;

class CompatibilityTest {
    // Opt in only for an isolated local Nacos. Each test owns a distinct group.
    private static final class Registry implements AutoCloseable {
        final String address = "127.0.0.1:18848";
        final String group = "FC_" + UUID.randomUUID().toString().replace("-", "");
        final String dataId = "flashcharge-check.properties";
        final Properties client = new Properties();
        ConfigService config;
        NamingService naming;

        String[] initialize(int port) throws Exception {
            String h2 = "--spring.datasource.url=jdbc:h2:mem:compat";
            if (!Boolean.getBoolean("flashcharge.nacos")) {
                return new String[]{h2, "--spring.cloud.nacos.discovery.enabled=false",
                        "--spring.cloud.nacos.config.enabled=false",
                        "--spring.cloud.discovery.client.simple.instances.fleet[0].uri=http://127.0.0.1:" + port};
            }
            client.setProperty("serverAddr", address);
            config = NacosFactory.createConfigService(client);
            assertTrue(config.publishConfig(dataId, group, "flashcharge.marker=" + group));
            naming = NacosFactory.createNamingService(client);
            naming.registerInstance("fleet", group, "127.0.0.1", port);
            return new String[]{h2, "--spring.cloud.nacos.server-addr=" + address,
                    "--spring.cloud.nacos.discovery.ip=127.0.0.1",
                    "--spring.cloud.nacos.discovery.group=" + group,
                    "--spring.config.import=nacos:" + dataId + "?group=" + group + "&refreshEnabled=false"};
        }

        void verifyRegistration(int port, String marker) throws Exception {
            if (naming == null) return;
            assertEquals(group, marker, "Config must come from this test run");
            for (int i = 0; i < 50; i++) {
                if (naming.getAllInstances("compat-check", group, false).stream()
                        .anyMatch(it -> it.isHealthy() && it.getPort() == port)) return;
                Thread.sleep(100);
            }
            fail("Spring did not register the running instance in Nacos");
        }

        @Override public void close() throws Exception {
            try {
                if (naming != null) naming.shutDown();
            } finally {
                if (config != null) {
                    try { config.removeConfig(dataId, group); }
                    finally { config.shutDown(); }
                }
            }
        }
    }

    interface FleetApi {
        @GetExchange("/fixture")
        String ping();
    }

    @SpringBootConfiguration
    @EnableAutoConfiguration
    @RestController
    static class Probe {
        @GetMapping("/probe")
        public String probe() { return "ok"; }
    }

    @Test
    void startAndResolveInstance() throws Exception {
        boolean gateway = present("org.springframework.cloud.gateway.route.RouteLocator");
        boolean mvc = present("org.springframework.web.servlet.DispatcherServlet");
        assertNotEquals(gateway, mvc, "Select one Maven profile: gateway or mvc");
        var fixture = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        fixture.createContext("/fixture", exchange -> {
            var bytes = "fleet".getBytes(StandardCharsets.UTF_8);
            exchange.sendResponseHeaders(200, bytes.length);
            try (var body = exchange.getResponseBody()) { body.write(bytes); }
        });
        fixture.start();
        var route = "spring.cloud.gateway.server.webflux.routes[0].";
        var instance = "http://127.0.0.1:" + fixture.getAddress().getPort();
        try (var registry = new Registry();
             var context = new SpringApplicationBuilder(Probe.class)
                .properties("server.address=127.0.0.1", "server.port=0",
                        "spring.application.name=compat-check",
                        route + "id=fleet", route + "uri=lb://fleet", route + "predicates[0]=Path=/fixture",
                        "spring.main.banner-mode=off")
                .run(registry.initialize(fixture.getAddress().getPort()))) {
            registry.verifyRegistration(context.getEnvironment().getRequiredProperty("local.server.port", Integer.class),
                    context.getEnvironment().getProperty("flashcharge.marker"));
            var discovery = context.getBean(DiscoveryClient.class);
            assertEquals(instance, discovery.getInstances("fleet").getFirst().getUri().toString());
            var base = "http://127.0.0.1:" + context.getEnvironment().getRequiredProperty("local.server.port");
            try (var client = HttpClient.newHttpClient()) {
                assertEquals("ok", get(client, base + "/probe"));
                if (gateway) {
                    assertEquals("fleet", get(client, base + "/fixture"));
                } else {
                    var lb = context.getBean(LoadBalancerClient.class);
                    var rest = RestClient.builder().baseUrl("http://fleet")
                            .requestInterceptor(new LoadBalancerInterceptor(lb)).build();
                    var proxy = HttpServiceProxyFactory.builderFor(RestClientAdapter.create(rest)).build();
                    assertEquals("fleet", proxy.createClient(FleetApi.class).ping());
                    assertTrue(get(client, base + "/v3/api-docs").contains("/probe"));
                    assertTrue(context.containsBean("sqlSessionFactory"));
                    try (var connection = context.getBean(DataSource.class).getConnection();
                         var statement = connection.createStatement();
                         var result = statement.executeQuery("SELECT 1")) {
                        assertTrue(result.next());
                        assertEquals(1, result.getInt(1));
                    }
                }
            }
        } finally {
            fixture.stop(0);
        }
    }

    private static boolean present(String name) {
        try { Class.forName(name); return true; }
        catch (ClassNotFoundException e) { return false; }
    }

    private static String get(HttpClient client, String url) throws Exception {
        var request = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(10)).build();
        var response = client.send(request, HttpResponse.BodyHandlers.ofString());
        assertEquals(200, response.statusCode(), url);
        return response.body();
    }
}
