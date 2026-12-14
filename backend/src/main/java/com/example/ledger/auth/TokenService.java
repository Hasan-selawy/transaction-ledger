package com.example.ledger.auth;

import com.example.ledger.config.LedgerProperties;
import com.example.ledger.user.User;
import java.time.Instant;
import java.util.UUID;
import javax.crypto.SecretKey;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2Error;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidatorResult;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.stereotype.Service;

/**
 * Issues and verifies the two token kinds. Both are HS256 JWTs with the user id as {@code sub}; the
 * {@code token_use} claim keeps them apart so a refresh token can never be used as a bearer token.
 */
@Service
public class TokenService {

	public static final String TOKEN_USE = "token_use";
	public static final String ACCESS = "access";
	public static final String REFRESH = "refresh";

	private final SessionStore sessions;
	private final JwtEncoder encoder;
	private final NimbusJwtDecoder refreshDecoder;
	private final LedgerProperties.Jwt settings;

	public TokenService(JwtEncoder encoder, SecretKey jwtSigningKey, LedgerProperties properties, SessionStore sessions) {
		this.sessions = sessions;
		this.encoder = encoder;
		this.settings = properties.jwt();
		this.refreshDecoder = NimbusJwtDecoder.withSecretKey(jwtSigningKey).macAlgorithm(MacAlgorithm.HS256).build();
		this.refreshDecoder.setJwtValidator(validatorFor(settings.issuer(), REFRESH));
	}

	public Tokens start(User user) {
		UUID id = UUID.randomUUID();
		UUID refreshId = UUID.randomUUID();
		Instant deadline = Instant.now().plus(settings.refreshTokenTtl());
		sessions.open(id, user.getId(), refreshId, deadline);
		return issue(user, id, refreshId, deadline);
	}

	public Tokens renew(User user, Jwt previous) {
		UUID next = UUID.randomUUID();
		sessions.rotate(previous, next);
		return issue(user, SessionStore.id(previous), next, previous.getExpiresAt());
	}

	public Jwt verifyRefreshToken(String token) {
		try {
			Jwt jwt = refreshDecoder.decode(token);
			if (!jwt.hasClaim("sid") || jwt.getExpiresAt() == null) throw new InvalidRefreshTokenException();
			return jwt;
		}
		catch (JwtException | IllegalArgumentException ex) {
			throw new InvalidRefreshTokenException();
		}
	}

	public void revoke(String cookie) {
		if (cookie == null || cookie.isBlank()) return;
		try {
			sessions.close(verifyRefreshToken(cookie));
		}
		catch (InvalidRefreshTokenException ignored) {
			// Signing out is idempotent, including when a cookie has already expired.
		}
	}

	private Tokens issue(User user, UUID sessionId, UUID refreshId, Instant deadline) {
		Instant accessEnd = Instant.now().plus(settings.accessTokenTtl());
		return new Tokens(sessionId,
				sign(user, sessionId, ACCESS, UUID.randomUUID(), accessEnd.isBefore(deadline) ? accessEnd : deadline),
				sign(user, sessionId, REFRESH, refreshId, deadline));
	}

	private IssuedToken sign(User user, UUID sessionId, String use, UUID tokenId, Instant expiresAt) {
		JwtClaimsSet claims = JwtClaimsSet.builder()
			.issuer(settings.issuer())
			.subject(user.getId().toString())
			.claim("username", user.getUsername())
			.claim(TOKEN_USE, use)
			.claim("sid", sessionId.toString())
			.id(tokenId.toString())
			.issuedAt(Instant.now())
			.expiresAt(expiresAt)
			.build();
		JwsHeader header = JwsHeader.with(MacAlgorithm.HS256).build();
		String value = encoder.encode(JwtEncoderParameters.from(header, claims)).getTokenValue();
		return new IssuedToken(value, expiresAt);
	}

	/** Expiry, not-before, issuer and token kind. */
	public OAuth2TokenValidator<Jwt> accessValidator() {
		OAuth2TokenValidator<Jwt> standard = validatorFor(settings.issuer(), ACCESS);
		return jwt -> {
			OAuth2TokenValidatorResult result = standard.validate(jwt);
			if (result.hasErrors() || sessions.active(jwt)) return result;
			return OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "Session ended", null));
		};
	}

	private static OAuth2TokenValidator<Jwt> validatorFor(String issuer, String expectedUse) {
		OAuth2TokenValidator<Jwt> tokenUse = jwt -> expectedUse.equals(jwt.getClaimAsString(TOKEN_USE))
				? OAuth2TokenValidatorResult.success()
				: OAuth2TokenValidatorResult.failure(new OAuth2Error("invalid_token", "Wrong token type", null));
		return new DelegatingOAuth2TokenValidator<>(JwtValidators.createDefaultWithIssuer(issuer), tokenUse);
	}

	public record Tokens(UUID sessionId, IssuedToken access, IssuedToken refresh) {
	}

	public record IssuedToken(String value, Instant expiresAt) {
	}

}
