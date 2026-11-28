using Miautrix.Mail.Application.Admin;
using Miautrix.Mail.Web.Contracts;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Mvc;

namespace Miautrix.Mail.Web.Controllers;

[ApiController]
[Route("api/v1/admin/aliases")]
public sealed class AliasController(IAdminService adminService, IRequestContextAccessor context) : ControllerBase
{
    [HttpGet]
    public async Task<IResult> List([FromQuery(Name = "domain_id")] Guid? domainId, [FromQuery(Name = "mailbox_id")] Guid? mailboxId, CancellationToken ct)
    {
        var aliases = await adminService.ListAliasesAsync(context.CurrentTenantId, context.CurrentUserId, domainId, mailboxId, ct);
        return Results.Json(new ApiResponse<IReadOnlyList<AliasDto>>(aliases), ApiJson.Options);
    }

    [HttpPost]
    public async Task<IResult> Create([FromBody] CreateAliasRequest request, CancellationToken ct)
    {
        try
        {
            var alias = await adminService.CreateAliasAsync(context.CurrentTenantId, context.CurrentUserId, request, ct);
            return Results.Json(new ApiResponse<AliasDto>(alias), ApiJson.Options, statusCode: StatusCodes.Status201Created);
        }
        catch (AliasValidationException ex) { return Validation(ex); }
        catch (AliasAddressTakenException) { return Results.Json(new { error = "address_taken" }, ApiJson.Options, statusCode: StatusCodes.Status409Conflict); }
        catch (KeyNotFoundException) { return Results.NotFound(); }
    }

    [HttpPut("{id:guid}")]
    public async Task<IResult> Update(Guid id, [FromBody] UpdateAliasRequest request, CancellationToken ct)
    {
        try
        {
            var alias = await adminService.UpdateAliasAsync(context.CurrentTenantId, context.CurrentUserId, id, request, ct);
            return alias is null ? Results.NotFound() : Results.Json(new ApiResponse<AliasDto>(alias), ApiJson.Options);
        }
        catch (AliasAddressTakenException) { return Results.Json(new { error = "address_taken" }, ApiJson.Options, statusCode: StatusCodes.Status409Conflict); }
        catch (KeyNotFoundException) { return Results.NotFound(); }
    }

    [HttpDelete("{id:guid}")]
    public async Task<IResult> Delete(Guid id, CancellationToken ct) =>
        await adminService.DeleteAliasAsync(context.CurrentTenantId, context.CurrentUserId, id, ct) ? Results.NoContent() : Results.NotFound();

    private static IResult Validation(AliasValidationException ex) => Results.Json(new { errors = ex.Errors }, ApiJson.Options, statusCode: StatusCodes.Status400BadRequest);
}
