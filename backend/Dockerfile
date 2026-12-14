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
RUN useradd --system --uid 10001 --no-create-home ledger && install -d -m 700 -o ledger /var/lib/ledger
WORKDIR /app
COPY --from=build /src/app.jar app.jar
COPY entrypoint.sh .
USER ledger
EXPOSE 8080
ENTRYPOINT ["sh", "entrypoint.sh"]
