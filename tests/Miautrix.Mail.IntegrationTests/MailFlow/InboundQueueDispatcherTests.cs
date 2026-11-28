using System;
using System.Net;
using System.Net.Sockets;
using System.Linq;
using System.Threading;
using System.Threading.Tasks;
using System.Text;
using System.Text.Json;
using Miautrix.Mail.AntiMalware;
using Miautrix.Mail.AntiSpam;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Storage;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Application.Mail.Mime;
using Miautrix.Mail.Protocols.Sieve;
using Miautrix.Mail.Queue;
using Miautrix.Mail.Infrastructure.Mail;
using Miautrix.Mail.Worker;
using Miautrix.Mail.Protocols.Smtp;
using Miautrix.Mail.Application.Transport;
using Miautrix.Mail.MailFlow;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using Xunit;

using DomainEntity = Miautrix.Mail.Domain.Domain;

namespace Miautrix.Mail.IntegrationTests.MailFlow;

/// <summary>
/// Regression coverage for MIA-92: an inbound email whose <c>Date:</c> header carries a non-UTC
/// offset used to throw inside the single shared <c>SaveChangesAsync</c> call at the end of a
/// dispatch batch. Because that one failure happened outside every item's own <c>try/catch</c>,
/// it silently rolled back (and hid the failure of) every row in the same batch -- the exact
/// symptom reported: messages stuck <c>Pending</c> with zero attempts and no <c>LastError</c>.
/// </summary>
[Trait("Category", "MailFlow")]
public sealed class InboundQueueDispatcherTests
{
    private const string TestDomain = "inbound-dispatch.test";

    [Fact]
    public async Task Live_port_25_delivers_user_and_shared_aliases_with_original_recipient_headers_and_rejects_unknowns()
    {
        var tenantId = await SeedTenantAsync();
        var userAddress = $"user@{TestDomain}";
        var sharedAddress = $"shared@{TestDomain}";
        var userMailboxId = await SeedDomainAndMailboxAsync(tenantId, userAddress);
        var sharedMailboxId = await SeedDomainAndMailboxAsync(tenantId, sharedAddress, "shared");
        var userAlias = $"user-alias@{TestDomain}";
        var sharedAlias = $"shared-alias@{TestDomain}";

        try
        {
            await using (var db = CreateContext())
            {
                var domain = await db.Domains.SingleAsync(d => d.TenantId == tenantId);
                db.Aliases.AddRange(
                    new Alias { Id = Guid.NewGuid(), TenantId = tenantId, DomainId = domain.Id, MailboxId = userMailboxId, Address = userAlias, TargetAddress = userAddress },
                    new Alias { Id = Guid.NewGuid(), TenantId = tenantId, DomainId = domain.Id, MailboxId = sharedMailboxId, Address = sharedAlias, TargetAddress = sharedAddress });
                await db.SaveChangesAsync();
            }

            var services = new ServiceCollection();
            services.AddLogging();
            services.AddDbContext<AppDbContext>(options => options.UseNpgsql(GetConnectionString()));
            services.AddScoped<ISmtpDomainValidator, SmtpDomainValidator>();
            services.AddScoped<IRecipientResolver, RecipientResolver>();
            services.AddScoped<IRetryPolicy, ExponentialBackoffWithJitterRetryPolicy>();
            services.AddScoped<ISmtpQueueManager, SmtpQueueManager>();
            services.AddScoped<ISmtpInboundHandler, SmtpInboundHandler>();
            services.AddScoped<ISmtpSubmissionHandler, UnusedSubmissionHandler>();
            await using var provider = services.BuildServiceProvider();

            var portProbe = new TcpListener(IPAddress.Loopback, 0);
            portProbe.Start();
            var port = ((IPEndPoint)portProbe.LocalEndpoint).Port;
            portProbe.Stop();
            var listener = new SmtpListenerService(
                provider.GetRequiredService<IServiceScopeFactory>(),
                provider.GetRequiredService<Microsoft.Extensions.Logging.ILogger<SmtpListenerService>>(),
                port,
                SmtpListenerMode.Inbound,
                null,
                "localhost");
            await listener.StartAsync(CancellationToken.None);
            try
            {
                using var client = new TcpClient();
                for (var attempt = 0; ; attempt++)
                {
                    try { await client.ConnectAsync(IPAddress.Loopback, port); break; }
                    catch when (attempt < 30) { await Task.Delay(50); }
                }

                using var reader = new StreamReader(client.GetStream(), Encoding.ASCII, leaveOpen: true);
                using var writer = new StreamWriter(client.GetStream(), Encoding.ASCII, leaveOpen: true)
                {
                    AutoFlush = true,
                    NewLine = "\r\n"
                };

                async Task<string> Reply()
                {
                    var line = await reader.ReadLineAsync() ?? "";
                    while (line.Length > 3 && line[3] == '-') line = await reader.ReadLineAsync() ?? "";
                    return line;
                }

                _ = await Reply();
                await writer.WriteLineAsync("EHLO alias-test");
                _ = await Reply();
                await writer.WriteLineAsync("MAIL FROM:<sender@remote.invalid>");
                Assert.StartsWith("250", await Reply());
                await writer.WriteLineAsync($"RCPT TO:<{userAlias}>");
                Assert.StartsWith("250", await Reply());
                await writer.WriteLineAsync($"RCPT TO:<unknown@{TestDomain}>");
                Assert.StartsWith("550 5.1.1", await Reply());
                await writer.WriteLineAsync("DATA");
                Assert.StartsWith("354", await Reply());
                await writer.WriteLineAsync($"To: {userAlias}");
                await writer.WriteLineAsync("Subject: Alias delivery");
                await writer.WriteLineAsync("");
                await writer.WriteLineAsync("Alias body");
                await writer.WriteLineAsync(".");
                Assert.StartsWith("250", await Reply());

                await writer.WriteLineAsync("MAIL FROM:<sender@remote.invalid>");
                Assert.StartsWith("250", await Reply());
                await writer.WriteLineAsync($"RCPT TO:<missing@{TestDomain}>");
                Assert.StartsWith("550 5.1.1", await Reply());
                await using (var queueCheck = CreateContext())
                {
                    Assert.Equal(1, await queueCheck.SmtpQueue.CountAsync(item => item.TenantId == tenantId));
                }
                await writer.WriteLineAsync("RSET");
                Assert.StartsWith("250", await Reply());
                await writer.WriteLineAsync("MAIL FROM:<sender@remote.invalid>");
                Assert.StartsWith("250", await Reply());
                await writer.WriteLineAsync("RCPT TO:<relay@not-hosted.invalid>");
                Assert.StartsWith("550 5.7.1", await Reply());

                await writer.WriteLineAsync("RSET");
                Assert.StartsWith("250", await Reply());
                await writer.WriteLineAsync("MAIL FROM:<sender@remote.invalid>");
                Assert.StartsWith("250", await Reply());
                await writer.WriteLineAsync($"RCPT TO:<{sharedAlias}>");
                Assert.StartsWith("250", await Reply());
                await writer.WriteLineAsync("DATA");
                Assert.StartsWith("354", await Reply());
                await writer.WriteLineAsync($"To: {sharedAlias}");
                await writer.WriteLineAsync("Subject: Shared alias delivery");
                await writer.WriteLineAsync("");
                await writer.WriteLineAsync("Shared alias body");
                await writer.WriteLineAsync(".");
                Assert.StartsWith("250", await Reply());
            }
            finally
            {
                await listener.StopAsync(CancellationToken.None);
            }

            await RunOnePassAsync();

            await using var verify = CreateContext();
            var userMessage = await verify.Messages.AsNoTracking().SingleAsync(m => m.TenantId == tenantId && m.MailboxId == userMailboxId);
            var sharedMessage = await verify.Messages.AsNoTracking().SingleAsync(m => m.TenantId == tenantId && m.MailboxId == sharedMailboxId);
            Assert.Equal("inbox", (await verify.Folders.AsNoTracking().SingleAsync(f => f.Id == userMessage.FolderId)).Role);
            Assert.Equal("inbox", (await verify.Folders.AsNoTracking().SingleAsync(f => f.Id == sharedMessage.FolderId)).Role);
            Assert.Contains($"X-Original-To: {userAlias}", userMessage.RawHeaders, StringComparison.OrdinalIgnoreCase);
            Assert.Contains($"Delivered-To: {userAlias}", userMessage.RawHeaders, StringComparison.OrdinalIgnoreCase);
            Assert.Contains($"X-Original-To: {sharedAlias}", sharedMessage.RawHeaders, StringComparison.OrdinalIgnoreCase);
        }
        finally
        {
            await CleanupAsync(tenantId);
        }
    }

    [Fact]
    public async Task A_non_utc_date_header_is_normalized_and_does_not_throw()
    {
        var tenantId = await SeedTenantAsync();
        try
        {
            var mailboxId = await SeedDomainAndMailboxAsync(tenantId, $"user@{TestDomain}");
            var queueItemId = await SeedQueueItemAsync(
                tenantId,
                $"user@{TestDomain}",
                rawMessage: "From: sender@example.com\r\n" +
                            "Subject: Non-UTC date header\r\n" +
                            "Date: Mon, 5 Oct 2026 17:00:00 -0700\r\n" +
                            "\r\n" +
                            "Body.");

            await RunOnePassAsync();

            await using var context = CreateContext();
            var item = await context.SmtpQueue.AsNoTracking().FirstAsync(q => q.Id == queueItemId);
            Assert.True(item.Status == "Delivered", item.LastError);
            Assert.Null(item.LastError);

            var message = await context.Messages.AsNoTracking()
                .FirstAsync(m => m.TenantId == tenantId && m.MailboxId == mailboxId);
            Assert.True(message.Uid > 0);

            // -0700 on 2026-10-05 17:00 is 2026-10-06 00:00 UTC. Postgres' timestamptz column only
            // accepts Kind=Utc / offset-zero values; this assertion fails with the old unconverted
            // behaviour because the write itself would have thrown first.
            Assert.Equal(TimeSpan.Zero, message.Date.Offset);
            Assert.Equal(new DateTimeOffset(2026, 10, 6, 0, 0, 0, TimeSpan.Zero), message.Date);
        }
        finally
        {
            await CleanupAsync(tenantId);
        }
    }

    [Fact]
    public async Task Quoted_printable_html_is_decoded_and_persisted()
    {
        var tenantId = await SeedTenantAsync();
        try
        {
            var mailboxId = await SeedDomainAndMailboxAsync(tenantId, $"user@{TestDomain}");
            var queueItemId = await SeedQueueItemAsync(
                tenantId,
                $"user@{TestDomain}",
                rawMessage: "From: sender@example.com\r\n" +
                            "Subject: Quoted printable HTML\r\n" +
                            "Content-Type: multipart/alternative; boundary=html-boundary\r\n" +
                            "\r\n" +
                            "--html-boundary\r\n" +
                            "Content-Type: text/plain; charset=utf-8\r\n" +
                            "Content-Transfer-Encoding: quoted-printable\r\n" +
                            "\r\n" +
                            "Plain=20fallback\r\n" +
                            "--html-boundary\r\n" +
                            "Content-Type: text/html; charset=utf-8\r\n" +
                            "Content-Transfer-Encoding: quoted-printable\r\n" +
                            "\r\n" +
                            "<html><body><strong>Rich=20HTML</strong></body></html>\r\n" +
                            "--html-boundary--\r\n");

            await RunOnePassAsync();

            await using var context = CreateContext();
            var item = await context.SmtpQueue.AsNoTracking().FirstAsync(q => q.Id == queueItemId);
            Assert.True(item.Status == "Delivered", item.LastError);

            var message = await context.Messages.AsNoTracking()
                .FirstAsync(m => m.TenantId == tenantId && m.MailboxId == mailboxId);
            Assert.True(message.Uid > 0);
            Assert.Equal("<html><body><strong>Rich HTML</strong></body></html>", message.BodyHtml);
            Assert.Equal("Plain fallback", message.BodyText);
        }
        finally
        {
            await CleanupAsync(tenantId);
        }
    }

    [Fact]
    public async Task Sieve_fileinto_flags_and_discard_are_applied_at_delivery()
    {
        var tenantId = await SeedTenantAsync();
        try
        {
            var mailboxId = await SeedDomainAndMailboxAsync(tenantId, $"user@{TestDomain}");
            await using (var context = CreateContext())
            {
                context.SieveScripts.Add(new SieveScript
                {
                    TenantId = tenantId,
                    MailboxId = mailboxId,
                    Name = "delivery-test",
                    Content = "require [\"fileinto\", \"imap4flags\", \"mailbox\", \"copy\"];\n" +
                              "if header :contains \"Subject\" \"Discard\" { discard; } else { fileinto :create :copy :flags [\"\\\\Seen\", \"\\\\Flagged\"] \"SieveArchive\"; }",
                    IsActive = true
                });
                await context.SaveChangesAsync();
            }

            var storedQueueItem = await SeedQueueItemAsync(tenantId, $"user@{TestDomain}", "From: sender@example.com\r\nSubject: Save this\r\n\r\nStored body");
            var discardedQueueItem = await SeedQueueItemAsync(tenantId, $"user@{TestDomain}", "From: sender@example.com\r\nSubject: Discard this\r\n\r\nDiscarded body");
            await RunOnePassAsync();

            await using var verify = CreateContext();
            var queueStates = await verify.SmtpQueue.AsNoTracking().Where(q => q.Id == storedQueueItem || q.Id == discardedQueueItem).Select(q => new { q.Id, q.Status, q.LastError }).ToListAsync();
            var storedMessages = await verify.Messages.AsNoTracking().Where(m => m.TenantId == tenantId && m.MailboxId == mailboxId).ToListAsync();
            Assert.True(storedMessages.Count == 2, $"Expected two messages, got {storedMessages.Count}; queue={string.Join(";", queueStates.Select(q => $"{q.Status}:{q.LastError}"))}");
            var stored = storedMessages.Single(m => m.FolderId == verify.Folders.Single(f => f.Name == "SieveArchive").Id);
            var folder = await verify.Folders.AsNoTracking().SingleAsync(f => f.Id == stored.FolderId);
            Assert.Equal("SieveArchive", folder.Name);
            Assert.All(storedMessages, message =>
            {
                Assert.Contains("\\Seen", message.Flags);
                Assert.Contains("\\Flagged", message.Flags);
            });
            Assert.Equal(4, await verify.MessageFlags.CountAsync(f => f.TenantId == tenantId && storedMessages.Select(m => m.Id).Contains(f.MessageId)));
            Assert.False(await verify.SmtpQueue.AnyAsync(q => q.Id == discardedQueueItem));
            Assert.True(await verify.SmtpQueue.AnyAsync(q => q.Id == storedQueueItem && q.Status == "Delivered"));
        }
        finally
        {
            await CleanupAsync(tenantId);
        }
    }

    [Fact]
    public async Task Enforced_dmarc_quarantine_uses_junk_or_flagged_inbox_fallback()
    {
        var tenantId = await SeedTenantAsync();
        try
        {
            var mailboxId = await SeedDomainAndMailboxAsync(tenantId, $"user@{TestDomain}");
            await SeedFolderAsync(tenantId, mailboxId, "Inbox", "inbox");
            var queueItemId = await SeedQueueItemAsync(tenantId, $"user@{TestDomain}",
                "From: sender@example.test\r\nSubject: DMARC quarantine\r\nAuthentication-Results: localhost; dmarc=fail header.from=example.test policy.dmarc=quarantine\r\n\r\nbody");
            await RunOnePassAsync(inboundAuthenticationOptions: new InboundAuthenticationOptions { Mode = AuthenticationMode.Enforce });

            await using var context = CreateContext();
            var queuedItem = await context.SmtpQueue.AsNoTracking().FirstAsync(q => q.Id == queueItemId);
            Assert.Equal("Delivered", queuedItem.Status);
            var message = await context.Messages.AsNoTracking().FirstAsync(m => m.MailboxId == mailboxId);
            var folder = await context.Folders.AsNoTracking().FirstAsync(f => f.Id == message.FolderId);
            Assert.Equal("inbox", folder.Role);
            Assert.Contains("\\Flagged", message.Flags);
            Assert.Equal("Delivered", (await context.SmtpQueue.AsNoTracking().FirstAsync(q => q.Id == queueItemId)).Status);
        }
        finally { await CleanupAsync(tenantId); }
    }

    [Fact]
    public async Task Enforced_dmarc_quarantine_delivers_to_existing_junk_folder()
    {
        var tenantId = await SeedTenantAsync();
        try
        {
            var mailboxId = await SeedDomainAndMailboxAsync(tenantId, $"user@{TestDomain}");
            await SeedFolderAsync(tenantId, mailboxId, "Inbox", "inbox");
            await SeedFolderAsync(tenantId, mailboxId, "Junk", "junk");
            await SeedQueueItemAsync(tenantId, $"user@{TestDomain}",
                "From: sender@example.test\r\nSubject: DMARC quarantine\r\nAuthentication-Results: localhost; dmarc=fail header.from=example.test policy.dmarc=quarantine\r\n\r\nbody");
            await RunOnePassAsync(inboundAuthenticationOptions: new InboundAuthenticationOptions { Mode = AuthenticationMode.Enforce });

            await using var verify = CreateContext();
            var message = await verify.Messages.AsNoTracking().FirstAsync(m => m.MailboxId == mailboxId);
            Assert.Equal("junk", (await verify.Folders.AsNoTracking().FirstAsync(f => f.Id == message.FolderId)).Role);
            Assert.DoesNotContain("\\Flagged", message.Flags);
        }
        finally { await CleanupAsync(tenantId); }
    }

    [Fact]
    public async Task Webhook_without_trusted_spf_or_dkim_is_accepted_and_delivered_to_inbox()
    {
        var tenantId = await SeedTenantAsync();
        try
        {
            var recipient = $"user@{TestDomain}";
            var mailboxId = await SeedDomainAndMailboxAsync(tenantId, recipient);
            var authOptions = new InboundAuthenticationOptions { Mode = AuthenticationMode.Enforce, AuthservId = "localhost" };
            var authService = new InboundAuthenticationService(new WebhookPolicyDnsResolver(), authOptions);
            var queue = new CapturingQueueManager();
            var handler = new SmtpInboundHandler(new LocalDomainValidator(recipient, tenantId), queue, authService, authOptions);
            var raw = $"From: sender@{TestDomain}\r\nSubject: webhook sender spoof\r\n\r\nbody\r\n";

            var (response, accepted) = await handler.HandleDataAsync(tenantId, $"sender@{TestDomain}", recipient, raw,
                cancellationToken: CancellationToken.None, path: InboundMailPath.CloudflareWebhook);

            Assert.True(response.IsSuccess);
            Assert.NotNull(accepted);
            Assert.Contains("spf=none", accepted.RawMessage);
            Assert.Contains("dmarc=fail", accepted.RawMessage);
            Assert.Contains("policy.dmarc=none", accepted.RawMessage);
            Assert.Contains("reason=\"spf unavailable\"", accepted.RawMessage);

            var queueItemId = await SeedQueueItemAsync(tenantId, recipient, accepted.RawMessage);
            await RunOnePassAsync(inboundAuthenticationOptions: authOptions);
            await using var context = CreateContext();
            Assert.Equal("Delivered", (await context.SmtpQueue.AsNoTracking().FirstAsync(item => item.Id == queueItemId)).Status);
            var stored = await context.Messages.AsNoTracking().FirstAsync(message => message.MailboxId == mailboxId);
            Assert.Equal("inbox", (await context.Folders.AsNoTracking().FirstAsync(folder => folder.Id == stored.FolderId)).Role);
        }
        finally { await CleanupAsync(tenantId); }
    }

    [Theory]
    [InlineData("body", "From: sender@example.test\r\nSubject: body spoof\r\n\r\nThe literal text dmarc=fail policy.dmarc=quarantine is not a verdict.")]
    [InlineData("foreign-header", "From: sender@example.test\r\nSubject: forwarded spoof\r\nAuthentication-Results: forwarder.example; dmarc=fail header.from=example.test policy.dmarc=quarantine\r\n\r\nbody")]
    public async Task Foreign_or_body_dmarc_text_does_not_trigger_quarantine(string _, string rawMessage)
    {
        var tenantId = await SeedTenantAsync();
        try
        {
            var mailboxId = await SeedDomainAndMailboxAsync(tenantId, $"user@{TestDomain}");
            await SeedFolderAsync(tenantId, mailboxId, "Junk", "junk");
            await SeedQueueItemAsync(tenantId, $"user@{TestDomain}", rawMessage);
            await RunOnePassAsync(inboundAuthenticationOptions: new InboundAuthenticationOptions { Mode = AuthenticationMode.Enforce, AuthservId = "localhost" });

            await using var context = CreateContext();
            var message = await context.Messages.AsNoTracking().FirstAsync(m => m.MailboxId == mailboxId);
            Assert.Equal("inbox", (await context.Folders.AsNoTracking().FirstAsync(f => f.Id == message.FolderId)).Role);
            Assert.DoesNotContain("\\Flagged", message.Flags);
        }
        finally { await CleanupAsync(tenantId); }
    }

    [Fact]
    public async Task One_bad_row_in_a_batch_does_not_block_or_hide_the_other_rows()
    {
        const string poisonSubjectMarker = "[[POISON-ROW]]";
        var tenantId = await SeedTenantAsync();
        try
        {
            await SeedDomainAndMailboxAsync(tenantId, $"user@{TestDomain}");

            // The bad row's spam evaluation is made to throw (standing in for any persistence/
            // processing failure for a single item) by tagging it with a marker that the fault
            // injecting spam provider below recognises. Before this fix, this failure would have
            // been swallowed by the single shared SaveChangesAsync at the end of the batch and
            // would have rolled back/hidden every other row's result too.
            var badItemId = await SeedQueueItemAsync(
                tenantId,
                $"user@{TestDomain}",
                rawMessage: $"From: sender@example.com\r\nSubject: {poisonSubjectMarker}\r\n\r\nBody.");

            var goodItemId = await SeedQueueItemAsync(
                tenantId,
                $"user@{TestDomain}",
                rawMessage: "From: sender@example.com\r\nSubject: Good row\r\n\r\nBody.");

            await RunOnePassAsync(poisonSubjectMarker);

            await using var context = CreateContext();

            var badItem = await context.SmtpQueue.AsNoTracking().FirstAsync(q => q.Id == badItemId);
            Assert.Equal("Failed", badItem.Status);
            Assert.False(string.IsNullOrWhiteSpace(badItem.LastError));

            var goodItem = await context.SmtpQueue.AsNoTracking().FirstAsync(q => q.Id == goodItemId);
            Assert.True(goodItem.Status == "Delivered", goodItem.LastError);
            Assert.Null(goodItem.LastError);
        }
        finally
        {
            await CleanupAsync(tenantId);
        }
    }

    [Fact]
    public async Task Delivery_actions_are_applied_and_traced_before_sieve()
    {
        var tenantId = await SeedTenantAsync();
        try
        {
            var mailboxId = await SeedDomainAndMailboxAsync(tenantId, $"user@{TestDomain}");
            Guid redirectedMailboxId;
            await using (var setup = CreateContext())
            {
                var domainId = await setup.Domains.Where(domain => domain.TenantId == tenantId).Select(domain => domain.Id).SingleAsync();
                redirectedMailboxId = Guid.NewGuid();
                setup.Mailboxes.Add(new Mailbox { Id = redirectedMailboxId, TenantId = tenantId, DomainId = domainId,
                    Address = $"redirected@{TestDomain}", Name = "Redirected", IsActive = true,
                    CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow });
                setup.Folders.Add(new Folder { Id = Guid.NewGuid(), TenantId = tenantId, MailboxId = redirectedMailboxId,
                    Name = "Inbox", Role = "inbox", CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow });
                await setup.SaveChangesAsync();
            }

            var actions = new Dictionary<string, object[]>
            {
                ["policy quarantine"] = [new { type = "quarantine" }],
                ["policy folder"] = [new { type = "deliver_to_folder", folder_name = "PolicyReview" }],
                ["policy spam"] = [new { type = "mark_as_spam" }],
                ["policy score"] = [new { type = "set_spam_score", score = 8.5 }],
                ["policy add header"] = [new { type = "add_header", name = "X-Policy", value = "yes" }],
                ["policy remove header"] = [new { type = "remove_header", name = "X-Remove" }],
                ["policy subject"] = [new { type = "prepend_subject", text = "[POLICY] " }],
                ["policy redirect"] = [new { type = "redirect", address = $"redirected@{TestDomain}" }],
                ["policy bcc"] = [new { type = "bcc", address = "archive@example.net" }]
            };
            var queue = new Dictionary<string, Guid>();
            foreach (var (subject, action) in actions)
            {
                _ = await SeedRuleAsync(tenantId, subject, action);
                var removeHeader = subject == "policy remove header" ? "X-Remove: delete\r\n" : string.Empty;
                queue[subject] = await SeedQueueItemAsync(tenantId, $"user@{TestDomain}",
                    $"From: sender@example.com\r\nSubject: {subject}\r\n{removeHeader}\r\nRule body");
            }

            var simulatedRuleIds = new Dictionary<Guid, HashSet<Guid>>();
            await using (var simulationDb = CreateContext())
            {
                var engine = new MailFlowEngine(simulationDb);
                foreach (var (subject, queueItemId) in queue)
                {
                    var sample = new RuleSampleV1("sender@example.com", $"user@{TestDomain}", subject,
                        subject == "policy remove header" ? new Dictionary<string, string> { ["X-Remove"] = "delete" } : new Dictionary<string, string>(),
                        "Rule body", 100, [], 0, "none", "none", "none", "");
                    var simulated = await engine.EvaluateAsync(tenantId, sample);
                    simulatedRuleIds[queueItemId] = simulated.Rules.Where(trace => trace.Matched && trace.RuleId.HasValue)
                        .Select(trace => trace.RuleId!.Value).ToHashSet();
                }
            }

            await RunOnePassAsync();

            await using var verify = CreateContext();
            Assert.Equal("Quarantined", (await verify.SmtpQueue.AsNoTracking().SingleAsync(item => item.Id == queue["policy quarantine"])).Status);
            var statuses = await verify.SmtpQueue.AsNoTracking().Where(item => queue.Values.Contains(item.Id)).ToDictionaryAsync(item => item.Id, item => item.Status);
            foreach (var subject in actions.Keys.Where(subject => subject != "policy quarantine")) Assert.Equal("Delivered", statuses[queue[subject]]);
            var folders = await verify.Folders.AsNoTracking().Where(folder => folder.MailboxId == mailboxId).ToListAsync();
            Assert.Contains(folders, folder => folder.Name == "PolicyReview");
            Assert.Contains(folders, folder => folder.Name.Equals("Junk", StringComparison.OrdinalIgnoreCase) || string.Equals(folder.Role, "junk", StringComparison.OrdinalIgnoreCase));
            var addedHeader = await verify.Messages.AsNoTracking().SingleAsync(message => message.MailboxId == mailboxId && message.Subject == "policy add header");
            Assert.Contains("X-Policy: yes", addedHeader.RawHeaders, StringComparison.OrdinalIgnoreCase);
            var removedHeader = await verify.Messages.AsNoTracking().SingleAsync(message => message.MailboxId == mailboxId && message.Subject == "policy remove header");
            Assert.DoesNotContain("X-Remove", removedHeader.RawHeaders, StringComparison.OrdinalIgnoreCase);
            Assert.Contains(await verify.Messages.AsNoTracking().Where(message => message.MailboxId == mailboxId).Select(message => message.Subject).ToListAsync(), subject => subject == "[POLICY] policy subject");
            Assert.Contains(await verify.Messages.AsNoTracking().Where(message => message.MailboxId == redirectedMailboxId).Select(message => message.Subject).ToListAsync(), subject => subject == "policy redirect");
            Assert.Contains(await verify.SmtpQueue.AsNoTracking().Where(item => item.TenantId == tenantId && item.Direction == QueueDirection.Outbound).Select(item => item.Recipient).ToListAsync(), address => address == "archive@example.net");
            Assert.Equal(actions.Count, await verify.MailFlowRuleTraces.AsNoTracking().CountAsync(trace => trace.TenantId == tenantId));
            Assert.All(await verify.MailFlowRules.AsNoTracking().Where(rule => rule.TenantId == tenantId).Select(rule => rule.FireCount).ToListAsync(), count => Assert.Equal(1, count));
            foreach (var (queueItemId, simulatedIds) in simulatedRuleIds)
            {
                var runtimeIds = await verify.MailFlowRuleTraces.AsNoTracking().Where(trace => trace.TenantId == tenantId && trace.QueueItemId == queueItemId)
                    .Select(trace => trace.RuleId).ToHashSetAsync();
                Assert.True(simulatedIds.SetEquals(runtimeIds), "Simulation and runtime must fire the same rules for the same sample.");
            }
        }
        finally { await CleanupAsync(tenantId); }
    }

    [Fact]
    public async Task Mail_flow_engine_exception_fails_open_and_increments_counter()
    {
        var tenantId = await SeedTenantAsync();
        try
        {
            await SeedDomainAndMailboxAsync(tenantId, $"user@{TestDomain}");
            var queueId = await SeedQueueItemAsync(tenantId, $"user@{TestDomain}", "From: sender@example.com\r\nSubject: engine throws\r\n\r\nBody");
            var before = MailFlowEngine.FailureCount;
            await RunOnePassAsync(mailFlowEngineThrows: true);
            await using var verify = CreateContext();
            Assert.Equal("Delivered", (await verify.SmtpQueue.AsNoTracking().SingleAsync(item => item.Id == queueId)).Status);
            Assert.True(MailFlowEngine.FailureCount > before);
        }
        finally { await CleanupAsync(tenantId); }
    }

    [Fact]
    public async Task Smtp_data_rule_reject_returns_configured_550_without_queueing()
    {
        var tenantId = await SeedTenantAsync();
        try
        {
            await SeedDomainAndMailboxAsync(tenantId, $"user@{TestDomain}");
            await using var db = CreateContext();
            var now = DateTimeOffset.UtcNow;
            db.MailFlowRules.Add(new MailFlowRule
            {
                Id = Guid.NewGuid(), TenantId = tenantId, Name = "Block sender", Priority = 1, IsEnabled = true,
                Direction = "inbound", MatchMode = "all", SchemaVersion = 1,
                ConditionsJson = "[{\"field\":\"sender_domain\",\"operator\":\"equals\",\"value\":\"example.com\",\"negate\":false}]",
                ActionsJson = "[{\"type\":\"reject\",\"smtp_code\":554,\"enhanced_code\":\"5.7.1\",\"message\":\"Blocked by policy\"}]",
                CreatedAt = now, UpdatedAt = now
            });
            await db.SaveChangesAsync();
            var queue = new NoWriteQueueManager();
            var handler = new SmtpInboundHandler(new LocalDomainValidator($"user@{TestDomain}", tenantId), queue,
                mailFlowEngine: new MailFlowEngine(db), mimeParser: new MimeKitMimeMessageParser());

            var (response, queueItem) = await handler.HandleDataAsync(tenantId, "bad@example.com", $"user@{TestDomain}",
                "From: bad@example.com\r\nSubject: reject me\r\n\r\nBody", clientIp: IPAddress.Parse("192.0.2.30"));

            Assert.Equal(554, response.Code);
            Assert.Equal("5.7.1", response.EnhancedCode);
            Assert.Equal("Blocked by policy", response.Message);
            Assert.Null(queueItem);
            Assert.False(queue.WasCalled);
            Assert.Equal(0, await db.SmtpQueue.CountAsync(item => item.TenantId == tenantId));
        }
        finally { await CleanupAsync(tenantId); }
    }

    private sealed class FaultInjectingSpamProvider : ISpamProvider
    {
        private readonly string _poisonSubjectMarker;
        private readonly ISpamProvider _inner = new RuleBasedSpamProvider();

        public FaultInjectingSpamProvider(string poisonSubjectMarker)
        {
            _poisonSubjectMarker = poisonSubjectMarker;
        }

        public Task<SpamVerdict> EvaluateAsync(Guid tenantId, InboundMailContext mail, double threshold = 5.0, CancellationToken cancellationToken = default)
        {
            if (mail.Subject?.Contains(_poisonSubjectMarker, StringComparison.Ordinal) == true)
            {
                throw new InvalidOperationException("Simulated processing failure for the poisoned row.");
            }

            return _inner.EvaluateAsync(tenantId, mail, threshold, cancellationToken);
        }
    }

    // ------------------------------------------------------------------
    // Harness
    // ------------------------------------------------------------------

    private static async Task RunOnePassAsync(string? poisonSubjectMarker = null, InboundAuthenticationOptions? inboundAuthenticationOptions = null, bool mailFlowEngineThrows = false)
    {
        var services = new ServiceCollection();

        services.AddDbContext<AppDbContext>(options => options.UseNpgsql(GetConnectionString()));
        services.AddLogging();
        services.AddSingleton<IMailStorage>(new FileSystemMailStorage(
            System.IO.Path.Combine(System.IO.Path.GetTempPath(), "miautrix-inbound-dispatch-tests", Guid.NewGuid().ToString("N"))));
        services.AddSingleton<IMimeMessageParser, MimeKitMimeMessageParser>();
        services.AddScoped<IMessageUidAllocator, MessageUidAllocator>();
        services.AddSingleton<IAntiMalwareScanner, ClamAvScanner>();
        services.AddSingleton(new AntiMalwareOptions("/run/clamav/this-socket-does-not-exist.ctl", Required: false, ScanTimeoutSeconds: 1));

        if (poisonSubjectMarker is null)
        {
            services.AddScoped<ISpamProvider, RuleBasedSpamProvider>();
        }
        else
        {
            services.AddScoped<ISpamProvider>(_ => new FaultInjectingSpamProvider(poisonSubjectMarker));
        }

        services.AddScoped<IQuarantineService, QuarantineService>();
        services.AddScoped<IMessageUidAllocator, MessageUidAllocator>();
        services.AddSingleton<IMimeMessageParser, MimeKitMimeMessageParser>();
        services.AddScoped<ISmtpQueueManager, SmtpQueueManager>();
        services.AddScoped<IRetryPolicy, ExponentialBackoffWithJitterRetryPolicy>();
        services.AddScoped<IRecipientResolver, RecipientResolver>();
        services.AddScoped<SieveCompiler>();
        services.AddScoped<SieveInterpreter>();
        services.AddSingleton(new SieveSenderAuthenticationGate("mail.miautrix.tech"));
        services.AddScoped<ISieveDeliveryService, SieveDeliveryService>();
        if (mailFlowEngineThrows) services.AddScoped<IMailFlowEngine, ThrowingMailFlowEngine>();
        else
        {
            services.AddScoped<MailFlowEngine>();
            services.AddScoped<IMailFlowEngine>(sp => sp.GetRequiredService<MailFlowEngine>());
        }
        if (inboundAuthenticationOptions is not null) services.AddSingleton(inboundAuthenticationOptions);

        await using var provider = services.BuildServiceProvider();

        var dispatcher = new InboundQueueDispatcher(
            provider.GetRequiredService<IServiceScopeFactory>(),
            NullLogger<InboundQueueDispatcher>.Instance,
            inboundAuthenticationOptions);

        await dispatcher.ProcessPendingMessagesAsync(CancellationToken.None);
    }

    private sealed class WebhookPolicyDnsResolver : IDnsResolver
    {
        public Task<IReadOnlyList<MxHost>> GetMxAsync(string domain, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<MxHost>>([]);
        public Task<IReadOnlyList<IPAddress>> GetAddressesAsync(string host, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<IPAddress>>([]);
        public Task<IReadOnlyList<string>> GetPtrAsync(IPAddress address, CancellationToken ct = default) => Task.FromResult<IReadOnlyList<string>>([]);
        public Task<IReadOnlyList<string>> GetTxtAsync(string name, CancellationToken ct = default)
        {
            IReadOnlyList<string> result = name.Equals("_dmarc." + TestDomain, StringComparison.OrdinalIgnoreCase) ? ["v=DMARC1; p=reject"] : [];
            return Task.FromResult(result);
        }
    }

    private sealed class LocalDomainValidator(string recipient, Guid tenantId) : ISmtpDomainValidator
    {
        public bool IsDomainLocal(string address, out Guid resolvedTenantId)
        {
            resolvedTenantId = tenantId;
            return address.Equals(recipient, StringComparison.OrdinalIgnoreCase);
        }
    }

    private sealed class UnusedSubmissionHandler : ISmtpSubmissionHandler
    {
        public SmtpResponse HandleAuth(string username, string password, bool isTlsEncrypted, out Guid? tenantId, out Guid? userId)
        {
            tenantId = null;
            userId = null;
            return SmtpResponse.AuthenticationRequired;
        }

        public Task<bool> IsEnvelopeSenderAllowedAsync(Guid tenantId, Guid userId, string sender, CancellationToken ct = default) => Task.FromResult(false);

        public Task<(SmtpResponse Response, SmtpQueueItem? QueueItem)> HandleSubmissionAsync(
            bool isAuthenticated, bool isTlsEncrypted, Guid? tenantId, Guid? userId, string sender, string recipient,
            string rawMessage, string? subject = null, CancellationToken cancellationToken = default) =>
            throw new NotSupportedException();
    }

    private sealed class NoWriteQueueManager : ISmtpQueueManager
    {
        public bool WasCalled { get; private set; }
        public Task<SmtpQueueItem> EnqueueAsync(Guid tenantId, string sender, string recipient, string rawMessage, QueueDirection direction, string? subject = null, CancellationToken cancellationToken = default, string? sourceIp = null)
        {
            WasCalled = true;
            throw new InvalidOperationException("A rejected message must not be queued.");
        }
        public Task<SmtpDeliveryAttempt> RecordDeliveryAttemptAsync(Guid queueItemId, bool success, string? errorMessage = null, int? responseCode = null, CancellationToken cancellationToken = default, bool permanentFailure = false) => throw new NotSupportedException();
    }

    private sealed class CapturingQueueManager : ISmtpQueueManager
    {
        public Task<SmtpQueueItem> EnqueueAsync(Guid tenantId, string sender, string recipient, string rawMessage, QueueDirection direction, string? subject = null, CancellationToken cancellationToken = default, string? sourceIp = null) =>
            Task.FromResult(new SmtpQueueItem { Id = Guid.NewGuid(), TenantId = tenantId, Direction = direction, Sender = sender, Recipient = recipient, RawMessage = rawMessage, Status = "Pending", SourceIp = sourceIp });
        public Task<SmtpDeliveryAttempt> RecordDeliveryAttemptAsync(Guid queueItemId, bool success, string? errorMessage = null, int? responseCode = null, CancellationToken cancellationToken = default, bool permanentFailure = false) => throw new NotSupportedException();
    }

    private static string GetConnectionString()
    {
        var conn = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION");
        if (string.IsNullOrWhiteSpace(conn))
        {
            throw new InvalidOperationException("MIAUTRIX_DB_CONNECTION environment variable is required.");
        }
        return conn;
    }

    private static AppDbContext CreateContext() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(GetConnectionString()).Options);

    private static async Task<Guid> SeedTenantAsync()
    {
        var tenantId = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;

        await using var context = CreateContext();
        context.Tenants.Add(new Tenant
        {
            Id = tenantId, Slug = $"inbound-dispatch-{Guid.NewGuid():N}", CreatedAt = now, UpdatedAt = now
        });
        await context.SaveChangesAsync();

        return tenantId;
    }

    private static async Task<Guid> SeedDomainAndMailboxAsync(Guid tenantId, string address, string kind = "user")
    {
        var now = DateTimeOffset.UtcNow;
        await using var context = CreateContext();
        var existingDomain = await context.Domains.FirstOrDefaultAsync(d => d.TenantId == tenantId && d.Name == TestDomain);
        var domainId = existingDomain?.Id ?? Guid.NewGuid();

        if (existingDomain is null)
        {
            context.Domains.Add(new DomainEntity
            {
                Id = domainId,
                TenantId = tenantId,
                Name = TestDomain,
                IsVerified = true,
                MalwareScanningEnabled = false,
                CreatedAt = now,
                UpdatedAt = now
            });
        }

        var mailboxId = Guid.NewGuid();
        context.Mailboxes.Add(new Mailbox
        {
            Id = mailboxId,
            TenantId = tenantId,
            DomainId = domainId,
            Address = address,
            Name = "Test User",
            Kind = kind,
            QuotaBytes = 10L * 1024 * 1024 * 1024,
            CreatedAt = now,
            UpdatedAt = now
        });
        context.Folders.Add(new Folder
        {
            Id = Guid.NewGuid(), TenantId = tenantId, MailboxId = mailboxId,
            Name = "Inbox", Role = "inbox", CreatedAt = now, UpdatedAt = now
        });

        await context.SaveChangesAsync();
        return mailboxId;
    }

    private static async Task<Guid> SeedQueueItemAsync(Guid tenantId, string recipient, string rawMessage)
    {
        var id = Guid.NewGuid();
        var now = DateTimeOffset.UtcNow;

        await using var context = CreateContext();
        context.SmtpQueue.Add(new SmtpQueueItem
        {
            Id = id,
            TenantId = tenantId,
            Direction = QueueDirection.Inbound,
            Sender = "sender@example.com",
            Recipient = recipient,
            Subject = null,
            RawMessage = rawMessage,
            Status = "Pending",
            Attempts = 0,
            NextAttemptAt = now.AddSeconds(-1),
            CreatedAt = now,
            UpdatedAt = now
        });
        await context.SaveChangesAsync();

        return id;
    }

    private static async Task<Guid> SeedRuleAsync(Guid tenantId, string subject, object[] actions)
    {
        var now = DateTimeOffset.UtcNow;
        var id = Guid.NewGuid();
        await using var context = CreateContext();
        context.MailFlowRules.Add(new MailFlowRule
        {
            Id = id, TenantId = tenantId, Name = $"test:{subject}", Priority = 1, IsEnabled = true,
            Direction = "inbound", MatchMode = "all", SchemaVersion = 1,
            ConditionsJson = JsonSerializer.Serialize(new[] { new { field = "subject", @operator = "equals", value = subject, negate = false } }),
            ActionsJson = JsonSerializer.Serialize(actions), CreatedAt = now, UpdatedAt = now
        });
        await context.SaveChangesAsync();
        return id;
    }

    private sealed class ThrowingMailFlowEngine : IMailFlowEngine
    {
        public Task<RuleSimulationResultV1> EvaluateAsync(Guid tenantId, RuleSampleV1 sample, CancellationToken cancellationToken = default) =>
            throw new InvalidOperationException("Simulated mail-flow engine error.");

    }

    private static async Task SeedFolderAsync(Guid tenantId, Guid mailboxId, string name, string role)
    {
        await using var context = CreateContext();
        context.Folders.Add(new Folder { Id = Guid.NewGuid(), TenantId = tenantId, MailboxId = mailboxId, Name = name, Role = role, CreatedAt = DateTimeOffset.UtcNow, UpdatedAt = DateTimeOffset.UtcNow });
        await context.SaveChangesAsync();
    }

    private static async Task CleanupAsync(Guid tenantId)
    {
        await using var context = CreateContext();

        var mailboxIds = await context.Mailboxes.Where(m => m.TenantId == tenantId).Select(m => m.Id).ToListAsync();
        await context.Attachments.Where(a => a.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Messages.Where(m => m.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Folders.Where(f => f.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Aliases.Where(a => a.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Mailboxes.Where(m => m.TenantId == tenantId).ExecuteDeleteAsync();
        await context.SpamVerdicts.Where(v => v.TenantId == tenantId).ExecuteDeleteAsync();
        await context.SmtpQueue.Where(q => q.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Domains.Where(d => d.TenantId == tenantId).ExecuteDeleteAsync();
        await context.Tenants.Where(t => t.Id == tenantId).ExecuteDeleteAsync();
        _ = mailboxIds;
    }
}
