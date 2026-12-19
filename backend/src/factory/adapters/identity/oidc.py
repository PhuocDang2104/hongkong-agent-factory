from factory.domain.errors import require


class OidcIdentity:
    def __init__(self, settings):
        self.settings = settings

    def subject(self, claims):
        require(claims.get("iss") == self.settings.issuer and "sub" in claims)
        require(self.settings.qa or "mfa" in claims.get("amr", []), "MFA_REQUIRED")
        return claims["sub"]
