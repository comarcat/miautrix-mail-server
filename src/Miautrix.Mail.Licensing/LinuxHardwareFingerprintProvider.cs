using System.Net.NetworkInformation;
using System.Security.Cryptography;
using System.Text;
using Miautrix.Licensing.Client;

namespace Miautrix.Mail.Licensing;

public interface IHardwareFingerprintProvider
{
    HardwareInfo Read();
}

/// <summary>Stable machine fingerprint for Linux deployments; deliberately never uses WMI.</summary>
public sealed class LinuxHardwareFingerprintProvider : IHardwareFingerprintProvider
{
    private const string NoBoard = "miautrix-no-board";
    private const string NoTpm = "miautrix-no-tpm";
    private readonly Func<string, string?> _readText;

    public LinuxHardwareFingerprintProvider(Func<string, string?>? readText = null) => _readText = readText ?? ReadText;

    public HardwareInfo Read()
    {
        var machineId = _readText("/etc/machine-id") ?? ReadWindowsMachineId() ?? "miautrix-no-machine-id";
        var cpuInfo = _readText("/proc/cpuinfo") ?? $"{Environment.OSVersion.Platform}:{Environment.ProcessorCount}";
        var cpuIdentity = string.Join("\n", cpuInfo.Split('\n')
            .Where(line => line.StartsWith("model name", StringComparison.OrdinalIgnoreCase) || line.StartsWith("flags", StringComparison.OrdinalIgnoreCase)));
        var board = _readText("/sys/class/dmi/id/board_serial") ?? NoBoard;
        var mac = ReadDefaultRouteMac() ?? "miautrix-no-mac";
        var cpuHash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(machineId + "\n" + cpuIdentity)));
        return new HardwareInfo
        {
            CpuId = cpuHash,
            MotherboardSerial = board,
            TpmId = NoTpm,
            MacAddressPrimary = mac,
            OsType = OperatingSystem.IsLinux() ? "Linux" : OperatingSystem.IsWindows() ? "Windows" : "Unknown",
            OsVersion = Environment.OSVersion.Version.ToString(),
            CpuModel = cpuIdentity.Split('\n').FirstOrDefault()?.Split(':').LastOrDefault()?.Trim() ?? "unknown"
        };
    }

    private static string? ReadText(string path)
    {
        try { var value = File.ReadAllText(path).Trim(); return string.IsNullOrWhiteSpace(value) ? null : value; }
        catch (IOException) { return null; }
        catch (UnauthorizedAccessException) { return null; }
    }

    private static string? ReadWindowsMachineId()
    {
        if (!OperatingSystem.IsWindows()) return null;
        try
        {
            using var key = Microsoft.Win32.Registry.LocalMachine.OpenSubKey("SOFTWARE\\Microsoft\\Cryptography");
            return key?.GetValue("MachineGuid")?.ToString();
        }
        catch (System.Security.SecurityException) { return null; }
    }

    private static string? ReadDefaultRouteMac()
    {
        if (OperatingSystem.IsLinux())
        {
            try
            {
                var route = File.ReadLines("/proc/net/route").Skip(1)
                    .Select(line => line.Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))
                    .FirstOrDefault(parts => parts.Length > 2 && parts[1] == "00000000");
                if (route is { Length: > 0 })
                {
                    var network = NetworkInterface.GetAllNetworkInterfaces().FirstOrDefault(n => n.Name == route[0]);
                    var address = network?.GetPhysicalAddress().ToString();
                    if (!string.IsNullOrWhiteSpace(address)) return string.Join('-', Enumerable.Range(0, address.Length / 2).Select(i => address.Substring(i * 2, 2)));
                }
            }
            catch (IOException) { }
        }

        return NetworkInterface.GetAllNetworkInterfaces()
            .Where(n => n.NetworkInterfaceType != NetworkInterfaceType.Loopback && n.OperationalStatus == OperationalStatus.Up)
            .Select(n => n.GetPhysicalAddress().ToString())
            .FirstOrDefault(address => !string.IsNullOrWhiteSpace(address)) is { } mac
            ? string.Join('-', Enumerable.Range(0, mac.Length / 2).Select(i => mac.Substring(i * 2, 2)))
            : null;
    }
}
