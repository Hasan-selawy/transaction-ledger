# Build stage: dependencies are resolved in their own layer so code changes rebuild fast.
FROM eclipse-temurin:21-jdk AS build
WORKDIR /src
COPY .mvn .mvn
COPY mvnw pom.xml ./
RUN sh mvnw -B -q dependency:go-offline
COPY src src
# Tests need Docker (Testcontainers), so they run in CI / locally, not inside the image build.
RUN sh mvnw -B -q package -DskipTests && cp target/ledger-*.jar app.jar

FROM eclipse-temurin:21-jre
RUN useradd --system --uid 10001 --no-create-home ledger
WORKDIR /app
COPY --from=build /src/app.jar app.jar
USER ledger
EXPOSE 8080
# An unset local demo secret must never resolve to a public signing key.
ENTRYPOINT ["sh", "-ec", "export LEDGER_JWT_SECRET=${LEDGER_JWT_SECRET:-$(head -c 48 /dev/urandom | base64)}; exec java -XX:MaxRAMPercentage=75 -jar app.jar"]
