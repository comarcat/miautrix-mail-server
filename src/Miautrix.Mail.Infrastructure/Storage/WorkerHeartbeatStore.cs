using System.Text.Json;
using System.Text.Json.Serialization;

namespace Miautrix.Mail.Infrastructure.Storage;

public sealed record StorageDirectoryOptions(string Path);

public sealed record WorkerHeartbeat(
    [property: JsonPropertyName("written_at")] DateTimeOffset WrittenAt,
    [property: JsonPropertyName("smtp_listening")] bool SmtpListening,
    [property: JsonPropertyName("imap_listening")] bool ImapListening,
    [property: JsonPropertyName("suspended")] bool Suspended);

public sealed class WorkerHeartbeatStore(StorageDirectoryOptions options)
{
    private static readonly JsonSerializerOptions JsonOptions = new(JsonSerializerDefaults.Web);
    private readonly string _directory = Path.Combine(options.Path, ".health");
    private readonly string _path = Path.Combine(options.Path, ".health", "worker.json");

    public async Task WriteAsync(WorkerHeartbeat heartbeat, CancellationToken cancellationToken = default)
    {
        Directory.CreateDirectory(_directory);
        var tempPath = Path.Combine(_directory, $"worker.{Guid.NewGuid():N}.tmp");
        try
        {
            await using (var stream = new FileStream(tempPath, FileMode.CreateNew, FileAccess.Write, FileShare.None,
                4096, FileOptions.Asynchronous | FileOptions.WriteThrough))
            {
                await JsonSerializer.SerializeAsync(stream, heartbeat, JsonOptions, cancellationToken);
                await stream.FlushAsync(cancellationToken);
            }
            File.Move(tempPath, _path, overwrite: true);
        }
        finally
        {
            if (File.Exists(tempPath)) File.Delete(tempPath);
        }
    }

    public async Task<WorkerHeartbeat?> ReadAsync(CancellationToken cancellationToken = default)
    {
        await using var stream = new FileStream(_path, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete,
            4096, FileOptions.Asynchronous | FileOptions.SequentialScan);
        return await JsonSerializer.DeserializeAsync<WorkerHeartbeat>(stream, JsonOptions, cancellationToken);
    }
}
