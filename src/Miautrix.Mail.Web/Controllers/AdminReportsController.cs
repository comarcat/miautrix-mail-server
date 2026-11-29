using System;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;
using Miautrix.Mail.Application.Admin;
using Miautrix.Mail.Web.Contracts;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Miautrix.Mail.Web.Controllers;

[ApiController]
[Route("api/v1/admin/reports")]
public sealed class AdminReportsController : ControllerBase
{
    private readonly IAdminService _service;
    private readonly IRequestContextAccessor _context;

    public AdminReportsController(IAdminService service, IRequestContextAccessor context)
    {
        _service = service;
        _context = context;
    }

    [HttpGet("summary")]
    public async Task<IResult> Summary([FromQuery] string range = "7d", CancellationToken ct = default)
    {
        if (!IsRange(range)) return Results.BadRequest();
        var summary = await _service.GetReportSummaryAsync(_context.CurrentTenantId, _context.CurrentUserId, range, ct);
        return Results.Json(new ApiResponse<ReportSummaryDto>(summary), ApiJson.Options);
    }

    [HttpGet("export")]
    public async Task<IActionResult> Export([FromQuery] string range = "7d", [FromQuery] string format = "csv", CancellationToken ct = default)
    {
        if (!IsRange(range) || (format != "csv" && format != "json")) return BadRequest();
        var report = await _service.GetReportSummaryAsync(_context.CurrentTenantId, _context.CurrentUserId, range, ct);
        if (format == "json")
            return File(JsonSerializer.SerializeToUtf8Bytes(report, ApiJson.Options), "application/json", $"mail-report-{range}.json");
        var csv = new StringBuilder("record_type,day,inbound,outbound,delivered,deferred,bounced,rejected,spam,quarantined\r\n");
        var totals = report.Totals;
        csv.Append("totals,,").Append(totals.Inbound).Append(',').Append(totals.Outbound).Append(',')
            .Append(totals.Delivered).Append(',').Append(totals.Deferred).Append(',').Append(totals.Bounced).Append(',')
            .Append(totals.Rejected).Append(',').Append(totals.Spam).Append(',').Append(totals.Quarantined).Append("\r\n");
        foreach (var day in report.Series)
            csv.Append("day,").Append(Csv(day.Day)).Append(',').Append(day.Inbound).Append(',').Append(day.Outbound).Append(',')
                .Append(day.Delivered).Append(",,").Append(day.Bounced).Append(',').Append(day.Rejected).Append(',')
                .Append(day.Spam).Append(",\r\n");
        return File(Encoding.UTF8.GetBytes(csv.ToString()), "text/csv", $"mail-report-{range}.csv");
    }

    private static bool IsRange(string range) => range is "24h" or "7d" or "30d" or "90d";
    private static string Csv(string value) => $"\"{value.Replace("\"", "\"\"", StringComparison.Ordinal)}\"";
}
