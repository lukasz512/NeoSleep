# NEO-321: the API trusts OrthoApnea's intermediate certificate

## Problem

apneadock.es (OrthoApnea, the lab) sends only its own certificate, not the intermediate "Don Dominio RSA DV SSL CA 2". Browsers fetch the missing one themselves; Node does not. From Cloud Run every call to the lab failed with "unable to verify the first certificate": login, status polling and the daily order check ("Coincidencia de pedidos con el laboratorio" showed "La revisión falló").

## Change

The API image trusts that one intermediate certificate (`NODE_EXTRA_CA_CERTS`, file `apps/api/certs/oa-intermediate.pem`). TLS verification stays on.

## Acceptance criteria

- AC1: The API image trusts the OrthoApnea intermediate certificate: the Dockerfile copies the PEM and sets `NODE_EXTRA_CA_CERTS`, and the certificate is valid for at least another 180 days.

## Checked by hand on dev (2026-12-14)

Login to the lab succeeded from Cloud Run, status polling answered 200, and "Revisar ahora" ended with status ok: 5 lab orders listed, 1 sent and matched, 0 mismatches. Before the fix the run failed with 0 lab orders.

## Known limits (from /code-review, nits)

- The trust is process-wide (`NODE_EXTRA_CA_CERTS`), not only for OrthoApnea. The file is a public intermediate, so the exposure is small.
- If OrthoApnea moves to another intermediate or CA, `oa-intermediate.pem` must be replaced; the test checks the file is well formed and not expiring, not that it still matches the lab's current chain.

## Out of scope

Showing the real failure reason on the reconciliation card (the card shows one generic message for every failure).
