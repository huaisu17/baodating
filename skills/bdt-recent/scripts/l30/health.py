OK = "ok"
DEGRADED = "degraded"
MISSING = "missing"
BROKEN = "broken"
TIMEOUT = "timeout"
ERROR = "error"

NO_RESULTS = "no-results"
PARTIAL = "partial"
RATE_LIMITED = "rate-limited"
AUTH_FAILED = "auth-failed"
PAYMENT_REQUIRED = "payment-required"
UNREACHABLE = "unreachable"
SCHEMA_DRIFT = "schema-drift"
SKIPPED_UNCONFIGURED = "skipped-unconfigured"

STRICT_EXIT_CODE = 3
STRICT_EXIT_PREFIX = "[last30days] strict-exit: degraded sources: "

FAILURE_SPECIFICITY = {
    AUTH_FAILED: 0,
    PAYMENT_REQUIRED: 1,
    RATE_LIMITED: 2,
    SCHEMA_DRIFT: 3,
    TIMEOUT: 4,
    UNREACHABLE: 5,
    ERROR: 6,
}

