package com.example.ledger.transaction;

import com.example.ledger.user.UserRepository;
import com.example.ledger.validation.Ibans;
import com.example.ledger.validation.IsoCurrency;
import com.example.ledger.web.IdempotencyConflictException;
import com.example.ledger.web.InvalidFieldException;
import java.time.Instant;
import java.util.Currency;
import java.util.Optional;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class TransactionService {

	public static final int MAX_PAGE_SIZE = 100;

	// Supply missing bounds so the indexed column stays bare in the range predicate.
	private static final Instant EARLIEST = Instant.parse("1970-01-01T00:00:00Z");
	private static final Instant LATEST = Instant.parse("9999-12-31T00:00:00Z");
	private static final Pattern IDEMPOTENCY_KEY = Pattern.compile("^[A-Za-z0-9_-]{8,64}$");

	private final TransactionRepository transactions;
	private final UserRepository users;

	TransactionService(TransactionRepository transactions, UserRepository users) {
		this.transactions = transactions;
		this.users = users;
	}

	public CreateResult create(UUID userId, CreateTransactionRequest request, String idempotencyKey) {
		if (idempotencyKey != null && !IDEMPOTENCY_KEY.matcher(idempotencyKey).matches()) {
			throw new InvalidFieldException("Idempotency-Key", "must be 8-64 characters of A-Z, a-z, 0-9, '-' or '_'");
		}
		Transaction candidate = newEntry(userId, request, idempotencyKey);

		if (idempotencyKey != null) {
			Optional<Transaction> existing = transactions.findByUserIdAndIdempotencyKey(userId, idempotencyKey);
			if (existing.isPresent()) {
				return replay(existing.get(), candidate);
			}
		}
		try {
			return new CreateResult(transactions.saveAndFlush(candidate), true);
		}
		catch (DataIntegrityViolationException ex) {
			// A concurrent insert may have won. Read its row after saveAndFlush has rolled back.
			if (idempotencyKey == null) {
				throw ex;
			}
			return transactions.findByUserIdAndIdempotencyKey(userId, idempotencyKey)
				.map(original -> replay(original, candidate))
				.orElseThrow(() -> ex);
		}
	}

	private Transaction newEntry(UUID userId, CreateTransactionRequest request, String key) {
		int digits = Currency.getInstance(request.currency()).getDefaultFractionDigits();
		if (request.amount().stripTrailingZeros().scale() > digits) {
			throw new InvalidFieldException("amount",
					"%s allows at most %d decimal places".formatted(request.currency(), digits));
		}
		return new Transaction(users.getReferenceById(userId), request.amount().setScale(digits),
				request.currency(), request.description().strip(), Ibans.normalize(request.counterpartyIban()), key);
	}

	@Transactional(readOnly = true)
	public Page<Transaction> history(UUID userId, Instant from, Instant to, String currency, int page, int size,
			SortField sortBy, SortDirection direction) {
		if (currency != null && !IsoCurrency.Validator.supported(currency)) {
			throw new InvalidFieldException("currency", "must be an ISO 4217 currency code, e.g. EUR");
		}
		if (page < 0) {
			throw new InvalidFieldException("page", "must be 0 or greater");
		}
		if (size < 1 || size > MAX_PAGE_SIZE) {
			throw new InvalidFieldException("size", "must be between 1 and " + MAX_PAGE_SIZE);
		}
		if ((long) page * size > Integer.MAX_VALUE) {
			throw new InvalidFieldException("page", "page offset is too large");
		}
		if (from != null && to != null && !from.isBefore(to)) {
			throw new InvalidFieldException("from", "must be before 'to'");
		}
		Sort.Direction dir = direction == SortDirection.asc ? Sort.Direction.ASC : Sort.Direction.DESC;
		Sort sort = Sort.by(dir, sortBy.name(), "id");
		if (sortBy == SortField.amount && currency == null) {
			sort = Sort.by("currency").and(sort);
		}
		return transactions.historyFor(userId, from == null ? EARLIEST : from, to == null ? LATEST : to,
				currency, PageRequest.of(page, size, sort));
	}

	@Transactional(readOnly = true)
	public Optional<Transaction> find(UUID userId, UUID transactionId) {
		return transactions.findByIdAndUserId(transactionId, userId);
	}

	private static CreateResult replay(Transaction original, Transaction retry) {
		boolean samePayload = original.getAmount().compareTo(retry.getAmount()) == 0
				&& original.getCurrency().equals(retry.getCurrency())
				&& original.getDescription().equals(retry.getDescription())
				&& original.getCounterpartyIban().equals(retry.getCounterpartyIban());
		if (!samePayload) {
			throw new IdempotencyConflictException();
		}
		return new CreateResult(original, false);
	}

	public record CreateResult(Transaction transaction, boolean created) {
	}

	public enum SortField {
		createdAt, amount
	}

	public enum SortDirection {
		asc, desc
	}

}
