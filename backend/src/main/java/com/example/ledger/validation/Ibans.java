package com.example.ledger.validation;

import java.util.Locale;
import java.util.regex.Pattern;

/** IBAN helpers per ISO 13616: structure check plus mod-97 check digits. */
public final class Ibans {

	private static final Pattern FORMAT = Pattern.compile("^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$");

	private Ibans() {
	}

	/** Canonical storage form: no spaces, upper case. */
	public static String normalize(String raw) {
		return raw.replace(" ", "").toUpperCase(Locale.ROOT);
	}

	public static boolean isValid(String raw) {
		String iban = normalize(raw);
		if (!FORMAT.matcher(iban).matches()) {
			return false;
		}
		// Move the country code and check digits to the end, read letters as 10..35, then mod 97 must be 1.
		String rearranged = iban.substring(4) + iban.substring(0, 4);
		int remainder = 0;
		for (int i = 0; i < rearranged.length(); i++) {
			int value = Character.digit(rearranged.charAt(i), 36);
			remainder = (value < 10 ? remainder * 10 + value : remainder * 100 + value) % 97;
		}
		return remainder == 1;
	}

}
