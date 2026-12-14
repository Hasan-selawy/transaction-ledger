package com.example.ledger.transaction;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.repository.Repository;

/** Every read is scoped by user id; there is deliberately no unscoped finder for the API to misuse. */
interface TransactionRepository extends Repository<Transaction, UUID> {

	Transaction saveAndFlush(Transaction transaction);

	/** Half-open range [from, to). Served by idx_transactions_user_created_at. */
	Page<Transaction> findByUserIdAndCreatedAtGreaterThanEqualAndCreatedAtLessThan(UUID userId, Instant from,
			Instant to, Pageable pageable);

	Optional<Transaction> findByIdAndUserId(UUID id, UUID userId);

	Optional<Transaction> findByUserIdAndIdempotencyKey(UUID userId, String idempotencyKey);

}
