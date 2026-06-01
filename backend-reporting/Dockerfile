# Build
FROM eclipse-temurin:21-jdk AS build
WORKDIR /app

COPY mvnw .
COPY .mvn .mvn
COPY pom.xml .
COPY src src
RUN ./mvnw package -DskipTests -B -q

# Run
FROM eclipse-temurin:21-jre-alpine
WORKDIR /app

RUN adduser -D -u 1000 appuser

COPY --from=build /app/target/*.jar app.jar
RUN mkdir -p uploads/templates && chown -R appuser:appuser /app

USER appuser
EXPOSE 8082

ENTRYPOINT ["java", "-jar", "app.jar"]
