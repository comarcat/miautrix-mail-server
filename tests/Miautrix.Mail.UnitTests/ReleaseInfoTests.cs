using Miautrix.Mail.Web.Infrastructure;

namespace Miautrix.Mail.UnitTests;

public sealed class ReleaseInfoTests
{
    [Fact]
    public void Reads_release_metadata_and_defaults_missing_version()
    {
        var root = CreateRoot();
        try
        {
            File.WriteAllText(Path.Combine(root, "RELEASE.json"),
                "{\"id\":\"r1\",\"gitSha\":\"abc1234\",\"builtAtUtc\":\"2026-11-28T00:00:00Z\"}");
            var info = new ReleaseInfo(root).Value;
            Assert.Equal("dev", info.Version);
            Assert.Equal("r1", info.ReleaseId);
            Assert.Equal("abc1234", info.GitSha);
            Assert.Equal("2026-11-28T00:00:00Z", info.BuiltAtUtc);
        }
        finally { Directory.Delete(root, true); }
    }

    [Fact]
    public void Missing_release_file_returns_dev_values()
    {
        var root = CreateRoot();
        try
        {
            var info = new ReleaseInfo(root).Value;
            Assert.Equal(new("dev", "dev", "dev", "dev"), info);
        }
        finally { Directory.Delete(root, true); }
    }

    [Fact]
    public void Malformed_release_file_returns_dev_values()
    {
        var root = CreateRoot();
        try
        {
            File.WriteAllText(Path.Combine(root, "RELEASE.json"), "not-json");
            var info = new ReleaseInfo(root).Value;
            Assert.Equal(new("dev", "dev", "dev", "dev"), info);
        }
        finally { Directory.Delete(root, true); }
    }

    private static string CreateRoot()
    {
        var root = Path.Combine(Path.GetTempPath(), $"release-info-{Guid.NewGuid():N}");
        Directory.CreateDirectory(root);
        return root;
    }
}
