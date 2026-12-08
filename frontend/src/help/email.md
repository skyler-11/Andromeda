# Email

Open **Email** in the *Administration* section to watch the outbox: the messages the app sends,
such as set-password and reset links, newest first.

## Message status

- **Pending**: waiting to be sent, or waiting for its next attempt after a failure.
- **Sent**: handed to the mail relay.
- **Failed**: every attempt failed. **Last error** says why, for example an unreachable relay.

Filter by **Status** to find problems quickly.

## Retrying

**Retry** queues a failed message again with its attempts reset. Fix the cause first (for example
the relay settings), or it will fail again.

## Testing delivery

**Send test email** queues a short message to an address you enter. Watch its status in the
outbox: *Sent* means the relay accepted it. If it fails, check the error and the server's email
settings with whoever runs the server.
