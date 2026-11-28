namespace Miautrix.Mail.Application.Mail;

public enum RecipientResolutionKind { Unknown, Mailbox, Alias, Group }

public sealed record RecipientResolution(RecipientResolutionKind Kind, Guid? MailboxId, string? MailboxAddress, IReadOnlyList<string> GroupMembers);

public interface IRecipientResolver
{
    Task<RecipientResolution> ResolveAsync(Guid tenantId, string address, CancellationToken cancellationToken = default);
}
