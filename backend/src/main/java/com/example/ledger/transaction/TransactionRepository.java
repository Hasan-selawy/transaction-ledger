package com.example.ledger.transaction;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.Repository;

/** Keep the owner in every lookup, including retries. */
interface TransactionRepository extends Repository<Transaction, UUID> {

	Transaction saveAndFlush(Transaction transaction);

	@Query("""
			select t from Transaction t
			where t.user.id = :userId and t.createdAt >= :start and t.createdAt < :end
			and (:currency is null or t.currency = :currency)
			""")
	Page<Transaction> historyFor(UUID userId, Instant start, Instant end, String currency, Pageable pageable);

	Optional<Transaction> findByIdAndUserId(UUID id, UUID userId);

	Optional<Transaction> findByUserIdAndIdempotencyKey(UUID userId, String idempotencyKey);

}
