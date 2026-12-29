# Support reply assistant

## Next.js review desk

The web workspace runs the same sample routing rules as the Python prototype. It includes a searchable inbox, queue filters, ticket context, editable drafts and browser-local review marks. It does not send email or change tickets. This is a rules-based assistant with no LLM.

Requires Node.js 20.9 or newer.

```bash
npm ci
npm run dev
```

Open http://localhost:3000. Use **Run triage** to recompute the sample decisions. Reviews and edits are stored in the current browser only.

```bash
npm test
npm run build
npm start
```

### Deploy

Import this repository into Vercel as a Next.js project, using the repository root as the project directory. The default build and output settings work. No environment variables are required. A Node.js host can also run `npm ci && npm run build` followed by `npm start`.

The public demo uses fictional, redacted sample data. Before using real customer emails, add authentication, access controls, a secure inbox connector, live ticket lookup, durable review storage and audit logging. Browser storage is for sample reviews only.

## Python prototype

An offline, rules-based prototype for Kelvin Home Appliances. It reads the supplied inbox and ticket snapshot, prepares factual drafts where possible, and routes exceptions for review. It uses Python's standard library and makes no network calls. No LLM, credentials or email integration are required.

## Run

Use Python 3.10 or newer from this directory.

```bash
python3 main.py
```

This writes `outputs/results.json` and `outputs/report.md`. The checked-in outputs show the sample run. To use a different file or destination:

```bash
python3 main.py --input path/to/inbox.json --output path/to/results
python3 -m unittest discover -s tests -v
```

## What happened

The sample contains 24 emails and 13 service tickets. The run produced 8 drafts for review, 13 human reviews, 1 urgent human review and 2 routes to other teams. Each message has a reason and, where applicable, a ticket reference and prior message IDs. No email is sent.

The input is the supplied fictional dataset. The phone number and Aadhaar number in the sample have been replaced with redaction markers for publication. The classifier still recognizes the sensitive-document request.

## How it works

1. Read messages in received-time order and extract service-ticket references.
2. Apply ordered rules for safety, sensitive documents, complaints, cancellations, refunds, supplier mail and sales outreach.
3. Look up service-status requests in the supplied snapshot. Route missing, ambiguous, repeated or unsupported cases to an agent.
4. Build drafts from validated schedule fields or a pending-part status. Record the snapshot timestamp for review.

The rules recognize a few English and Hinglish patterns. Unrecognized messages go to an agent. They can still misclassify unfamiliar language or mixed requests. All drafts require identity verification and a live check before sending. The export is a snapshot and has no timezone for visit slots. The draft preserves the slot as recorded.

## Review and next steps

Agents can inspect the reason and source ticket, correct the draft, and send it through their existing support system. For a pilot, record approval, edits and rejection reasons in the support system. Review mistakes weekly before expanding coverage.

At 1,800 messages per week, the next step is an authenticated ticket API, an inbox connector and a durable queue with message-ID deduplication, retries and audit logs. Set retention and access controls with the client. There are no model API fees in this prototype. Hosting and integration costs depend on the deployment and existing systems.

See [the client note](CLIENT_NOTE.md) and [the sample review report](outputs/report.md).
