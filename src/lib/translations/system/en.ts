export default {
  "password": {
    "length": "At least 12 characters",
    "upper": "One uppercase letter",
    "lower": "One lowercase letter",
    "digit": "One digit",
    "symbol": "One special character",
    "heading": "Password requirements",
    "strength": "Password strength (estimate)",
    "empty": "Not entered",
    "veryWeak": "Very weak",
    "weak": "Weak",
    "moderate": "Moderate",
    "strong": "Good",
    "tooLong": "Password is too long or contains unsupported characters.",
    "met": "Met",
    "unmet": "Not met"
  },
  "dashboard": {
    "title": "My space",
    "loggedIn": "App session verified."
  },
  "maintenance": {
    "title": "Maintenance in progress",
    "description": "The application is temporarily unavailable. Thank you for your patience.",
    "checking": "Checking availability automatically…",
    "waiting": "Checking availability…"
  },
  "apiBinary": {
    "invalidOptions": "Invalid binary request.",
    "tooLarge": "The response exceeds the maximum permitted size.",
    "invalidResponse": "Invalid binary response."
  }
} as const;
