package com.example.ledger.transaction;

import com.example.ledger.validation.Iban;
import com.example.ledger.validation.IsoCurrency;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.DecimalMax;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record CreateTransactionRequest(
		@Schema(description = "Positive decimal with up to four places. Extra digits beyond the currency scale must be zero.",
				example = "1250.00", type = "string")
		@NotNull @Positive @Digits(integer = 10, fraction = 4)
		@DecimalMax(value = "1000000000", message = "must not exceed 1,000,000,000 per transaction")
		BigDecimal amount,

		@Schema(description = "ISO 4217 code", example = "EUR")
		@NotBlank @IsoCurrency
		String currency,

		@Schema(description = "Single-line reference", example = "Invoice 2026-041", maxLength = 140)
		@NotBlank @Size(max = 140) @Pattern(regexp = "^[^\\p{Cntrl}]*$", message = "must not contain control characters")
		String description,

		@Schema(description = "Counterparty IBAN with optional spaces", example = "MT84 MALT 0110 0001 2345 MTLC AST0 01S")
		@NotBlank @Size(max = 42) @Iban
		String counterpartyIban) {
}
