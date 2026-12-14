package com.example.ledger.auth;

public class InvalidRefreshTokenException extends RuntimeException {

	public InvalidRefreshTokenException() {
		super("Session expired. Please sign in again.");
	}

}
