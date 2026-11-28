# MiautrixLicensingClient 2.1.0 (vendored)

- **Source:** the owner's `licensing-system` repository, build delivered as `licensing/MiautrixLicensingClient.zip` on 2026-11-26.
- **Target:** .NET 10. Namespace `Miautrix.Licensing.Client`.
- **Integration guide:** `docs/MiautrixLicensingClient-Integration.md`.
- **Checksums:** `SHA256SUMS`. Verify with `sha256sum -c SHA256SUMS` before upgrading or after any change.

## Rules

- Do **not** call `HardwareFingerprint.Read()`. It uses Windows WMI (`System.Management`), and production runs on Linux. Miautrix Mail supplies its own stable hardware values (`LinuxHardwareFingerprintProvider`).
- `System.Management` and `System.CodeDom` are deliberately **not** vendored. If compilation needs them, use a `PackageReference` on the .NET 10 major.
- The embedded RSA public key (`Keys.LicensingPublicKeyPem`) is safe to ship. No private keys or credentials are part of this client.

## Upgrading

1. Add the new build in a new folder `lib/MiautrixLicensingClient/<version>/` with its own `SHA256SUMS` and README.
2. Point the `HintPath` at the new folder.
3. Keep the old folder until the release that removes it.
