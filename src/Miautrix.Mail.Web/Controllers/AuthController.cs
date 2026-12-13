using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Miautrix.Mail.Application.Auth;
using Miautrix.Mail.Web.Contracts;
using Miautrix.Mail.Web.Infrastructure;
using Microsoft.AspNetCore.Http;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Authorization;

namespace Miautrix.Mail.Web.Controllers;

[ApiController]
[Route("api/v1/auth")]
public sealed class AuthController : ControllerBase
{
    private readonly IAuthService _authService;
    private readonly IMfaService _mfaService;
    private readonly IRequestContextAccessor _requestContext;

    public AuthController(IAuthService authService, IRequestContextAccessor requestContext, IMfaService mfaService)
    {
        _authService = authService;
        _requestContext = requestContext;
        _mfaService = mfaService;
    }

    [HttpPost("login")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status401Unauthorized)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status403Forbidden)]
    public async Task<IResult> Login([FromBody] LoginRequest request, CancellationToken cancellationToken)
    {
        if (request.MfaAction is "start_enrollment" or "confirm_enrollment")
        {
            if (string.IsNullOrWhiteSpace(request.EnrollmentToken)) return Results.Unauthorized();
            var principal = await _mfaService.GetEnrollmentPrincipalAsync(request.EnrollmentToken);
            if (principal is null) return Results.Unauthorized();
            var (tenantId, userId) = principal.Value;
            if (request.MfaAction == "start_enrollment")
            {
                var setup = await _mfaService.StartAsync(tenantId, userId, request.EnrollmentToken, cancellationToken);
                return setup is null ? Results.Unauthorized() : Results.Json(new { data = setup });
            }
            var confirmed = await _mfaService.ConfirmAsync(tenantId, userId, request.TotpCode ?? string.Empty, request.EnrollmentToken, cancellationToken);
            return confirmed is null ? Results.BadRequest(new { code = "invalid_code" }) : Results.Json(new { data = confirmed });
        }
        var ipAddress = HttpContext.Connection.RemoteIpAddress?.ToString();
        var result = await _authService.AuthenticateAsync(
            request.EmailOrUsername ?? string.Empty,
            request.Password ?? string.Empty,
            request.TotpCode,
            ipAddress,
            cancellationToken);

        if (result.Status == AuthStatus.Success)
        {
            return Results.Json(
                new
                {
                    data = result.User,
                    token = result.Token,
                    refreshToken = result.RefreshToken,
                    expiresAt = result.ExpiresAt
                },
                ApiJson.Options,
                statusCode: StatusCodes.Status200OK);
        }

        if (result.Status == AuthStatus.MfaRequired)
            return Results.Json(new { status = "mfa_required", code = "mfa_required" }, ApiJson.Options, statusCode: StatusCodes.Status401Unauthorized);
        if (result.Status == AuthStatus.MfaEnrollmentRequired)
            return Results.Json(new { status = "mfa_enrollment_required", code = "mfa_enrollment_required", enrollmentToken = result.EnrollmentToken }, ApiJson.Options, statusCode: StatusCodes.Status401Unauthorized);

        return ApiResults.Error(
            HttpContext,
            result.Status == AuthStatus.LockedOut ? StatusCodes.Status403Forbidden : StatusCodes.Status401Unauthorized,
            "auth_failed",
            result.Message);
    }

    [HttpGet("me")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status404NotFound)]
    public async Task<IResult> GetCurrentUser(CancellationToken cancellationToken)
    {
        var user = await _authService.GetCurrentUserAsync(
            _requestContext.CurrentTenantId,
            _requestContext.CurrentUserId,
            cancellationToken);

        if (user is null)
        {
            return ApiResults.Error(
                HttpContext,
                StatusCodes.Status404NotFound,
                "user_not_found",
                "User not found.");
        }

        return Results.Json(
            new { data = user },
            ApiJson.Options,
            statusCode: StatusCodes.Status200OK);
    }

    [HttpPost("refresh")]
    [AllowAnonymous]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status401Unauthorized)]
    public async Task<IResult> RefreshToken([FromBody] RefreshTokenRequest request, CancellationToken cancellationToken)
    {
        var ipAddress = HttpContext.Connection.RemoteIpAddress?.ToString();
        var result = await _authService.RefreshTokenAsync(request.RefreshToken, ipAddress, cancellationToken);

        if (result.Status == AuthStatus.Success)
        {
            return Results.Json(
                new
                {
                    token = result.Token,
                    refreshToken = result.RefreshToken,
                    expiresAt = result.ExpiresAt
                },
                ApiJson.Options,
                statusCode: StatusCodes.Status200OK);
        }

        return ApiResults.Error(
            HttpContext,
            StatusCodes.Status401Unauthorized,
            "refresh_failed",
            result.Message);
    }

    [HttpPost("logout")]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    public async Task<IResult> Logout(CancellationToken cancellationToken)
    {
        await _authService.LogoutAsync(
            _requestContext.CurrentTenantId,
            _requestContext.CurrentUserId,
            rawSessionToken: BearerToken(),
            cancellationToken: cancellationToken);

        return Results.StatusCode(StatusCodes.Status204NoContent);
    }

    [HttpPost("change-password")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiError), StatusCodes.Status400BadRequest)]
    public async Task<IResult> ChangePassword([FromBody] ChangePasswordRequest request, CancellationToken cancellationToken)
    {
        var result = await _authService.ChangePasswordAsync(
            _requestContext.CurrentTenantId,
            _requestContext.CurrentUserId,
            request.CurrentPassword,
            request.NewPassword,
            cancellationToken,
            HttpContext.Items.TryGetValue("session_id", out var sid) && sid is Guid sessionId ? sessionId : null);

        if (result.Success)
        {
            return Results.Json(
                new { message = result.Message },
                ApiJson.Options,
                statusCode: StatusCodes.Status200OK);
        }

        return ApiResults.Error(
            HttpContext,
            StatusCodes.Status400BadRequest,
            "password_change_failed",
            result.Message);
    }

    private string? BearerToken()
    {
        var value = Request.Headers.Authorization.ToString();
        return value.StartsWith("Bearer ", StringComparison.OrdinalIgnoreCase) ? value[7..].Trim() : null;
    }
}

public sealed record LoginRequest(string? EmailOrUsername = null, string? Password = null, string? TotpCode = null, string? MfaAction = null, string? EnrollmentToken = null);
public sealed record RefreshTokenRequest(string RefreshToken);
public sealed record ChangePasswordRequest(string CurrentPassword, string NewPassword);
