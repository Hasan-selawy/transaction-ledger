package com.example.ledger.auth;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.stereotype.Repository;

/** Only identifiers and deadlines are stored. Signed tokens stay with the client. */
@Repository
class SessionStore {

	private final JdbcTemplate jdbc;

	SessionStore(JdbcTemplate jdbc) {
		this.jdbc = jdbc;
	}

	void open(UUID id, UUID user, UUID refreshId, Instant deadline) {
		jdbc.update("delete from ledger_sessions where expires_at <= now()");
		jdbc.update("insert into ledger_sessions (id, user_id, refresh_id, expires_at) values (?,?,?,?)",
				id, user, refreshId, Timestamp.from(deadline));
	}

	// Compare and replace in one statement. Only one request can spend the same refresh token.
	void rotate(Jwt token, UUID nextId) {
		int count = jdbc.update("""
				update ledger_sessions set refresh_id = ?, last_renewed = now()
				where id = ? and user_id = ? and refresh_id = ?
				and expires_at > now() and last_renewed > now() - interval '30 minutes'
				""", nextId, id(token), UUID.fromString(token.getSubject()), UUID.fromString(token.getId()));
		if (count != 1) {
			// A verified cookie no longer matches this session. Discard its successor too.
			close(token);
			throw new InvalidRefreshTokenException();
		}
	}

	boolean active(Jwt token) {
		if (!token.hasClaim("sid") || token.getSubject() == null) return false;
		try {
			return Boolean.TRUE.equals(jdbc.queryForObject("""
					select exists(select 1 from ledger_sessions where id = ? and user_id = ?
					and expires_at > now() and last_renewed > now() - interval '30 minutes')
					""", Boolean.class, id(token), UUID.fromString(token.getSubject())));
		}
		catch (IllegalArgumentException ex) {
			return false;
		}
	}

	void close(Jwt token) {
		jdbc.update("delete from ledger_sessions where id = ? and user_id = ?", id(token),
				UUID.fromString(token.getSubject()));
	}

	static UUID id(Jwt token) {
		return UUID.fromString(token.getClaimAsString("sid"));
	}
}
