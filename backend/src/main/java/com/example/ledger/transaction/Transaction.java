package com.example.ledger.transaction;

import com.example.ledger.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.hibernate.annotations.Immutable;

/** A ledger entry. Immutable once written: corrections are new entries, never edits. */
@Entity
@Immutable
@Table(name = "transactions")
public class Transaction {

	@Id
	@GeneratedValue(strategy = GenerationType.UUID)
	private UUID id;

	@ManyToOne(fetch = FetchType.LAZY, optional = false)
	@JoinColumn(name = "user_id", nullable = false, updatable = false)
	private User user;

	@Column(nullable = false, precision = 19, scale = 4)
	private BigDecimal amount;

	@Column(nullable = false, length = 3)
	private String currency;

	@Column(nullable = false, length = 140)
	private String description;

	@Column(name = "counterparty_iban", nullable = false, length = 34)
	private String counterpartyIban;

	@Column(name = "idempotency_key", length = 64)
	private String idempotencyKey;

	@Column(name = "created_at", nullable = false)
	private Instant createdAt;

	protected Transaction() {
	}

	Transaction(User user, BigDecimal amount, String currency, String description, String counterpartyIban,
			String idempotencyKey) {
		this.user = user;
		this.amount = amount;
		this.currency = currency;
		this.description = description;
		this.counterpartyIban = counterpartyIban;
		this.idempotencyKey = idempotencyKey;
		// Postgres stores microseconds; truncate so the value we return equals the value we read back later.
		this.createdAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
	}

	public UUID getId() {
		return id;
	}

	public BigDecimal getAmount() {
		return amount;
	}

	public String getCurrency() {
		return currency;
	}

	public String getDescription() {
		return description;
	}

	public String getCounterpartyIban() {
		return counterpartyIban;
	}

	public Instant getCreatedAt() {
		return createdAt;
	}

}
