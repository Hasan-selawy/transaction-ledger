package com.example.ledger.validation;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class IbansTest {

	@ParameterizedTest
	@ValueSource(strings = { "MT84MALT011000012345MTLCAST001S", "DE89370400440532013000", "GB82 WEST 1234 5698 7654 32",
			"fr1420041010050500013m02606", "NL91ABNA0417164300", "BE68539007547034" })
	void acceptsValidIbans(String iban) {
		assertThat(Ibans.isValid(iban)).isTrue();
	}

	@ParameterizedTest
	@ValueSource(strings = { "DE89370400440532013001", // wrong check digits
			"GB82WEST1234569876543!", // illegal character
			"DE8937040044", // too short
			"1234567890123456", // no country code
			"" })
	void rejectsInvalidIbans(String iban) {
		assertThat(Ibans.isValid(iban)).isFalse();
	}

	@Test
	void normalizesToCompactUpperCase() {
		assertThat(Ibans.normalize("gb82 west 1234 5698 7654 32")).isEqualTo("GB82WEST12345698765432");
	}

}
