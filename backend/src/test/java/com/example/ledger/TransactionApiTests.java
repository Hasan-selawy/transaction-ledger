package com.example.ledger;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.hasItem;
import static org.hamcrest.Matchers.not;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.springframework.security.test.web.servlet.setup.SecurityMockMvcConfigurers.springSecurity;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import jakarta.servlet.http.Cookie;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;

/** End-to-end through the real security filter chain against Postgres in a container. */
@Import(TestcontainersConfiguration.class)
@SpringBootTest(properties = { "ledger.jwt.secret=test-secret-that-is-at-least-32-characters-long",
		"spring.flyway.locations=classpath:db/migration,classpath:db/demo/users" })
class TransactionApiTests {

	private static final String VALID_BODY = """
			{"amount":"1250.5","currency":"EUR","description":"Invoice 41","counterpartyIban":"mt84 malt 0110 0001 2345 mtlc ast0 01s"}""";

	@Autowired
	WebApplicationContext context;

	@Autowired
	JdbcTemplate jdbc;

	MockMvc mvc;

	@BeforeEach
	void setUp() {
		jdbc.update("delete from login_attempts");
		mvc = MockMvcBuilders.webAppContextSetup(context).apply(springSecurity()).build();
	}

	@Test
	void loginRejectsWrongPasswordWithGenericMessage() throws Exception {
		mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
			.content("{\"username\":\"alice\",\"password\":\"nope\"}"))
			.andExpect(status().isUnauthorized())
			.andExpect(jsonPath("$.detail").value("Invalid username or password."));
	}

	@Test
	void directLoginThrottlesRepeatedFailuresAcrossUsernameVariants() throws Exception {
		for (int i = 0; i < 5; i++) {
			mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
				.content("""
						{"username":"missing-user","password":"invalid"}"""))
				.andExpect(status().isUnauthorized());
		}
		mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"username":" Missing-User ","password":"invalid"}"""))
			.andExpect(status().isTooManyRequests())
			.andExpect(header().exists("Retry-After"))
			.andExpect(jsonPath("$.status").value(429));
		login("alice");
		jdbc.update("update login_attempts set resets_at = now() where bucket = 'account:missing-user'");
		mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
			.content("""
					{"username":"missing-user","password":"invalid"}"""))
			.andExpect(status().isUnauthorized());
	}

	@Test
	void directLoginAlsoLimitsTheConnectionPeer() throws Exception {
		jdbc.update("insert into login_attempts values ('peer:127.0.0.1', 60, now() + interval '1 minute')");
		mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
			.header("X-Forwarded-For", "192.0.2.1")
			.content("""
					{"username":"bob","password":"Password123!"}"""))
			.andExpect(status().isTooManyRequests())
			.andExpect(header().string("Retry-After", "60"));
	}

	@Test
	void protectedEndpointsRequireAToken() throws Exception {
		mvc.perform(get("/api/transactions"))
			.andExpect(status().isUnauthorized())
			.andExpect(header().string("WWW-Authenticate", containsString("Bearer")));
	}

	@Test
	void createsTransactionAndNormalizesInput() throws Exception {
		String token = login("alice");
		mvc.perform(authed(post("/api/transactions"), token).contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
			.andExpect(status().isCreated())
			.andExpect(header().string("Location", containsString("/api/transactions/")))
			.andExpect(jsonPath("$.amount").value("1250.50"))
			.andExpect(jsonPath("$.counterpartyIban").value("MT84MALT011000012345MTLCAST001S"));
	}

	@Test
	void usersCannotSeeEachOthersTransactions() throws Exception {
		String alice = login("alice");
		String bob = login("bob");
		String aliceTxId = createdId(alice, VALID_BODY, null);

		mvc.perform(authed(get("/api/transactions/" + aliceTxId), alice)).andExpect(status().isOk());
		mvc.perform(authed(get("/api/transactions/" + aliceTxId), bob)).andExpect(status().isNotFound());
		mvc.perform(authed(get("/api/transactions?size=100"), bob))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.content[*].id", not(hasItem(aliceTxId))));
	}

	@Test
	void rejectsInvalidFieldsWith422() throws Exception {
		String token = login("alice");
		mvc.perform(authed(post("/api/transactions"), token).contentType(MediaType.APPLICATION_JSON).content("""
				{"amount":"-5","currency":"EURO","description":"","counterpartyIban":"DE89370400440532013001"}"""))
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.errors[*].field", hasItem("amount")))
			.andExpect(jsonPath("$.errors[*].field", hasItem("currency")))
			.andExpect(jsonPath("$.errors[*].field", hasItem("description")))
			.andExpect(jsonPath("$.errors[*].field", hasItem("counterpartyIban")));
	}

	@Test
	void rejectsMoreDecimalsThanTheCurrencyAllows() throws Exception {
		String token = login("alice");
		mvc.perform(authed(post("/api/transactions"), token).contentType(MediaType.APPLICATION_JSON).content("""
				{"amount":"100.5","currency":"JPY","description":"Yen","counterpartyIban":"DE89370400440532013000"}"""))
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.errors[0].field").value("amount"));
	}

	@Test
	void idempotencyKeyMakesRetriesSafe() throws Exception {
		String token = login("alice");
		String key = UUID.randomUUID().toString();
		String first = createdId(token, VALID_BODY, key);

		mvc.perform(authed(post("/api/transactions"), token).header("Idempotency-Key", key)
			.contentType(MediaType.APPLICATION_JSON)
			.content(VALID_BODY))
			.andExpect(status().isOk())
			.andExpect(header().string("Idempotent-Replayed", "true"))
			.andExpect(jsonPath("$.id").value(first));

		mvc.perform(authed(post("/api/transactions"), token).header("Idempotency-Key", key)
			.contentType(MediaType.APPLICATION_JSON)
			.content(VALID_BODY.replace("1250.5", "99")))
			.andExpect(status().isConflict());
	}

	@Test
	void theSameKeyCanBeUsedByTwoAccounts() throws Exception {
		String key = UUID.randomUUID().toString();
		String first = createdId(login("alice"), VALID_BODY, key);
		String second = createdId(login("bob"), VALID_BODY, key);
		assertNotEquals(first, second);
	}

	@Test
	void refreshCookieRestoresSessionButIsNotABearerToken() throws Exception {
		MvcResult login = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
			.content("{\"username\":\"bob\",\"password\":\"Password123!\"}"))
			.andExpect(status().isOk())
			.andExpect(header().string("Set-Cookie", containsString("HttpOnly")))
			.andExpect(header().string("Set-Cookie", containsString("SameSite=Strict")))
			.andReturn();
		Cookie refresh = login.getResponse().getCookie("ledger_refresh");
		mvc.perform(authed(get("/api/transactions"), refresh.getValue())).andExpect(status().isUnauthorized());

		MvcResult rotated = mvc.perform(post("/api/auth/refresh").cookie(refresh))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.accessToken").isNotEmpty())
			.andReturn();
		String access = JsonPath.read(rotated.getResponse().getContentAsString(), "$.accessToken");
		String otherSession = login("bob");
		mvc.perform(authed(get("/api/transactions"), access)).andExpect(status().isOk());
		mvc.perform(post("/api/auth/refresh").cookie(refresh)).andExpect(status().isUnauthorized());
		mvc.perform(authed(get("/api/transactions"), access)).andExpect(status().isUnauthorized());
		mvc.perform(post("/api/auth/refresh").cookie(rotated.getResponse().getCookie("ledger_refresh")))
			.andExpect(status().isUnauthorized());
		mvc.perform(authed(get("/api/transactions"), otherSession)).andExpect(status().isOk());
		mvc.perform(post("/api/auth/refresh")).andExpect(status().isUnauthorized());
	}

	@Test
	void logoutRevokesRefreshAndAccessForThatSession() throws Exception {
		MvcResult login = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
			.content("{\"username\":\"alice\",\"password\":\"Password123!\"}")).andReturn();
		String token = JsonPath.read(login.getResponse().getContentAsString(), "$.accessToken");
		Cookie cookie = login.getResponse().getCookie("ledger_refresh");
		mvc.perform(post("/api/auth/logout").cookie(cookie)).andExpect(status().isNoContent());
		mvc.perform(post("/api/auth/refresh").cookie(cookie)).andExpect(status().isUnauthorized());
		mvc.perform(authed(get("/api/transactions"), token)).andExpect(status().isUnauthorized());
	}

	@Test
	void filtersByDateRangeAndSortsByAmount() throws Exception {
		String token = login("bob");
		Instant from = Instant.now().truncatedTo(ChronoUnit.MICROS);
		createdId(token, VALID_BODY.replace("1250.5", "30"), null);
		createdId(token, VALID_BODY.replace("1250.5", "10"), null);
		createdId(token, VALID_BODY.replace("1250.5", "20"), null);
		Instant to = Instant.now().plus(1, ChronoUnit.SECONDS);

		mvc.perform(authed(get("/api/transactions"), token).param("from", from.toString())
			.param("to", to.toString())
			.param("sortBy", "amount")
			.param("direction", "asc"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.totalElements").value(3))
			.andExpect(jsonPath("$.content[0].amount").value("10.00"))
			.andExpect(jsonPath("$.content[2].amount").value("30.00"));

		mvc.perform(authed(get("/api/transactions"), token).param("from", to.toString()))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.totalElements").value(0));
	}

	@Test
	void historyIncludesTheStartButExcludesTheEnd() throws Exception {
		String token = login("alice");
		MvcResult entry = mvc.perform(authed(post("/api/transactions"), token)
			.contentType(MediaType.APPLICATION_JSON).content(VALID_BODY))
			.andExpect(status().isCreated())
			.andReturn();
		String json = entry.getResponse().getContentAsString();
		String id = JsonPath.read(json, "$.id");
		String timestamp = JsonPath.read(json, "$.createdAt");

		mvc.perform(authed(get("/api/transactions"), token).param("from", timestamp))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.content[*].id", hasItem(id)));
		mvc.perform(authed(get("/api/transactions"), token).param("to", timestamp))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.content[*].id", not(hasItem(id))));
	}

	@Test
	void amountSortGroupsCurrenciesBeforePaging() throws Exception {
		String token = login("alice");
		Instant from = Instant.now().truncatedTo(ChronoUnit.MICROS);
		createdId(token, VALID_BODY.replace("1250.5", "1").replace("EUR", "GBP"), null);
		createdId(token, VALID_BODY.replace("1250.5", "10"), null);
		createdId(token, VALID_BODY.replace("1250.5", "20"), null);
		for (String direction : new String[] { "asc", "desc" }) {
			mvc.perform(authed(get("/api/transactions?sortBy=amount&size=2"), token)
				.param("from", from.toString()).param("direction", direction))
				.andExpect(status().isOk())
				.andExpect(jsonPath("$.totalElements").value(3))
				.andExpect(jsonPath("$.content[0].currency").value("EUR"))
				.andExpect(jsonPath("$.content[1].currency").value("EUR"))
				.andExpect(jsonPath("$.content[0].amount").value(direction.equals("asc") ? "10.00" : "20.00"));
		}
	}

	@Test
	void currencyIsFilteredBeforeSortingAndPagingAndStaysOwnerScoped() throws Exception {
		String token = login("alice");
		String usd = VALID_BODY.replace("EUR", "USD");
		createdId(token, usd.replace("1250.5", "14"), null);
		createdId(token, usd.replace("1250.5", "12"), null);
		createdId(token, VALID_BODY.replace("1250.5", "13"), null);
		createdId(login("bob"), usd, null);
		mvc.perform(authed(get("/api/transactions?currency=USD&sortBy=amount&direction=asc&page=1&size=1"), token))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.totalElements").value(2))
			.andExpect(jsonPath("$.content[0].amount").value("14.00"))
			.andExpect(jsonPath("$.content[0].currency").value("USD"));
		mvc.perform(authed(get("/api/transactions?currency=USD&to=2001-01-01T00:00:00Z"), token))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.totalElements").value(0));
		mvc.perform(authed(get("/api/transactions?currency=ZZZ"), token))
			.andExpect(status().isUnprocessableContent())
			.andExpect(jsonPath("$.errors[0].field").value("currency"));
	}

	@Test
	void rejectsUnsafePagingAndSorting() throws Exception {
		String token = login("alice");
		mvc.perform(authed(get("/api/transactions?page=107374183&size=20"), token))
			.andExpect(status().isUnprocessableContent());
		mvc.perform(authed(get("/api/transactions?size=1000"), token)).andExpect(status().isUnprocessableContent());
		mvc.perform(authed(get("/api/transactions?sortBy=passwordHash"), token)).andExpect(status().isBadRequest());
		mvc.perform(authed(get("/api/transactions?from=2026-02-01T00:00:00Z&to=2026-01-01T00:00:00Z"), token))
			.andExpect(status().isUnprocessableContent());
	}

	@Test
	void publishesOpenApiSpec() throws Exception {
		mvc.perform(get("/v3/api-docs"))
			.andExpect(status().isOk())
			.andExpect(jsonPath("$.openapi", containsString("3.0.")))
			.andExpect(jsonPath("$.paths['/api/transactions'].get.responses['401'].content['application/problem+json']").exists())
			.andExpect(jsonPath("$.paths['/api/transactions/{id}'].get.responses['400']").exists())
			.andExpect(jsonPath("$.paths['/api/transactions'].post.responses['200'].headers['Idempotent-Replayed']").exists())
			.andExpect(jsonPath("$.paths['/api/transactions'].post.responses['422'].content['application/problem+json'].schema").exists())
			.andExpect(jsonPath("$.paths['/api/transactions'].post.responses['201'].headers.Location").exists())
			.andExpect(jsonPath("$.paths['/api/auth/login'].post.responses['401'].content['application/problem+json']").exists());
	}

	private static MockHttpServletRequestBuilder authed(MockHttpServletRequestBuilder request, String token) {
		return request.header("Authorization", "Bearer " + token);
	}

	private String login(String username) throws Exception {
		MvcResult result = mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
			.content("{\"username\":\"%s\",\"password\":\"Password123!\"}".formatted(username)))
			.andExpect(status().isOk())
			.andReturn();
		return JsonPath.read(result.getResponse().getContentAsString(), "$.accessToken");
	}

	private String createdId(String token, String body, String idempotencyKey) throws Exception {
		MockHttpServletRequestBuilder request = authed(post("/api/transactions"), token)
			.contentType(MediaType.APPLICATION_JSON)
			.content(body);
		if (idempotencyKey != null) {
			request.header("Idempotency-Key", idempotencyKey);
		}
		MvcResult result = mvc.perform(request).andExpect(status().isCreated()).andReturn();
		return JsonPath.read(result.getResponse().getContentAsString(), "$.id");
	}

}
