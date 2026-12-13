using Miautrix.Mail.Application.Admin;
using Miautrix.Mail.Security;
using Miautrix.Mail.Web.Contracts;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Mvc;

namespace Miautrix.Mail.Web.Controllers;

[ApiController]
[Route("api/v1/admin/mail-review")]
public sealed class MailReviewController(MailReviewService service,
    IRequestContextAccessor context) : ControllerBase
{
    [HttpGet("held")]
    public async Task<IResult> Held([FromQuery] string? status, [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to, [FromQuery] string? q, [FromQuery] int page = 1,
        [FromQuery(Name = "page_size")] int pageSize = 50, CancellationToken ct = default)
    {
        try
        {
            var result = await service.ListHeldAsync(context.CurrentTenantId, context.CurrentUserId,
                status, from, to, q, page, pageSize, ct);
            return Results.Json(new ApiResponse<IReadOnlyList<MailReviewHeldItem>>(result),
                ApiJson.Options);
        }
        catch (ResourceNotFoundException) { return NotFoundError("mail_review_not_found"); }
    }

    [HttpGet("held/{id:guid}")]
    public async Task<IResult> HeldDetail(Guid id, CancellationToken ct)
    {
        try
        {
            var result = await service.GetHeldAsync(context.CurrentTenantId,
                context.CurrentUserId, id, ct);
            return result is null ? NotFoundError("mail_review_not_found") :
                Results.Json(new ApiResponse<MailReviewHeldDetail>(result), ApiJson.Options);
        }
        catch (ResourceNotFoundException) { return NotFoundError("mail_review_not_found"); }
    }

    [HttpPost("held/{id:guid}/release")]
    public async Task<IResult> Release(Guid id, CancellationToken ct)
    {
        try
        {
            await service.ReleaseAsync(context.CurrentTenantId, context.CurrentUserId, id, ct);
            return Results.Ok(new { status = "Released", released_by = context.CurrentUserId });
        }
        catch (ResourceNotFoundException) { return NotFoundError("mail_review_not_found"); }
        catch (MailReviewConflictException ex) { return ConflictError(ex.Message); }
    }

    [HttpPost("held/release")]
    public async Task<IResult> ReleaseMany([FromBody] MailReviewIdsRequest request,
        CancellationToken ct)
    {
        try
        {
            var result = await service.ReleaseManyAsync(context.CurrentTenantId,
                context.CurrentUserId, request.Ids, ct);
            return Results.Json(new ApiResponse<IReadOnlyList<MailReviewResult>>(result), ApiJson.Options);
        }
        catch (ResourceNotFoundException) { return NotFoundError("mail_review_not_found"); }
    }

    [HttpDelete("held/{id:guid}")]
    public async Task<IResult> DeleteHeld(Guid id, CancellationToken ct)
    {
        try { await service.DeleteHeldAsync(context.CurrentTenantId, context.CurrentUserId, id, ct); return Results.NoContent(); }
        catch (ResourceNotFoundException) { return NotFoundError("mail_review_not_found"); }
    }

    [HttpPost("held/delete")]
    public async Task<IResult> DeleteMany([FromBody] MailReviewDeleteRequest request,
        CancellationToken ct)
    {
        try
        {
            var result = await service.DeleteManyAsync(context.CurrentTenantId,
                context.CurrentUserId, request.Ids, request.Confirm, ct);
            return Results.Json(new ApiResponse<IReadOnlyList<MailReviewResult>>(result), ApiJson.Options);
        }
        catch (ResourceNotFoundException) { return NotFoundError("mail_review_not_found"); }
        catch (MailReviewConfirmationException ex) { return BadRequestError(ex.Message); }
    }

    [HttpGet("bounces")]
    public async Task<IResult> Bounces([FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to, [FromQuery] string? q, [FromQuery] int page = 1,
        [FromQuery(Name = "page_size")] int pageSize = 50, CancellationToken ct = default)
    {
        try
        {
            var result = await service.ListBouncesAsync(context.CurrentTenantId,
                context.CurrentUserId, from, to, q, page, pageSize, ct);
            return Results.Json(new ApiResponse<IReadOnlyList<MailReviewBounce>>(result), ApiJson.Options);
        }
        catch (ResourceNotFoundException) { return NotFoundError("mail_review_not_found"); }
    }

    [HttpPost("bounces/{id:guid}/retry")]
    public async Task<IResult> Retry(Guid id, CancellationToken ct)
    {
        try { await service.RetryBounceAsync(context.CurrentTenantId, context.CurrentUserId, id, ct); return Results.Ok(); }
        catch (ResourceNotFoundException) { return NotFoundError("mail_review_not_found"); }
        catch (MailReviewConflictException ex) { return ConflictError(ex.Message); }
    }

    [HttpDelete("bounces/{id:guid}")]
    public async Task<IResult> DeleteBounce(Guid id, CancellationToken ct)
    {
        try { await service.DeleteBounceAsync(context.CurrentTenantId, context.CurrentUserId, id, ct); return Results.NoContent(); }
        catch (ResourceNotFoundException) { return NotFoundError("mail_review_not_found"); }
    }

    [HttpGet("rejections")]
    public async Task<IResult> Rejections([FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to, [FromQuery] string? reason,
        [FromQuery(Name = "sender_domain")] string? senderDomain,
        [FromQuery] int page = 1, [FromQuery(Name = "page_size")] int pageSize = 50,
        CancellationToken ct = default)
    {
        try
        {
            var result = await service.ListRejectionsAsync(context.CurrentTenantId,
                context.CurrentUserId, from, to, reason, senderDomain, page, pageSize, ct);
            return Results.Json(new ApiResponse<IReadOnlyList<MailReviewRejection>>(result), ApiJson.Options);
        }
        catch (ResourceNotFoundException) { return NotFoundError("mail_review_not_found"); }
    }

    [HttpGet("rejections/export")]
    public async Task<IResult> Export([FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to, [FromQuery] string? reason,
        [FromQuery(Name = "sender_domain")] string? senderDomain, CancellationToken ct)
    {
        try
        {
            var csv = await service.ExportRejectionsCsvAsync(context.CurrentTenantId,
                context.CurrentUserId, from, to, reason, senderDomain, ct);
            return Results.File(System.Text.Encoding.UTF8.GetBytes(csv), "text/csv",
                "mail-rejections.csv");
        }
        catch (ResourceNotFoundException) { return NotFoundError("mail_review_not_found"); }
    }

    [HttpPost("rejections/{id:guid}/block-sender-domain")]
    public async Task<IResult> BlockRejectedSenderDomain(Guid id, CancellationToken ct)
    {
        try
        {
            var result = await service.BlockRejectedSenderDomainAsync(context.CurrentTenantId,
                context.CurrentUserId, id, ct);
            return result is null ? NotFoundError("mail_review_not_found") :
                Results.Json(new ApiResponse<BlockRejectedDomainResult>(result), ApiJson.Options);
        }
        catch (ResourceNotFoundException) { return NotFoundError("mail_review_not_found"); }
        catch (HostedSenderDomainException ex) { return BadRequestError(ex.Message); }
        catch (InvalidOperationException ex) { return BadRequestError(ex.Message); }
    }

    [HttpPost("ack")]
    public async Task<IResult> Acknowledge(CancellationToken ct)
    {
        try { await service.AcknowledgeAsync(context.CurrentTenantId, context.CurrentUserId, ct); return Results.Ok(); }
        catch (ResourceNotFoundException) { return NotFoundError("mail_review_not_found"); }
    }

    private IResult NotFoundError(string code) => ApiResults.Error(HttpContext,
        StatusCodes.Status404NotFound, code, "Mail review resource not found.");
    private IResult ConflictError(string message) => ApiResults.Error(HttpContext,
        StatusCodes.Status409Conflict, "mail_review_conflict", message);
    private IResult BadRequestError(string message) => ApiResults.Error(HttpContext,
        StatusCodes.Status400BadRequest, "mail_review_invalid", message);
}

public sealed record MailReviewIdsRequest(IReadOnlyList<Guid> Ids);
public sealed record MailReviewDeleteRequest(IReadOnlyList<Guid> Ids, string Confirm);
