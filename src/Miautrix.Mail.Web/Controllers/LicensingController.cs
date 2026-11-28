using Miautrix.Mail.Application.Licensing;
using Miautrix.Mail.Security;
using Miautrix.Mail.Web.Contracts;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Mvc;

namespace Miautrix.Mail.Web.Controllers;

[ApiController]
[Route("api/v1/admin/licensing")]
public sealed class LicensingController(ILicenseService licenseService, ITenantAuthorizationHelper authorization,
    IRequestContextAccessor context) : ControllerBase
{
    [HttpGet]
    public async Task<IResult> Get(CancellationToken ct)
    {
        authorization.AssertPermission(context.CurrentTenantId, context.CurrentUserId, "license.manage");
        var status = await licenseService.GetStatusAsync(ct);
        await licenseService.RecordAdminActionAsync(context.CurrentTenantId, context.CurrentUserId, "viewed", ct);
        return Results.Json(new ApiResponse<LicenseStatusDto>(status), ApiJson.Options);
    }

    [HttpPost("activate")]
    public async Task<IResult> Activate([FromBody] ActivateLicenseRequest request, CancellationToken ct)
    {
        authorization.AssertPermission(context.CurrentTenantId, context.CurrentUserId, "license.manage");
        var status = await licenseService.ActivateAsync(request.LicenseKey, ct);
        await licenseService.RecordAdminActionAsync(context.CurrentTenantId, context.CurrentUserId, "activated", ct);
        return Results.Json(new ApiResponse<LicenseStatusDto>(status), ApiJson.Options);
    }

    [HttpPost("checkin")]
    public async Task<IResult> Checkin(CancellationToken ct)
    {
        authorization.AssertPermission(context.CurrentTenantId, context.CurrentUserId, "license.manage");
        var status = await licenseService.CheckinAsync(ct);
        await licenseService.RecordAdminActionAsync(context.CurrentTenantId, context.CurrentUserId, "checked_in", ct);
        return Results.Json(new ApiResponse<LicenseStatusDto>(status), ApiJson.Options);
    }

    [HttpDelete]
    public async Task<IResult> Deactivate(CancellationToken ct)
    {
        authorization.AssertPermission(context.CurrentTenantId, context.CurrentUserId, "license.manage");
        var status = await licenseService.DeactivateAsync(ct);
        await licenseService.RecordAdminActionAsync(context.CurrentTenantId, context.CurrentUserId, "deactivated", ct);
        return Results.Json(new ApiResponse<LicenseStatusDto>(status), ApiJson.Options);
    }
}

public sealed record ActivateLicenseRequest(string LicenseKey);
