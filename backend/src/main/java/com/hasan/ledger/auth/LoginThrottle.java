package com.hasan.ledger.auth;

import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.web.ErrorResponseException;

@Component
class LoginThrottle {

	private final JdbcTemplate jdbc;

	LoginThrottle(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	void check(String username) {
		jdbc.update("delete from login_attempts where resets_at <= now()");
		// Count before checking the password so simultaneous attempts share the limit.
		int allowed = jdbc.update("""
				insert into login_attempts (username, attempts, resets_at)
				values (?, 1, now() + interval '1 minute')
				on conflict (username) do update set attempts = login_attempts.attempts + 1
				where login_attempts.attempts < ?
				""", username, 5);
		if (allowed == 0) {
			var error = new ErrorResponseException(HttpStatus.TOO_MANY_REQUESTS);
			error.setDetail("Too many sign-in attempts. Try again in one minute.");
			error.getHeaders().set(HttpHeaders.RETRY_AFTER, "60");
			throw error;
		}
	}

	void signedIn(String username) {
		jdbc.update("delete from login_attempts where username = ?", username);
	}
}
