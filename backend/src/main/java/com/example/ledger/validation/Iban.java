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

/** An IBAN with valid structure and check digits (see {@link Ibans}). Spaces and lower case are tolerated. */
@Documented
@Constraint(validatedBy = Iban.Validator.class)
@Target({ ElementType.FIELD, ElementType.PARAMETER, ElementType.RECORD_COMPONENT })
@Retention(RetentionPolicy.RUNTIME)
public @interface Iban {

	String message() default "must be a valid IBAN";

	Class<?>[] groups() default {};

	Class<? extends Payload>[] payload() default {};

	class Validator implements ConstraintValidator<Iban, String> {

		@Override
		public boolean isValid(String value, ConstraintValidatorContext context) {
			return value == null || Ibans.isValid(value);
		}

	}

}
