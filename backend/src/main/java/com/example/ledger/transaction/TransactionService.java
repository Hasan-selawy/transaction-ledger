package com.example.ledger.transaction;

import com.example.ledger.user.UserRepository;
import com.example.ledger.validation.Ibans;
import com.example.ledger.web.IdempotencyConflictException;
import com.example.ledger.web.InvalidFieldException;
import java.math.BigDecimal;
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

	// Open bounds become far-past / far-future instants so one indexed query covers every filter combination.
	private static final Instant EARLIEST = Instant.parse("1970-01-01T00:00:00Z");
	private static final Instant LATEST = Instant.parse("9999-12-31T00:00:00Z");
	private static final Pattern IDEMPOTENCY_KEY = Pattern.compile("^[A-Za-z0-9_-]{8,64}$");

	private final TransactionRepository transactions;
	private final UserRepository users;

	TransactionService(TransactionRepository transactions, UserRepository users) {
		this.transactions = transactions;
		this.users = users;
	}

	/**
	 * Records a transaction for {@code userId}. With an idempotency key, a retry of the same request returns
	 * the original entry instead of booking it twice; reusing the key for a different payload is a conflict.
	 */
	public CreateResult create(UUID userId, CreateTransactionRequest request, String idempotencyKey) {
		if (idempotencyKey != null && !IDEMPOTENCY_KEY.matcher(idempotencyKey).matches()) {
			throw new InvalidFieldException("Idempotency-Key", "must be 8-64 characters of A-Z, a-z, 0-9, '-' or '_'");
		}
		int minorUnits = Currency.getInstance(request.currency()).getDefaultFractionDigits();
		if (request.amount().stripTrailingZeros().scale() > minorUnits) {
			throw new InvalidFieldException("amount",
					"%s allows at most %d decimal places".formatted(request.currency(), minorUnits));
		}
		Transaction candidate = new Transaction(users.getReferenceById(userId), request.amount().setScale(minorUnits),
				request.currency(), request.description().strip(), Ibans.normalize(request.counterpartyIban()),
				idempotencyKey);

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
			// Two concurrent requests with the same key: the unique constraint let exactly one insert through.
			if (idempotencyKey == null) {
				throw ex;
			}
			return transactions.findByUserIdAndIdempotencyKey(userId, idempotencyKey)
				.map(original -> replay(original, candidate))
				.orElseThrow(() -> ex);
		}
	}

	@Transactional(readOnly = true)
	public Page<Transaction> history(UUID userId, Instant from, Instant to, int page, int size, SortField sortBy,
			SortDirection direction) {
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
		// id breaks ties so rows never repeat or vanish between pages.
		Sort sort = Sort.by(dir, sortBy.name()).and(Sort.by(dir, "id"));
		return transactions.findByUserIdAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(userId,
				from == null ? EARLIEST : from, to == null ? LATEST : to, PageRequest.of(page, size, sort));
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

	/** Whitelist of sortable columns; anything else is rejected before it reaches the query. */
	public enum SortField {
		createdAt, amount
	}

	public enum SortDirection {
		asc, desc
	}

}
