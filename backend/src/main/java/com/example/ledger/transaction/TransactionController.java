package com.example.ledger.transaction;

import com.example.ledger.config.OpenApiConfig;
import com.example.ledger.transaction.TransactionService.SortDirection;
import com.example.ledger.transaction.TransactionService.SortField;
import com.example.ledger.config.OpenApiConfig.ApiProblem;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.headers.Header;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import java.net.URI;
import java.time.Instant;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;

/**
 * The owner is always the token's subject. No endpoint accepts a user id from the client, which is what
 * closes off Broken Object Level Authorization.
 */
@RestController
@RequestMapping("/api/transactions")
@Tag(name = "Transactions")
@SecurityRequirement(name = OpenApiConfig.BEARER)
class TransactionController {

	private final TransactionService service;

	TransactionController(TransactionService service) {
		this.service = service;
	}

	@PostMapping
	@Operation(summary = "Record a transaction")
	@ApiResponse(responseCode = "201", description = "Recorded",
			headers = @Header(name = "Location", schema = @Schema(type = "string", format = "uri-reference")))
	@ApiResponse(responseCode = "200", description = "Replay of an earlier request with the same Idempotency-Key",
			headers = @Header(name = "Idempotent-Replayed", schema = @Schema(type = "boolean")))
	@ApiResponse(responseCode = "400", description = "Invalid request syntax or parameter",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ApiProblem.class)))
	@ApiResponse(responseCode = "401", description = "Missing or invalid access token",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ApiProblem.class)))
	@ApiResponse(responseCode = "409", description = "Idempotency-Key reused with a different payload",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ApiProblem.class)))
	@ApiResponse(responseCode = "422", description = "Validation failed; see `errors`",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ApiProblem.class)))
	ResponseEntity<TransactionResponse> create(@AuthenticationPrincipal Jwt jwt,
			@Parameter(description = "Client-generated key (8-64 chars) that makes retries safe")
			@RequestHeader(name = "Idempotency-Key", required = false) String idempotencyKey,
			@Valid @RequestBody CreateTransactionRequest request) {
		TransactionService.CreateResult result = service.create(ownerId(jwt), request, idempotencyKey);
		TransactionResponse body = TransactionResponse.from(result.transaction());
		if (!result.created()) {
			return ResponseEntity.ok().header("Idempotent-Replayed", "true").body(body);
		}
		return ResponseEntity.created(URI.create("/api/transactions/" + body.id())).body(body);
	}

	@GetMapping
	@Operation(summary = "List my transactions", description = "Paginated, newest first by default. "
			+ "`from` is inclusive and `to` is exclusive (ISO-8601 instants, e.g. 2026-01-01T00:00:00Z).")
	@ApiResponse(responseCode = "200", description = "A page of transactions")
	@ApiResponse(responseCode = "400", description = "Invalid request syntax or parameter",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ApiProblem.class)))
	@ApiResponse(responseCode = "401", description = "Missing or invalid access token",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ApiProblem.class)))
	@ApiResponse(responseCode = "422", description = "Invalid paging or date range",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ApiProblem.class)))
	PageResponse<TransactionResponse> list(@AuthenticationPrincipal Jwt jwt,
			@RequestParam(required = false) Instant from,
			@RequestParam(required = false) Instant to,
			@RequestParam(defaultValue = "0") int page,
			@Parameter(description = "1-" + TransactionService.MAX_PAGE_SIZE)
			@RequestParam(defaultValue = "20") int size,
			@RequestParam(defaultValue = "createdAt") SortField sortBy,
			@RequestParam(defaultValue = "desc") SortDirection direction) {
		return PageResponse.from(service.history(ownerId(jwt), from, to, page, size, sortBy, direction),
				TransactionResponse::from);
	}

	@GetMapping("/{id}")
	@Operation(summary = "Get one of my transactions",
			description = "Another user's transaction returns 404, not 403, so ids cannot be probed.")
	@ApiResponse(responseCode = "200", description = "The transaction")
	@ApiResponse(responseCode = "400", description = "Invalid transaction id",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ApiProblem.class)))
	@ApiResponse(responseCode = "401", description = "Missing or invalid access token",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ApiProblem.class)))
	@ApiResponse(responseCode = "404", description = "No such transaction for this user",
			content = @Content(mediaType = "application/problem+json", schema = @Schema(implementation = ApiProblem.class)))
	TransactionResponse get(@AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) {
		return service.find(ownerId(jwt), id)
			.map(TransactionResponse::from)
			.orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Transaction not found"));
	}

	private static UUID ownerId(Jwt jwt) {
		return UUID.fromString(jwt.getSubject());
	}

}
