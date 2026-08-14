env "local" {
  src = "file://schema.sql"
  dev = "postgres://aman@localhost:5432/atlas_dev?sslmode=disable"

  migration {
    dir = "file://migrations?format=goose"
  }
}
