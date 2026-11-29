using System.Text.RegularExpressions;

namespace Miautrix.Mail.UnitTests.Security;

public sealed class PermissionCatalogueGuardTests
{
    [Fact]
    public void AssertPermission_literals_are_present_in_the_seeder_catalogue()
    {
        var root = FindRepositoryRoot();
        var seeder = File.ReadAllText(Path.Combine(root, "src/Miautrix.Mail.Seeder/Program.cs"));
        var catalogueBlock = Regex.Match(seeder, "PermissionCatalogue\\s*=\\s*\\[(?<items>[\\s\\S]*?)\\];");
        Assert.True(catalogueBlock.Success, "Seeder PermissionCatalogue was not found.");
        var catalogue = Regex.Matches(catalogueBlock.Groups["items"].Value, "\"([^\"]+)\"")
            .Select(match => match.Groups[1].Value)
            .ToHashSet(StringComparer.Ordinal);
        var assertion = new Regex("AssertPermission\\s*\\([^;]*?\"([^\"]+)\"", RegexOptions.Singleline);
        var missing = Directory.GetFiles(Path.Combine(root, "src"), "*.cs", SearchOption.AllDirectories)
            .SelectMany(path => assertion.Matches(File.ReadAllText(path)
                    .Replace("//", "", StringComparison.Ordinal))
                .Select(match => (Path: path, Permission: match.Groups[1].Value)))
            .Where(item => !catalogue.Contains(item.Permission))
            .Select(item => $"{Path.GetRelativePath(root, item.Path)}: {item.Permission}")
            .ToArray();

        Assert.Empty(missing);
    }

    private static string FindRepositoryRoot()
    {
        var current = new DirectoryInfo(AppContext.BaseDirectory);
        while (current is not null && !File.Exists(Path.Combine(current.FullName, "Miautrix.Mail.sln")))
        {
            current = current.Parent;
        }

        return current?.FullName ?? throw new DirectoryNotFoundException("Repository root was not found.");
    }
}
