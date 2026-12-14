package com.example.ledger.transaction;

import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import java.util.Currency;
import java.util.UUID;

public record TransactionResponse(
		UUID id,
		@Schema(description = "Decimal string so clients never round-trip money through floating point", example = "1250.00")
		String amount,
		String currency,
		String description,
		String counterpartyIban,
		Instant createdAt) {

	static TransactionResponse from(Transaction tx) {
		int minorUnits = Currency.getInstance(tx.getCurrency()).getDefaultFractionDigits();
		return new TransactionResponse(tx.getId(), tx.getAmount().setScale(minorUnits).toPlainString(),
				tx.getCurrency(), tx.getDescription(), tx.getCounterpartyIban(), tx.getCreatedAt());
	}

}
