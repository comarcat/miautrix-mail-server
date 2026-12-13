namespace Miautrix.Mail.Application.Auth;

public enum CredentialProtocol { Imap, Smtp, Dav }
public enum CredentialReason { AcceptedPassword, AcceptedDeviceToken, Invalid, Locked, Inactive, MfaPasswordAuditOnly }
public sealed record CredentialPrincipal(Guid TenantId, Guid UserId, string Login);
public sealed record CredentialResult(CredentialPrincipal? Principal, CredentialReason Reason, string? SecurityEventCode)
{
    public bool IsSuccess => Principal is not null;
}

public interface ICredentialValidator
{
    Task<CredentialResult> ValidateAsync(string loginOrAddress, string passwordOrDeviceToken, CredentialProtocol protocol, string remoteIp, CancellationToken ct = default);
}

// C7 replaces this default verifier when device credentials are introduced.
public interface IDeviceTokenVerifier
{
    Task<bool> VerifyAsync(Guid tenantId, Guid userId, string token, CancellationToken ct = default);
}

public sealed class NoOpDeviceTokenVerifier : IDeviceTokenVerifier
{
    public Task<bool> VerifyAsync(Guid tenantId, Guid userId, string token, CancellationToken ct = default) => Task.FromResult(false);
}
