using Miautrix.Mail.Application.Auth;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace Miautrix.Mail.Web.Controllers;

[ApiController]
[Authorize]
[Route("api/v1/users/{userId:guid}/devices")]
public sealed class AdminDeviceCredentialsController(IDeviceCredentialService devices, IRequestContextAccessor context) : ControllerBase
{
    [HttpDelete]
    public async Task<IActionResult> RevokeAll(Guid userId, CancellationToken ct) =>
        await devices.AdminRevokeAsync(context.CurrentTenantId, context.CurrentUserId, userId, ct) ? NoContent() : NotFound();
}
