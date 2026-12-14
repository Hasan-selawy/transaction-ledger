package com.example.ledger.validation;

import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;
import java.lang.annotation.Documented;
import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.util.Currency;

/**
 * An upper-case ISO 4217 code for a real money currency. Codes without minor units (gold, SDR, test
 * codes such as XAU or XXX) are rejected.
 */
@Documented
@Constraint(validatedBy = IsoCurrency.Validator.class)
@Target({ ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT })
@Retention(RetentionPolicy.RUNTIME)
public @interface IsoCurrency {

	String message() default "must be an ISO 4217 currency code, e.g. EUR";

	Class<?>[] groups() default {};

	Class<? extends Payload>[] payload() default {};

	class Validator implements ConstraintValidator<IsoCurrency, String> {

		@Override
		public boolean isValid(String value, ConstraintValidatorContext context) {
			return value == null || supported(value);
		}

		public static boolean supported(String value) {
			if (!value.matches("^[A-Z]{3}$")) {
				return false;
			}
			try {
				return Currency.getInstance(value).getDefaultFractionDigits() >= 0;
			}
			catch (IllegalArgumentException ex) {
				return false;
			}
		}

	}

}
