# Email module (`email`)

Queues email in the database and delivers it through your SMTP relay in the background, with
retries. Page requests never wait for the mail server.

## Enable

1. `APP_MODULES=email` (combine with others, e.g. `APP_MODULES=audit,email`).
2. Settings (prefix `EMAIL_`):

   | Setting | Default | Notes |
   | --- | --- | --- |
   | `EMAIL_SMTP_HOST` | required | Relay host name |
   | `EMAIL_SMTP_PORT` | 587 | |
   | `EMAIL_SMTP_SECURITY` | `starttls` | `starttls`, `ssl` (implicit TLS, usually 465) or `none` (only without a login) |
   | `EMAIL_SMTP_USERNAME` / `EMAIL_SMTP_PASSWORD` | unset | Set both or neither. The password belongs in `secrets/app.env`; on Windows servers `setup.bat`/`service.bat` asks for it once |
   | `EMAIL_FROM_ADDRESS` | required | Sender address |
   | `EMAIL_FROM_NAME` | `APP_NAME` | Sender display name |
   | `EMAIL_TIMEOUT_SECONDS` | 30 | Per SMTP connection |
   | `EMAIL_MAX_ATTEMPTS` | 5 | Then the message is marked `failed` |
   | `EMAIL_POLL_SECONDS` | 15 | How often the worker looks for due mail |

   TLS trust comes from the platform: if the relay's certificate is issued by a corporate CA, put
   it in `certs\` and set `APP_CA_BUNDLE` (see the deployment guide).
3. Restart, then as an administrator use `POST /api/v1/email/test` (the screen's "Send test
   email") and watch the outbox.

## How it works

- Code queues an `EmailMessage` through the platform's `EmailSender`
  (`app/platform/email.py`). The message is added to the **caller's database session**, so it is
  sent only if the change commits. Without this module, messages are discarded and only their
  recipient count is logged.
- A background worker (one per app process) sends due messages every `EMAIL_POLL_SECONDS`.
  Failed attempts wait 1, 5, 15, 60, then 240 minutes. After `EMAIL_MAX_ATTEMPTS` the message is
  `failed`, and an administrator can retry it.
- Delivery is **at-least-once**: if the process stops right after the relay accepted a message,
  it may be sent again. Workers claim one due row at a time for 15 minutes, committing the
  claim before contacting SMTP. A crash leaves the message pending until expiry. A stalled
  send exceeding that window can overlap a retry; a late result cannot overwrite a newer claim.
  Keep clocks synchronized. Stop old workers before upgrading to Alembic head or downgrading:
  older workers ignore claims. The supported app deployment remains one worker.
- Administrator API (`ADMIN`+, see `CONTRACT.md`): test send, outbox list with status filter, and
  retry of failed messages. Test sends and retries are recorded in the audit log when the `audit`
  module is enabled.
- Storage: table `email_outbox` (central Alembic history). Message bodies stay in the table for
  review. There is no automatic clean-up yet.

## Sending from an app feature

```python
from typing import Annotated
from fastapi import Depends, Request
from app.platform.email import EmailMessage, EmailSender, compose, get_email_sender

Mailer = Annotated[EmailSender, Depends(get_email_sender)]

def approve(..., request: Request, session: DbSession, mailer: Mailer) -> ...:
    ...  # change data in `session`
    text, html = compose(
        request.app.state.settings.name,
        "Leave approved",
        ["Your leave request for 3 days was approved."],
        ("Open request", "https://app.example.test/leave/42"),
    )
    mailer.queue(session, EmailMessage(to=("alice@example.test",),
                                       subject="Leave approved", text=text, html=html))
    session.commit()
```

`compose` produces matching plain-text and HTML bodies in the shared layout, with all text
HTML-escaped. `EmailMessage` refuses invalid addresses, more than 20 recipients, and subjects that
are empty, longer than 300 characters or contain line breaks (header injection).
