# Development data classification

This is an engineering classification for minimization and access design, not a legal conclusion or a claim of GDPR compliance. Seed data must remain obviously fictional.

| Data | Class | Intended owner/location |
| --- | --- | --- |
| Public display name, public traveler bio, coarse published route/schedule/capacity | PUBLIC | PostgreSQL public projection; exact fields still pass through services. |
| Legal name, email, phone, date of birth, street address | SENSITIVE | Private PostgreSQL profile only when collection purpose is approved; never public by default. Login email/phone belongs primarily to the auth provider. |
| Unpublished itinerary, parcel, coarse delivery area and dimensions | SENSITIVE | Dedicated local draft store with server-side owner checks. Fictional data only. |
| Private messages and dispute submissions | SENSITIVE | Sandbox order events, participant-authorized access, bounded fictional plain text. No external notifications or attachments. |
| Handover/delivery metadata and audit logs | SENSITIVE | Sandbox events retain a digest bound to the order and stage. Plaintext codes are shown at issuance only. Production access and retention need approval. |
| Passport/identity document images and handover evidence files | HIGHLY SENSITIVE | Future private object storage or provider-hosted collection; PostgreSQL stores only restricted object keys/provider references and minimized metadata. Never relational blobs or public URLs. |
| Identity provider subject, verification reference/status | HIGHLY SENSITIVE | Authentication secrets, passwords, OTP values, tokens, and sessions stay with the auth provider. PostgreSQL stores stable issuer/subject mapping and minimized verification references/status only. |
| Payment provider customer/payment/payout references and accounting entries | HIGHLY SENSITIVE | Card/bank credentials stay with the payment provider. Future PostgreSQL rows store opaque references, integer amounts/currency, status, and immutable ledger entries. |
| Database credentials | HIGHLY SENSITIVE | Local `.env` only; production secret management is future work. Never client code, logs, source, seed, or committed documentation. |

Access control, retention periods, deletion behavior, processor selection, residency, and legal basis require explicit human/privacy approval before production collection.
