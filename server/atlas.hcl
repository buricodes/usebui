env "local" {
  src = "file://schema.sql"
  dev = "docker://postgres/17/dev"

  migration {
    dir = "file://migrations?format=goose"
  }
}
