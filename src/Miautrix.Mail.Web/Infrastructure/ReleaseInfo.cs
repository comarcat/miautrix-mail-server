using System;
using System.IO;
using System.Text.Json;
using Miautrix.Mail.Web.Controllers;

namespace Miautrix.Mail.Web.Infrastructure;

public sealed class ReleaseInfo
{
    public VersionDto Value { get; }

    public ReleaseInfo(string contentRoot)
    {
        Value = Read(contentRoot);
    }

    private static VersionDto Read(string contentRoot)
    {
        var paths = new[]
        {
            Path.Combine(contentRoot, "RELEASE.json"),
            Path.Combine(Directory.GetParent(contentRoot)?.FullName ?? contentRoot, "RELEASE.json")
        };
        foreach (var path in paths)
        {
            try
            {
                if (!File.Exists(path)) continue;
                using var document = JsonDocument.Parse(File.ReadAllText(path));
                var root = document.RootElement;
                if (root.ValueKind != JsonValueKind.Object)
                    return new VersionDto("dev", "dev", "dev", "dev");
                return new VersionDto(
                    ReadString(root, "version") ?? "dev",
                    ReadString(root, "id") ?? "dev",
                    ReadString(root, "gitSha") ?? "dev",
                    ReadString(root, "builtAtUtc") ?? "dev");
            }
            catch (Exception ex) when (ex is IOException or JsonException or UnauthorizedAccessException)
            {
                return new VersionDto("dev", "dev", "dev", "dev");
            }
        }

        return new VersionDto("dev", "dev", "dev", "dev");
    }

    private static string? ReadString(JsonElement root, string name) =>
        root.TryGetProperty(name, out var value) && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
}
