using System.Net;
using System.Net.Security;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Security.Cryptography.X509Certificates;
using System.Text;
using System.Text.Json;
using Miautrix.Mail.Application.Mail;
using Miautrix.Mail.Application.Mail.Mime;
using Miautrix.Mail.Application.Transport;
using Miautrix.Mail.Domain;
using Miautrix.Mail.Infrastructure.Mail;
using Miautrix.Mail.MailFlow;
using Miautrix.Mail.Persistence;
using Miautrix.Mail.Protocols.Smtp;
using Miautrix.Mail.Worker;
using Miautrix.Mail.Queue;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace Miautrix.Mail.ProtocolTests.Smtp;

public sealed class OutboundRuleSubmissionProtocolTests
{
    [Fact]
    public async Task Authenticated_tls_submission_with_outbound_reject_returns_550_and_queues_nothing()
    {
        var connectionString = Environment.GetEnvironmentVariable("MIAUTRIX_DB_CONNECTION") ?? throw new InvalidOperationException("MIAUTRIX_DB_CONNECTION required.");
        var options = new DbContextOptionsBuilder<AppDbContext>().UseNpgsql(connectionString).Options;
        var tenantId = Guid.NewGuid(); var domainId = Guid.NewGuid(); var userId = Guid.NewGuid(); var mailboxId = Guid.NewGuid();
        const string sender = "submitter@outbound-protocol.test";
        await using (var db = new AppDbContext(options))
        {
            db.Tenants.Add(new Tenant { Id = tenantId, Slug = "outbound-protocol-" + Guid.NewGuid().ToString("N") });
            db.Domains.Add(new Miautrix.Mail.Domain.Domain { Id = domainId, TenantId = tenantId, Name = "outbound-protocol.test" });
            db.Users.Add(new User { Id = userId, TenantId = tenantId, Email = sender, Name = "Submission test" });
            db.Mailboxes.Add(new Mailbox { Id = mailboxId, TenantId = tenantId, DomainId = domainId, Address = sender, Kind = "user", Name = "Submission test" });
            db.MailFlowRules.Add(new MailFlowRule
            {
                Id = Guid.NewGuid(),
                TenantId = tenantId,
                Name = "submission reject",
                Direction = "outbound",
                MatchMode = "all",
                Priority = 1,
                IsEnabled = true,
                SchemaVersion = 1,
                ConditionsJson = JsonSerializer.Serialize(new[] { new RuleConditionV1("subject", "contains", JsonSerializer.SerializeToElement("block submission")) }, new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower }),
                ActionsJson = JsonSerializer.Serialize(new[] { new RuleActionV1("reject", 550, "5.7.1", "Rejected by outbound protocol policy") }, new JsonSerializerOptions { PropertyNamingPolicy = JsonNamingPolicy.SnakeCaseLower }),
                CreatedAt = DateTimeOffset.UtcNow,
                UpdatedAt = DateTimeOffset.UtcNow
            });
            await db.SaveChangesAsync();
        }

        using var key = RSA.Create(2048);
        var request = new CertificateRequest("CN=localhost", key, HashAlgorithmName.SHA256, RSASignaturePadding.Pkcs1);
        using var generated = request.CreateSelfSigned(DateTimeOffset.UtcNow.AddMinutes(-1), DateTimeOffset.UtcNow.AddHours(1));
        using var certificate = X509CertificateLoader.LoadPkcs12(generated.Export(X509ContentType.Pfx), (string?)null, X509KeyStorageFlags.Exportable);
        using var services = new ServiceCollection().AddLogging().AddSingleton<IRetryPolicy, ExponentialBackoffWithJitterRetryPolicy>()
            .AddSingleton<IMimeMessageParser, MimeKitMimeMessageParser>()
            .AddScoped(_ => new AppDbContext(options))
            .AddScoped<ISmtpAuthenticator>(_ => new TestAuthenticator(tenantId, userId))
            .AddScoped<ISmtpDomainValidator>(_ => new TestDomains(tenantId))
            .AddScoped<ISmtpQueueManager, SmtpQueueManager>()
            .AddScoped<ISenderAuthorizationService, SenderAuthorizationService>()
            .AddScoped<IMailFlowEngine, MailFlowEngine>()
            .AddScoped<ISmtpSubmissionHandler, SmtpSubmissionHandler>()
            .AddScoped<ISmtpInboundHandler, UnusedInboundHandler>()
            .BuildServiceProvider();
        var probe = new TcpListener(IPAddress.Loopback, 0); probe.Start(); var port = ((IPEndPoint)probe.LocalEndpoint).Port; probe.Stop();
        var listener = new SmtpListenerService(services.GetRequiredService<IServiceScopeFactory>(), services.GetRequiredService<ILogger<SmtpListenerService>>(), port, SmtpListenerMode.SubmissionImplicitTls, certificate, "localhost");
        await listener.StartAsync(CancellationToken.None);
        try
        {
            using var client = new TcpClient();
            for (var i = 0; ; i++) { try { await client.ConnectAsync(IPAddress.Loopback, port); break; } catch when (i < 30) { await Task.Delay(50); } }
            using var tls = new SslStream(client.GetStream(), false, (_, _, _, _) => true);
            await tls.AuthenticateAsClientAsync("localhost");
            using var reader = new StreamReader(tls, Encoding.ASCII, leaveOpen: true);
            using var writer = new StreamWriter(tls, Encoding.ASCII, leaveOpen: true) { AutoFlush = true, NewLine = "\r\n" };
            async Task<string> Reply()
            {
                var line = await reader.ReadLineAsync() ?? string.Empty;
                while (line.Length > 3 && line[3] == '-') line = await reader.ReadLineAsync() ?? string.Empty;
                return line;
            }

            Assert.StartsWith("220", await Reply());
            await writer.WriteLineAsync("EHLO localhost"); Assert.StartsWith("250", await Reply());
            await writer.WriteLineAsync("AUTH LOGIN"); Assert.StartsWith("334", await Reply());
            await writer.WriteLineAsync(Convert.ToBase64String(Encoding.UTF8.GetBytes("submitter"))); Assert.StartsWith("334", await Reply());
            await writer.WriteLineAsync(Convert.ToBase64String(Encoding.UTF8.GetBytes("secret"))); Assert.StartsWith("235", await Reply());
            await writer.WriteLineAsync($"MAIL FROM:<{sender}>"); Assert.StartsWith("250", await Reply());
            await writer.WriteLineAsync("RCPT TO:<recipient@remote.test>"); Assert.StartsWith("250", await Reply());
            await writer.WriteLineAsync("DATA"); Assert.StartsWith("354", await Reply());
            await writer.WriteLineAsync($"From: {sender}");
            await writer.WriteLineAsync("To: recipient@remote.test");
            await writer.WriteLineAsync("Subject: block submission now");
            await writer.WriteLineAsync("");
            await writer.WriteLineAsync("protocol-body-marker");
            await writer.WriteLineAsync(".");
            var finalReply = await Reply();
            Assert.StartsWith("550 5.7.1", finalReply);
            Assert.Contains("Rejected by outbound protocol policy", finalReply, StringComparison.Ordinal);
            await using var verify = new AppDbContext(options);
            Assert.Empty(await verify.SmtpQueue.Where(item => item.TenantId == tenantId).ToListAsync());
        }
        finally
        {
            await listener.StopAsync(CancellationToken.None);
            await using var cleanup = new AppDbContext(options);
            cleanup.MailFlowRules.RemoveRange(cleanup.MailFlowRules.Where(rule => rule.TenantId == tenantId));
            cleanup.Mailboxes.RemoveRange(cleanup.Mailboxes.Where(mailbox => mailbox.TenantId == tenantId));
            cleanup.Users.RemoveRange(cleanup.Users.Where(user => user.TenantId == tenantId));
            cleanup.Domains.RemoveRange(cleanup.Domains.Where(domain => domain.TenantId == tenantId));
            cleanup.Tenants.RemoveRange(cleanup.Tenants.Where(tenant => tenant.Id == tenantId));
            await cleanup.SaveChangesAsync();
        }
    }

    private sealed class TestAuthenticator(Guid tenantId, Guid userId) : ISmtpAuthenticator
    {
        public bool Authenticate(string username, string password, bool isTlsEncrypted, out Guid tenant, out Guid user)
        { tenant = tenantId; user = userId; return isTlsEncrypted && username == "submitter" && password == "secret"; }
    }

    private sealed class TestDomains(Guid tenantId) : ISmtpDomainValidator
    {
        public bool IsDomainLocal(string address, out Guid tenant) { tenant = tenantId; return true; }
    }

    private sealed class UnusedInboundHandler : ISmtpInboundHandler
    {
        public SmtpResponse HandleRcptTo(string recipientAddress, out Guid tenantId) { tenantId = Guid.Empty; throw new NotSupportedException(); }
        public Task<(SmtpResponse Response, Guid TenantId)> HandleRcptToAsync(string recipientAddress, CancellationToken cancellationToken = default) => throw new NotSupportedException();
        public Task<(SmtpResponse Response, SmtpQueueItem? QueueItem)> HandleDataAsync(Guid tenantId, string sender, string recipient, string rawMessage, string? subject = null, CancellationToken cancellationToken = default, InboundMailPath path = InboundMailPath.Smtp25, IPAddress? clientIp = null, string? helo = null, string? cloudflareAuthenticationResults = null, InboundAuthenticationResult? precomputedAuthentication = null) => throw new NotSupportedException();
    }
}
