using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Miautrix.Mail.Application.Admin;
using Miautrix.Mail.Web.Contracts;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;

namespace Miautrix.Mail.Web.Controllers;

[ApiController]
[Route("api/v1/admin/shared-mailboxes/{mailboxId:guid}/folders")]
public sealed class SharedFolderAdminController(IAdminService adminService, IRequestContextAccessor context) : ControllerBase
{
    [HttpGet]
    public async Task<IResult> List(Guid mailboxId, CancellationToken cancellationToken)
    {
        var folders = await adminService.ListSharedFoldersAsync(context.CurrentTenantId, context.CurrentUserId, mailboxId, cancellationToken);
        return folders is null
            ? ApiResults.Error(HttpContext, StatusCodes.Status404NotFound, "mailbox_not_found", "Shared mailbox not found.")
            : Results.Json(new ApiResponse<IReadOnlyList<SharedFolderDto>>(folders), ApiJson.Options);
    }

    [HttpPost("{folderId:guid}/move")]
    public async Task<IResult> Move(Guid mailboxId, Guid folderId, [FromBody] MoveSharedFolderRequest request, CancellationToken cancellationToken)
    {
        var result = await adminService.MoveSharedFolderAsync(context.CurrentTenantId, context.CurrentUserId, mailboxId, folderId, request, cancellationToken);
        return result is null
            ? ApiResults.Error(HttpContext, StatusCodes.Status404NotFound, "folder_not_found", "Shared folder or target mailbox not found.")
            : Results.Json(new ApiResponse<SharedFolderMoveResult>(result), ApiJson.Options);
    }

    [HttpDelete("{folderId:guid}")]
    public async Task<IResult> Delete(Guid mailboxId, Guid folderId, [FromQuery(Name = "confirm_name")] string confirmName, CancellationToken cancellationToken)
    {
        var deleted = await adminService.DeleteSharedFolderAsync(context.CurrentTenantId, context.CurrentUserId, mailboxId, folderId, confirmName, cancellationToken);
        return deleted ? Results.NoContent() : ApiResults.Error(HttpContext, StatusCodes.Status404NotFound, "folder_not_found", "Shared folder not found.");
    }
}
