using Miautrix.Mail.Application.Auth;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Protocols.Imap;
using Miautrix.Mail.Protocols.Smtp;
using Microsoft.EntityFrameworkCore;

namespace Miautrix.Mail.Worker;

public sealed class ImapAuthenticator(ICredentialValidator validator, AppDbContext db) : IImapAuthenticator
{
    public async Task<ImapAuthenticationResult> AuthenticateAsync(string username, string password, CancellationToken cancellationToken = default)
        => await AuthenticateAsync(username, password, "unknown", cancellationToken);

    public async Task<ImapAuthenticationResult> AuthenticateAsync(string username, string password, string remoteIp, CancellationToken cancellationToken = default)
    {
        var result = await validator.ValidateAsync(username, password, CredentialProtocol.Imap, remoteIp, cancellationToken);
        if (result.Principal is not { } principal) return new(false, Guid.Empty, Guid.Empty);
        var mailbox = await db.Mailboxes.AsNoTracking().FirstOrDefaultAsync(m => m.TenantId == principal.TenantId && m.Address.ToLower() == principal.Login.ToLower() && m.IsActive, cancellationToken);
        return mailbox is null ? new(false, Guid.Empty, Guid.Empty) : new(true, principal.TenantId, mailbox.Id, principal.UserId);
    }
}

public sealed class SmtpAuthenticator(ICredentialValidator validator) : ISmtpAuthenticator
{
    public bool Authenticate(string username, string password, bool isTlsEncrypted, out Guid tenantId, out Guid userId)
        => Authenticate(username, password, isTlsEncrypted, "unknown", out tenantId, out userId);

    public bool Authenticate(string username, string password, bool isTlsEncrypted, string remoteIp, out Guid tenantId, out Guid userId)
    {
        tenantId = Guid.Empty;
        userId = Guid.Empty;
        if (!isTlsEncrypted || string.IsNullOrWhiteSpace(username) || string.IsNullOrWhiteSpace(password)) return false;
        var result = validator.ValidateAsync(username, password, CredentialProtocol.Smtp, remoteIp).GetAwaiter().GetResult();
        if (result.Principal is not { } principal) return false;
        tenantId = principal.TenantId;
        userId = principal.UserId;
        return true;
    }
}
