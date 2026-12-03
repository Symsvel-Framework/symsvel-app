export default {
  "password": {
    "length": "12 caractères minimum",
    "upper": "Une lettre majuscule",
    "lower": "Une lettre minuscule",
    "digit": "Un chiffre",
    "symbol": "Un caractère spécial",
    "heading": "Critères du mot de passe",
    "strength": "Force du mot de passe (indicative)",
    "empty": "Non renseigné",
    "veryWeak": "Très faible",
    "weak": "Faible",
    "moderate": "Moyenne",
    "strong": "Bonne",
    "tooLong": "Mot de passe trop long ou caractères non pris en charge.",
    "met": "Satisfait",
    "unmet": "Non satisfait"
  },
  "dashboard": {
    "title": "Mon espace",
    "loggedIn": "Session App vérifiée."
  },
  "maintenance": {
    "title": "Maintenance en cours",
    "description": "L’application est temporairement indisponible. Merci de votre patience.",
    "checking": "Vérification automatique de la disponibilité…",
    "waiting": "Vérification de la disponibilité…"
  },
  "apiBinary": {
    "invalidOptions": "Requête binaire invalide.",
    "tooLarge": "La réponse dépasse la taille maximale autorisée.",
    "invalidResponse": "Réponse binaire invalide."
  }
} as const;
