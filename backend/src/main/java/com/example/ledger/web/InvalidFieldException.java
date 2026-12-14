package com.example.ledger.web;

/** A business rule failed for one input field. Rendered as 422 with the same shape as bean validation errors. */
public class InvalidFieldException extends RuntimeException {

	private final String field;

	public InvalidFieldException(String field, String message) {
		super(message);
		this.field = field;
	}

	public String getField() {
		return field;
	}

}
