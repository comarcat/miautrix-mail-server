using System.Reflection;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.Routing;
using Miautrix.Mail.Web.Controllers;

namespace Miautrix.Mail.IntegrationTests.Api;

public sealed class AdminClientRouteContractTests
{
    [Fact]
    public void Every_admin_client_request_matches_a_controller_route_and_method()
    {
        var routes = typeof(AuthController).Assembly.GetTypes()
            .Where(type => !type.IsAbstract && typeof(ControllerBase).IsAssignableFrom(type))
            .SelectMany(controller =>
            {
                var prefixes = controller.GetCustomAttributes<RouteAttribute>(true).Select(x => x.Template).DefaultIfEmpty(null);
                return controller.GetMethods(BindingFlags.Instance | BindingFlags.Public | BindingFlags.DeclaredOnly)
                    .SelectMany(method => method.GetCustomAttributes<HttpMethodAttribute>(true)
                        .SelectMany(http => prefixes.Select(prefix => new RouteMethod(
                            http.HttpMethods,
                            Combine(prefix, http.Template)))));
            }).ToArray();

        var root = FindRepositoryRoot();
        var clientPath = Path.Combine(root, "admin", "src", "api", "client.ts");
        var source = File.ReadAllText(clientPath);
        var requestCount = 0;
        foreach (Match occurrence in Regex.Matches(source, @"this\.request"))
        {
            var open = source.IndexOf('(', occurrence.Index);
            if (open < 0) continue;
            var cursor = open + 1;
            while (char.IsWhiteSpace(source[cursor])) cursor++;
            if (source[cursor] is not ('\'' or '"' or '`')) continue;
            var quote = source[cursor++];
            var end = source.IndexOf(quote, cursor);
            Assert.True(end >= cursor, "Unterminated client request path.");
            var raw = source[cursor..end];
            // Only the stable route prefix is needed for request templates with dynamic suffixes.
            var path = raw.Split("${", StringSplitOptions.None)[0].Split('?')[0];
            if (string.IsNullOrEmpty(path)) path = "/";
            var callEnd = FindCallEnd(source, open);
            var call = source[open..callEnd];
            var method = Regex.Match(call, "\\bmethod\\s*:\\s*['\\\"](?<method>[A-Za-z]+)['\\\"]").Groups["method"].Value;
            if (string.IsNullOrEmpty(method)) method = "GET";
            requestCount++;
            var fullPath = "/api/v1" + (path.StartsWith('/') ? path : "/" + path);
            Assert.True(routes.Any(route => route.Methods.Contains(method, StringComparer.OrdinalIgnoreCase) && RouteMatches(route.Template, fullPath)),
                $"AdminApiClient request {method} {fullPath} has no matching controller route.");
        }

        Assert.True(requestCount > 0, "No AdminApiClient requests were discovered.");
        foreach (var (method, path) in new[] { ("POST", "/api/v1/auth/login"), ("POST", "/api/v1/auth/refresh"), ("GET", "/api/v1/mailboxes/{id}/export") })
            Assert.True(routes.Any(route => route.Methods.Contains(method, StringComparer.OrdinalIgnoreCase) && RouteMatches(route.Template, path)),
                $"AdminApiClient request {method} {path} has no matching controller route.");
        Assert.Contains(routes, route => route.Template.Equals("/api/v1/admin/mail/rules", StringComparison.OrdinalIgnoreCase) && route.Methods.Contains("GET"));
        Assert.Contains(routes, route => route.Template.Equals("/api/v1/admin/mail/rules/simulate", StringComparison.OrdinalIgnoreCase) && route.Methods.Contains("POST"));
    }

    private static string FindRepositoryRoot()
    {
        for (var directory = new DirectoryInfo(AppContext.BaseDirectory); directory is not null; directory = directory.Parent)
            if (File.Exists(Path.Combine(directory.FullName, "admin", "src", "api", "client.ts"))) return directory.FullName;
        throw new DirectoryNotFoundException("Could not find the repository root containing admin/src/api/client.ts.");
    }

    private static int FindCallEnd(string source, int open)
    {
        var depth = 0;
        for (var i = open; i < source.Length; i++)
        {
            if (source[i] == '(') depth++;
            else if (source[i] == ')' && --depth == 0) return i;
        }
        return source.Length;
    }

    private static bool RouteMatches(string template, string path)
    {
        static string Normalize(string value) => Regex.Replace(value, @"\{[^}:]+(?::[^}]+)?\}", "{}").TrimEnd('/');
        var normalizedTemplate = Normalize(template);
        var normalizedPath = Normalize(path);
        if (normalizedTemplate.Equals(normalizedPath, StringComparison.OrdinalIgnoreCase)) return true;
        // A client literal may end before a concatenated id expression, e.g. "/domains/" + id.
        return path.EndsWith('/') && normalizedTemplate.StartsWith(normalizedPath + "/{", StringComparison.OrdinalIgnoreCase);
    }

    private static string Combine(string? controller, string? action)
    {
        if (!string.IsNullOrWhiteSpace(action) && action.StartsWith('/')) return action;
        var joined = string.Join('/', new[] { controller?.Trim('/'), action?.Trim('/') }.Where(x => !string.IsNullOrWhiteSpace(x)));
        return "/" + joined;
    }

    private sealed record RouteMethod(IEnumerable<string> Methods, string Template);
}
