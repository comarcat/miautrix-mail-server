# Android access recommendation — v2.6

## What works

Today, use webmail in the Android browser. In v2.6, DAVx⁵ will sync the existing calendar over HTTPS into Android's calendar app. Sign in with the webmail password if MFA is not enabled. MFA users first confirm password and MFA in webmail, then use a per-device token as the DAVx⁵ password. Tokens can be revoked in webmail. DAVx⁵ is GPLv3 open source; official download choices are listed at [davx5.com/download](https://www.davx5.com/download/).

Mail apps that use IMAP/SMTP cannot connect through the current HTTPS-only Cloudflare Tunnel. The tunnel carries webmail and, after v2.6, CalDAV; it does not carry raw IMAP/SMTP for phones. Existing server ports alone do not make those ports publicly reachable.

## Mail options

| Option | Advantages | Costs and risks |
|---|---|---|
| **A. Publish IMAPS 993 and submission 465** | Standard Android mail apps; direct access. Use a public IP and router/firewall forwarding, or a TCP proxy. | Exposes mail services to internet scanning and password attacks. Keep TLS certificates valid, enforce rate limits, patch promptly, and allow only required ports. Cloudflare Spectrum's current docs say custom TCP applications require Spectrum Enterprise as a paid add-on; TCP is unavailable on Free, Pro, and Business for a direct IP/DNS origin. Confirm quote and account eligibility before choosing it. [Plan matrix](https://developers.cloudflare.com/spectrum/protocols-per-plan/) |
| **B. VPN (Tailscale or WireGuard) to the LAN** | IMAP/SMTP stay private; no mail ports need public forwarding. | Users must install, enroll, and keep a VPN connected. A self-managed WireGuard endpoint still needs reachable UDP/router setup; a Tailscale subnet router needs an outbound-connected device on the LAN. Protect VPN enrollment and device access. |
| **C. v2.7 PWA** | Planned mobile-first webmail, using HTTPS through the tunnel; no IMAP/SMTP exposure. | Not in v2.6. It requires a new mobile UI (owner decision E7), and behaves as webmail rather than a system mail account. |
| **D. Native app on HTTPS API** | Could provide a focused phone experience without raw mail protocols. | New app and API work, authentication/device lifecycle, Android distribution and ongoing maintenance. Effort is unestimated; this is not a v2.6 deliverable. |

## Recommendation and owner decision

For v2.6, enable DAVx⁵ calendar sync and continue using webmail in the mobile browser. For users who need a native mail client before v2.7, prefer a VPN into the LAN; it avoids publishing IMAP/SMTP. Defer broad public TCP exposure unless there is a clear need and an owner accepts the operational security burden and, for Spectrum, obtains a suitable paid plan. Continue the mobile-first PWA in v2.7; consider a native app only if the PWA does not meet user needs.

| Owner decision | Recommended choice | Alternative |
|---|---|---|
| Android calendar in v2.6 | DAVx⁵ over HTTPS | None needed |
| Android mail now | Webmail browser; VPN for native IMAP/SMTP | Publish 993/465 after explicit risk and cost review |
| Cloudflare Spectrum | Do not assume current plan supports custom TCP; obtain Enterprise add-on terms first | Direct public IP with firewall/port forwarding |
| Product investment | v2.7 mobile-first PWA | Scope a native HTTPS-API app separately |

## DAVx⁵ setup in v2.6

1. Install DAVx⁵ from its official download page or F-Droid. Its project is GPLv3; store availability or pricing can differ by distribution. [License and source](https://www.davx5.com/about/legal-information)
2. In webmail, open **Settings → Devices → Connect a device**. For an MFA account, complete the password and MFA check, name the Android device, and create a device token. Copy it now: it is shown once. For an account without MFA, use the regular webmail password instead.
3. In DAVx⁵, add an account and choose **Login with URL and user name** (wording may vary by app version). Enter your full email address as the user name and the password or device token as the password.
4. For the server/base URL, enter `https://<your-mail-host>/.well-known/caldav`. Discovery redirects to `https://<your-mail-host>/dav/`; DAVx⁵ should discover the account's calendar. If prompted for a server URL directly, use `https://<your-mail-host>/dav/`.
5. Select the discovered calendar and enable sync. It appears in Android's calendar application; choose the target calendar there when creating events.
6. If a device token is lost or the phone is retired, revoke that device in webmail and create a replacement token as needed.

The hostname must be the HTTPS webmail host served through the Cloudflare Tunnel. The discovery path and redirect are the v2.6 contract; verify the deployed hostname and client wording during release testing. RFC 6764 defines the CalDAV well-known discovery approach.

## Verification notes

- Cloudflare Spectrum plan availability above was checked against Cloudflare's live plan matrix on 2026-12-12. Prices are not published in that matrix; obtain a quote. [Spectrum overview](https://developers.cloudflare.com/spectrum/)
- DAVx⁵ licensing was checked against the project legal page on 2026-12-12. No price is stated here because distribution-specific pricing can change.
- Tailscale and WireGuard deployment costs and exact LAN setup are environment-dependent and were not verified for this server. Confirm current service terms and network design before rollout.
