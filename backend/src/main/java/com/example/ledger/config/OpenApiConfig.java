package com.example.ledger.config;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.info.Info;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import java.util.List;
import org.springframework.context.annotation.Configuration;

@Configuration
@OpenAPIDefinition(info = @Info(title = "Transaction Ledger API", version = "v1", description = """
		Record and review financial transactions. Authenticate with `POST /api/auth/login`, then send the
		returned access token as `Authorization: Bearer <token>`. Errors use RFC 9457 Problem Details."""))
@SecurityScheme(name = OpenApiConfig.BEARER, type = SecuritySchemeType.HTTP, scheme = "bearer", bearerFormat = "JWT")
public class OpenApiConfig {

	public record ApiProblem(String type, String title, int status, String detail, String instance, List<Violation> errors) {
	}

	public record Violation(String field, String message) {
	}

	public static final String BEARER = "bearerAuth";

}
