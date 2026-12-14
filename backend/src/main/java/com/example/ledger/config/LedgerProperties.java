package com.example.ledger.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

/** Typed, validated settings under {@code ledger.*}. A bad value stops startup instead of failing at runtime. */
@Validated
@ConfigurationProperties("ledger")
public record LedgerProperties(@Valid @NotNull Jwt jwt, @Valid @NotNull Cors cors) {

	public record Jwt(
			// HS256 needs a key of at least 256 bits.
			@NotBlank @Size(min = 32, message = "must be at least 32 characters") String secret,
			@NotBlank String issuer,
			@NotNull Duration accessTokenTtl,
			@NotNull Duration refreshTokenTtl,
			boolean refreshCookieSecure) {
	}

	public record Cors(@NotEmpty List<String> allowedOrigins) {
	}

}
