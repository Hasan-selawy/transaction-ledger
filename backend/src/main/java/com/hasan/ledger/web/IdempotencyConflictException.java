package com.hasan.ledger.web;

public class IdempotencyConflictException extends RuntimeException {

	public IdempotencyConflictException() {
		super("This Idempotency-Key was already used for a different transaction.");
	}

}
