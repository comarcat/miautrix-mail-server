using System.Threading;
using System.Threading.Tasks;
using Miautrix.Mail.Application.Admin;
using Miautrix.Mail.Application.Auth;
using Miautrix.Mail.Web.Contracts;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Mvc;

namespace Miautrix.Mail.Web.Controllers;

[ApiController]
[Route("api/v1/admin/identity")]
public sealed class AdminIdentityController : ControllerBase
{
    private readonly IAdminService _service;
    private readonly IRequestContextAccessor _context;
    private readonly IMfaService _mfa;

    public AdminIdentityController(IAdminService service, IRequestContextAccessor context, IMfaService mfa)
    {
        _service = service;
        _context = context;
        _mfa = mfa;
    }

    [HttpGet("status")]
    public async Task<IResult> Status(CancellationToken ct)
    {
        var status = await _service.GetIdentityStatusAsync(_context.CurrentTenantId, _context.CurrentUserId, ct);
        return Results.Json(new ApiResponse<IdentityStatusDto>(status), ApiJson.Options);
    }

    [HttpGet("mfa-users")]
    public async Task<IResult> MfaUsers(CancellationToken ct) => Results.Json(new ApiResponse<IReadOnlyList<MfaUserStatus>>(await _mfa.ListTenantStatusAsync(_context.CurrentTenantId, _context.CurrentUserId, ct)), ApiJson.Options);

}
