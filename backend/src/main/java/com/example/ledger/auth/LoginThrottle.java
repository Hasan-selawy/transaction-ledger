package com.example.ledger.auth;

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

	void check(String username, String peer) {
		jdbc.update("delete from login_attempts where resets_at <= now()");
		reserve("peer:" + peer, 60);
		reserve("account:" + username, 5);
	}

	void signedIn(String username) {
		jdbc.update("delete from login_attempts where bucket = ?", "account:" + username);
	}

	// Reserve before password verification so concurrent attempts share the same limit.
	private void reserve(String bucket, int limit) {
		int allowed = jdbc.update("""
				insert into login_attempts (bucket, attempts, resets_at)
				values (?, 1, now() + interval '1 minute')
				on conflict (bucket) do update set attempts = login_attempts.attempts + 1
				where login_attempts.attempts < ?
				""", bucket, limit);
		if (allowed == 0) {
			var error = new ErrorResponseException(HttpStatus.TOO_MANY_REQUESTS);
			error.setDetail("Too many sign-in attempts. Try again in one minute.");
			error.getHeaders().set(HttpHeaders.RETRY_AFTER, "60");
			throw error;
		}
	}
}
