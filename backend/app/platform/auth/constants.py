"""Text and codes for authentication responses and logs."""

from typing import Final

CSRF_HEADER: Final = "X-CSRF-Token"
UNSAFE_METHODS: Final = frozenset({"POST", "PUT", "PATCH", "DELETE"})


class AuthMessages:
    LOGGED_IN: Final = "Signed in"
    REFRESHED: Final = "Session refreshed"
    ALREADY_REFRESHED: Final = "Session was already refreshed"
    LOGGED_OUT: Final = "Signed out"
    CURRENT_USER: Final = "Current user"
    PASSWORD_CHANGED: Final = "Password changed"
    USERS_LISTED: Final = "Users"
    USER_CREATED: Final = "User created"
    USER_UPDATED: Final = "User updated"
    USER_UNLOCKED: Final = "User unlocked"
    PASSWORD_RESET: Final = "Temporary password set; the user must change it at next sign-in"
    LINK_SENT: Final = "A set-password link was emailed to the user"
    USER_CREATED_LINK_SENT: Final = "User created; a set-password link was emailed to them"
    PASSWORD_LINK_VALID: Final = "The link is valid"
    PASSWORD_SET: Final = "Password set. You can now sign in"
    SESSIONS: Final = "Sessions"
    PREFERENCES_SAVED: Final = "Preferences saved"
    SESSION_REVOKED: Final = "That session was signed out"
    OTHER_SESSIONS_REVOKED: Final = "Signed out of {count} other {sessions}"
    USER_SESSIONS_REVOKED: Final = "Signed the user out of {count} {sessions}"


def sessions_word(count: int) -> str:
    return "session" if count == 1 else "sessions"


class PasswordLinkCopy:
    def __init__(self, subject: str, heading: str, body: str, action: str) -> None:
        self.SUBJECT = subject
        self.HEADING = heading
        self.BODY = body
        self.ACTION = action


class PasswordLinkText:
    SETUP: Final = PasswordLinkCopy(
        subject="{app}: set up your account",
        heading="Your account is ready",
        body="Hello {name}, an account was created for you in {app}. Choose your password to "
        "start using it.",
        action="Choose my password",
    )
    RESET: Final = PasswordLinkCopy(
        subject="{app}: reset your password",
        heading="Reset your password",
        body="Hello {name}, an administrator asked {app} to let you choose a new password.",
        action="Choose a new password",
    )
    EXPIRY: Final = "Your username is {username}. The link works once and expires in {hours} hours."
    IGNORE: Final = (
        "If you did not expect this email, ignore it; nothing changes until the link is used."
    )


class AuthErrorMessages:
    INVALID_CREDENTIALS: Final = "The username or password is incorrect"
    ACCOUNT_LOCKED: Final = "This account is locked. Try again later or ask an administrator"
    PASSWORD_LINK_UNAVAILABLE: Final = (
        "Emailed links need the email module and APP_PUBLIC_URL; set a temporary password instead"
    )
    EMAIL_REQUIRED: Final = "The user needs an email address to receive a link"
    PASSWORD_LINK_INVALID: Final = (
        "This link is invalid or has expired. Ask an administrator for a new one"
    )
    NOT_AUTHENTICATED: Final = "Sign in to continue"
    ACCESS_TOKEN_EXPIRED: Final = "The access token has expired"
    SESSION_EXPIRED: Final = "Your session has expired. Sign in again"
    FORBIDDEN: Final = "You do not have permission to do this"
    CSRF_FAILED: Final = "The request could not be verified. Reload the page and try again"
    PASSWORD_CHANGE_REQUIRED: Final = "Change your password to continue"
    WRONG_CURRENT_PASSWORD: Final = "The current password is incorrect"
    PASSWORD_TOO_SHORT: Final = "The new password must be at least {min_length} characters"
    PASSWORD_UNCHANGED: Final = "The new password must differ from the current one"
    USER_NOT_FOUND: Final = "The user was not found"
    USERNAME_EXISTS: Final = "That username is already in use"
    LAST_SUPER_ADMIN: Final = "The last active SUPER_ADMIN cannot be deactivated or demoted"
    CURRENT_SESSION: Final = "This is the session you are using; use Sign out to end it"
    SESSION_NOT_FOUND: Final = "The session was not found or has already ended"


class AuthErrorCodes:
    INVALID_CREDENTIALS: Final = "INVALID_CREDENTIALS"
    ACCOUNT_LOCKED: Final = "ACCOUNT_LOCKED"
    NOT_AUTHENTICATED: Final = "NOT_AUTHENTICATED"
    ACCESS_TOKEN_EXPIRED: Final = "ACCESS_TOKEN_EXPIRED"
    SESSION_EXPIRED: Final = "SESSION_EXPIRED"
    FORBIDDEN: Final = "FORBIDDEN"
    CSRF_FAILED: Final = "CSRF_FAILED"
    PASSWORD_CHANGE_REQUIRED: Final = "PASSWORD_CHANGE_REQUIRED"
    WRONG_CURRENT_PASSWORD: Final = "WRONG_CURRENT_PASSWORD"
    PASSWORD_POLICY: Final = "PASSWORD_POLICY"
    USER_NOT_FOUND: Final = "USER_NOT_FOUND"
    USERNAME_EXISTS: Final = "USERNAME_EXISTS"
    LAST_SUPER_ADMIN: Final = "LAST_SUPER_ADMIN"
    LINK_UNAVAILABLE: Final = "PASSWORD_LINK_UNAVAILABLE"
    EMAIL_REQUIRED: Final = "USER_EMAIL_REQUIRED"
    LINK_INVALID: Final = "PASSWORD_LINK_INVALID"
    CURRENT_SESSION: Final = "CURRENT_SESSION"
    SESSION_NOT_FOUND: Final = "SESSION_NOT_FOUND"


class AuthConfigErrors:
    SECRET_REQUIRED: Final = "AUTH_SECRET_KEY must be set in production"


class CliMessages:
    PASSWORD_PROMPT: Final = "Password: "
    CONFIRM_PROMPT: Final = "Repeat password: "
    MISMATCH: Final = "Passwords do not match\n"
    TOO_SHORT: Final = "Password must be at least {min_length} characters\n"
    INVALID_USERNAME: Final = "Username must be 1 to 150 characters\n"
    EXISTS: Final = "User '{username}' already exists\n"
    CREATED: Final = "Created SUPER_ADMIN '{username}'\n"
    USERS_EXIST: Final = "Accounts already exist; no administrator was created\n"
    UNLOCKED: Final = "Unlocked '{username}': sign-in locks cleared\n"


class AuthAuditActions:
    """Stable audit action names; reports and filters depend on them, so never rename."""

    LOGIN: Final = "auth.login"
    LOGOUT: Final = "auth.logout"
    PASSWORD_LINK_SENT: Final = "users.password_link_sent"
    PASSWORD_LINK_USED: Final = "auth.password_link_used"
    ACCOUNT_LOCKED: Final = "auth.account_locked"
    REFRESH_REUSE: Final = "auth.refresh_reuse"
    PASSWORD_CHANGED: Final = "auth.password_changed"
    USER_CREATED: Final = "users.create"
    USER_UPDATED: Final = "users.update"
    USER_UNLOCKED: Final = "users.unlock"
    USER_PASSWORD_RESET: Final = "users.password_reset"
    SESSION_REVOKED: Final = "auth.session_revoked"
    OTHER_SESSIONS_REVOKED: Final = "auth.other_sessions_revoked"
    USER_SESSIONS_REVOKED: Final = "users.sessions_revoked"


AUDIT_TARGET_USER: Final = "user"


class AuthLogEvents:
    EPHEMERAL_SECRET: Final = "auth_ephemeral_secret"
    LOGIN_SUCCEEDED: Final = "login_succeeded"
    LOGIN_FAILED: Final = "login_failed"
    ACCOUNT_LOCKED: Final = "account_locked"
    REFRESH_REUSE_DETECTED: Final = "refresh_reuse_detected"
    LOGGED_OUT: Final = "logged_out"
    PASSWORD_CHANGED: Final = "password_changed"
    USER_CREATED: Final = "user_created"
    USER_UPDATED: Final = "user_updated"
    USER_UNLOCKED: Final = "user_unlocked"
    USER_PASSWORD_RESET: Final = "user_password_reset"
    SESSIONS_REVOKED: Final = "sessions_revoked"
