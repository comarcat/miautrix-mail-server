using Miautrix.Mail.Application.Admin;
using Miautrix.Mail.MailFlow;
using Miautrix.Mail.Web.Contracts;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Miautrix.Mail.Web.Controllers;

[ApiController]
[Route("api/v1/admin/mail/rules")]
public sealed class RuleController(IAdminService adminService, IRequestContextAccessor context) : ControllerBase
{
    [HttpGet]
    public async Task<IResult> List(CancellationToken ct) => Ok(await adminService.ListRulesAsync(context.CurrentTenantId, context.CurrentUserId, ct));

    [HttpGet("{id:guid}")]
    public async Task<IResult> Get(Guid id, CancellationToken ct)
    {
        var rule = await adminService.GetRuleAsync(context.CurrentTenantId, context.CurrentUserId, id, ct);
        return rule is null ? NotFoundRule() : Ok(rule);
    }

    [HttpPost]
    public async Task<IResult> Create([FromBody] MailFlowRuleWrite request, CancellationToken ct)
    {
        try { return Results.Json(new ApiResponse<MailFlowRuleContract>(await adminService.CreateRuleAsync(context.CurrentTenantId, context.CurrentUserId, request, ct)), ApiJson.Options, statusCode: StatusCodes.Status201Created); }
        catch (RuleValidationException ex) { return ValidationError(ex); }
        catch (KeyNotFoundException) { return NotFoundRule(); }
    }

    [HttpPut("{id:guid}")]
    public async Task<IResult> Update(Guid id, [FromBody] MailFlowRuleWrite request, CancellationToken ct)
    {
        try { var result = await adminService.UpdateRuleAsync(context.CurrentTenantId, context.CurrentUserId, id, request, ct); return result is null ? NotFoundRule() : Ok(result); }
        catch (RuleValidationException ex) { return ValidationError(ex); }
        catch (KeyNotFoundException) { return NotFoundRule(); }
    }

    [HttpDelete("{id:guid}")]
    public async Task<IResult> Delete(Guid id, CancellationToken ct) =>
        await adminService.DeleteRuleAsync(context.CurrentTenantId, context.CurrentUserId, id, ct)
            ? Results.StatusCode(StatusCodes.Status204NoContent) : NotFoundRule();

    [HttpPut("order")]
    public async Task<IResult> Order([FromBody] OrderRulesRequest request, CancellationToken ct)
    {
        var result = await adminService.OrderRulesAsync(context.CurrentTenantId, context.CurrentUserId, request.RuleIds, ct);
        return result is null ? NotFoundRule() : Ok(result);
    }

    [HttpPost("{id:guid}/enable")]
    public Task<IResult> Enable(Guid id, CancellationToken ct) => SetEnabled(id, true, ct);

    [HttpPost("{id:guid}/disable")]
    public Task<IResult> Disable(Guid id, CancellationToken ct) => SetEnabled(id, false, ct);

    [HttpPost("simulate")]
    public async Task<IResult> Simulate([FromBody] RuleSimulationRequestV1 request, CancellationToken ct)
    {
        try { return Ok(await adminService.SimulateRuleAsync(context.CurrentTenantId, context.CurrentUserId, request, ct)); }
        catch (RuleValidationException ex) { return ValidationError(ex); }
        catch (KeyNotFoundException) { return NotFoundRule(); }
    }

    [HttpPost("dry-run")]
    public async Task<IResult> DryRun([FromBody] DryRunRuleRequest request, CancellationToken ct)
    {
        try { return Ok(await adminService.DryRunRuleAsync(context.CurrentTenantId, context.CurrentUserId, request.Rule, request.Last, ct)); }
        catch (RuleValidationException ex) { return ValidationError(ex); }
        catch (KeyNotFoundException) { return NotFoundRule(); }
    }

    [HttpGet("fired")]
    public async Task<IResult> Fired([FromQuery(Name = "queue_item_id")] Guid queueItemId, CancellationToken ct)
    {
        var result = await adminService.GetFiredRulesAsync(context.CurrentTenantId, context.CurrentUserId, queueItemId, ct);
        return result is null ? NotFoundRule() : Ok(result);
    }

    private async Task<IResult> SetEnabled(Guid id, bool enabled, CancellationToken ct)
    {
        var rule = await adminService.SetRuleEnabledAsync(context.CurrentTenantId, context.CurrentUserId, id, enabled, ct);
        return rule is null ? NotFoundRule() : Ok(rule);
    }

    private static IResult Ok<T>(T data) => Results.Json(new ApiResponse<T>(data), ApiJson.Options);
    private IResult NotFoundRule() => ApiResults.Error(HttpContext, StatusCodes.Status404NotFound, "rule_not_found", "Mail flow rule not found.");
    private static IResult ValidationError(RuleValidationException ex) =>
        Results.Json(new { errors = ex.Errors }, ApiJson.Options, statusCode: StatusCodes.Status400BadRequest);
}

public sealed record OrderRulesRequest(IReadOnlyList<Guid> RuleIds);
public sealed record DryRunRuleRequest(MailFlowRuleWrite Rule, int Last = 500);
