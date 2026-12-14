package com.example.ledger.transaction;

import java.util.List;
import java.util.function.Function;
import org.springframework.data.domain.Page;

/** Stable JSON shape for a page; Spring's PageImpl is not meant to be serialized directly. */
public record PageResponse<T>(List<T> content, int page, int size, long totalElements, int totalPages) {

	static <E, T> PageResponse<T> from(Page<E> page, Function<E, T> mapper) {
		return new PageResponse<>(page.getContent().stream().map(mapper).toList(), page.getNumber(), page.getSize(),
				page.getTotalElements(), page.getTotalPages());
	}

}
