using System.Threading;
using System.Threading.Tasks;
using Miautrix.Mail.Application.Admin;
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

    public AdminIdentityController(IAdminService service, IRequestContextAccessor context)
    {
        _service = service;
        _context = context;
    }

    [HttpGet("status")]
    public async Task<IResult> Status(CancellationToken ct)
    {
        var status = await _service.GetIdentityStatusAsync(_context.CurrentTenantId, _context.CurrentUserId, ct);
        return Results.Json(new ApiResponse<IdentityStatusDto>(status), ApiJson.Options);
    }
}
