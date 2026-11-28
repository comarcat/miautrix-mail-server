# Licensing operations

Licensing applies once per server installation and covers all tenants. A new installation runs
Community with a configurable limit of five active user mailboxes. Shared mailboxes and aliases do
not count. A signed license can supply a different `MaxUsers` limit; editions without a signed
limit are unlimited except Community.

## Activate and manage a license

Open **Admin → Licensing**, enter the key in the password-style field, and select **Activate**.
The server stores the key encrypted with its ASP.NET Data Protection key ring and returns only a
masked key. Keep the `data-protection-keyring` directory with the installation data when moving or
restoring a host; losing it makes the locally protected license file unreadable. Manual check-in
and local deactivation are available on the same screen. Deactivation does not remove mailboxes,
messages, or other tenant data.

## Offline and grace behavior

The server checks in when Web and Worker start, then follows the signed policy interval, capped at
30 days. A licensing outage or server error leaves the last verified license in effect and records
a warning event. The server continues mail delivery during the signed grace period. Pending review
keeps the previous verified state and displays a banner. A revoked license, or a subscription past
its signed grace period, suspends mail services; the Web host leaves health, authentication, the
Licensing API, and the admin shell available. Mailbox data is not changed by suspension.

## Linux hardware identity and host moves

Linux activation uses a stable fingerprint built from `/etc/machine-id`, CPU model and flags, the
default-route interface MAC address, and the board serial when readable. Missing board and TPM
values use fixed `miautrix-no-board` and `miautrix-no-tpm` placeholders. Do not regenerate or copy
`/etc/machine-id` when cloning an installation. Moving a virtual machine or container to a host
whose hardware fingerprint differs can require licensing administrator review (`PendingReview`).

Set `MIAUTRIX_LICENSING_URL` to override the default licensing endpoint, and
`MIAUTRIX_LICENSE_COMMUNITY_MAX_USERS` to change the positive Community user mailbox limit. Both
hosts validate these settings at startup.
