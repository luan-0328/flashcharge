package com.flashcharge.common.web;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Profile;
import jakarta.servlet.http.HttpServletResponse;
import tools.jackson.databind.json.JsonMapper;
import java.io.IOException;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.web.SecurityFilterChain;

@Configuration(proxyBeanMethods = false)
@Import(AuthSecurity.class)
public class MvcHealthSecurity {
    private static final JsonMapper JSON = JsonMapper.builder().build();

    static void error(HttpServletResponse response, int status) throws IOException {
        response.setStatus(status);
        response.setContentType("application/json;charset=UTF-8");
        if (status == 401) {
            response.setHeader("WWW-Authenticate", "Bearer");
        }
        var error = status == 401 ? ApiResponse.error("LOGIN_REQUIRED", "请重新登录")
                : ApiResponse.error("FORBIDDEN", "无权访问");
        response.getOutputStream().write(JSON.writeValueAsBytes(error));
    }


    @Bean
    @Profile("!auth")
    SecurityFilterChain healthSecurity(HttpSecurity http) throws Exception {
        return http.authorizeHttpRequests(requests -> requests
                .requestMatchers(HttpMethod.GET, "/actuator/health",
                        "/actuator/health/liveness", "/actuator/health/readiness").permitAll()
                .anyRequest().denyAll())
                .build();
    }
}
