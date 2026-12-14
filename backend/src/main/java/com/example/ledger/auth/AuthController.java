package com.example.ledger.auth;

import com.example.ledger.config.LedgerProperties;
import com.example.ledger.user.User;
import com.example.ledger.user.UserRepository;
import com.example.ledger.config.OpenApiConfig.ApiProblem;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.Duration;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseCookie;
import org.springframework.http.ResponseEntity;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.web.bind.annotation.CookieValue;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@Tag(name = "Authentication")
class AuthController {

	static final String REFRESH_COOKIE = "ledger_refresh";

	private final AuthenticationManager authenticationManager;
	private final LoginThrottle throttle;
	private final UserRepository users;
	private final TokenService tokens;
	private final LedgerProperties.Jwt settings;

	AuthController(AuthenticationManager authenticationManager, LoginThrottle throttle, UserRepository users,
			TokenService tokens, LedgerProperties properties) {
		this.authenticationManager = authenticationManager;
		this.throttle = throttle;
		this.users = users;
		this.tokens = tokens;
		this.settings = properties.jwt();
	}

	@PostMapping("/login")
	@Operation(summary = "Sign in", description = "Returns an access token and sets the refresh cookie.")
	@ApiResponse(responseCode = "200", description = "Signed in")
	@ApiResponse(responseCode = "400", description = "Invalid request syntax",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ApiProblem.class)))
	@ApiResponse(responseCode = "401", description = "Invalid username or password",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ApiProblem.class)))
	@ApiResponse(responseCode = "422", description = "Missing or malformed fields",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ApiProblem.class)))
	@ApiResponse(responseCode = "429", description = "Too many sign-in attempts. Retry after one minute.",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ApiProblem.class)))
	ResponseEntity<TokenResponse> login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
		String username = request.username().strip().toLowerCase(Locale.ROOT);
		throttle.check(username, http.getRemoteAddr());
		authenticationManager
			.authenticate(UsernamePasswordAuthenticationToken.unauthenticated(username, request.password()));
		throttle.signedIn(username);
		User user = users.findByUsername(username).orElseThrow(() -> new BadCredentialsException("Unknown user"));
		return session(user, tokens.start(user));
	}

	@PostMapping("/refresh")
	@Operation(summary = "Refresh the session", description = "Rotates the refresh cookie. Reusing a replaced cookie ends that session.")
	@ApiResponse(responseCode = "200", description = "New access token")
	@ApiResponse(responseCode = "401", description = "Missing, expired or invalid refresh cookie",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ApiProblem.class)))
	ResponseEntity<TokenResponse> refresh(@CookieValue(name = REFRESH_COOKIE, required = false) String refreshToken) {
		if (refreshToken == null || refreshToken.isBlank()) {
			throw new InvalidRefreshTokenException();
		}
		var previous = tokens.verifyRefreshToken(refreshToken);
		User user = users.findById(UUID.fromString(previous.getSubject()))
			.orElseThrow(InvalidRefreshTokenException::new);
		return session(user, tokens.renew(user, previous));
	}

	@PostMapping("/logout")
	@Operation(summary = "Sign out", description = "Ends this session and clears the refresh cookie.")
	@ApiResponse(responseCode = "204", description = "Signed out")
	ResponseEntity<Void> logout(@CookieValue(name = REFRESH_COOKIE, required = false) String refreshToken) {
		tokens.revoke(refreshToken);
		return ResponseEntity.noContent().header(HttpHeaders.SET_COOKIE, refreshCookie("", Duration.ZERO)).build();
	}

	private ResponseEntity<TokenResponse> session(User user, TokenService.Tokens pair) {
		var access = pair.access();
		var refresh = pair.refresh();
		return ResponseEntity.ok()
			.cacheControl(CacheControl.noStore())
			.header(HttpHeaders.SET_COOKIE, refreshCookie(refresh.value(), Duration.between(Instant.now(), refresh.expiresAt())))
			.body(new TokenResponse(access.value(), "Bearer", access.expiresAt(), user.getUsername(), user.getId(), pair.sessionId()));
	}

	private String refreshCookie(String value, Duration maxAge) {
		return ResponseCookie.from(REFRESH_COOKIE, value)
			.httpOnly(true)
			.secure(settings.refreshCookieSecure())
			.sameSite("Strict")
			.path("/api/auth")
			.maxAge(maxAge)
			.build()
			.toString();
	}

	record LoginRequest(@NotBlank @Size(max = 50) String username, @NotBlank @Size(max = 128) String password) {
	}

	record TokenResponse(String accessToken, String tokenType, Instant expiresAt, String username, UUID userId, UUID sessionId) {
	}

}
