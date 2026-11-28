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
        return Results.Json(new ApiResponse<LicenseStatusDto>(await licenseService.GetStatusAsync(ct)), ApiJson.Options);
    }

    [HttpPost("activate")]
    public async Task<IResult> Activate([FromBody] ActivateLicenseRequest request, CancellationToken ct)
    {
        authorization.AssertPermission(context.CurrentTenantId, context.CurrentUserId, "license.manage");
        return Results.Json(new ApiResponse<LicenseStatusDto>(await licenseService.ActivateAsync(request.LicenseKey, ct)), ApiJson.Options);
    }

    [HttpPost("checkin")]
    public async Task<IResult> Checkin(CancellationToken ct)
    {
        authorization.AssertPermission(context.CurrentTenantId, context.CurrentUserId, "license.manage");
        return Results.Json(new ApiResponse<LicenseStatusDto>(await licenseService.CheckinAsync(ct)), ApiJson.Options);
    }

    [HttpDelete]
    public async Task<IResult> Deactivate(CancellationToken ct)
    {
        authorization.AssertPermission(context.CurrentTenantId, context.CurrentUserId, "license.manage");
        return Results.Json(new ApiResponse<LicenseStatusDto>(await licenseService.DeactivateAsync(ct)), ApiJson.Options);
    }
}

public sealed record ActivateLicenseRequest(string LicenseKey);
